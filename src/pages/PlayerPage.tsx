import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Loader2,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import {
  BRAND_ICON,
  captureAnonIdFromResponse,
  createPlayerShieldSession,
  getBatchDetails,
  resolveFileUrl,
} from '../lib/api';
import type { FileOrImageRef, TestQuestion } from '../types/study';
import { DashVideoPlayer, type RefreshStreamResult } from '../components/DashVideoPlayer';
import { YouTubePlayer } from '../components/YouTubePlayer';

interface PlayerPageProps {
  mode: 'video' | 'test';
  title: string;
  searchParams: URLSearchParams;
  onBack: () => void;
  onShowToast?: (msg: string) => void;
}

const STREAM_PROXY_PREFIXES = [
  '/proxy.studypanda.study/',
  '/pw.studypanda.study/',
  '/physicswalla.studypanda.live/',
  '/proxy.studybeepro.site/',
  '/pw.studybeepro.site/',
  '/physicswallah.studybeepro.site/',
  '/proxy.studybeepro.in/',
  '/pw.studybeepro.in/',
  '/physicswallah.studybeepro.in/',
  '/pwakki.akkistudyx.in/',
  '/pw.akkistudyx.in/',
  '/akkistudyx.in/',
  '/pw.pwakki.in/',
  '/pwakki.in/',
  '/physicswallah.litestudys.site/',
  '/pw.litestudys.site/',
  '/litestudys.site/',
];

function cleanStreamUrl(rawUrl: string): string {
  let out = rawUrl;
  for (const prefix of STREAM_PROXY_PREFIXES) {
    if (out.includes(prefix)) out = out.replace(prefix, '/');
  }
  return out;
}

function getTestText(obj?: { en?: string; hi?: string }): string {
  return (obj?.en || obj?.hi || '').trim();
}

function getTestImg(obj?: { en?: FileOrImageRef | string; hi?: FileOrImageRef | string }): string {
  return resolveFileUrl(obj?.en || obj?.hi);
}

function isCorrectOption(q: TestQuestion, optId: string, index: number): boolean {
  if (q.correctOptionId && q.correctOptionId === optId) return true;
  if (Array.isArray(q.correctOptionIds) && q.correctOptionIds.includes(optId)) return true;
  if (typeof q.correctAnswer === 'number' && q.correctAnswer === index) return true;
  if (typeof q.correctAnswer === 'string' && q.correctAnswer === optId) return true;
  return false;
}

