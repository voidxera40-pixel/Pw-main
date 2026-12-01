import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearStudyHistory,
  enrollBatch,
  getAboutMe,
  getStudyHistory,
  pushStudyHistory,
  unenrollBatch,
} from './lib/api';
import type {
  EnrolledBatch,
  HistoryEntry,
  KhazanaWatchPayload,
  SubjectItem,
  WatchLecturePayload,
} from './types/study';
import { Layout } from './components/Layout';
import { PdfModal } from './components/PdfModal';
import { BatchesPage } from './pages/BatchesPage';
import { BatchDetailPage } from './pages/BatchDetailPage';
import { SubjectChaptersPage } from './pages/SubjectChaptersPage';
import { TopicContentPage } from './pages/TopicContentPage';
import { StudyPage } from './pages/StudyPage';
import { MyBatchesPage } from './pages/MyBatchesPage';
import { HistoryPage } from './pages/HistoryPage';
import { ContactPage } from './pages/ContactPage';
import { PlayerPage } from './pages/PlayerPage';

export default function App() {
  const [loc, setLoc] = useState(() => ({
    pathname: typeof window !== 'undefined' ? window.location.pathname : '/',
    search: typeof window !== 'undefined' ? window.location.search : '',
  }));

  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('USER_THEME') === 'dark';
    } catch {
      return false;
    }
  });

  const [enrolledBatches, setEnrolledBatches] = useState<EnrolledBatch[]>([]);
  const [loadingEnrolled, setLoadingEnrolled] = useState(true);
  const [history, setHistory] = useState<HistoryEntry[]>(() => getStudyHistory());
  const [pdfModal, setPdfModal] = useState<{ title: string; url: string } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2600);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('USER_THEME', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    const onPopState = () => {
      setLoc({
        pathname: window.location.pathname,
        search: window.location.search,
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshEnrolled = useCallback(async () => {
    setLoadingEnrolled(true);
    try {
      const data = await getAboutMe();
      setEnrolledBatches(data.enrolledBatches);
    } catch {
      // keep existing state if session endpoint fails transiently
    } finally {
      setLoadingEnrolled(false);
    }
  }, []);

  useEffect(() => {
    void refreshEnrolled();
  }, [refreshEnrolled]);

  const navigate = useCallback((to: string) => {
    const targetUrl = new URL(to, window.location.origin);
    window.history.pushState({}, '', `${targetUrl.pathname}${targetUrl.search}`);
    setLoc({ pathname: targetUrl.pathname, search: targetUrl.search });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleBack = useCallback(() => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      navigate('/');
    }
  }, [navigate]);

  const handleEnroll = useCallback(
    async (batchId: string, name: string) => {
      const exists = enrolledBatches.some((b) => b.batchId === batchId);
      try {
        if (exists) {
          await unenrollBatch(batchId, name);
          setEnrolledBatches((prev) => prev.filter((b) => b.batchId !== batchId));
          showToast(`Removed ${name} from My Batches`);
        } else {
          await enrollBatch(batchId, name);
          setEnrolledBatches((prev) => [...prev, { batchId, name, isPurchased: true }]);
          showToast(`Enrolled in ${name}`);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to update enrollment');
      }
    },
    [enrolledBatches, showToast]
  );

  const handleUnenroll = useCallback(
    async (batchId: string, name: string) => {
      try {
        await unenrollBatch(batchId, name);
        setEnrolledBatches((prev) => prev.filter((b) => b.batchId !== batchId));
        showToast(`Unenrolled from ${name}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to unenroll');
      }
    },
    [showToast]
  );

  const handleOpenBatch = useCallback(
    (batch: { _id: string; name: string; image?: string }) => {
      pushStudyHistory({
        id: `batch:${batch._id}`,
        type: 'batch',
        title: batch.name,
        batchId: batch._id,
        thumbnail: batch.image,
      });
      setHistory(getStudyHistory());
      navigate(`/batch/${encodeURIComponent(batch._id)}`);
    },
    [navigate]
  );

  const handleWatchLecture = useCallback(
    (payload: WatchLecturePayload) => {
      pushStudyHistory({
        id: `lecture:${payload.childId}`,
        type: 'lecture',
        title: payload.title,
        batchId: payload.batchId,
        subjectId: payload.subjectId,
        urlType: payload.urlType,
        thumbnail: payload.thumbnail,
      });
      setHistory(getStudyHistory());

      const p = new URLSearchParams({
        batchId: payload.batchId,
        SubjectId: payload.subjectId,
        ContentId: payload.childId,
        ChildId: payload.childId,
        title: payload.title,
      });
      if (payload.subjectSlug) p.set('SubjectSlug', payload.subjectSlug);
      if (payload.topicId) p.set('topicId', payload.topicId);
      if (payload.urlType) p.set('Type', payload.urlType);
      if (payload.videoUrl) p.set('videoUrl', payload.videoUrl);
      if (payload.videoId) p.set('videoId', payload.videoId);
      navigate(`/player?${p.toString()}`);
    },
    [navigate]
  );

  const handleWatchKhazana = useCallback(
    (payload: KhazanaWatchPayload) => {
      const p = new URLSearchParams(payload.playQuery);
      p.set('mode', 'khazana');
      p.set('title', payload.title);
      if (payload.batchId && !p.get('batchId')) p.set('batchId', payload.batchId);

      const childId = p.get('childId') || payload.title;
      pushStudyHistory({
        id: `khazana:${childId}`,
        type: 'lecture',
        title: payload.title,
        subtitle: 'Khazana Lecture',
        batchId: payload.batchId,
        subjectId: p.get('secondaryParentId') || '',
        urlType: p.get('urlType') || 'penpencilvdo',
        thumbnail: payload.thumbnail,
      });
      setHistory(getStudyHistory());

      navigate(`/player?${p.toString()}`);
    },
    [navigate]
  );

  const handleOpenTest = useCallback(
    (path: string, title: string) => {
      const p = new URLSearchParams({ path, title });
      navigate(`/test?${p.toString()}`);
    },
    [navigate]
  );

  const handleResumeHistory = useCallback(
    (entry: HistoryEntry) => {
      if (entry.type === 'lecture' && entry.subjectId) {
        const contentId = entry.id.replace(/^(lecture|khazana):/, '');
        handleWatchLecture({
          batchId: entry.batchId,
          subjectId: entry.subjectId,
          childId: contentId,
          urlType: entry.urlType,
          title: entry.title,
          thumbnail: entry.thumbnail,
        });
      } else {
        handleOpenBatch({
          _id: entry.batchId,
          name: entry.title,
          image: entry.thumbnail,
        });
      }
    },
    [handleOpenBatch, handleWatchLecture]
  );

  const searchParams = useMemo(() => new URLSearchParams(loc.search), [loc.search]);

  const route = useMemo(() => {
    const cleanPath = loc.pathname.replace(/\/+$/, '') || '/';
    const parts = cleanPath.split('/').filter(Boolean).map(decodeURIComponent);

    if (cleanPath === '/' || cleanPath === '/batches') {
      return { name: 'batches' as const };
    }
    if (cleanPath === '/study') {
      return { name: 'study' as const };
    }
    if (cleanPath === '/my-batches' || cleanPath === '/study/mybatches') {
      return { name: 'my-batches' as const };
    }
    if (cleanPath === '/history') {
      return { name: 'history' as const };
    }
    if (cleanPath === '/contact') {
      return { name: 'contact' as const };
    }
    if (cleanPath === '/player') {
      return { name: 'player' as const };
    }
    if (cleanPath === '/test') {
      return { name: 'test' as const };
    }
    if (parts[0] === 'batch' && parts[1]) {
      if (parts[2] === 'subject' && parts[3]) {
        if (parts[4] === 'topic' && parts[5]) {
          return {
            name: 'topic' as const,
            batchId: parts[1],
            subjectId: parts[3],
            topicId: parts[5],
          };
        }
        return {
          name: 'subject' as const,
          batchId: parts[1],
          subjectId: parts[3],
        };
      }
      return { name: 'batch' as const, batchId: parts[1] };
    }
    return { name: 'batches' as const };
  }, [loc.pathname]);

  const showBackButton =
    route.name === 'batch' ||
    route.name === 'subject' ||
    route.name === 'topic' ||
    route.name === 'player' ||
    route.name === 'test';

  return (
    <Layout
      currentPath={loc.pathname}
      onNavigate={navigate}
      onBack={handleBack}
      showBackButton={showBackButton}
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((d) => !d)}
      toastMessage={toastMessage}
    >
      {route.name === 'batches' && (
        <BatchesPage
          enrolledBatches={enrolledBatches}
          onOpenBatch={handleOpenBatch}
          onEnroll={handleEnroll}
          onShowToast={showToast}
        />
      )}

      {route.name === 'study' && (
        <StudyPage
          enrolledBatches={enrolledBatches}
          history={history}
          onNavigate={navigate}
          onOpenBatch={handleOpenBatch}
          onResumeHistory={handleResumeHistory}
        />
      )}

      {route.name === 'my-batches' && (
        <MyBatchesPage
          enrolledBatches={enrolledBatches}
          loading={loadingEnrolled}
          onOpenBatch={handleOpenBatch}
          onUnenroll={handleUnenroll}
          onBrowseBatches={() => navigate('/')}
        />
      )}

      {route.name === 'history' && (
        <HistoryPage
          history={history}
          onResumeHistory={handleResumeHistory}
          onClearHistory={() => {
            clearStudyHistory();
            setHistory([]);
            showToast('Study history cleared');
          }}
          onBrowseBatches={() => navigate('/')}
        />
      )}

      {route.name === 'contact' && <ContactPage onShowToast={showToast} />}

      {route.name === 'batch' && (
        <BatchDetailPage
          batchId={route.batchId}
          isEnrolled={enrolledBatches.some((b) => b.batchId === route.batchId)}
          onEnroll={handleEnroll}
          onSelectSubject={(sub: SubjectItem) => {
            const p = new URLSearchParams({ name: sub.subject });
            if (sub.slug) p.set('slug', sub.slug);
            navigate(
              `/batch/${encodeURIComponent(route.batchId)}/subject/${encodeURIComponent(sub._id)}?${p.toString()}`
            );
          }}
          onWatchLecture={handleWatchLecture}
          onWatchKhazana={handleWatchKhazana}
          onOpenTest={handleOpenTest}
          onOpenPdf={(title, url) => setPdfModal({ title, url })}
          onShowToast={showToast}
        />
      )}

      {route.name === 'subject' && (
        <SubjectChaptersPage
          batchId={route.batchId}
          subjectId={route.subjectId}
          subjectSlug={searchParams.get('slug') || undefined}
          subjectName={searchParams.get('name') || undefined}
          onSelectTopic={(topicId, topicName, topicSlug) => {
            const p = new URLSearchParams({ name: topicName });
            if (topicSlug) p.set('slug', topicSlug);
            const subSlug = searchParams.get('slug');
            if (subSlug) p.set('subSlug', subSlug);
            navigate(
              `/batch/${encodeURIComponent(route.batchId)}/subject/${encodeURIComponent(
                route.subjectId
              )}/topic/${encodeURIComponent(topicId)}?${p.toString()}`
            );
          }}
        />
      )}

      {route.name === 'topic' && (
        <TopicContentPage
          batchId={route.batchId}
          subjectId={route.subjectId}
          subjectSlug={searchParams.get('subSlug') || undefined}
          topicId={route.topicId}
          topicSlug={searchParams.get('slug') || undefined}
          topicName={searchParams.get('name') || undefined}
          onWatchLecture={handleWatchLecture}
          onOpenTest={handleOpenTest}
          onOpenPdf={(title, url) => setPdfModal({ title, url })}
          onShowToast={showToast}
        />
      )}

      {(route.name === 'player' || route.name === 'test') && (
        <PlayerPage
          mode={route.name === 'test' ? 'test' : 'video'}
          title={searchParams.get('title') || (route.name === 'test' ? 'Practice Test' : 'Video Lecture')}
          searchParams={searchParams}
          onBack={handleBack}
          onShowToast={showToast}
        />
      )}

      {pdfModal && (
        <PdfModal
          title={pdfModal.title}
          url={pdfModal.url}
          onClose={() => setPdfModal(null)}
        />
      )}
    </Layout>
  );
}
