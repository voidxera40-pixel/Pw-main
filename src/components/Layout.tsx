import React, { useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  History,
  Layers,
  BookmarkCheck,
  Menu,
  Moon,
  Send,
  Sun,
  X,
  MessageCircle,
} from 'lucide-react';
import { BRAND_ICON, TELEGRAM_URL } from '../lib/api';

interface LayoutProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  onBack: () => void;
  showBackButton: boolean;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  toastMessage: string | null;
  children: React.ReactNode;
}

export function Layout({
  currentPath,
  onNavigate,
  onBack,
  showBackButton,
  darkMode,
  onToggleDarkMode,
  toastMessage,
  children,
}: LayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const navItems = [
    { label: 'Study', path: '/study', icon: BookOpen },
    { label: 'Batches', path: '/', icon: Layers },
    { label: 'My Batches', path: '/my-batches', icon: BookmarkCheck },
    { label: 'History', path: '/history', icon: History },
  ];

  const isActive = (path: string) => (path === '/' ? currentPath === '/' || currentPath === '/batches' : currentPath === path);

  return (
    <div className="min-h-screen flex flex-col bg-[#f8fafc] dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      <header className="sticky top-0 z-30 h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          {showBackButton ? (
            <button
              type="button"
              onClick={onBack}
              className="h-11 px-2.5 rounded-xl flex items-center gap-1.5 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium text-base transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
              <span>Back</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="h-11 px-2 rounded-xl flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <img
                src={BRAND_ICON}
                alt="BATCHES4CHEAP"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-cover shrink-0 bg-slate-900"
              />
              <span className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
                BATCHES4CHEAP
              </span>
            </button>
          )}
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          {navItems.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => onNavigate(item.path)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                isActive(item.path)
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400 font-semibold'
                  : 'border-transparent hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {darkMode ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[1px] transition-opacity"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[82vw] h-full bg-white dark:bg-slate-900 shadow-2xl flex flex-col border-r border-slate-200 dark:border-slate-800">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img
                  src={BRAND_ICON}
                  alt="BATCHES4CHEAP"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700"
                />
                <span className="font-display font-bold text-lg text-slate-900 dark:text-white">BATCHES4CHEAP</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
                className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.path);
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onNavigate(item.path);
                    }}
                    className={`w-full min-h-[46px] px-4 rounded-xl flex items-center gap-3.5 text-base font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1e242c] text-white dark:bg-indigo-600 dark:text-white shadow-sm'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setDrawerOpen(false)}
                className="w-full min-h-[46px] px-4 rounded-xl flex items-center gap-3.5 text-base font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Send className="w-5 h-5 shrink-0" />
                <span>Join Telegram</span>
              </a>

              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onNavigate('/contact');
                }}
                className={`w-full min-h-[46px] px-4 rounded-xl flex items-center gap-3.5 text-base font-medium transition-colors cursor-pointer ${
                  currentPath === '/contact'
                    ? 'bg-[#1e242c] text-white dark:bg-indigo-600 dark:text-white shadow-sm'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <MessageCircle className="w-5 h-5 shrink-0" />
                <span>Contact Us</span>
              </button>
            </nav>
          </aside>
        </div>
      )}

      <main className="flex-1 w-full">{children}</main>

      {toastMessage && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-medium shadow-lg pointer-events-none">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
