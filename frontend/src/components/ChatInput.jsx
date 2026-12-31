import React, { useEffect, useRef } from 'react';
import { ArrowUp, Square } from 'lucide-react';

export default function ChatInput({
  value,
  onChange,
  onSend,
  onStop,
  isStreaming,
  disabled,
  placeholder = 'Message MiniGPT...',
}) {
  const textareaRef = useRef(null);

  // Auto-resize textarea smoothly up to 200px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(Math.max(el.scrollHeight, 26), 200);
    el.style.height = `${nextHeight}px`;
  }, [value]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (isStreaming) return;
      if (value.trim()) onSend();
    }
  };

  const canSend = value.trim().length > 0 && !disabled && !isStreaming;

  return (
    <div className="w-full max-w-3xl mx-auto px-3 sm:px-6 pb-3 sm:pb-5 pt-2">
      <div className="surface-card rounded-3xl p-2 pl-4 sm:pl-5 transition-all duration-200 focus-within:border-[#14B8A6]/60 dark:focus-within:border-[#22D3EE]/55 focus-within:shadow-[0_0_0_3px_rgba(20,184,166,0.12)]">
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            disabled={disabled}
            aria-label="Chat message input"
            className="flex-1 resize-none bg-transparent border-0 outline-none py-2.5 text-[15px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] max-h-[200px] overflow-y-auto"
          />

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 mb-0.5 bg-red-500/15 hover:bg-red-500/25 text-red-500 dark:text-red-400 border border-red-500/30 transition-all focus-ring"
              title="Stop generating"
              aria-label="Stop generating"
            >
              <Square className="w-4 h-4 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSend}
              disabled={!canSend}
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 mb-0.5 transition-all focus-ring ${
                canSend
                  ? 'bg-[#0D9488] hover:bg-[#14B8A6] dark:bg-[#14B8A6] dark:hover:bg-[#22D3EE] text-white dark:text-[#0B1220] shadow-sm cursor-pointer active:scale-95'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] cursor-not-allowed opacity-60'
              }`}
              title="Send message (Enter)"
              aria-label="Send message"
            >
              <ArrowUp className="w-[18px] h-[18px] stroke-[2.5]" />
            </button>
          )}
        </div>
      </div>

      <p className="mt-2 text-center text-[11px] text-[var(--text-muted)]">
        MiniGPT can make mistakes. Press <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono text-[10px]">Enter</kbd> to send, <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] font-mono text-[10px]">Shift + Enter</kbd> for a new line.
      </p>
    </div>
  );
}
