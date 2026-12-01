import React, { useState } from 'react';
import { BookOpen, ChevronRight, Layers, Loader2, Trash2 } from 'lucide-react';
import type { EnrolledBatch } from '../types/study';

interface MyBatchesPageProps {
  enrolledBatches: EnrolledBatch[];
  loading: boolean;
  onOpenBatch: (batch: { _id: string; name: string }) => void;
  onUnenroll: (batchId: string, name: string) => Promise<void>;
  onBrowseBatches: () => void;
}

export function MyBatchesPage({
  enrolledBatches,
  loading,
  onOpenBatch,
  onUnenroll,
  onBrowseBatches,
}: MyBatchesPageProps) {
  const [removingId, setRemovingId] = useState<string | null>(null);

  const handleRemove = async (b: EnrolledBatch) => {
    setRemovingId(b.batchId);
    try {
      await onUnenroll(b.batchId, b.name);
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">My Batches</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {enrolledBatches.length} enrolled {enrolledBatches.length === 1 ? 'batch' : 'batches'}
          </p>
        </div>
        <button
          type="button"
          onClick={onBrowseBatches}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <Layers className="w-4 h-4" />
          <span>Browse All Batches</span>
        </button>
      </div>

      {loading ? (
        <div className="py-14 flex items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
          <span className="text-sm font-medium">Loading your enrolled batches...</span>
        </div>
      ) : enrolledBatches.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
            <BookOpen className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">No Enrolled Batches</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Enroll in any batch from the Batches page to save it here for quick access.
            </p>
          </div>
          <button
            type="button"
            onClick={onBrowseBatches}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
          >
            Browse Batches
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {enrolledBatches.map((b) => (
            <div
              key={b.batchId}
              className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4 shadow-xs"
            >
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-base text-slate-900 dark:text-white line-clamp-2">
                    {b.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono truncate">
                    ID: {b.batchId}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onOpenBatch({ _id: b.batchId, name: b.name })}
                  className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Open Batch</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={removingId === b.batchId}
                  onClick={() => void handleRemove(b)}
                  aria-label={`Unenroll ${b.name}`}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 text-slate-600 dark:text-slate-300 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {removingId === b.batchId ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  <span>Unenroll</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
