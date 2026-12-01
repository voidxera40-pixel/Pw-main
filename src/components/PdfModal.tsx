import React, { useMemo, useState } from 'react';
import { Download, ExternalLink, FileText, X } from 'lucide-react';
import { corsFixUrl } from '../lib/api';

interface PdfModalProps {
  title: string;
  url: string;
  onClose: () => void;
}

export function PdfModal({ title, url, onClose }: PdfModalProps) {
  const isMobile = useMemo(
    () => typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent),
    []
  );
  const [useGoogleViewer, setUseGoogleViewer] = useState(isMobile);

  const resolvedUrl = useMemo(() => corsFixUrl(url), [url]);
  const directProxyUrl = useMemo(() => `/api/nx/pdf?url=${encodeURIComponent(resolvedUrl)}`, [resolvedUrl]);
  const iframeSrc = useGoogleViewer
    ? `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(resolvedUrl)}`
    : directProxyUrl;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-4xl h-[88vh] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-3.5 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <h3 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white truncate">{title}</h3>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setUseGoogleViewer((v) => !v)}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              {useGoogleViewer ? 'Direct View' : 'Google Viewer'}
            </button>
            <a
              href={resolvedUrl}
              target="_blank"
              rel="noopener noreferrer"
              download
              className="h-9 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Open / Download</span>
              <span className="sm:hidden">PDF</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close PDF viewer"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 dark:bg-slate-950 relative">
          <iframe key={iframeSrc} src={iframeSrc} title={title} className="w-full h-full border-0" />
        </div>
      </div>
    </div>
  );
}
