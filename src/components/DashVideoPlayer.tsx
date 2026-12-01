import React, { useCallback, useEffect, useRef, useState } from 'react';
import shaka from 'shaka-player';
import * as Slider from '@radix-ui/react-slider';
import {
  ArrowLeft,
  Download,
  FileText,
  MoreVertical,
  Paperclip,
  RefreshCw,
  X,
} from 'lucide-react';
import type { FileOrImageRef } from '../types/study';
import { corsFixUrl, resolveFileUrl } from '../lib/api';

shaka.polyfill.installAll();

export interface RefreshStreamResult {
  src?: string;
  directUrl?: string;
  signedUrlQuery?: string;
  clearKeys?: Record<string, string>;
  signatureExpireAt?: number;
  signatureRefreshAt?: number;
}

interface DashVideoPlayerProps {
  src: string;
  directUrl?: string;
  type?: 'dash' | 'hls';
  signedUrlQuery?: string;
  drmConfig?: { clearKeys: Record<string, string> };
  attachment?: FileOrImageRef | null;
  signatureExpireAt?: number;
  signatureRefreshAt?: number;
  onRefreshUrl?: () => Promise<RefreshStreamResult | null>;
  onBack: () => void;
}

interface QualityTrackOption {
  id: number;
  height: number;
  bandwidth: number;
  label: string;
}

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || Number.isNaN(seconds) || seconds < 0) return 'LIVE';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function appendSignedQuery(url: string, query: string): string {
  if (!url || !query) return url;
  const cleanQuery = query.startsWith('?') ? query.slice(1) : query;
  if (!cleanQuery) return url;
  const qIdx = url.indexOf('?');
  if (qIdx === -1) return `${url}?${cleanQuery}`;
  const base = url.slice(0, qIdx);
  const existing = url.slice(qIdx + 1);
  try {
    const params = new URLSearchParams(existing);
    new URLSearchParams(cleanQuery).forEach((v, k) => params.set(k, v));
    return `${base}?${params.toString()}`;
  } catch {
    return `${base}?${cleanQuery}`;
  }
}

function toCdnProxyUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  // Unwrap asmultiverse /cdn/ wrapper if present to hit origin CDN cleanly via server proxy
  const unwrapped = trimmed.replace(/^https?:\/\/asmultiverse\.site\/cdn\//i, 'https://');
  const m = unwrapped.match(/^(https?):\/\/(.+)$/i);
  if (!m) return '';
  return `/api/cdn-proxy/${m[1].toLowerCase()}/${m[2]}`;
}

