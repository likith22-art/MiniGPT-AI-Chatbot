import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export default function Toast({ toast, onDismiss }) {
  if (!toast) return null;

  const isError = toast.type === 'error';
  const isInfo = toast.type === 'info';

  return (
    <div className="fixed bottom-5 right-5 z-[60] animate-fade-up pointer-events-auto max-w-sm">
      <div
        className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl border shadow-xl backdrop-blur-md text-sm font-medium ${
          isError
            ? 'bg-red-950/90 border-red-500/40 text-red-100'
            : isInfo
            ? 'surface-popover text-[var(--text-primary)]'
            : 'bg-[#0f262c]/95 dark:bg-[#112731]/95 border-[#14B8A6]/45 text-white'
        }`}
      >
        {isError ? (
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
        ) : isInfo ? (
          <Info className="w-4 h-4 text-[#14B8A6] dark:text-[#22D3EE] shrink-0" />
        ) : (
          <CheckCircle2 className="w-4 h-4 text-[#22D3EE] shrink-0" />
        )}
        <span className="leading-snug">{toast.message}</span>
        <button
          onClick={onDismiss}
          className="ml-1 opacity-70 hover:opacity-100 transition-opacity"
          aria-label="Dismiss notification"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