function PracticeTestView({
  embedPath,
  title,
}: {
  embedPath: string;
  title: string;
}) {
  const [questions, setQuestions] = useState<TestQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const parsed = useMemo(() => {
    try {
      const u = new URL(embedPath, window.location.origin);
      const segments = u.pathname.split('/').filter(Boolean);
      const bIdx = segments.indexOf('batches');
      const sIdx = segments.indexOf('subjects');
      const tIdx = segments.indexOf('tests');
      return {
        batchId: bIdx !== -1 ? segments[bIdx + 1] || '' : '',
        subjectId: sIdx !== -1 ? segments[sIdx + 1] || '' : '',
        testId: tIdx !== -1 ? segments[tIdx + 1] || '' : '',
        scheduleId: u.searchParams.get('scheduleId') || '',
        source: u.searchParams.get('source') || 'test',
        type: u.searchParams.get('type') || 'Start',
      };
    } catch {
      return { batchId: '', subjectId: '', testId: '', scheduleId: '', source: 'test', type: 'Start' };
    }
  }, [embedPath]);

  const loadQuestions = useCallback(async () => {
    if (!parsed.testId) {
      setError('Invalid test parameters.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setSubmitted(false);
    setAnswers({});
    setIndex(0);

    const dppUrl = `/api/nx/dpp?test_id=${encodeURIComponent(parsed.testId)}`;
    const testUrl = `/api/nx/test?batchId=${encodeURIComponent(parsed.batchId)}&testId=${encodeURIComponent(parsed.testId)}`;
    const startUrl = `/api/StartTest?batchId=${encodeURIComponent(parsed.batchId)}&subjectId=${encodeURIComponent(
      parsed.subjectId || 'all'
    )}&testId=${encodeURIComponent(parsed.testId)}&scheduleId=${encodeURIComponent(parsed.scheduleId)}&type=${encodeURIComponent(
      parsed.type
    )}`;

    const candidates = parsed.source === 'dpp' ? [dppUrl, startUrl, testUrl] : [testUrl, startUrl, dppUrl];

    for (const url of candidates) {
      try {
        const res = await fetch(url, { credentials: 'include' });
        if (!res.ok) continue;
        const json = await res.json();
        const list =
          json?.data?.questions ||
          json?.questions ||
          json?.data?.sections?.[0]?.questions ||
          (Array.isArray(json?.data) ? json.data : []);
        if (Array.isArray(list) && list.length > 0) {
          setQuestions(list);
          setLoading(false);
          return;
        }
      } catch {
        // try next
      }
    }

    setError('Questions for this test are currently unavailable on the upstream server.');
    setLoading(false);
  }, [parsed]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const result = useMemo(() => {
    let correct = 0;
    let incorrect = 0;
    let score = 0;
    let totalMarks = 0;
    let attempted = 0;
    for (const q of questions) {
      const pos = q.positiveMarks ?? 4;
      const neg = q.negativeMarks ?? 1;
      totalMarks += pos;
      const chosen = answers[q._id];
      if (!chosen) continue;
      attempted++;
      const optIdx = (q.options || []).findIndex((o) => o._id === chosen);
      if (optIdx !== -1 && isCorrectOption(q, chosen, optIdx)) {
        correct++;
        score += pos;
      } else {
        incorrect++;
        score -= neg;
      }
    }
    return { correct, incorrect, score, totalMarks, attempted };
  }, [questions, answers]);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
        <p className="text-sm font-medium">Loading test questions...</p>
      </div>
    );
  }

  if (error || questions.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-center space-y-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 space-y-4">
          <p className="text-rose-600 dark:text-rose-400 font-semibold">{error || 'No questions available.'}</p>
          <button
            type="button"
            onClick={() => void loadQuestions()}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  const current = questions[index];
  const qText = getTestText(current.texts);
  const qImg = getTestImg(current.imageIds);
  const chosenId = answers[current._id];
  const solText = current.solutions?.[0]?.text || getTestText(current.solutions?.[0]?.texts);
  const solImg = getTestImg(current.solutions?.[0]?.imageIds);

  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-[#f8fafc] dark:bg-slate-950">
      <div className="sticky top-14 z-20 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">{title}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Question {index + 1} of {questions.length} · Attempted {Object.keys(answers).length}
          </p>
        </div>
        {!submitted && (
          <button
            type="button"
            onClick={() => setSubmitted(true)}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Submit Test</span>
          </button>
        )}
      </div>

      <div className="max-w-4xl mx-auto px-3 sm:px-6 py-5 space-y-5">
        {submitted && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200 dark:border-emerald-900 p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Test Result
              </p>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {result.score} / {result.totalMarks} Marks
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                Correct: {result.correct} · Wrong: {result.incorrect} · Unattempted: {questions.length - result.attempted}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadQuestions()}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Re-attempt</span>
            </button>
          </div>
        )}

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-xs space-y-4">
          {qText && (
            <div className="text-sm sm:text-base text-slate-900 dark:text-white font-medium whitespace-pre-line">
              {qText}
            </div>
          )}
          {qImg && (
            <img
              src={qImg}
              alt={`Question ${index + 1}`}
              referrerPolicy="no-referrer"
              className="max-w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
            />
          )}

          <div className="space-y-2.5 pt-2">
            {(current.options || []).map((opt, idx) => {
              const optText = getTestText(opt.texts);
              const optImg = getTestImg(opt.imageIds);
              const selected = chosenId === opt._id;
              const correct = submitted && isCorrectOption(current, opt._id, idx);
              const wrong = submitted && selected && !correct;

              return (
                <button
                  key={`${opt._id}-${idx}`}
                  type="button"
                  disabled={submitted}
                  onClick={() => setAnswers((prev) => ({ ...prev, [current._id]: opt._id }))}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-start gap-3 cursor-pointer ${
                    correct
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40'
                      : wrong
                      ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40'
                      : selected
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                      correct
                        ? 'bg-emerald-600 text-white'
                        : wrong
                        ? 'bg-rose-600 text-white'
                        : selected
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <div className="min-w-0 flex-1 space-y-2">
                    {optText && (
                      <p className="text-sm text-slate-900 dark:text-slate-100 whitespace-pre-line">{optText}</p>
                    )}
                    {optImg && (
                      <img src={optImg} alt={`Option ${idx + 1}`} referrerPolicy="no-referrer" className="max-w-full rounded-lg bg-white" />
                    )}
                  </div>
                  {correct && <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />}
                  {wrong && <XCircle className="w-5 h-5 text-rose-600 shrink-0" />}
                </button>
              );
            })}
          </div>

          {submitted && (solText || solImg) && (
            <div className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Solution</p>
              {solText && <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line">{solText}</p>}
              {solImg && <img src={solImg} alt="Solution" referrerPolicy="no-referrer" className="max-w-full rounded-lg bg-white" />}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>
          <button
            type="button"
            disabled={index >= questions.length - 1}
            onClick={() => setIndex((i) => Math.min(questions.length - 1, i + 1))}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function PlayerPage({ mode, title, searchParams, onBack, onShowToast }: PlayerPageProps) {
  const [reloadNonce, setReloadNonce] = useState(0);

  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState('Initializing connection...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [anonTokenInput, setAnonTokenInput] = useState(() => localStorage.getItem('gb_anon_id') || '');

  const [urlType, setUrlType] = useState<'youtube' | 'penpencilvdo' | null>(null);
  const [streamSrc, setStreamSrc] = useState<string | null>(null);
  const [directStreamUrl, setDirectStreamUrl] = useState('');
  const [signedUrlQuery, setSignedUrlQuery] = useState('');
  const [clearKeys, setClearKeys] = useState<Record<string, string> | undefined>(undefined);
  const [attachment, setAttachment] = useState<FileOrImageRef | null>(null);
  const [sigExpireAt, setSigExpireAt] = useState<number | undefined>(undefined);
  const [sigRefreshAt, setSigRefreshAt] = useState<number | undefined>(undefined);

  const rawVideoUrlRef = useRef('');
  const resolvedSubjectRef = useRef('');

  const batchId = searchParams.get('batchId') || searchParams.get('batch_id') || '';
  const subjectSlugParam = searchParams.get('SubjectSlug') || '';
  const subjectId = searchParams.get('SubjectId') || searchParams.get('secondaryParentId') || '';
  const childId = searchParams.get('ContentId') || searchParams.get('ChildId') || searchParams.get('childId') || '';
  const topicId = searchParams.get('topicId') || '';
  const isKhazana = searchParams.get('mode') === 'khazana';

  const initStream = useCallback(async () => {
    if (mode === 'test') return;
    if (!batchId || (!subjectId && !subjectSlugParam && !isKhazana) || !childId) {
      setErrorMsg('Missing lecture details in link.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setNeedsVerification(false);
    setStatusMsg('Fetching lecture information...');

    try {
      let resolvedUrlType = searchParams.get('Type') || searchParams.get('urlType') || 'penpencilvdo';
      let rawUrl = searchParams.get('videoUrl') || '';
      let videoId = searchParams.get('videoId') || searchParams.get('video_key') || '';
      let isDrmProtected = false;

      const subjectCandidates = [subjectSlugParam, subjectId].filter(
        (v, i, a): v is string => !!v && a.indexOf(v) === i
      );

      if (!isKhazana && batchId && subjectCandidates.length < 2) {
        try {
          const batch = await getBatchDetails(batchId);
          const foundSub = (batch.subjects || []).find(
            (s) =>
              s._id === subjectId ||
              s.subjectId === subjectId ||
              s.slug === subjectId ||
              s.slug === subjectSlugParam
          );
          if (foundSub?.slug && !subjectCandidates.includes(foundSub.slug)) {
            subjectCandidates.unshift(foundSub.slug);
          }
          if (foundSub?._id && !subjectCandidates.includes(foundSub._id)) {
            subjectCandidates.push(foundSub._id);
          }
        } catch {
          // ignore batch lookup error
        }
      }

      if (!isKhazana && subjectCandidates.length > 0) {
        for (const sParam of subjectCandidates) {
          try {
            const schRes = await fetch(
              `/api/Schedule?BatchId=${encodeURIComponent(batchId)}&SubjectId=${encodeURIComponent(sParam)}&ContentId=${encodeURIComponent(childId)}`,
              { credentials: 'include', signal: AbortSignal.timeout(15000) }
            );
            captureAnonIdFromResponse(schRes);
            if (schRes.ok) {
              const schJson = await schRes.json();
              if (schJson?.success && schJson?.data) {
                resolvedSubjectRef.current = sParam;
                resolvedUrlType = schJson.data.urlType || resolvedUrlType;
                rawUrl = schJson.data.url || schJson.data.videoDetails?.videoUrl || rawUrl;
                isDrmProtected = Boolean(schJson.data.videoDetails?.drmProtected || schJson.data.isDrmEnabled);
                const hw = schJson.data.homeworkIds?.[0] || schJson.data.dpp?.homeworkIds?.[0];
                if (hw?.attachmentIds?.[0]?.baseUrl && hw?.attachmentIds?.[0]?.key) {
                  setAttachment(hw.attachmentIds[0]);
                }
                videoId = schJson.data.videoDetails?._id || schJson.data.videoDetails?.id || videoId;
                break;
              }
            }
          } catch {
            // Try next subject candidate
          }
        }
      }

      rawVideoUrlRef.current = rawUrl;

      if (resolvedUrlType === 'youtube' && rawUrl) {
        setStatusMsg('Connecting to YouTube stream...');
        setUrlType('youtube');
        setStreamSrc(rawUrl);
        setDirectStreamUrl('');
        setLoading(false);
        return;
      }

      setStatusMsg('Authorizing streaming keys...');
      const urlCandidates = subjectCandidates.length > 0 ? subjectCandidates : [''];
      let decrypted: Record<string, unknown> | null = null;
      let lastErrorMsg = '';
      let lastNeedsVerification = false;

      for (const sParam of urlCandidates) {
        const shield = await createPlayerShieldSession(batchId, childId);
        const customAnon = localStorage.getItem('gb_anon_id');
        const reqHeaders: Record<string, string> = { ...shield.headers };
        if (customAnon) reqHeaders['x-gb-anon-id'] = customAnon;

        const vParam = rawUrl ? `&videoUrl=${encodeURIComponent(rawUrl)}` : '';
        const vUrl = `/api/get-video-url?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(
          sParam
        )}&childId=${encodeURIComponent(childId)}&videoId=${encodeURIComponent(videoId || childId)}&topicId=${encodeURIComponent(topicId)}${vParam}`;

        const res = await fetch(vUrl, {
          headers: reqHeaders,
          credentials: 'include',
          signal: AbortSignal.timeout(45000),
        });
        captureAnonIdFromResponse(res);

        if (res.status === 403) {
          const errJson = await res.json().catch(() => null);
          if (errJson?.needsVerification) {
            lastNeedsVerification = true;
            lastErrorMsg = errJson.message || 'Unable to authorize stream session for this batch.';
            continue;
          }
        }

        if (res.status === 429) {
          const errJson = await res.json().catch(() => null);
          lastErrorMsg = errJson?.message || 'Too many requests. Try after some time.';
          continue;
        }

        const rawJson = await res.json().catch(() => null);
        if (!rawJson) continue;
        const dec = await shield.decrypt(rawJson);
        const dObj = (dec.data || {}) as Record<string, unknown>;
        const urlCandidate = String(dObj.streamUrl || dObj.url || dec.url || '');
        if (dec.success && urlCandidate) {
          decrypted = dec;
          resolvedSubjectRef.current = sParam;
          break;
        }
        lastErrorMsg = String(dec.message || lastErrorMsg || 'All video stream servers are currently busy or unavailable.');
      }

      if (!decrypted) {
        if (lastNeedsVerification) {
          setNeedsVerification(true);
          setErrorMsg(lastErrorMsg);
          setLoading(false);
          return;
        }
        throw new Error(lastErrorMsg || 'All video stream servers are currently busy or unavailable.');
      }

      const dataObj = (decrypted.data || {}) as Record<string, unknown>;
      const candidateUrl = String(dataObj.streamUrl || dataObj.url || decrypted.url || '');
      const cleanedUrl = cleanStreamUrl(candidateUrl);
      const signedUrlRaw = String(dataObj.signedUrl || '');
      const signedQ =
        String(dataObj.signedUrlQuery || '') ||
        (signedUrlRaw.includes('?') ? signedUrlRaw.slice(signedUrlRaw.indexOf('?')) : '');
      const workingToken = String(dataObj.workingToken || decrypted.workingToken || '');
      const drmToken = String(dataObj.drmToken || decrypted.drmToken || '').trim();
      const directUrl = String(dataObj.directUrl || '');
      const expAt = typeof dataObj.signatureExpireAt === 'number' ? dataObj.signatureExpireAt : (decrypted.signatureExpireAt as number | undefined);
      const refAt = typeof dataObj.signatureRefreshAt === 'number' ? dataObj.signatureRefreshAt : (decrypted.signatureRefreshAt as number | undefined);

      setSigExpireAt(expAt);
      setSigRefreshAt(refAt);

      if (dataObj.clearKeys && typeof dataObj.clearKeys === 'object') {
        setStatusMsg('Validating stream playback keys...');
        setStreamSrc(cleanedUrl);
        setDirectStreamUrl(directUrl);
        setSignedUrlQuery(signedQ);
        setClearKeys(dataObj.clearKeys as Record<string, string>);
        setUrlType('penpencilvdo');
        setLoading(false);
        return;
      }

      if (cleanedUrl.includes('.m3u8') || !cleanedUrl.includes('.mpd')) {
        const isPimaxer = Boolean(decrypted.isPimaxer || dataObj.isPimaxer || cleanedUrl.includes('pimaxer.in'));
        if (isPimaxer) {
          setStatusMsg('Securing video decryption key...');
          const vid = String(dataObj.vid || videoId || '');
          const pimaxerDomain = String(decrypted.pimaxerProxyDomain || dataObj.pimaxerProxyDomain || '');
          const keyUrl = pimaxerDomain
            ? `https://${pimaxerDomain}/${vid}/hls-key?videoKey=${vid}&key=enc.key`
            : `/api/pw-proxy/streama.pimaxer.in/${vid}/hls-key?videoKey=${vid}&key=enc.key`;

          let keyReady = false;
          for (let attempt = 0; attempt < 8; attempt++) {
            try {
              const kr = await fetch(keyUrl);
              if (kr.status === 200) {
                keyReady = true;
                break;
              }
            } catch {
              // retry
            }
            await new Promise((r) => setTimeout(r, 1200));
          }
          if (!keyReady) {
            throw new Error('Secure HLS key authentication failed. Please reload to retry.');
          }
        }
        setStatusMsg('Preparing stream playback...');
        setStreamSrc(cleanedUrl);
        setDirectStreamUrl(directUrl);
        setSignedUrlQuery(signedQ);
        setClearKeys(undefined);
        setUrlType('penpencilvdo');
        setLoading(false);
        return;
      }

      setStatusMsg('Parsing player media descriptors...');
      const normalizedQuery = signedQ.startsWith('http')
        ? signedQ.includes('?')
          ? signedQ.slice(signedQ.indexOf('?'))
          : ''
        : signedQ;
      const fullMpdUrl = cleanedUrl.includes('Signature=')
        ? cleanedUrl
        : cleanedUrl.includes('?')
        ? `${cleanedUrl}&${normalizedQuery.replace(/^\?/, '')}`
        : `${cleanedUrl}${normalizedQuery}`;

      let kid: string | null = null;
      try {
        const mpdRes = await fetch(`/api/stream-proxy?url=${encodeURIComponent(fullMpdUrl)}`);
        if (mpdRes.ok) {
          const mpdText = await mpdRes.text();
          const doc = new DOMParser().parseFromString(mpdText, 'application/xml');
          const cp = doc.querySelector('ContentProtection[schemeIdUri="urn:mpeg:dash:mp4protection:2011"]');
          kid = cp?.getAttribute('cenc:default_KID') || null;
        }
      } catch {
        // continue without KID if non-DRM
      }

      if (!kid) {
        setStreamSrc(cleanedUrl);
        setDirectStreamUrl(directUrl);
        setSignedUrlQuery(signedQ);
        setClearKeys(undefined);
        setUrlType('penpencilvdo');
        setLoading(false);
        return;
      }

      kid = kid.replace(/-/g, '').toLowerCase();
      setStatusMsg('Configuring secure decryption key...');

      let resolvedKeys: Record<string, string> | undefined;
      const mpdForKey = directUrl
        ? directUrl.includes('?')
          ? directUrl
          : `${directUrl}${signedQ}`
        : fullMpdUrl;

      if (drmToken) {
        try {
          const customAnon = localStorage.getItem('gb_anon_id');
          const drmRes = await fetch('/api/drm-keys', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(customAnon ? { 'x-gb-anon-id': customAnon } : {}),
            },
            credentials: 'include',
            body: JSON.stringify({
              batchId,
              childId,
              videoId: String(dataObj.videoId || videoId || childId),
              kid,
              mpd: mpdForKey,
              token: workingToken,
              workingToken,
              batchToken: workingToken,
              drmToken,
            }),
          });
          const drmJson = await drmRes.json();
          if (drmJson?.success && drmJson?.clearKeys) {
            resolvedKeys = drmJson.clearKeys;
          }
        } catch {
          // fallback to get-otp
        }
      }

      if (!resolvedKeys && kid) {
        try {
          const customAnon = localStorage.getItem('gb_anon_id');
          const otpRes = await fetch(`/api/get-otp?kid=${encodeURIComponent(kid)}&batchId=${encodeURIComponent(batchId)}`, {
            headers: customAnon ? { 'x-gb-anon-id': customAnon } : undefined,
            credentials: 'include',
          });
          const otpJson = await otpRes.json();
          if (otpJson?.clearKeys) resolvedKeys = otpJson.clearKeys;
        } catch {
          // ignore
        }
      }

      if (!resolvedKeys) {
        if (isDrmProtected || cleanedUrl.includes('/drm/')) {
          throw new Error(
            'This Live-to-VOD lecture uses Pallycon DRM encryption and its upstream decryption key service is temporarily unavailable. Other recorded lectures in this batch play normally.'
          );
        }
        throw new Error('Failed to authenticate stream encryption key.');
      }

      setStreamSrc(cleanedUrl);
      setDirectStreamUrl(directUrl);
      setSignedUrlQuery(signedQ);
      setClearKeys(resolvedKeys);
      setUrlType('penpencilvdo');
      setLoading(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start lecture stream.');
      setLoading(false);
    }
  }, [mode, batchId, subjectId, subjectSlugParam, childId, topicId, isKhazana, searchParams]);

  useEffect(() => {
    void initStream();
  }, [initStream, reloadNonce]);

  const handleRefreshUrl = useCallback(async (): Promise<RefreshStreamResult | null> => {
    try {
      const shield = await createPlayerShieldSession(batchId, childId);
      const customAnon = localStorage.getItem('gb_anon_id');
      const headers: Record<string, string> = { ...shield.headers };
      if (customAnon) headers['x-gb-anon-id'] = customAnon;
      const vParam = rawVideoUrlRef.current ? `&videoUrl=${encodeURIComponent(rawVideoUrlRef.current)}` : '';
      const sParam = resolvedSubjectRef.current || subjectSlugParam || subjectId;
      const res = await fetch(
        `/api/get-video-url?batchId=${encodeURIComponent(batchId)}&subjectId=${encodeURIComponent(
          sParam
        )}&childId=${encodeURIComponent(childId)}&videoId=${encodeURIComponent(childId)}&topicId=${encodeURIComponent(
          topicId
        )}&refresh=1${vParam}`,
        { headers, credentials: 'include' }
      );
      captureAnonIdFromResponse(res);
      if (!res.ok) return null;
      const raw = await res.json();
      const dec = await shield.decrypt(raw);
      const dataObj = (dec.data || {}) as Record<string, unknown>;
      const rawSrc = String(dataObj.streamUrl || dataObj.url || dec.url || '');
      if (!dec.success || !rawSrc) return null;
      const cleaned = cleanStreamUrl(rawSrc);
      const q =
        String(dataObj.signedUrlQuery || '') ||
        (cleaned.includes('?') ? cleaned.slice(cleaned.indexOf('?')) : '');
      return {
        src: cleaned,
        directUrl: String(dataObj.directUrl || ''),
        signedUrlQuery: q,
        clearKeys: (dataObj.clearKeys as Record<string, string>) || clearKeys,
        signatureExpireAt: typeof dataObj.signatureExpireAt === 'number' ? dataObj.signatureExpireAt : undefined,
        signatureRefreshAt: typeof dataObj.signatureRefreshAt === 'number' ? dataObj.signatureRefreshAt : undefined,
      };
    } catch {
      return null;
    }
  }, [batchId, subjectId, subjectSlugParam, childId, topicId, clearKeys]);

  const handleSaveAnonToken = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = anonTokenInput.trim();
    if (!token) return;
    localStorage.setItem('gb_anon_id', token);
    await fetch('/api/session/anon-id', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ anonId: token }),
    }).catch(() => {});
    onShowToast?.('Session synced. Reloading player...');
    setReloadNonce((n) => n + 1);
  };

  if (mode === 'test') {
    const testPath = searchParams.get('path') || '/';
    return <PracticeTestView embedPath={testPath} title={title} />;
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] bg-black">
      {/* Slim Native Player Title Bar */}
      <div className="px-3 sm:px-5 py-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-indigo-600 dark:text-indigo-400">
            BATCHES4CHEAP Player
          </p>
          <h1 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
            {title || 'Video Lecture'}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setReloadNonce((n) => n + 1)}
          aria-label="Reload player"
          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reload</span>
        </button>
      </div>

      {/* Video Stage */}
      <div className="flex-1 w-full bg-black relative overflow-hidden">
        {loading ? (
          <div className="absolute inset-0 z-10 bg-slate-950 flex flex-col items-center justify-center gap-3.5 px-6 text-center">
            <img
              src={BRAND_ICON}
              alt="BATCHES4CHEAP"
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-2xl object-cover shadow-lg ring-1 ring-slate-800"
            />
            <div className="flex items-center gap-2 text-indigo-400 text-sm font-semibold">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{statusMsg}</span>
            </div>
            <p className="text-xs text-slate-400 max-w-xs line-clamp-2">{title || 'Connecting stream'}</p>
          </div>
        ) : errorMsg ? (
          <div className="absolute inset-0 z-10 bg-slate-950 flex items-center justify-center p-5">
            <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center mx-auto">
                <KeyRound className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-lg font-bold text-white">
                  {needsVerification ? 'Session Authorization Required' : 'Stream Unavailable'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{errorMsg}</p>
              </div>

              {needsVerification ? (
                <div className="space-y-3 text-left pt-1">
                  <button
                    type="button"
                    onClick={() => setReloadNonce((n) => n + 1)}
                    className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    Retry Session Authorization
                  </button>

                  <form onSubmit={handleSaveAnonToken} className="space-y-2 pt-2 border-t border-slate-800">
                    <label className="block text-xs font-medium text-slate-400">
                      Or enter an <span className="font-mono text-slate-200">anon_id</span> session token
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={anonTokenInput}
                        onChange={(e) => setAnonTokenInput(e.target.value)}
                        placeholder="e.g. 5ddb2314-c66d-4e54-..."
                        className="flex-1 min-w-0 h-10 px-3 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-indigo-500"
                      />
                      <button
                        type="submit"
                        className="h-10 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shrink-0"
                      >
                        Sync & Play
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setReloadNonce((n) => n + 1)}
                    className="min-h-[42px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
                  >
                    Retry Stream
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : urlType === 'youtube' && streamSrc ? (
          <YouTubePlayer videoId={streamSrc} onBack={onBack} />
        ) : urlType === 'penpencilvdo' && streamSrc ? (
          <DashVideoPlayer
            src={streamSrc}
            directUrl={directStreamUrl}
            type="dash"
            attachment={attachment}
            signedUrlQuery={signedUrlQuery}
            drmConfig={clearKeys ? { clearKeys } : undefined}
            signatureExpireAt={sigExpireAt}
            signatureRefreshAt={sigRefreshAt}
            onRefreshUrl={handleRefreshUrl}
            onBack={onBack}
          />
        ) : null}
      </div>
    </div>
  );
}
