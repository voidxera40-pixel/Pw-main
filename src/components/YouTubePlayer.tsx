import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as Slider from '@radix-ui/react-slider';
import { ArrowLeft, MoreVertical, RefreshCw } from 'lucide-react';

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          videoId: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
          };
        }
      ) => YTPlayerInstance;
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  setPlaybackRate: (rate: number) => void;
  getAvailableQualityLevels: () => string[];
  setPlaybackQuality: (q: string) => void;
  setVolume: (vol: number) => void;
  destroy: () => void;
}

interface YouTubePlayerProps {
  videoId: string;
  onBack: () => void;
}

function parseYouTubeId(input: string): string | null {
  try {
    const trimmed = input.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
    const url = new URL(trimmed);
    if (url.hostname.includes('youtu.be')) {
      return url.pathname.slice(1).split('?')[0].split('/')[0];
    }
    if (url.hostname.includes('youtube.com')) {
      if (url.pathname.includes('/shorts/')) {
        const parts = url.pathname.split('/');
        const idx = parts.indexOf('shorts');
        if (idx !== -1 && parts[idx + 1]) return parts[idx + 1].split('?')[0];
      }
      const embedMatch = url.pathname.match(/\/(embed|v)\/([a-zA-Z0-9_-]{11})/);
      if (embedMatch?.[2]) return embedMatch[2];
      return url.searchParams.get('v');
    }
  } catch {
    if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input;
  }
  return null;
}

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || Number.isNaN(seconds) || seconds < 0) return 'LIVE';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function YouTubePlayer({ videoId, onBack }: YouTubePlayerProps) {
  const ytId = parseYouTubeId(videoId);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [seekPercent, setSeekPercent] = useState<number | null>(null);
  const [isDraggingSeek, setIsDraggingSeek] = useState(false);
  const [skipAnim, setSkipAnim] = useState<'fwd' | 'back' | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [qualityOpen, setQualityOpen] = useState(false);
  const [qualities, setQualities] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedQuality, setSelectedQuality] = useState('auto');

  const bumpControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), 3200);
  }, []);

  useEffect(() => {
    bumpControls();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [bumpControls]);

  useEffect(() => {
    if (!ytId || !containerRef.current) return;
    let disposed = false;

    const mountPlayer = () => {
      if (disposed || !containerRef.current || !window.YT?.Player) return;
      playerRef.current = new window.YT.Player(containerRef.current, {
        videoId: ytId,
        playerVars: {
          autoplay: 1,
          controls: 0,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          iv_load_policy: 3,
        },
        events: {
          onReady: (ev) => {
            setDuration(ev.target.getDuration() || 0);
            const levels = ev.target.getAvailableQualityLevels?.() || [];
            if (levels.length > 0) {
              setQualities(levels.map((id) => ({ id, label: id.toUpperCase() })));
            }
          },
          onStateChange: (ev) => {
            setIsPlaying(ev.data === 1);
            if (ev.data === 1 || ev.data === 3) {
              setDuration(ev.target.getDuration() || 0);
              const levels = ev.target.getAvailableQualityLevels?.() || [];
              if (levels.length > 0) {
                setQualities(levels.map((id) => ({ id, label: id.toUpperCase() })));
              }
            }
          },
        },
      });
    };

    if (window.YT?.Player) {
      mountPlayer();
    } else {
      const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (!existing) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(tag);
      }
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        mountPlayer();
      };
    }

    const timer = window.setInterval(() => {
      if (playerRef.current?.getCurrentTime) {
        setCurrentTime(playerRef.current.getCurrentTime() || 0);
      }
    }, 500);

    return () => {
      disposed = true;
      window.clearInterval(timer);
      playerRef.current?.destroy?.();
      playerRef.current = null;
    };
  }, [ytId]);

  useEffect(() => {
    if (seekPercent !== null && Number.isFinite(duration) && duration > 0) {
      if (Math.abs((currentTime / duration) * 100 - seekPercent) < 0.25) {
        setSeekPercent(null);
        setIsDraggingSeek(false);
      }
    }
  }, [currentTime, duration, seekPercent]);

  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setSettingsOpen(false);
        setSpeedOpen(false);
        setQualityOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const togglePlay = () => {
    const p = playerRef.current;
    if (!p) return;
    if (p.getPlayerState?.() === 1) {
      p.pauseVideo();
      setIsPlaying(false);
    } else {
      p.playVideo();
      setIsPlaying(true);
    }
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  return (
    <div
      onMouseMove={bumpControls}
      onClick={bumpControls}
      style={{ touchAction: 'manipulation' }}
      className="relative flex h-full w-full select-none bg-black overflow-hidden"
    >
      <div
        style={{
          visibility: controlsVisible ? 'visible' : 'hidden',
          opacity: controlsVisible ? 1 : 0,
          pointerEvents: controlsVisible ? 'auto' : 'none',
          transition: 'opacity 0.3s ease',
        }}
        className="interactive-layer-wrapper"
      >
        <div className="player-header">
          <div className="flex space-x-2 lg:space-x-4 p-2 lg:p-4 items-center">
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="p-1.5 rounded-full hover:bg-white/10 transition-all cursor-pointer"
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
                className="p-1.5 rounded-full hover:bg-white/10 transition-all cursor-pointer"
              >
                <MoreVertical className="w-7 h-7 sm:w-8 sm:h-8 text-white" />
              </button>
              {menuOpen && (
                <div
                  ref={popupRef}
                  className="z-[100] absolute top-[48px] right-0 bg-[#1B2124] flex flex-col rounded-md w-[180px] p-2 shadow-xl border border-white/10"
                >
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="flex items-center cursor-pointer w-full p-2.5 gap-2.5 rounded hover:bg-white/10 text-left"
                  >
                    <RefreshCw className="w-4 h-4 text-white" />
                    <span className="font-semibold text-sm text-white">Reload</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex-1 cursor-pointer" onClick={togglePlay} />

        <div className="player-footer px-3 pb-3 pt-6 space-y-2">
          <div className="flex justify-between items-center px-2">
            <div className="flex items-center gap-2">
              <span className="text-xs sm:text-sm font-mono tabular-nums text-white">{formatClock(currentTime)}</span>
              <span className="text-black bg-white rounded px-1.5 py-0.5 text-[11px] font-bold tabular-nums">
                {playbackRate.toFixed(2).replace(/\.00$/, '')}x
              </span>
            </div>
            <span className="text-xs sm:text-sm font-mono tabular-nums text-white">{formatClock(duration)}</span>
          </div>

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
                if (playerRef.current && duration > 0) {
                  playerRef.current.seekTo((val / 100) * duration, true);
                  setSeekPercent(val);
                  setIsDraggingSeek(true);
                }
              }}
            >
              <Slider.Track className="relative h-1 bg-gray-300/30 w-full rounded-full">
                <Slider.Range className="absolute h-1 bg-indigo-600 rounded-full" />
              </Slider.Track>
              <Slider.Thumb className="relative block w-3 h-3 bg-indigo-500 rounded-full shadow outline-none">
                {isDraggingSeek && seekPercent !== null && duration > 0 && (
                  <div className="absolute -top-10 left-1/2 -translate-x-1/2 px-2 py-1 text-xs font-mono text-white bg-black/85 rounded-md whitespace-nowrap">
                    {formatClock((seekPercent / 100) * duration)}
                  </div>
                )}
              </Slider.Thumb>
            </Slider.Root>
          </div>

          <div className="flex items-center justify-between px-1 sm:px-2 pt-1">
            <div className="flex items-center gap-2 sm:gap-4">
              <button type="button" onClick={togglePlay} className="p-1 cursor-pointer" aria-label="Play or pause">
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

              <button
                type="button"
                aria-label="Rewind 10 seconds"
                onClick={() => {
                  setSkipAnim('back');
                  playerRef.current?.seekTo(Math.max(0, currentTime - 10), true);
                }}
                onAnimationEnd={() => setSkipAnim(null)}
                className={`cursor-pointer ${skipAnim === 'back' ? 'animate-rotate-back' : ''}`}
              >
                <span className="text-xs font-bold border border-white/70 rounded-full w-8 h-8 flex items-center justify-center">
                  -10
                </span>
              </button>

              <button
                type="button"
                aria-label="Forward 10 seconds"
                onClick={() => {
                  setSkipAnim('fwd');
                  playerRef.current?.seekTo(Math.min(duration || Infinity, currentTime + 10), true);
                }}
                onAnimationEnd={() => setSkipAnim(null)}
                className={`cursor-pointer ${skipAnim === 'fwd' ? 'animate-rotate-fwd' : ''}`}
              >
                <span className="text-xs font-bold border border-white/70 rounded-full w-8 h-8 flex items-center justify-center">
                  +10
                </span>
              </button>

              <input
                type="range"
                min="0"
                max="100"
                value={volume * 100}
                onChange={(e) => {
                  const pct = Number(e.target.value);
                  setVolume(pct / 100);
                  playerRef.current?.setVolume?.(pct);
                }}
                aria-label="Volume"
                className="custom-slider w-16 h-1 bg-white/60 rounded-lg appearance-none cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-3">
              <div className="relative">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSettingsOpen((v) => !v);
                    setSpeedOpen(false);
                    setQualityOpen(false);
                  }}
                  aria-label="Settings"
                  className="p-1 cursor-pointer text-xs font-semibold bg-white/15 px-2.5 py-1.5 rounded-lg"
                >
                  Settings
                </button>
                {(settingsOpen || speedOpen || qualityOpen) && (
                  <div
                    ref={popupRef}
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-0 bottom-10 w-60 rounded-lg bg-[#17171C] text-[#d9d9da] border border-white/10 p-3 shadow-xl"
                  >
                    {settingsOpen && !speedOpen && !qualityOpen && (
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSpeedOpen(true);
                            setSettingsOpen(false);
                          }}
                          className="w-full flex justify-between py-2 px-2 rounded hover:bg-[#23232A] text-sm cursor-pointer"
                        >
                          <span>Speed</span>
                          <span>{playbackRate}x ›</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setQualityOpen(true);
                            setSettingsOpen(false);
                          }}
                          className="w-full flex justify-between py-2 px-2 rounded hover:bg-[#23232A] text-sm cursor-pointer"
                        >
                          <span>Quality</span>
                          <span>{selectedQuality} ›</span>
                        </button>
                      </div>
                    )}
                    {speedOpen && (
                      <div className="space-y-1 max-h-48 overflow-y-auto">
                        {[0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3].map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => {
                              playerRef.current?.setPlaybackRate?.(r);
                              setPlaybackRate(r);
                              setSpeedOpen(false);
                            }}
                            className={`w-full text-left py-1.5 px-2.5 rounded text-sm cursor-pointer hover:bg-[#23232A] ${
                              playbackRate === r ? 'bg-fill text-white' : ''
                            }`}
                          >
                            {r}x
                          </button>
                        ))}
                      </div>
                    )}
                    {qualityOpen && (
                      <div className="space-y-1 max-h-48 overflow-y-auto">
                        {[{ id: 'auto', label: 'Auto' }, ...qualities].map((q) => (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => {
                              playerRef.current?.setPlaybackQuality?.(q.id === 'auto' ? 'default' : q.id);
                              setSelectedQuality(q.id);
                              setQualityOpen(false);
                            }}
                            className={`w-full text-left py-1.5 px-2.5 rounded text-sm cursor-pointer hover:bg-[#23232A] ${
                              selectedQuality === q.id ? 'bg-fill text-white' : ''
                            }`}
                          >
                            {q.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label="Toggle fullscreen"
                className="p-1 cursor-pointer"
              >
                <span className="text-xs font-semibold bg-white/15 px-2.5 py-1.5 rounded-lg">
                  {isFullscreen ? 'Exit' : 'Full'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="w-full h-full flex items-center justify-center bg-black">
        {ytId ? (
          <div ref={containerRef} className="w-full h-full" />
        ) : (
          <p className="text-sm text-rose-400">Invalid YouTube video URL.</p>
        )}
      </div>
    </div>
  );
}
