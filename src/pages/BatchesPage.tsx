import React, { useEffect, useState } from 'react';
import { Bookmark, BookmarkCheck, ChevronRight, Loader2, Search, Send, Sparkles, X } from 'lucide-react';
import {
  BRAND_ICON,
  TELEGRAM_URL,
  formatStudyDate,
  getAllBatches,
  resolveFileUrl,
  searchBatches,
} from '../lib/api';
import type { BatchItem, EnrolledBatch } from '../types/study';

interface BatchesPageProps {
  enrolledBatches: EnrolledBatch[];
  onOpenBatch: (batch: { _id: string; name: string; image?: string }) => void;
  onEnroll: (batchId: string, name: string) => Promise<void>;
  onShowToast: (msg: string) => void;
}

const FEATURED_BATCH_QUERIES = [
  { query: 'CA Foundation Sampurna May 2027', preferredId: '69bd4b8a61bd546976e01900' },
  { query: 'Udaan 2027 (Class 10th)', preferredId: '67790151518b938bc630052d' },
  { query: 'PROJECT 45 - Class 10th 2027', preferredId: '6b0164724ccb8d05f6644d1d' },
  { query: 'PROJECT 45 - Class 9th 2027', preferredId: '6b016719ce8b46bda2b9af5f' },
  { query: 'Prayas 2027', preferredId: '698ad35209494b495cfcc9c4' },
  { query: 'Arjuna NEET 2027', preferredId: '69897f0ad7c19b7b2f7cc35f' },
  { query: 'Lakshya NEET 2027', preferredId: '6779346f920e596fe7f0e247' },
  { query: 'Yakeen 2.0 2027', preferredId: '698ec4d979fb4aa23c1fd2c3' },
];

