import React, { useEffect, useState } from 'react';
import {
  Bell,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Calendar,
  Check,
  ChevronRight,
  ClipboardCheck,
  FileText,
  Loader2,
  Play,
  Share2,
} from 'lucide-react';
import {
  BRAND_ICON,
  corsFixUrl,
  formatStudyDate,
  formatStudyDuration,
  getBatchAnnouncements,
  getBatchDetails,
  getBatchTests,
  getTodaysSchedule,
  resolveFileUrl,
  resolveKhazanaProgramId,
  resolvePdfLink,
} from '../lib/api';
import type {
  AnnouncementItem,
  BatchItem,
  KhazanaWatchPayload,
  LectureContentItem,
  SubjectItem,
  WatchLecturePayload,
} from '../types/study';
import { KhazanaExplorer } from '../components/KhazanaExplorer';

interface BatchDetailPageProps {
  batchId: string;
  isEnrolled: boolean;
  onEnroll: (batchId: string, name: string) => Promise<void>;
  onSelectSubject: (subject: SubjectItem, batchName: string) => void;
  onWatchLecture: (payload: WatchLecturePayload) => void;
  onWatchKhazana: (payload: KhazanaWatchPayload) => void;
  onOpenTest: (path: string, title: string) => void;
  onOpenPdf: (title: string, url: string) => void;
  onShowToast: (msg: string) => void;
}

type DetailTab = 'classes' | 'today' | 'tests' | 'khazana' | 'notices';

