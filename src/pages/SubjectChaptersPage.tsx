import React, { useEffect, useState } from 'react';
import { ChevronRight, FolderOpen, Layers, Loader2 } from 'lucide-react';
import { getSubjectTopics } from '../lib/api';
import type { TopicItem } from '../types/study';

interface SubjectChaptersPageProps {
  batchId: string;
  subjectId: string;
  subjectSlug?: string;
  subjectName?: string;
  onSelectTopic: (topicId: string, topicName: string, topicSlug?: string) => void;
}

export function SubjectChaptersPage({
  batchId,
  subjectId,
  subjectSlug,
  subjectName,
  onSelectTopic,
}: SubjectChaptersPageProps) {
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const loadTopics = async (pageNum: number, append: boolean) => {
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const list = await getSubjectTopics(batchId, subjectId, pageNum, subjectSlug);
      setTopics((prev) => (append ? [...prev, ...list] : list));
      setPage(pageNum);
      setHasMore(list.length >= 20);
    } catch {
      if (!append) setTopics([]);
      setHasMore(false);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    void loadTopics(1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchId, subjectId, subjectSlug]);

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-6 space-y-5">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            Chapters
          </p>
          <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white truncate">
            {subjectName || 'Subject Chapters'}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => onSelectTopic('all', 'All Content', 'all')}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Layers className="w-4 h-4" />
          <span>All Content</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2.5 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
          <span className="text-sm font-medium">Loading chapters...</span>
        </div>
      ) : topics.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No individual chapters listed yet. You can still browse All Content for this subject.
          </p>
          <button
            type="button"
            onClick={() => onSelectTopic('all', 'All Content', 'all')}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
          >
            Open All Content
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {topics.map((topic) => {
              const lectures = topic.lectureVideos ?? topic.videos ?? 0;
              const notes = topic.notes ?? 0;
              const exercises = topic.exercises ?? 0;
              const stats = [
                lectures > 0 ? `${lectures} Lectures` : '',
                notes > 0 ? `${notes} Notes` : '',
                exercises > 0 ? `${exercises} Exercises` : '',
              ].filter(Boolean);

              return (
                <button
                  key={topic._id}
                  type="button"
                  onClick={() => onSelectTopic(topic._id, topic.name, topic.slug)}
                  className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 flex items-center justify-between gap-3.5 text-left transition-all cursor-pointer shadow-xs"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <FolderOpen className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white line-clamp-2">
                        {topic.name}
                      </h2>
                      {stats.length > 0 && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                          {stats.join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadTopics(page + 1, true)}
                className="min-h-[42px] px-6 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {loadingMore ? 'Loading...' : 'Load More Chapters'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