function BatchCard({
  batch,
  enrolled,
  enrolling,
  onOpen,
  onEnroll,
}: {
  batch: BatchItem;
  enrolled: boolean;
  enrolling: boolean;
  onOpen: () => void;
  onEnroll: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const title = batch.batchName || batch.name || 'Untitled Batch';
  const imgUrl =
    batch.batchImage ||
    batch.iosPreviewImageUrl ||
    resolveFileUrl(batch.previewImage) ||
    '';

  const metaParts = [
    batch.BatchType || batch.template || '',
    batch.language || '',
    batch.startDate ? formatStudyDate(batch.startDate) : '',
  ].filter(Boolean);

  return (
    <article className="group bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-700 transition-all flex flex-col">
      <div
        onClick={onOpen}
        className="aspect-[16/9] w-full bg-slate-100 dark:bg-slate-800 relative overflow-hidden cursor-pointer"
      >
        {imgUrl && !imgFailed ? (
          <img
            src={imgUrl}
            alt={title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 flex items-center justify-center p-4">
            <div className="flex items-center gap-3 text-white">
              <img
                src={BRAND_ICON}
                alt={title}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-xl object-cover ring-1 ring-white/25 shrink-0"
              />
              <span className="font-display font-bold text-sm line-clamp-2">{title}</span>
            </div>
          </div>
        )}
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
        <div className="space-y-1.5">
          <h3
            onClick={onOpen}
            className="font-display font-bold text-base text-slate-900 dark:text-white line-clamp-2 cursor-pointer group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors"
          >
            {title}
          </h3>
          {metaParts.length > 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {metaParts.join(' · ')}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onOpen}
            className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Explore</span>
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={enrolling}
            onClick={onEnroll}
            className={`min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              enrolled
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {enrolled ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
            <span>{enrolled ? 'Enrolled' : 'Enroll'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}

export function BatchesPage({
  enrolledBatches,
  onOpenBatch,
  onEnroll,
  onShowToast,
}: BatchesPageProps) {
  const [featured, setFeatured] = useState<BatchItem[]>([]);
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [enrollingId, setEnrollingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all(
      FEATURED_BATCH_QUERIES.map(async ({ query, preferredId }) => {
        try {
          const res = await searchBatches(query, 1);
          const list = Array.isArray(res.data) ? res.data : [];
          if (list.length === 0) return null;
          if (preferredId) {
            const exact = list.find((b) => b.batchId === preferredId || b._id === preferredId);
            if (exact) return exact;
          }
          const lower = query.trim().toLowerCase();
          return list.find((b) => (b.batchName || '').trim().toLowerCase() === lower) || list[0];
        } catch {
          return null;
        }
      })
    ).then((items) => {
      if (cancelled) return;
      const seen = new Set<string>();
      const unique: BatchItem[] = [];
      for (const item of items) {
        if (!item) continue;
        const id = item.batchId || item._id;
        if (!seen.has(id)) {
          seen.add(id);
          unique.push(item);
        }
      }
      setFeatured(unique);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchBatches = async (query: string, pageNum: number, append: boolean) => {
    if (append) setLoadingMore(true);
    else setLoading(true);

    try {
      const res = query ? await searchBatches(query, pageNum) : await getAllBatches(pageNum);
      const list = Array.isArray(res.data) ? res.data : [];
      setBatches((prev) => (append ? [...prev, ...list] : list));
      setPage(res.currentPage || pageNum);
      setTotalPages(res.totalPages || 1);
      setTotalItems(res.totalItems || list.length);
    } catch (err) {
      if (!append) setBatches([]);
      onShowToast(err instanceof Error ? err.message : 'Unable to load batches');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    void fetchBatches('', 1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    setActiveQuery(q);
    void fetchBatches(q, 1, false);
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setActiveQuery('');
    void fetchBatches('', 1, false);
  };

  const handleEnrollClick = async (batch: BatchItem) => {
    const id = batch.batchId || batch._id;
    const name = batch.batchName || batch.name || 'Batch';
    setEnrollingId(id);
    try {
      await onEnroll(id, name);
    } finally {
      setEnrollingId(null);
    }
  };

  const isEnrolled = (batch: BatchItem) => {
    const id = batch.batchId || batch._id;
    return enrolledBatches.some((e) => e.batchId === id);
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-7 space-y-7">
      {/* Search + Official Channel Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <form
          onSubmit={handleSearchSubmit}
          className="lg:col-span-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-3"
        >
          <div>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-slate-900 dark:text-white tracking-tight">
              Find Your Batch
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Search live courses, class schedules, notes, DPPs & Khazana recordings
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search batches (e.g. Udaan, Arjuna, Prayas, Yakeen...)"
                className="w-full h-11 pl-10 pr-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="h-11 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Search Batch
            </button>
          </div>
        </form>

        <a
          href={TELEGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="lg:col-span-4 rounded-2xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 text-white p-5 flex flex-col justify-between gap-3 shadow-sm hover:opacity-95 transition-opacity"
        >
          <div className="flex items-center gap-3">
            <img
              src={BRAND_ICON}
              alt="BATCHES4CHEAP Official"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover ring-1 ring-white/25 shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display font-bold text-base truncate">BATCHES4CHEAP Official</p>
              <p className="text-xs text-indigo-100 truncate">Batch updates & verification keys</p>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-white">
            <Send className="w-4 h-4" />
            <span>Join Official Telegram Channel</span>
          </div>
        </a>
      </div>

      {/* Featured Batches */}
      {!activeQuery && featured.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-500" />
            <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
              Featured 2027 Batches
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {featured.map((batch) => {
              const id = batch.batchId || batch._id;
              return (
                <BatchCard
                  key={`feat-${id}`}
                  batch={batch}
                  enrolled={isEnrolled(batch)}
                  enrolling={enrollingId === id}
                  onOpen={() =>
                    onOpenBatch({
                      _id: id,
                      name: batch.batchName || batch.name || 'Batch',
                      image: batch.batchImage || batch.iosPreviewImageUrl || resolveFileUrl(batch.previewImage),
                    })
                  }
                  onEnroll={() => void handleEnrollClick(batch)}
                />
              );
            })}
          </div>
        </section>
      )}

      {/* All / Search Batches */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
            {activeQuery ? `Search Results for "${activeQuery}"` : 'All Batches'}
          </h2>
          {totalItems > 0 && (
            <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 tabular-nums">
              {totalItems.toLocaleString()} batches available
            </span>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-pulse"
              >
                <div className="aspect-[16/9] bg-slate-200 dark:bg-slate-800" />
                <div className="p-4 space-y-3">
                  <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
                  <div className="h-3.5 bg-slate-100 dark:bg-slate-800/80 rounded w-1/2" />
                  <div className="h-10 bg-slate-100 dark:bg-slate-800/80 rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        ) : batches.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              {activeQuery ? `No batches matched "${activeQuery}".` : 'No batches loaded.'}
            </p>
            {activeQuery && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
              >
                Reset Search
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {batches.map((batch, idx) => {
                const id = batch.batchId || batch._id;
                return (
                  <BatchCard
                    key={`${id}-${idx}`}
                    batch={batch}
                    enrolled={isEnrolled(batch)}
                    enrolling={enrollingId === id}
                    onOpen={() =>
                      onOpenBatch({
                        _id: id,
                        name: batch.batchName || batch.name || 'Batch',
                        image: batch.batchImage || batch.iosPreviewImageUrl || resolveFileUrl(batch.previewImage),
                      })
                    }
                    onEnroll={() => void handleEnrollClick(batch)}
                  />
                );
              })}
            </div>

            {page < totalPages && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void fetchBatches(activeQuery, page + 1, true)}
                  className="min-h-[44px] px-7 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  {loadingMore && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{loadingMore ? 'Loading more...' : 'Load More Batches'}</span>
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
