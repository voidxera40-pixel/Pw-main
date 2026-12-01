import React from 'react';
import { BookOpen, ChevronRight, Clock, Layers, Play } from 'lucide-react';
import { BRAND_ICON, formatStudyDate } from '../lib/api';
import type { EnrolledBatch, HistoryEntry } from '../types/study';

interface StudyPageProps {
  enrolledBatches: EnrolledBatch[];
  history: HistoryEntry[];
  onNavigate: (path: string) => void;
  onOpenBatch: (batch: { _id: string; name: string }) => void;
  onResumeHistory: (entry: HistoryEntry) => void;
}

export function StudyPage({
  enrolledBatches,
  history,
  onNavigate,
  onOpenBatch,
  onResumeHistory,
}: StudyPageProps) {
  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-6 space-y-8">
      <section className="rounded-2xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 text-white p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 shadow-sm">
        <div className="flex items-center gap-4">
          <img
            src={BRAND_ICON}
            alt="BATCHES4CHEAP"
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-2xl object-cover ring-1 ring-white/25 shrink-0"
          />
          <div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl">Welcome to BATCHES4CHEAP</h1>
            <p className="text-sm text-indigo-100 mt-1">
              Access your enrolled batches, recorded lectures, Khazana Vault, and DPPs.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 font-semibold text-sm inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Layers className="w-4 h-4" />
          <span>Explore Batches</span>
        </button>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
            Your Enrolled Batches
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('/my-batches')}
            className="text-xs sm:text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
          >
            Manage All
          </button>
        </div>

        {enrolledBatches.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-7 text-center space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              You haven&apos;t enrolled in any batch yet.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
            >
              Browse Batches
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {enrolledBatches.map((b) => (
              <button
                key={b.batchId}
                type="button"
                onClick={() => onOpenBatch({ _id: b.batchId, name: b.name })}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 flex items-center justify-between gap-3 text-left transition-all cursor-pointer shadow-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <BookOpen className="w-5 h-5" />
                  </div>
                  <span className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                    {b.name}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        )}
      </section>

      {history.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 dark:text-white">
              Continue Studying
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/history')}
              className="text-xs sm:text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              View History
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {history.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onResumeHistory(item)}
                className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 flex items-center gap-3.5 text-left transition-all cursor-pointer shadow-xs"
              >
                <div className="w-12 h-12 rounded-xl bg-slate-900 overflow-hidden shrink-0 flex items-center justify-center">
                  <img
                    src={item.thumbnail || BRAND_ICON}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">{item.title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {item.type === 'lecture' ? 'Lecture' : 'Batch'}
                      {item.visitedAt ? ` · ${formatStudyDate(new Date(item.visitedAt).toISOString())}` : ''}
                    </span>
                  </p>
                </div>
                <Play className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
