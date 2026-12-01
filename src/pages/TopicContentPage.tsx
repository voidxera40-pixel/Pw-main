import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderOpen,
  Loader2,
  Play,
  X,
} from 'lucide-react';
import {
  BRAND_ICON,
  formatStudyDate,
  formatStudyDuration,
  getLectureSchedule,
  getTopicContent,
  resolveFileUrl,
  resolvePdfLink,
} from '../lib/api';
import type { LectureContentItem, WatchLecturePayload } from '../types/study';

interface TopicContentPageProps {
  batchId: string;
  subjectId: string;
  subjectSlug?: string;
  topicId: string;
  topicSlug?: string;
  topicName?: string;
  onWatchLecture: (payload: WatchLecturePayload) => void;
  onOpenTest: (path: string, title: string) => void;
  onOpenPdf: (title: string, url: string) => void;
  onShowToast: (msg: string) => void;
}

type ContentTabKey = 'videos' | 'exercises' | 'notes' | 'DppNotes' | 'DppVideos';

const CONTENT_TABS: Array<{ key: ContentTabKey; label: string }> = [
  { key: 'videos', label: 'Lectures' },
  { key: 'exercises', label: 'DPPs' },
  { key: 'notes', label: 'Notes' },
  { key: 'DppNotes', label: 'DPP PDFs' },
  { key: 'DppVideos', label: 'DPP Videos' },
];

