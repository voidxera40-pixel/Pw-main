import React from 'react';
import { ChevronRight, Clock, History, Play, Trash2 } from 'lucide-react';
import { BRAND_ICON, formatStudyDate } from '../lib/api';
import type { HistoryEntry } from '../types/study';

interface HistoryPageProps {
  history: HistoryEntry[];
  onResumeHistory: (entry: HistoryEntry) => void;
  onClearHistory: () => void;
  onBrowseBatches: () => void;
}

export function HistoryPage({
  history,
  onResumeHistory,
  onClearHistory,
  onBrowseBatches,
}: HistoryPageProps) {
  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">Study History</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {history.length} recent {history.length === 1 ? 'item' : 'items'}
          </p>
        </div>

        {history.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-400 text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear History</span>
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center mx-auto">
            <History className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">No History Yet</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Lectures and batches you open will appear here so you can resume anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={onBrowseBatches}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
          >
            Explore Batches
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {history.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onResumeHistory(item)}
              className="w-full p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 flex items-center justify-between gap-4 text-left transition-all cursor-pointer shadow-xs"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <img
                  src={item.thumbnail || BRAND_ICON}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="w-14 h-12 rounded-xl object-cover bg-slate-900 shrink-0"
                />
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                    {item.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {item.type === 'lecture' ? 'Video Lecture' : 'Batch'}
                      {item.subtitle ? ` · ${item.subtitle}` : ''}
                      {item.visitedAt ? ` · ${formatStudyDate(new Date(item.visitedAt).toISOString())}` : ''}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 text-xs sm:text-sm font-semibold shrink-0">
                {item.type === 'lecture' ? <Play className="w-4 h-4 fill-current" /> : <ChevronRight className="w-4 h-4" />}
                <span>{item.type === 'lecture' ? 'Resume' : 'Open'}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
