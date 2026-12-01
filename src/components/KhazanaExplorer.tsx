import React, { useEffect, useState } from 'react';
import { ChevronRight, FileText, FolderOpen, Loader2, Play, Sparkles } from 'lucide-react';
import {
  BRAND_ICON,
  corsFixUrl,
  getKhazanaChapters,
  getKhazanaContents,
  getKhazanaSubjects,
  getKhazanaSubTopics,
  getKhazanaTopics,
  resolveFileUrl,
} from '../lib/api';
import type {
  KhazanaChapter,
  KhazanaContentRow,
  KhazanaSubject,
  KhazanaSubTopic,
  KhazanaTopic,
  KhazanaWatchPayload,
} from '../types/study';

interface KhazanaExplorerProps {
  batchId: string;
  batchName: string;
  programId: string;
  onWatchKhazana: (payload: KhazanaWatchPayload) => void;
  onOpenPdf: (title: string, url: string) => void;
  onShowToast: (msg: string) => void;
}

export function KhazanaExplorer({
  batchId,
  batchName,
  programId,
  onWatchKhazana,
  onOpenPdf,
  onShowToast,
}: KhazanaExplorerProps) {
  const [subjects, setSubjects] = useState<KhazanaSubject[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [subjectsError, setSubjectsError] = useState<string | null>(null);

  const [selectedSubject, setSelectedSubject] = useState<KhazanaSubject | null>(null);
  const [chapters, setChapters] = useState<KhazanaChapter[]>([]);
  const [chapterPage, setChapterPage] = useState(1);
  const [hasMoreChapters, setHasMoreChapters] = useState(false);
  const [loadingChapters, setLoadingChapters] = useState(false);

  const [selectedChapter, setSelectedChapter] = useState<KhazanaChapter | null>(null);
  const [topics, setTopics] = useState<KhazanaTopic[]>([]);
  const [topicPage, setTopicPage] = useState(1);
  const [hasMoreTopics, setHasMoreTopics] = useState(false);
  const [loadingTopics, setLoadingTopics] = useState(false);

  const [selectedTopic, setSelectedTopic] = useState<KhazanaTopic | null>(null);
  const [subTopics, setSubTopics] = useState<KhazanaSubTopic[]>([]);
  const [selectedSubTopic, setSelectedSubTopic] = useState<KhazanaSubTopic | null>(null);

  const [contents, setContents] = useState<KhazanaContentRow[]>([]);
  const [contentPage, setContentPage] = useState(1);
  const [hasMoreContents, setHasMoreContents] = useState(false);
  const [loadingContents, setLoadingContents] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoadingSubjects(true);
    setSubjectsError(null);
    setSelectedSubject(null);
    setSelectedChapter(null);
    setSelectedTopic(null);
    setSelectedSubTopic(null);
    setChapters([]);
    setTopics([]);
    setSubTopics([]);
    setContents([]);

    getKhazanaSubjects(programId)
      .then((list) => {
        if (!cancelled) setSubjects(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setSubjectsError(err instanceof Error ? err.message : 'Unable to load Khazana subjects');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSubjects(false);
      });

    return () => {
      cancelled = true;
    };
  }, [programId, batchId]);

  const loadChapters = async (sub: KhazanaSubject, page: number, append: boolean) => {
    setLoadingChapters(true);
    try {
      const data = await getKhazanaChapters(programId, sub.value, page, 25);
      setChapters((prev) => (append ? [...prev, ...data] : data));
      setChapterPage(page);
      setHasMoreChapters(data.length >= 25);
    } catch {
      if (!append) setChapters([]);
      onShowToast('Unable to load Khazana chapters for this subject.');
    } finally {
      setLoadingChapters(false);
    }
  };

  const loadTopics = async (subValue: string, chapId: string, page: number, append: boolean) => {
    setLoadingTopics(true);
    try {
      const data = await getKhazanaTopics(programId, subValue, chapId, page, 25);
      setTopics((prev) => (append ? [...prev, ...data] : data));
      setTopicPage(page);
      setHasMoreTopics(data.length >= 25);
    } catch {
      if (!append) setTopics([]);
      onShowToast('Unable to load topics.');
    } finally {
      setLoadingTopics(false);
    }
  };

  const loadContents = async (
    subValue: string,
    chapId: string,
    topId: string,
    subTopId: string,
    page: number,
    append: boolean
  ) => {
    setLoadingContents(true);
    try {
      const data = await getKhazanaContents(programId, subValue, chapId, topId, subTopId, page, 25);
      setContents((prev) => (append ? [...prev, ...data] : data));
      setContentPage(page);
      setHasMoreContents(data.length >= 25);
    } catch {
      if (!append) setContents([]);
      onShowToast('Unable to load Khazana contents.');
    } finally {
      setLoadingContents(false);
    }
  };

  const handleSelectSubject = (sub: KhazanaSubject) => {
    setSelectedSubject(sub);
    setSelectedChapter(null);
    setSelectedTopic(null);
    setSelectedSubTopic(null);
    setTopics([]);
    setSubTopics([]);
    setContents([]);
    void loadChapters(sub, 1, false);
  };

  const handleSelectChapter = (chap: KhazanaChapter) => {
    if (!selectedSubject) return;
    setSelectedChapter(chap);
    setSelectedTopic(null);
    setSelectedSubTopic(null);
    setSubTopics([]);
    setContents([]);
    void loadTopics(selectedSubject.value, chap._id, 1, false);
  };

  const handleSelectTopic = async (topic: KhazanaTopic) => {
    if (!selectedSubject || !selectedChapter) return;
    setSelectedTopic(topic);
    setSelectedSubTopic(null);
    setSubTopics([]);
    setContents([]);
    setLoadingContents(true);
    try {
      const subs = await getKhazanaSubTopics(programId, selectedSubject.value, selectedChapter._id, topic._id);
      setSubTopics(subs);
      if (subs.length > 0) {
        setSelectedSubTopic(subs[0]);
        await loadContents(selectedSubject.value, selectedChapter._id, topic._id, subs[0]._id, 1, false);
      } else {
        setLoadingContents(false);
      }
    } catch {
      setLoadingContents(false);
      onShowToast('Unable to load Khazana sub-topics.');
    }
  };

  const handleSelectSubTopic = (st: KhazanaSubTopic) => {
    if (!selectedSubject || !selectedChapter || !selectedTopic) return;
    setSelectedSubTopic(st);
    void loadContents(selectedSubject.value, selectedChapter._id, selectedTopic._id, st._id, 1, false);
  };

  const handleWatchRow = (row: KhazanaContentRow) => {
    if (!selectedSubject) return;
    const item = row.data;
    if (!item) return;
    const childId = item._id;
    const videoId = item.videoDetails?._id || item.videoDetails?.id || childId;
    const videoUrl = item.videoDetails?.videoUrl || item.url || '';
    const urlType = item.urlType || 'penpencilvdo';
    const title = item.videoDetails?.name || item.title || item.topic || item.name || 'Khazana Lecture';
    const thumbnail = item.videoDetails?.image || resolveFileUrl(selectedChapter?.imageId) || BRAND_ICON;

    const query = new URLSearchParams({
      childId,
      parentId: programId,
      videoId,
      videoUrl,
      secondaryParentId: selectedSubject.value,
      playBackType: 'khazana',
      batch_id: batchId,
      video_key: videoId,
      urlType,
    }).toString();

    onWatchKhazana({ playQuery: query, title, batchId, thumbnail });
  };

  const handlePdfRow = (row: KhazanaContentRow) => {
    const item = row.data;
    if (!item) {
      onShowToast('No PDF attachment available for this Khazana item.');
      return;
    }
    const url =
      resolveFileUrl(item.fileId) ||
      resolveFileUrl(item.attachmentIds?.[0]) ||
      resolveFileUrl(item.attachment) ||
      resolveFileUrl(item.homeworkIds?.[0]?.attachmentIds?.[0]) ||
      resolveFileUrl(item.homeworkIds?.[0]?.attachment);

    if (url) {
      onOpenPdf(item.fileId?.name || item.title || item.topic || item.name || 'Khazana Notes PDF', corsFixUrl(url));
    } else {
      onShowToast('No PDF attachment available for this Khazana item.');
    }
  };

  return (
    <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">Khazana Vault</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Recorded lectures, notes & DPPs for {batchName}
              </p>
            </div>
          </div>
        </div>

        <nav
          aria-label="Khazana navigation"
          className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm bg-slate-50 dark:bg-slate-800/70 px-3 py-2 rounded-xl border border-slate-200/80 dark:border-slate-800"
        >
          <button
            type="button"
            onClick={() => {
              setSelectedSubject(null);
              setSelectedChapter(null);
              setSelectedTopic(null);
              setSelectedSubTopic(null);
            }}
            className={`font-semibold transition-colors cursor-pointer ${
              selectedSubject
                ? 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'
                : 'text-indigo-600 dark:text-indigo-400'
            }`}
          >
            Subjects
          </button>

          {selectedSubject && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <button
                type="button"
                onClick={() => {
                  setSelectedChapter(null);
                  setSelectedTopic(null);
                  setSelectedSubTopic(null);
                }}
                className={`font-semibold truncate max-w-[160px] transition-colors cursor-pointer ${
                  selectedChapter
                    ? 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'
                    : 'text-indigo-600 dark:text-indigo-400'
                }`}
              >
                {selectedSubject.name}
              </button>
            </>
          )}

          {selectedChapter && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <button
                type="button"
                onClick={() => {
                  setSelectedTopic(null);
                  setSelectedSubTopic(null);
                }}
                className={`font-semibold truncate max-w-[180px] transition-colors cursor-pointer ${
                  selectedTopic
                    ? 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'
                    : 'text-indigo-600 dark:text-indigo-400'
                }`}
              >
                {selectedChapter.name}
              </button>
            </>
          )}

          {selectedTopic && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="font-semibold text-indigo-600 dark:text-indigo-400 truncate max-w-[200px]">
                {selectedTopic.name}
              </span>
            </>
          )}
        </nav>
      </div>

      {!selectedSubject && (
        loadingSubjects ? (
          <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Loading Khazana subjects...</span>
          </div>
        ) : subjectsError ? (
          <p className="text-center text-rose-600 dark:text-rose-400 py-8 text-sm">{subjectsError}</p>
        ) : subjects.length === 0 ? (
          <p className="text-center text-slate-500 dark:text-slate-400 py-8 text-sm">
            No Khazana subjects found for this batch.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {subjects.map((sub) => (
              <button
                key={sub.value}
                type="button"
                onClick={() => handleSelectSubject(sub)}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-400 dark:hover:border-amber-500 bg-slate-50/50 dark:bg-slate-800/40 hover:bg-amber-50/40 dark:hover:bg-amber-950/20 flex items-center justify-between gap-3 text-left transition-all cursor-pointer"
              >
                <span className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                  {sub.name}
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        )
      )}

      {selectedSubject && !selectedChapter && (
        loadingChapters && chapters.length === 0 ? (
          <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Loading Khazana chapters...</span>
          </div>
        ) : chapters.length === 0 ? (
          <p className="text-center text-slate-500 dark:text-slate-400 py-8 text-sm">
            No chapters found for {selectedSubject.name}.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {chapters.map((chap) => {
                const thumb = resolveFileUrl(chap.imageId);
                return (
                  <button
                    key={chap._id}
                    type="button"
                    onClick={() => handleSelectChapter(chap)}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 bg-white dark:bg-slate-900 flex items-center gap-3.5 text-left transition-all cursor-pointer"
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={chap.name}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover shrink-0 bg-slate-100 dark:bg-slate-800"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <FolderOpen className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                        {chap.name}
                      </h3>
                      {typeof chap.totalLectures === 'number' && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {chap.totalLectures} Lectures
                        </p>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
            {hasMoreChapters && (
              <div className="flex justify-center">
                <button
                  type="button"
                  disabled={loadingChapters}
                  onClick={() => void loadChapters(selectedSubject, chapterPage + 1, true)}
                  className="min-h-[42px] px-5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {loadingChapters ? 'Loading...' : 'Load More Chapters'}
                </button>
              </div>
            )}
          </div>
        )
      )}

      {selectedSubject && selectedChapter && !selectedTopic && (
        loadingTopics && topics.length === 0 ? (
          <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Loading topics...</span>
          </div>
        ) : topics.length === 0 ? (
          <p className="text-center text-slate-500 dark:text-slate-400 py-8 text-sm">
            No topics available in this chapter.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2.5">
              {topics.map((topic) => (
                <button
                  key={topic._id}
                  type="button"
                  onClick={() => void handleSelectTopic(topic)}
                  className="w-full p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 text-left transition-all cursor-pointer"
                >
                  <span className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                    {topic.name}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
            {hasMoreTopics && (
              <div className="flex justify-center">
                <button
                  type="button"
                  disabled={loadingTopics}
                  onClick={() => void loadTopics(selectedSubject.value, selectedChapter._id, topicPage + 1, true)}
                  className="min-h-[42px] px-5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {loadingTopics ? 'Loading...' : 'Load More Topics'}
                </button>
              </div>
            )}
          </div>
        )
      )}

      {selectedSubject && selectedChapter && selectedTopic && (
        <div className="space-y-4">
          {subTopics.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {subTopics.map((st) => {
                const active = selectedSubTopic?._id === st._id;
                return (
                  <button
                    key={st._id}
                    type="button"
                    onClick={() => handleSelectSubTopic(st)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {st.name}
                  </button>
                );
              })}
            </div>
          )}

          {loadingContents && contents.length === 0 ? (
            <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Loading lectures & notes...</span>
            </div>
          ) : contents.length === 0 ? (
            <p className="text-center text-slate-500 dark:text-slate-400 py-8 text-sm">
              No contents found in this section.
            </p>
          ) : (
            <div className="space-y-3">
              {contents.map((row, idx) => {
                const item = row.data;
                if (!item) return null;
                const isVideo = Boolean(item.videoDetails || row.type === 'BATCH_SCHEDULE_VIDEO' || item.url);
                const title = item.videoDetails?.name || item.title || item.topic || item.name || `Item ${idx + 1}`;
                return (
                  <div
                    key={`${row._id}-${idx}`}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isVideo ? 'Khazana Lecture' : 'Notes / Resource'}
                      </p>
                      <h4 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white mt-0.5 line-clamp-2">
                        {title}
                      </h4>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isVideo && (
                        <button
                          type="button"
                          onClick={() => handleWatchRow(row)}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Watch</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handlePdfRow(row)}
                        className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Notes PDF</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {hasMoreContents && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    disabled={loadingContents}
                    onClick={() =>
                      selectedSubTopic &&
                      void loadContents(
                        selectedSubject.value,
                        selectedChapter._id,
                        selectedTopic._id,
                        selectedSubTopic._id,
                        contentPage + 1,
                        true
                      )
                    }
                    className="min-h-[42px] px-5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {loadingContents ? 'Loading...' : 'Load More'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
