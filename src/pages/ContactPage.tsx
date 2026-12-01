import React, { useState } from 'react';
import { ExternalLink, KeyRound, MessageCircle, Send } from 'lucide-react';
import { ADMIN_TELEGRAM_URL, BRAND_ICON, TELEGRAM_URL } from '../lib/api';

interface ContactPageProps {
  onShowToast: (msg: string) => void;
}

export function ContactPage({ onShowToast }: ContactPageProps) {
  const [anonId, setAnonId] = useState(() => localStorage.getItem('gb_anon_id') || '');

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = anonId.trim();
    if (!cleaned) {
      localStorage.removeItem('gb_anon_id');
      onShowToast('Cleared custom session token.');
      return;
    }
    localStorage.setItem('gb_anon_id', cleaned);
    await fetch('/api/session/anon-id', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ anonId: cleaned }),
    }).catch(() => {});
    onShowToast('Session token synced.');
  };

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-6 py-7 space-y-6">
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-5">
        <div className="flex items-center gap-4">
          <img
            src={BRAND_ICON}
            alt="BATCHES4CHEAP"
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-2xl object-cover ring-1 ring-slate-200 dark:ring-slate-700 shrink-0"
          />
          <div>
            <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">Contact Us</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Need help with batches, lectures, or verification keys? Reach out via Telegram.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <a
            href={TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="p-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3">
              <Send className="w-5 h-5 shrink-0" />
              <div>
                <p className="font-semibold text-sm">Official Telegram Channel</p>
                <p className="text-xs text-indigo-100">@BATCHES4CHEAP</p>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 shrink-0" />
          </a>

          <a
            href={ADMIN_TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-900 dark:text-white flex items-center justify-between gap-3 transition-colors"
          >
            <div className="flex items-center gap-3">
              <MessageCircle className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <div>
                <p className="font-semibold text-sm">Telegram Support</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">@BATCHES4CHEAP</p>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
          </a>
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5">
          <KeyRound className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            Stream Verification Session
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          If you verify a batch key on the verification portal,
          you can paste your verified <span className="font-mono text-slate-800 dark:text-slate-200">anon_id</span> cookie here to sync DRM lecture playback across this session.
        </p>

        <form onSubmit={handleSaveSession} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={anonId}
            onChange={(e) => setAnonId(e.target.value)}
            placeholder="Paste anon_id cookie value..."
            className="flex-1 h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            className="h-11 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            Save Token
          </button>
        </form>
      </section>
    </div>
  );
}