export function BatchDetailPage({
  batchId,
  isEnrolled,
  onEnroll,
  onSelectSubject,
  onWatchLecture,
  onWatchKhazana,
  onOpenTest,
  onOpenPdf,
  onShowToast,
}: BatchDetailPageProps) {
  const [batch, setBatch] = useState<BatchItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<DetailTab>('classes');
  const [copied, setCopied] = useState(false);

  const [todayItems, setTodayItems] = useState<LectureContentItem[]>([]);
  const [loadingToday, setLoadingToday] = useState(false);
  const [todayLoaded, setTodayLoaded] = useState(false);

  const [tests, setTests] = useState<LectureContentItem[]>([]);
  const [loadingTests, setLoadingTests] = useState(false);
  const [testsLoaded, setTestsLoaded] = useState(false);

  const [notices, setNotices] = useState<AnnouncementItem[]>([]);
  const [loadingNotices, setLoadingNotices] = useState(false);
  const [noticesLoaded, setNoticesLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setTab('classes');
    setTodayLoaded(false);
    setTestsLoaded(false);
    setNoticesLoaded(false);

    getBatchDetails(batchId)
      .then((data) => {
        if (!cancelled) setBatch(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load batch details');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [batchId]);

  useEffect(() => {
    if (tab === 'today' && !todayLoaded) {
      setLoadingToday(true);
      getTodaysSchedule(batchId)
        .then(setTodayItems)
        .catch(() => setTodayItems([]))
        .finally(() => {
          setTodayLoaded(true);
          setLoadingToday(false);
        });
    } else if (tab === 'tests' && !testsLoaded) {
      setLoadingTests(true);
      Promise.allSettled([getBatchTests(batchId, false), getBatchTests(batchId, true)])
        .then(([obj, subj]) => {
          const a = obj.status === 'fulfilled' ? obj.value : [];
          const b = subj.status === 'fulfilled' ? subj.value : [];
          setTests([...a, ...b]);
        })
        .finally(() => {
          setTestsLoaded(true);
          setLoadingTests(false);
        });
    } else if (tab === 'notices' && !noticesLoaded) {
      setLoadingNotices(true);
      getBatchAnnouncements(batchId)
        .then(setNotices)
        .catch(() => setNotices([]))
        .finally(() => {
          setNoticesLoaded(true);
          setLoadingNotices(false);
        });
    }
  }, [tab, batchId, todayLoaded, testsLoaded, noticesLoaded]);

  const handleCopyShare = () => {
    navigator.clipboard
      ?.writeText(window.location.href)
      .then(() => {
        setCopied(true);
        onShowToast('Batch link copied');
        setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => onShowToast('Unable to copy link'));
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-500">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
        <p className="text-sm font-medium">Loading batch details...</p>
      </div>
    );
  }

  if (error || !batch) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8">
          <p className="text-rose-600 dark:text-rose-400 font-semibold">{error || 'Batch not found.'}</p>
        </div>
      </div>
    );
  }

  const batchTitle = batch.batchName || batch.name || 'Batch';
  const bannerImage =
    batch.batchImage || batch.iosPreviewImageUrl || resolveFileUrl(batch.previewImage) || BRAND_ICON;
  const subjects = Array.isArray(batch.subjects) ? batch.subjects : [];
  const khazanaProgramId = resolveKhazanaProgramId(batch, batchTitle);

  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'classes', label: 'All Classes' },
    { id: 'today', label: 'Live / Today' },
    { id: 'tests', label: 'Tests' },
    { id: 'khazana', label: 'Khazana' },
    { id: 'notices', label: 'Notices' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 text-white p-5 sm:p-7 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start gap-4 min-w-0">
            <img
              src={bannerImage}
              alt={batchTitle}
              referrerPolicy="no-referrer"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover ring-1 ring-white/25 bg-slate-900 shrink-0"
            />
            <div className="min-w-0 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-200">
                {batch.BatchType || 'Batch Program'}
              </p>
              <h1 className="font-display font-bold text-xl sm:text-2xl md:text-3xl leading-tight break-words">
                {batchTitle}
              </h1>
              <p className="text-xs sm:text-sm text-indigo-100/90">
                {[
                  batch.language,
                  batch.startDate ? `Starts ${formatStudyDate(batch.startDate)}` : '',
                  batch.endDate ? `Ends ${formatStudyDate(batch.endDate)}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void onEnroll(batchId, batchTitle)}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                isEnrolled
                  ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                  : 'bg-white text-indigo-700 hover:bg-indigo-50'
              }`}
            >
              {isEnrolled ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
              <span>{isEnrolled ? 'Enrolled' : 'Enroll Now'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyShare}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
              <span>{copied ? 'Copied' : 'Share'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Navigation Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800 flex items-center gap-6 overflow-x-auto">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`py-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === 'classes' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
              Subjects
            </h2>
            <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 tabular-nums">
              {subjects.length} Subjects
            </span>
          </div>

          {subjects.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No subjects listed in this batch yet. Check Khazana or Today&apos;s Classes.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {subjects.map((sub) => {
                const subImg = resolveFileUrl(sub.imageId) || resolveFileUrl(sub.fileId);
                return (
                  <button
                    key={sub._id}
                    type="button"
                    onClick={() => onSelectSubject(sub, batchTitle)}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 shadow-xs hover:shadow-sm flex items-center justify-between gap-4 text-left transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {subImg ? (
                        <img
                          src={subImg}
                          alt={sub.subject}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-xl object-cover bg-slate-100 dark:bg-slate-800 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                          <BookOpen className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                          {sub.subject}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {[
                            typeof sub.tagCount === 'number' ? `${sub.tagCount} Chapters` : '',
                            typeof sub.lectureCount === 'number' ? `${sub.lectureCount} Lectures` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'View chapters & lectures'}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'today' && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
              Today&apos;s Classes
            </h2>
          </div>

          {loadingToday ? (
            <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Loading today&apos;s classes...</span>
            </div>
          ) : todayItems.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No scheduled classes found for today.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {todayItems.map((item, idx) => {
                const subId =
                  typeof item.subjectId === 'object'
                    ? item.subjectId?._id || item.batchSubjectId || ''
                    : item.subjectId || item.batchSubjectId || '';
                const subName = typeof item.subjectId === 'object' ? item.subjectId?.name : '';
                const lectureTitle = item.topic || item.name || item.title || `Class ${idx + 1}`;
                const thumb = item.videoDetails?.image || item.previewImageUrl || BRAND_ICON;

                return (
                  <div
                    key={`${item._id}-${idx}`}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3.5 shadow-xs"
                  >
                    <div className="flex items-start gap-3">
                      <img
                        src={thumb}
                        alt={lectureTitle}
                        referrerPolicy="no-referrer"
                        className="w-24 aspect-video rounded-xl object-cover bg-slate-900 shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {[subName, item.startTime ? formatStudyDate(item.startTime) : '', formatStudyDuration(item.videoDetails?.duration)]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white line-clamp-2">
                          {lectureTitle}
                        </h3>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onWatchLecture({
                            batchId,
                            subjectId: subId || subjects[0]?._id || 'all',
                            childId: item._id,
                            contentId: item._id,
                            urlType: item.urlType,
                            title: lectureTitle,
                            thumbnail: thumb,
                          })
                        }
                        className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Watch Class</span>
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          const url = await resolvePdfLink(batchId, subId || 'all', item._id, item.homeworkIds?.[0]?.attachmentIds?.[0]);
                          if (url) onOpenPdf(`${lectureTitle} - Notes`, url);
                          else onShowToast('No class notes attached yet.');
                        }}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Notes</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'tests' && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
              Batch Tests & Mock Series
            </h2>
          </div>

          {loadingTests ? (
            <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Loading batch tests...</span>
            </div>
          ) : tests.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No tests available in this batch right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {tests.map((test, idx) => {
                const testTitle = test.name || test.title || test.topic || `Test ${idx + 1}`;
                const subId =
                  typeof test.subjectId === 'object'
                    ? test.subjectId?._id || 'all'
                    : test.subjectId || 'all';
                return (
                  <div
                    key={`${test._id}-${idx}`}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                        {testTitle}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {test.startTime ? formatStudyDate(test.startTime) : 'Available Now'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenTest(
                          `/batches/${batchId}/subjects/${subId}/tests/${test._id}?source=test&type=Start`,
                          testTitle
                        )
                      }
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Start Test
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === 'khazana' && (
        <KhazanaExplorer
          batchId={batchId}
          batchName={batchTitle}
          programId={khazanaProgramId}
          onWatchKhazana={onWatchKhazana}
          onOpenPdf={onOpenPdf}
          onShowToast={onShowToast}
        />
      )}

      {tab === 'notices' && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
              Announcements & Notices
            </h2>
          </div>

          {loadingNotices ? (
            <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Loading notices...</span>
            </div>
          ) : notices.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No announcements posted for this batch yet.
            </div>
          ) : (
            <div className="space-y-3">
              {notices.map((n, idx) => {
                const body = n.announcement || n.message || '';
                const attUrl = resolveFileUrl(n.attachment);
                return (
                  <article
                    key={n._id || idx}
                    className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {n.title && (
                        <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                          {n.title}
                        </h3>
                      )}
                      {(n.createdAt || n.date) && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {formatStudyDate(n.createdAt || n.date)}
                        </span>
                      )}
                    </div>
                    {body && (
                      <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                        {body}
                      </p>
                    )}
                    {attUrl && (
                      <button
                        type="button"
                        onClick={() => onOpenPdf(n.title || 'Notice Attachment', corsFixUrl(attUrl))}
                        className="mt-1 inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        <FileText className="w-4 h-4" />
                        <span>View Attachment</span>
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