export function TopicContentPage({
  batchId,
  subjectId,
  subjectSlug,
  topicId,
  topicSlug,
  topicName,
  onWatchLecture,
  onOpenTest,
  onOpenPdf,
  onShowToast,
}: TopicContentPageProps) {
  const [activeTab, setActiveTab] = useState<ContentTabKey>('videos');
  const [items, setItems] = useState<LectureContentItem[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [moreModalItem, setMoreModalItem] = useState<LectureContentItem | null>(null);
  const [loadingModalExtras, setLoadingModalExtras] = useState(false);
  const [playableOnly, setPlayableOnly] = useState(false);

  const loadContent = async (tab: ContentTabKey, pageNum: number, append: boolean) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const data = await getTopicContent(batchId, subjectId, topicId, tab, pageNum, {
        subjectSlug,
        topicSlug,
        topicName,
      });
      const existingIds = new Set(items.map((x) => x._id || x.topic || x.title));
      const hasNew = data.some((x) => {
        const id = x._id || x.topic || x.title;
        return Boolean(id && !existingIds.has(id));
      });
      setItems((prev) => {
        if (!append) return data;
        const merged = [...prev, ...data];
        const seen = new Set<string>();
        return merged.filter((x) => {
          const id = x._id || x.topic || x.title;
          if (!id || seen.has(id)) return false;
          seen.add(id);
          return true;
        });
      });
      setPage(pageNum);
      setHasMore(tab === 'videos' ? data.length >= 15 && (!append || hasNew) : false);
    } catch {
      if (!append) setItems([]);
      setHasMore(false);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    setPlayableOnly(false);
    void loadContent(activeTab, 1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchId, subjectId, subjectSlug, topicId, topicSlug, activeTab]);

  const handleOpenNoteItem = async (item: LectureContentItem, fallbackTitle: string) => {
    const id = item._id;
    setResolvingId(id);
    try {
      const inline =
        item.fileId ||
        item.attachmentIds?.[0] ||
        item.attachments?.[0] ||
        item.attachment ||
        item.homeworkIds?.[0]?.attachmentIds?.[0] ||
        item.homeworkIds?.[0]?.attachments?.[0] ||
        item.homeworkIds?.[0]?.attachment;
      const baseItemId = id.includes('_') ? id.split('_')[0] : id;
      const url = await resolvePdfLink(batchId, subjectSlug || subjectId, baseItemId, inline);
      if (url) {
        onOpenPdf(fallbackTitle, url);
      } else {
        onShowToast('PDF attachment is not available for this item.');
      }
    } finally {
      setResolvingId(null);
    }
  };

  const handleOpenMoreModal = async (item: LectureContentItem) => {
    setMoreModalItem(item);
    const alreadyLoaded =
      (item.homeworkIds && item.homeworkIds.length > 0) ||
      (item.dpp?.homeworkIds && item.dpp.homeworkIds.length > 0) ||
      (item.exerciseIds && item.exerciseIds.length > 0);
    if (alreadyLoaded) return;

    setLoadingModalExtras(true);
    try {
      const sch = await getLectureSchedule(batchId, subjectId, item._id, subjectSlug);
      if (sch) {
        setMoreModalItem({
          ...item,
          homeworkIds: sch.homeworkIds && sch.homeworkIds.length > 0 ? sch.homeworkIds : item.homeworkIds,
          exerciseIds: sch.exerciseIds && sch.exerciseIds.length > 0 ? sch.exerciseIds : item.exerciseIds,
          dpp: sch.dpp || item.dpp,
        });
      }
    } finally {
      setLoadingModalExtras(false);
    }
  };

  const handleStartDppTest = (item: LectureContentItem, title: string) => {
    const ex = item.exerciseIds?.[0];
    const exContent = ex?.content?.[0];
    const exId =
      typeof exContent?.exerciseId === 'object'
        ? exContent.exerciseId?._id
        : exContent?.exerciseId;
    const testId = item.dppQuizDetails?.test?._id || exId || ex?._id || item._id;
    const scheduleId = ex?.scheduleId || item._id;
    onOpenTest(
      `/batches/${batchId}/subjects/${subjectId}/tests/${testId}?scheduleId=${encodeURIComponent(
        scheduleId
      )}&source=dpp&type=Start`,
      title
    );
  };

  const isVideoTab = activeTab === 'videos' || activeTab === 'DppVideos';
  const drmCount =
    activeTab === 'videos'
      ? items.filter((raw) => Boolean((raw.data || raw).videoDetails?.drmProtected)).length
      : 0;
  const playableCount = Math.max(0, items.length - drmCount);
  const displayedVideoItems =
    activeTab === 'videos' && playableOnly
      ? items.filter((raw) => !Boolean((raw.data || raw).videoDetails?.drmProtected))
      : items;

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-5 space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
          Topic Content
        </p>
        <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white truncate">
          {topicName || 'Chapter Lectures & Resources'}
        </h1>
      </div>

      {/* Sticky Content Type Tabs */}
      <div className="sticky top-14 z-20 -mx-3 sm:-mx-6 px-3 sm:px-6 bg-[#f8fafc]/95 dark:bg-slate-950/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 flex items-center gap-6 overflow-x-auto">
        {CONTENT_TABS.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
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

      {loading ? (
        <div className="py-14 flex items-center justify-center gap-2.5 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
          <span className="text-sm font-medium">
            Loading {CONTENT_TABS.find((t) => t.key === activeTab)?.label}...
          </span>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
          <p className="font-semibold text-slate-800 dark:text-slate-200">
            No items available in this section yet.
          </p>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Try switching tabs above, checking another chapter, or retrying.
          </p>
          <button
            type="button"
            onClick={() => void loadContent(activeTab, 1, false)}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {activeTab === 'videos' && drmCount > 0 && (
            <div className="rounded-2xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  <strong>{playableCount}</strong> recorded {playableCount === 1 ? 'lecture' : 'lectures'} ready to play ·{' '}
                  <strong>{drmCount}</strong> Live-to-VOD {drmCount === 1 ? 'lecture uses' : 'lectures use'} Pallycon DRM
                  (upstream key server offline).
                </span>
              </div>
              {playableCount > 0 && (
                <button
                  type="button"
                  onClick={() => setPlayableOnly((prev) => !prev)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    playableOnly
                      ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-white dark:bg-slate-900 border-amber-300 dark:border-amber-800 text-slate-800 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {playableOnly ? `Showing Playable (${playableCount}) · Show All` : `Playable Only (${playableCount})`}
                </button>
              )}
            </div>
          )}

          {isVideoTab ? (
            displayedVideoItems.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  All {items.length} loaded lectures in this view are Live-to-VOD (Pallycon DRM).
                </p>
                <button
                  type="button"
                  onClick={() => setPlayableOnly(false)}
                  className="min-h-[38px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Show All Lectures
                </button>
              </div>
            ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {displayedVideoItems.map((raw, idx) => {
                const item = raw.data || raw;
                const title =
                  item.videoDetails?.name || item.topic || item.name || item.title || `Lecture ${idx + 1}`;
                const thumb = item.videoDetails?.image || item.previewImageUrl || BRAND_ICON;
                const dur = formatStudyDuration(item.videoDetails?.duration);
                const dateStr =
                  item.date || item.startTime ? formatStudyDate(item.date || item.startTime) : '';
                const isDrmLocked = Boolean(item.videoDetails?.drmProtected);
                const hasExtras =
                  Boolean(item.hasAttachment) ||
                  Boolean(item.dpp?.url) ||
                  (item.dpp?.homeworkIds && item.dpp.homeworkIds.length > 0) ||
                  (item.homeworkIds && item.homeworkIds.length > 0) ||
                  (item.attachmentIds && item.attachmentIds.length > 0) ||
                  (item.exerciseIds && item.exerciseIds.length > 0);

                return (
                  <article
                    key={`${item._id}-${idx}`}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col"
                  >
                    <div
                      onClick={() =>
                        onWatchLecture({
                          batchId,
                          subjectId,
                          subjectSlug,
                          childId: item._id,
                          contentId: item._id,
                          topicId: topicId !== 'all' ? topicSlug || topicId : undefined,
                          urlType: item.urlType,
                          videoUrl: item.videoDetails?.videoUrl || item.url,
                          videoId: item.videoDetails?._id || item.videoDetails?.id,
                          title,
                          thumbnail: thumb,
                        })
                      }
                      className="aspect-[16/9] bg-slate-900 relative overflow-hidden cursor-pointer group"
                    >
                      <img
                        src={thumb}
                        alt={title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-black/25 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                        <div className="w-12 h-12 rounded-full bg-white/95 text-indigo-600 flex items-center justify-center shadow-lg">
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        </div>
                      </div>
                      {drmCount > 0 && (
                        <span
                          className={`absolute top-2 left-2 px-2 py-0.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 shadow-xs ${
                            isDrmLocked
                              ? 'bg-amber-950/85 text-amber-200 border border-amber-700/60'
                              : 'bg-emerald-950/85 text-emerald-200 border border-emerald-700/60'
                          }`}
                        >
                          {isDrmLocked ? (
                            <>
                              <AlertTriangle className="w-3 h-3" />
                              <span>DRM Offline</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Playable</span>
                            </>
                          )}
                        </span>
                      )}
                      {dur && (
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/75 text-white text-[11px] font-mono tabular-nums">
                          {dur}
                        </span>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1">
                        {dateStr && <p className="text-xs text-slate-500 dark:text-slate-400">{dateStr}</p>}
                        <h3 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white line-clamp-2">
                          {title}
                        </h3>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() =>
                            onWatchLecture({
                              batchId,
                              subjectId,
                              subjectSlug,
                              childId: item._id,
                              contentId: item._id,
                              topicId: topicId !== 'all' ? topicSlug || topicId : undefined,
                              urlType: item.urlType,
                              videoUrl: item.videoDetails?.videoUrl || item.url,
                              videoId: item.videoDetails?._id || item.videoDetails?.id,
                              title,
                              thumbnail: thumb,
                            })
                          }
                          className={`flex-1 min-h-[40px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                            isDrmLocked
                              ? 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                          }`}
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>{isDrmLocked ? 'Try Stream' : 'Watch'}</span>
                        </button>

                        {hasExtras && (
                          <button
                            type="button"
                            onClick={() => void handleOpenMoreModal(item)}
                            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                            <span>Notes</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            )
          ) : activeTab === 'exercises' ? (
            <div className="space-y-3">
              {items.map((raw, idx) => {
                const item = raw.data || raw;
                const title =
                  item.dppQuizDetails?.test?.name ||
                  item.exerciseIds?.[0]?.title ||
                  item.topic ||
                  item.name ||
                  item.title ||
                  `DPP ${idx + 1}`;
                const qCount =
                  item.dppQuizDetails?.test?.totalQuestions ||
                  item.exerciseIds?.[0]?.content?.[0]?.exerciseDetails?.totalQuestions;

                return (
                  <div
                    key={`${item._id}-${idx}`}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <ClipboardCheck className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white line-clamp-2">
                          {title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {[
                            typeof qCount === 'number' ? `${qCount} Questions` : '',
                            item.startTime || item.date ? formatStudyDate(item.startTime || item.date) : '',
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Interactive DPP Quiz'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleStartDppTest(item, title)}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Start DPP
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((raw, idx) => {
                const item = raw.data || raw;
                const title =
                  item.homeworkIds?.[0]?.topic ||
                  item.homeworkIds?.[0]?.attachmentIds?.[0]?.name ||
                  item.fileId?.name ||
                  item.topic ||
                  item.name ||
                  item.title ||
                  `PDF Resource ${idx + 1}`;
                const subtitle = item.homeworkIds?.[0]?.note;
                const busy = resolvingId === item._id;

                return (
                  <div
                    key={`${item._id}-${idx}`}
                    className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white line-clamp-2">
                          {title}
                        </h3>
                        {(subtitle || item.date || item.startTime) && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {[subtitle, item.date || item.startTime ? formatStudyDate(item.date || item.startTime) : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleOpenNoteItem(item, title)}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                      <span>Open PDF</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadContent(activeTab, page + 1, true)}
                className="min-h-[42px] px-6 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {loadingMore ? 'Loading...' : 'Load More'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Lecture Attachments / Homework Modal */}
      {moreModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                {moreModalItem.topic || moreModalItem.name || 'Lecture Resources'}
              </h3>
              <button
                type="button"
                onClick={() => setMoreModalItem(null)}
                aria-label="Close resources modal"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 max-h-[65vh] overflow-y-auto">
              {loadingModalExtras ? (
                <div className="py-8 flex items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
                  <span className="text-sm font-medium">Loading notes & DPPs...</span>
                </div>
              ) : (
                <>
                  {[...(moreModalItem.homeworkIds || []), ...(moreModalItem.dpp?.homeworkIds || [])].map((hw, idx) => {
                    const atts = [
                      ...(hw.attachmentIds || []),
                      ...(hw.attachments || []),
                      ...(hw.attachment ? [hw.attachment] : []),
                    ];
                    return atts.map((att, aIdx) => {
                      const direct = resolveFileUrl(att);
                      const label = hw.topic || att.name || hw.note || `Attachment ${idx + 1}`;
                      return (
                        <button
                          key={`${hw._id || idx}-${aIdx}`}
                          type="button"
                          onClick={async () => {
                            const url =
                              direct ||
                              (await resolvePdfLink(
                                batchId,
                                subjectSlug || subjectId,
                                moreModalItem._id,
                                att,
                                hw._id,
                                att._id
                              ));
                            if (url) {
                              setMoreModalItem(null);
                              onOpenPdf(label, url);
                            } else {
                              onShowToast('Unable to open attachment PDF.');
                            }
                          }}
                          className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 flex items-center justify-between gap-3 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                                {label}
                              </p>
                              {hw.note && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{hw.note}</p>
                              )}
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                            Open PDF
                          </span>
                        </button>
                      );
                    });
                  })}

                  {(moreModalItem.exerciseIds || []).map((ex, idx) => (
                    <button
                      key={ex._id || idx}
                      type="button"
                      onClick={() => {
                        setMoreModalItem(null);
                        handleStartDppTest(moreModalItem, ex.title || 'DPP Quiz');
                      }}
                      className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-emerald-400 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ClipboardCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                          {ex.title || 'Practice DPP Quiz'}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                        Start
                      </span>
                    </button>
                  ))}

                  {(moreModalItem.homeworkIds || []).length === 0 &&
                    (moreModalItem.dpp?.homeworkIds || []).length === 0 &&
                    (moreModalItem.exerciseIds || []).length === 0 && (
                      <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                        No notes or DPP attachments found for this lecture yet.
                      </p>
                    )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