export function DashVideoPlayer({
  src,
  directUrl = '',
  signedUrlQuery = '',
  drmConfig,
  attachment,
  signatureExpireAt,
  signatureRefreshAt,
  onRefreshUrl,
  onBack,
}: DashVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerRef = useRef<shaka.Player | null>(null);
  const srcRef = useRef(src);
  const directUrlRef = useRef(directUrl);
  const signedQueryRef = useRef(signedUrlQuery);
  const refreshFnRef = useRef(onRefreshUrl);
  const refreshingRef = useRef(false);
  const renewalTimerRef = useRef<number | null>(null);
  const loadedBaseUrlRef = useRef((src || '').split('?')[0]);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [controlsVisible, setControlsVisible] = useState(true);
  const [seekPercent, setSeekPercent] = useState<number | null>(null);
  const [isDraggingSeek, setIsDraggingSeek] = useState(false);
  const [skipAnim, setSkipAnim] = useState<'fwd' | 'back' | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [speedPanelOpen, setSpeedPanelOpen] = useState(false);
  const [qualityPanelOpen, setQualityPanelOpen] = useState(false);

  const [qualities, setQualities] = useState<QualityTrackOption[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<number | 'auto'>('auto');
  const [playerError, setPlayerError] = useState<string | null>(null);

  useEffect(() => {
    srcRef.current = src;
  }, [src]);

  useEffect(() => {
    directUrlRef.current = directUrl;
  }, [directUrl]);

  useEffect(() => {
    signedQueryRef.current = signedUrlQuery;
  }, [signedUrlQuery]);

  useEffect(() => {
    refreshFnRef.current = onRefreshUrl;
  }, [onRefreshUrl]);

  const bumpControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, 3200);
  }, []);

  useEffect(() => {
    bumpControls();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [bumpControls]);

  const scheduleRenewal = useCallback((refreshAt?: number, expireAt?: number) => {
    if (renewalTimerRef.current) {
      window.clearTimeout(renewalTimerRef.current);
      renewalTimerRef.current = null;
    }
    if (!refreshFnRef.current) return;
    const now = Date.now();
    let delay = 60000;
    if (refreshAt && refreshAt > now) {
      delay = Math.max(10000, Math.min(65000, refreshAt - now - 50000));
    } else if (expireAt && expireAt > now) {
      delay = Math.max(10000, Math.min(65000, expireAt - now - 15000));
    }
    renewalTimerRef.current = window.setTimeout(async () => {
      if (!refreshFnRef.current) return;
      try {
        const renewed = await refreshFnRef.current();
        if (renewed?.signedUrlQuery) {
          signedQueryRef.current = renewed.signedUrlQuery;
          if (renewed.src) srcRef.current = renewed.src;
          scheduleRenewal(renewed.signatureRefreshAt, renewed.signatureExpireAt);
        }
      } catch {
        scheduleRenewal(Date.now() + 15000, undefined);
      }
    }, delay);
  }, []);

  useEffect(() => {
    if (onRefreshUrl) {
      scheduleRenewal(signatureRefreshAt, signatureExpireAt);
    }
    return () => {
      if (renewalTimerRef.current) window.clearTimeout(renewalTimerRef.current);
    };
  }, [signatureRefreshAt, signatureExpireAt, onRefreshUrl, scheduleRenewal]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;

    const base = (src || '').split('?')[0];
    if (playerRef.current && base && base === loadedBaseUrlRef.current) {
      srcRef.current = src;
      signedQueryRef.current = signedUrlQuery || '';
      return;
    }
    loadedBaseUrlRef.current = base;

    if (playerRef.current) {
      void playerRef.current.destroy();
      playerRef.current = null;
    }

    videoEl.pause();
    videoEl.removeAttribute('src');
    videoEl.load();
    setPlayerError(null);

    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onTimeUpdate = () => setCurrentTime(videoEl.currentTime);
    const onRateChange = () => setPlaybackRate(videoEl.playbackRate);

    videoEl.addEventListener('play', onPlay);
    videoEl.addEventListener('pause', onPause);
    videoEl.addEventListener('timeupdate', onTimeUpdate);
    videoEl.addEventListener('ratechange', onRateChange);

    const bufInterval = window.setInterval(() => {
      const ct = videoEl.currentTime;
      const buf = videoEl.buffered;
      let end = ct;
      for (let i = 0; i < buf.length; i++) {
        if (ct >= buf.start(i) && ct <= buf.end(i)) {
          end = buf.end(i);
          break;
        }
      }
      setBufferedEnd(end);
    }, 500);

    let fallbackApplied = false;
    const initTimer = window.setTimeout(() => {
      const player = new shaka.Player();
      playerRef.current = player;

      const baseConfig = {
        streaming: {
          retryParameters: {
            maxAttempts: 5,
            baseDelay: 500,
            backoffFactor: 1.5,
            fuzzFactor: 0.5,
            timeout: 30000,
            connectionTimeout: 30000,
          },
          bufferingGoal: 30,
          rebufferingGoal: 3,
          bufferBehind: 10,
          stallEnabled: true,
          stallThreshold: 1,
          stallSkip: 0.2,
        },
        manifest: {
          retryParameters: {
            maxAttempts: 4,
            baseDelay: 500,
            backoffFactor: 2,
            fuzzFactor: 0.5,
            timeout: 30000,
            connectionTimeout: 30000,
          },
        },
      };

      const attachFilters = (instance: shaka.Player) => {
        const net = instance.getNetworkingEngine();
        if (!net) return;
        net.registerRequestFilter((reqType, request) => {
          if (reqType === shaka.net.NetworkingEngine.RequestType.LICENSE) return;
          const sq = signedQueryRef.current;
          if (sq && request.uris) {
            request.uris = request.uris.map((u) => appendSignedQuery(u, sq));
          }
        });
        net.registerResponseFilter((_reqType, response) => {
          if ((response.status === 403 || response.status === 401) && refreshFnRef.current && !refreshingRef.current) {
            refreshingRef.current = true;
            refreshFnRef.current()
              .then((renewed) => {
                if (renewed?.signedUrlQuery) {
                  signedQueryRef.current = renewed.signedUrlQuery;
                  if (renewed.src) srcRef.current = renewed.src;
                  scheduleRenewal(renewed.signatureRefreshAt, renewed.signatureExpireAt);
                }
              })
              .finally(() => {
                window.setTimeout(() => {
                  refreshingRef.current = false;
                }, 3000);
              });
          }
        });
      };

      const extractTracks = (instance: shaka.Player) => {
        const tracks = instance.getVariantTracks();
        const deduped = Array.from(
          new Map(
            tracks
              .filter((t) => Boolean(t.height))
              .map((t) => [
                t.height,
                {
                  id: t.id,
                  height: t.height || 0,
                  bandwidth: t.bandwidth || 0,
                  label: `${t.height}p`,
                },
              ])
          ).values()
        );
        deduped.sort((a, b) => a.height - b.height);
        setQualities(deduped);
      };

      player.attach(videoEl).then(async () => {
        player.configure(baseConfig);
        if (drmConfig?.clearKeys) {
          player.configure({
            drm: {
              servers: { 'org.w3.clearkey': '' },
              clearKeys: drmConfig.clearKeys,
            },
          });
        }
        attachFilters(player);

        player.addEventListener('error', async (ev) => {
          const detail = (ev as unknown as { detail?: shaka.util.Error }).detail;
          if (!detail) return;
          if (
            (detail.code === shaka.util.Error.Code.REQUESTED_KEY_SYSTEM_CONFIG_UNAVAILABLE ||
              detail.code === shaka.util.Error.Code.LICENSE_REQUEST_FAILED) &&
            !fallbackApplied &&
            drmConfig?.clearKeys
          ) {
            fallbackApplied = true;
            try {
              await player.destroy();
              const retryPlayer = new shaka.Player();
              playerRef.current = retryPlayer;
              await retryPlayer.attach(videoEl);
              retryPlayer.configure({
                ...baseConfig,
                drm: {
                  servers: { 'org.w3.clearkey': '' },
                  clearKeys: drmConfig.clearKeys,
                },
              });
              attachFilters(retryPlayer);
              const mime = src.includes('.m3u8') ? 'application/x-mpegurl' : 'application/dash+xml';
              const resumeAt = videoEl.currentTime > 0 ? videoEl.currentTime : 0;
              await retryPlayer.load(src, resumeAt, mime);
              const dur = !Number.isNaN(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 0;
              if (dur > 0) setDuration(dur);
              extractTracks(retryPlayer);
            } catch {
              setPlayerError('ClearKey DRM playback initialization failed.');
            }
          } else if (
            detail.category === shaka.util.Error.Category.NETWORK ||
            detail.code === shaka.util.Error.Code.BAD_HTTP_STATUS ||
            detail.code === shaka.util.Error.Code.HTTP_ERROR
          ) {
            setPlayerError(`Network stream error (${detail.code}).`);
          }
        });

        const mime = src.includes('.m3u8') ? 'application/x-mpegurl' : 'application/dash+xml';
        const startAt = videoEl.currentTime > 0 ? videoEl.currentTime : 0;
        const loadCandidate = async (candidateSrc: string, pos: number) => {
          await player.load(candidateSrc, pos, mime);
          const dur = !Number.isNaN(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : 0;
          if (dur > 0) setDuration(dur);
          extractTracks(player);
          void videoEl.play().catch(() => {});
        };

        try {
          await loadCandidate(src, startAt);
        } catch {
          const fallbacks: string[] = [];
          const cdnFromDirect = directUrlRef.current ? toCdnProxyUrl(directUrlRef.current) : '';
          const cdnFromSrc = toCdnProxyUrl(src);
          if (cdnFromDirect) fallbacks.push(cdnFromDirect);
          if (cdnFromSrc && !fallbacks.includes(cdnFromSrc)) fallbacks.push(cdnFromSrc);
          if (src.includes('asmultiverse.site') || src.includes('/cdn/')) {
            const pwProxySrc = src
              .replace(/https?:\/\/asmultiverse\.site\/cdn\//i, '/api/pw-proxy/')
              .replace(/https?:\/\/asmultiverse\.site\//i, '/api/pw-proxy/');
            fallbacks.push(pwProxySrc);
          }

          let loaded = false;
          for (const fb of fallbacks) {
            try {
              await loadCandidate(fb, 0);
              loaded = true;
              break;
            } catch {
              // try next fallback
            }
          }
          if (!loaded) {
            setPlayerError('Unable to load video stream. Try reloading or switching stream mode.');
          }
        }
      });
    }, 50);

    return () => {
      if (playerRef.current) {
        void playerRef.current.destroy();
        playerRef.current = null;
      }
      window.clearTimeout(initTimer);
      window.clearInterval(bufInterval);
      videoEl.removeEventListener('play', onPlay);
      videoEl.removeEventListener('pause', onPause);
      videoEl.removeEventListener('timeupdate', onTimeUpdate);
      videoEl.removeEventListener('ratechange', onRateChange);
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.load();
    };
  }, [src, drmConfig, signedUrlQuery, scheduleRenewal]);

  useEffect(() => {
    const saved = localStorage.getItem('videoVolume');
    if (saved !== null) {
      const v = parseFloat(saved);
      if (!Number.isNaN(v)) setVolume(Math.max(0, Math.min(1, v)));
    }
  }, []);

  useEffect(() => {
    if (videoRef.current) videoRef.current.volume = volume;
    localStorage.setItem('videoVolume', String(volume));
  }, [volume]);

  useEffect(() => {
    if (seekPercent !== null && Number.isFinite(duration) && duration > 0) {
      if (Math.abs(currentTime - (seekPercent / 100) * duration) < 0.3) {
        setSeekPercent(null);
        setIsDraggingSeek(false);
      }
    }
  }, [currentTime, duration, seekPercent]);

  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setAttachmentsOpen(false);
        setSettingsOpen(false);
        setSpeedPanelOpen(false);
        setQualityPanelOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = document.documentElement;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setIsPlaying(true);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  }, []);

  const toggleMute = useCallback(() => {
    const next = volume === 0 ? 1 : 0;
    setVolume(next);
    if (videoRef.current) videoRef.current.volume = next;
  }, [volume]);

  const handleSpeedSelect = (rate: number) => {
    if (videoRef.current) videoRef.current.playbackRate = rate;
    setPlaybackRate(rate);
    setSpeedPanelOpen(false);
  };

  const handleQualitySelect = (id: number | 'auto') => {
    const player = playerRef.current;
    if (player) {
      if (id === 'auto') {
        player.configure({ abr: { enabled: true } });
      } else {
        const track = player.getVariantTracks().find((t) => t.id === id);
        if (track) {
          player.configure({ abr: { enabled: false } });
          player.selectVariantTrack(track, true);
        }
      }
    }
    setSelectedQuality(id);
    setQualityPanelOpen(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!videoRef.current) return;
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName || '')) return;
      switch (e.key) {
        case ' ':
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowRight':
          videoRef.current.currentTime = Math.min(videoRef.current.currentTime + 5, duration || Infinity);
          setSkipAnim('fwd');
          break;
        case 'ArrowLeft':
          videoRef.current.currentTime = Math.max(videoRef.current.currentTime - 5, 0);
          setSkipAnim('back');
          break;
        case 'f':
          toggleFullscreen();
          break;
        case 'm':
          toggleMute();
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [duration, togglePlay, toggleFullscreen, toggleMute]);

  const attachmentUrl = resolveFileUrl(attachment);

  return (
    <div
      onMouseMove={bumpControls}
      onClick={bumpControls}
      style={{ touchAction: 'manipulation' }}
      className="relative flex h-full w-full select-none bg-black overflow-hidden"
    >
      {/* Attachments Modal */}
      {attachmentsOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/40 p-4">
          <div
            ref={popupRef}
            className="relative w-full max-w-[510px] rounded-lg bg-white text-black shadow-xl overflow-hidden"
          >
            <div className="max-h-[80vh] overflow-auto">
              <div className="flex justify-between items-center border-b border-slate-200 p-4">
                <div className="font-semibold text-lg">Attachments</div>
                <button
                  type="button"
                  onClick={() => {
                    setAttachmentsOpen(false);
                    setMenuOpen(false);
                  }}
                  className="p-1 rounded hover:bg-slate-100 cursor-pointer"
                  aria-label="Close attachments"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-4 md:p-5 space-y-3">
                <div className="font-medium text-sm text-slate-700">Notes</div>
                {attachmentUrl ? (
                  <a
                    href={corsFixUrl(attachmentUrl)}
                    download={attachment?.name || 'lecture-notes.pdf'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="border border-slate-200 p-4 rounded-md shadow-xs cursor-pointer hover:bg-gray-50 transition flex items-center justify-between gap-3"
                  >
                    <FileText className="w-5 h-5 text-indigo-600 shrink-0" />
                    <span className="text-xs sm:text-sm text-gray-800 flex-1 truncate">
                      {attachment?.name || 'Lecture Notes PDF'}
                    </span>
                    <Download className="w-5 h-5 text-slate-600 shrink-0" />
                  </a>
                ) : (
                  <p className="text-xs text-slate-500 py-3">No attachments available for this lecture.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Player Overlay */}
      <div
        style={{
          visibility: controlsVisible ? 'visible' : 'hidden',
          opacity: controlsVisible ? 1 : 0,
          pointerEvents: controlsVisible ? 'auto' : 'none',
          transition: 'opacity 0.3s ease',
        }}
        className="interactive-layer-wrapper"
      >
        {/* Player Top Header */}
        <div className="player-header">
          <div className="flex space-x-2 lg:space-x-4 p-2 lg:p-4 items-center">
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="p-1.5 rounded-full hover:bg-white/10 transition-all cursor-pointer hover:scale-105"
            >
              <ArrowLeft className="w-7 h-7 sm:w-8 sm:h-8 text-white" />
            </button>
            <div className="flex-1" />
            <div className="relative">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen((v) => !v);
                }}
                aria-label="More options"
                className="p-1.5 rounded-full hover:bg-white/10 transition-all cursor-pointer hover:scale-105"
              >
                <MoreVertical className="w-7 h-7 sm:w-8 sm:h-8 text-white" />
              </button>

              {menuOpen && (
                <div
                  ref={popupRef}
                  className="z-[100] absolute top-[48px] right-0 bg-[#1B2124] flex flex-col rounded-md w-[200px] p-2 shadow-xl border border-white/10"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAttachmentsOpen(true);
                      setMenuOpen(false);
                    }}
                    className="flex items-center cursor-pointer w-full p-2.5 gap-2.5 rounded hover:bg-white/10 text-left"
                  >
                    <Paperclip className="w-5 h-5 text-white" />
                    <span className="font-semibold text-sm text-white">Attachment</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="flex items-center cursor-pointer w-full p-2.5 gap-2.5 rounded hover:bg-white/10 text-left"
                  >
                    <RefreshCw className="w-5 h-5 text-white" />
                    <span className="font-semibold text-sm text-white">Reload</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Center Play/Pause Click Zone */}
        <div className="flex-1 cursor-pointer flex items-center justify-center" onClick={togglePlay}>
          {playerError && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="mx-4 max-w-md rounded-xl bg-slate-950/90 border border-white/15 px-5 py-4 text-center space-y-2"
            >
              <p className="text-sm font-semibold text-rose-400">{playerError}</p>
            </div>
          )}
        </div>

        {/* Bottom Player Footer Controls */}
        <div className="player-footer px-3 pb-3 pt-6 space-y-2">
          {/* Time & Speed Row */}
          <div className="flex justify-between items-center px-2">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-mono tabular-nums text-white">{formatClock(currentTime)}</span>
              <span className="text-black bg-white rounded px-1.5 py-0.5 text-[11px] font-bold tabular-nums">
                {playbackRate.toFixed(2).replace(/\.00$/, '')}x
              </span>
            </div>
            <div>
              {!Number.isFinite(duration) || Number.isNaN(duration) || duration <= 0 ? (
                <span className="bg-red-600 text-white text-[11px] px-2 py-0.5 rounded font-bold tracking-wider">
                  LIVE
                </span>
              ) : (
                <span className="text-xs sm:text-sm font-mono tabular-nums text-white">{formatClock(duration)}</span>
              )}
            </div>
          </div>

          {/* Radix Progress Slider */}
          <div className="px-2">
            <Slider.Root
              className="relative flex items-center select-none touch-none w-full h-4 cursor-pointer"
              value={[
                seekPercent !== null
                  ? seekPercent
                  : Number.isNaN(currentTime) || Number.isNaN(duration) || duration <= 0
                  ? 0
                  : (currentTime / duration) * 100,
              ]}
              max={100}
              step={0.1}
              onValueChange={([val]) => {
                setIsDraggingSeek(true);
                setSeekPercent(val);
              }}
              onValueCommit={([val]) => {
                if (videoRef.current && Number.isFinite(duration) && duration > 0) {
                  videoRef.current.currentTime = (val / 100) * duration;
                  setSeekPercent(val);
                  setIsDraggingSeek(true);
                }
              }}
            >
              <div className="relative h-1 w-full bg-gray-300/30 rounded-full overflow-hidden">
                <div
                  className="absolute h-1 bg-white/60 rounded-full"
                  style={{ width: `${duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0}%` }}
                />
              </div>
              <Slider.Track className="absolute h-1 bg-transparent w-full rounded-full">
                <Slider.Range className="absolute h-1 bg-indigo-600 rounded-full" />
              </Slider.Track>
              <Slider.Thumb className="relative block w-3 h-3 bg-indigo-500 rounded-full shadow hover:scale-125 transition-transform outline-none">
                {isDraggingSeek && seekPercent !== null && duration > 0 && (
                  <div className="absolute -top-10 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none">
                    <div className="px-2 py-1 text-xs font-mono text-white bg-black/85 rounded-md whitespace-nowrap">
                      {formatClock((seekPercent / 100) * duration)}
                    </div>
                    <div className="w-0 h-0 border-l-4 border-r-4 border-t-4 border-l-transparent border-r-transparent border-t-black/85" />
                  </div>
                )}
              </Slider.Thumb>
            </Slider.Root>
          </div>

          {/* Controls Bar */}
          <div className="flex items-center justify-between px-1 sm:px-2 pt-1">
            <div className="flex items-center gap-2 sm:gap-4">
              {/* Play / Pause */}
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="p-1 hover:scale-105 transition-transform cursor-pointer"
              >
                {isPlaying ? (
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#fff" className="w-8 h-8">
                    <path
                      fillRule="evenodd"
                      d="M6.75 5.25a.75.75 0 0 1 .75-.75H9a.75.75 0 0 1 .75.75v13.5a.75.75 0 0 1-.75.75H7.5a.75.75 0 0 1-.75-.75V5.25Zm7.5 0A.75.75 0 0 1 15 4.5h1.5a.75.75 0 0 1 .75.75v13.5a.75.75 0 0 1-.75.75H15a.75.75 0 0 1-.75-.75V5.25Z"
                      clipRule="evenodd"
                    />
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#fff" className="w-8 h-8">
                    <path
                      fillRule="evenodd"
                      d="M4.5 5.653c0-1.427 1.529-2.33 2.779-1.643l11.54 6.347c1.295.712 1.295 2.573 0 3.286L7.28 19.99c-1.25.687-2.779-.217-2.779-1.643V5.653Z"
                      clipRule="evenodd"
                    />
                  </svg>
                )}
              </button>

              {/* -10s Backward */}
              <button
                type="button"
                id="time_backward_button"
                aria-label="Rewind 10 seconds"
                onClick={() => {
                  setSkipAnim('back');
                  if (videoRef.current) videoRef.current.currentTime = Math.max(videoRef.current.currentTime - 10, 0);
                }}
                onAnimationEnd={() => setSkipAnim(null)}
                className={`cursor-pointer hover:scale-110 transition-transform ${
                  skipAnim === 'back' ? 'animate-rotate-back' : ''
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 40 40" fill="none">
                  <path
                    fill="#fff"
                    d="M9.015 13.232a1.109 1.109 0 0 1 1.475-.125 1.001 1.001 0 0 1 .21 1.407 10.97 10.97 0 0 0-2.547 7.045c0 2.192.66 4.336 1.9 6.176a11.723 11.723 0 0 0 5.09 4.195c2.083.898 4.391 1.2 6.648.868a12.065 12.065 0 0 0 6.072-2.738 11.314 11.314 0 0 0 3.55-5.465c.609-2.112.569-4.348-.115-6.44a11.357 11.357 0 0 0-3.74-5.346 12.1 12.1 0 0 0-6.165-2.538l1.454 1.2a1.006 1.006 0 0 1 .118 1.457c-.186.208-.45.337-.735.358a1.106 1.106 0 0 1-.783-.245L17.68 9.94a1.04 1.04 0 0 1-.278-.354 1 1 0 0 1 .278-1.217l3.768-3.101a1.09 1.09 0 0 1 .784-.245c.14.01.278.048.404.11.126.06.239.145.33.249a.995.995 0 0 1 .142 1.14 1.04 1.04 0 0 1-.26.317l-1.622 1.337a14.335 14.335 0 0 1 7.422 2.818 13.46 13.46 0 0 1 4.611 6.253c.873 2.47.978 5.13.303 7.655a13.348 13.348 0 0 1-4.106 6.57 14.243 14.243 0 0 1-7.178 3.35c-2.68.423-5.432.09-7.919-.961a13.867 13.867 0 0 1-6.084-4.958A13.051 13.051 0 0 1 6 21.559c-.01-3.024 1.053-5.961 3.015-8.328Z"
                  />
                  <text x="20" y="25" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">
                    10
                  </text>
                </svg>
              </button>

              {/* +10s Forward */}
              <button
                type="button"
                id="time_forward_button"
                aria-label="Forward 10 seconds"
                onClick={() => {
                  setSkipAnim('fwd');
                  if (videoRef.current) {
                    videoRef.current.currentTime = Math.min(videoRef.current.currentTime + 10, duration || Infinity);
                  }
                }}
                onAnimationEnd={() => setSkipAnim(null)}
                className={`cursor-pointer hover:scale-110 transition-transform ${
                  skipAnim === 'fwd' ? 'animate-rotate-fwd' : ''
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 40 40" fill="none">
                  <path
                    fill="#fff"
                    d="M30.99 13.236a1.11 1.11 0 0 0-1.496-.15 1.003 1.003 0 0 0-.195 1.43 10.965 10.965 0 0 1 2.548 7.045c.001 2.192-.659 4.337-1.899 6.177a11.726 11.726 0 0 1-5.091 4.196 12.303 12.303 0 0 1-6.65.868 12.071 12.071 0 0 1-6.076-2.737 11.313 11.313 0 0 1-3.55-5.465c-.61-2.112-.57-4.348.114-6.44a11.356 11.356 0 0 1 3.74-5.346 12.107 12.107 0 0 1 6.169-2.538l-1.459 1.2a1.008 1.008 0 0 0-.09 1.433 1.11 1.11 0 0 0 1.49.137l3.77-3.101a1.04 1.04 0 0 0 .278-.353 1 1 0 0 0-.277-1.217l-3.77-3.1a1.12 1.12 0 0 0-1.21-.165c-.13.062-.245.148-.339.254a.995.995 0 0 0-.128 1.165c.069.122.163.23.276.316l1.623 1.337a14.34 14.34 0 0 0-7.421 2.82 13.457 13.457 0 0 0-4.61 6.253 12.916 12.916 0 0 0-.299 7.653 13.345 13.345 0 0 0 4.107 6.567 14.248 14.248 0 0 0 7.18 3.346c2.68.424 5.432.09 7.919-.96 2.486-1.051 4.6-2.774 6.085-4.957a13.045 13.045 0 0 0 2.273-7.342c.012-3.023-1.05-5.96-3.012-8.326Z"
                  />
                  <text x="20" y="25" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">
                    10
                  </text>
                </svg>
              </button>

              {/* Volume */}
              <div className="flex max-w-[120px] items-center group gap-1.5">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={volume === 0 ? 'Unmute' : 'Mute'}
                  className="p-1 cursor-pointer hover:scale-105 transition-transform"
                >
                  {volume === 0 ? (
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke="currentColor" fill="none" className="w-7 h-7">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.8}
                        d="M17.25 9.75 19.5 12m0 0 2.25 2.25M19.5 12l2.25-2.25M19.5 12l-2.25 2.25m-10.5-6 4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z"
                      />
                    </svg>
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#fff" className="w-7 h-7">
                      <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" />
                      <path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.06Z" />
                    </svg>
                  )}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={volume}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    setVolume(v);
                    if (videoRef.current) videoRef.current.volume = v;
                  }}
                  aria-label="Volume"
                  className="custom-slider w-0 group-hover:w-20 transition-all opacity-0 group-hover:opacity-100 h-1 bg-white/70 rounded-lg appearance-none cursor-pointer"
                />
              </div>
            </div>

            {/* Right Controls: Settings & Fullscreen */}
            <div className="flex items-center gap-3">
              <div className="relative">
                <button
                  type="button"
                  id="setting-icon"
                  aria-label="Player settings"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSettingsOpen((v) => !v);
                    setSpeedPanelOpen(false);
                    setQualityPanelOpen(false);
                  }}
                  className="cursor-pointer hover:scale-110 transition-transform p-1"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 40 40" fill="none">
                    <path
                      stroke="#ffffff"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M29.858 20a9.885 9.885 0 0 0-.151-1.693l3.177-2.666-2.667-4.638-3.896 1.438a9.831 9.831 0 0 0-2.933-1.716l-.719-4.058h-5.333l-.719 4.058a9.831 9.831 0 0 0-2.933 1.716l-3.896-1.415-2.667 4.638 3.177 2.666a9.28 9.28 0 0 0 0 3.386l-3.177 2.643 2.667 4.638 3.896-1.426a9.843 9.843 0 0 0 2.933 1.704l.719 4.058h5.333l.719-4.058a9.845 9.845 0 0 0 2.945-1.692l3.896 1.426 2.666-4.638-3.177-2.667a9.88 9.88 0 0 0 .14-1.704v0Z"
                    />
                    <path
                      stroke="#ffffff"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M20.003 25.217a5.217 5.217 0 1 0 0-10.434 5.217 5.217 0 0 0 0 10.434Z"
                    />
                  </svg>
                </button>

                {(settingsOpen || speedPanelOpen || qualityPanelOpen) && (
                  <div
                    ref={popupRef}
                    id="settings-popup"
                    onClick={(e) => e.stopPropagation()}
                    className="fixed sm:absolute right-3 sm:right-0 bottom-[64px] sm:bottom-[46px] z-20 w-[calc(100vw-24px)] sm:w-[320px] rounded-lg shadow-xl bg-[#17171C] text-[#d9d9da] border border-white/10 overflow-hidden"
                  >
                    {settingsOpen && !speedPanelOpen && !qualityPanelOpen && (
                      <div className="py-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSpeedPanelOpen(true);
                            setSettingsOpen(false);
                          }}
                          className="w-full flex items-center justify-between py-2.5 px-4 hover:bg-[#23232a] cursor-pointer"
                        >
                          <span className="text-sm font-medium">Speed</span>
                          <span className="px-3 py-1.5 rounded-md bg-[#23232a] text-xs font-medium flex items-center gap-1">
                            {playbackRate.toFixed(2).replace(/\.00$/, '')}x
                            <span className="text-slate-400">›</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setQualityPanelOpen(true);
                            setSettingsOpen(false);
                          }}
                          className="w-full flex items-center justify-between py-2.5 px-4 hover:bg-[#23232a] cursor-pointer"
                        >
                          <span className="text-sm font-medium">Quality</span>
                          <span className="px-3 py-1.5 rounded-md bg-[#23232a] text-xs font-medium flex items-center gap-1">
                            {selectedQuality === 'auto'
                              ? 'Auto'
                              : qualities.find((q) => q.id === selectedQuality)?.label || 'Auto'}
                            <span className="text-slate-400">›</span>
                          </span>
                        </button>
                      </div>
                    )}

                    {speedPanelOpen && (
                      <div className="p-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSpeedPanelOpen(false);
                            setSettingsOpen(true);
                          }}
                          className="w-full flex items-center gap-2 pb-2.5 mb-2 border-b border-[#3A3A46] text-sm font-semibold cursor-pointer"
                        >
                          <span>‹</span>
                          <span>Speed</span>
                        </button>
                        <div className="max-h-[180px] overflow-y-auto space-y-1">
                          {[0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3].map((rate) => {
                            const active = playbackRate === rate;
                            return (
                              <button
                                key={rate}
                                type="button"
                                onClick={() => handleSpeedSelect(rate)}
                                className={`w-full flex items-center justify-between py-2 px-3 rounded-md text-sm cursor-pointer hover:bg-[#23232A] ${
                                  active ? 'bg-fill' : ''
                                }`}
                              >
                                <span>{rate}x</span>
                                <span
                                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                    active ? 'border-gradient-2' : 'border-[#5A5A6C]'
                                  }`}
                                >
                                  {active && <span className="w-2.5 h-2.5 rounded-full bg-gradient-2" />}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {qualityPanelOpen && (
                      <div className="p-3">
                        <button
                          type="button"
                          onClick={() => {
                            setQualityPanelOpen(false);
                            setSettingsOpen(true);
                          }}
                          className="w-full flex items-center gap-2 pb-2.5 mb-2 border-b border-[#3A3A46] text-sm font-semibold cursor-pointer"
                        >
                          <span>‹</span>
                          <span>Quality</span>
                        </button>
                        <div className="max-h-[180px] overflow-y-auto space-y-1">
                          {(['auto', ...qualities] as const).map((item) => {
                            const isAuto = item === 'auto';
                            const val = isAuto ? 'auto' : item.id;
                            const active = selectedQuality === val;
                            return (
                              <button
                                key={isAuto ? 'auto' : item.id}
                                type="button"
                                onClick={() => handleQualitySelect(val)}
                                className={`w-full flex items-center justify-between py-2 px-3 rounded-md text-sm cursor-pointer hover:bg-[#23232A] ${
                                  active ? 'bg-fill' : ''
                                }`}
                              >
                                <span>{isAuto ? 'Auto' : item.label}</span>
                                <span
                                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                    active ? 'border-gradient-2' : 'border-[#5A5A6C]'
                                  }`}
                                >
                                  {active && <span className="w-2.5 h-2.5 rounded-full bg-gradient-2" />}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Fullscreen */}
              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label="Toggle fullscreen"
                className="cursor-pointer hover:scale-105 transition-transform p-1"
              >
                {isFullscreen ? (
                  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="none" viewBox="0 0 26 27">
                    <path
                      stroke="#fff"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M8.636 9.386V2.841m0 6.545H2.091m6.545 0L1 1.75m7.636 16.364v6.545m0-6.545H2.091m6.545 0L1 25.75M17.364 9.386h6.545m-6.545 0V2.841m0 6.545L25 1.75m-7.636 16.364h6.545m-6.545 0v6.545m0-6.545L25 25.75"
                    />
                  </svg>
                ) : (
                  <svg width="32" height="32" viewBox="0 0 40 40" fill="#ffffff">
                    <path
                      d="M30.1 9H32.6667V16.3333H30.1V11.4444H24.9667V9H30.1ZM9.56667 9H14.7V11.4444H9.56667V16.3333H7V9H9.56667ZM30.1 28.5556V23.6667H32.6667V31H24.9667V28.5556H30.1ZM9.56667 28.5556H14.7V31H7V23.6667H9.56667V28.5556Z"
                      fill="#ffffff"
                    />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Video Element */}
      <div className="w-full h-full flex flex-col items-center justify-center bg-black">
        <div className="relative w-full h-full bg-black">
          <div className="player bg-black">
            <video ref={videoRef} playsInline className="w-full h-full object-contain" />
          </div>
        </div>
      </div>
    </div>
  );
}
