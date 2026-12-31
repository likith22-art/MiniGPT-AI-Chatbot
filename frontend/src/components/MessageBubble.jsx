import React, { useState } from 'react';
import {
  Copy,
  Check,
  RotateCcw,
  ThumbsUp,
  ThumbsDown,
  AlertCircle,
  Square,
  User,
} from 'lucide-react';
import symbolSrc from '../assets/minigpt-symbol.png';
import MarkdownRenderer from './MarkdownRenderer';

function formatTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function MessageBubble({
  message,
  isDark,
  isLastModel,
  isStreaming,
  userName = 'You',
  availableModels = [],
  onRegenerate,
  onRetryWithModel,
  onFeedback,
  onCopySuccess,
}) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === 'user';
  const showTypingDots = !isUser && message.isStreaming && !message.content;

  const modelMeta = !isUser && message.model
    ? availableModels.find((m) => m.id === message.model)
    : null;
  const modelLabel = !isUser && message.model
    ? (message.model_name || modelMeta?.name || message.model)
    : '';
  const showModelId = Boolean(message.model && modelLabel && modelLabel !== message.model);
  const fallbackOptions =
    !isUser && message.error && isLastModel && !isStreaming
      ? (Array.isArray(message.suggested_models) && message.suggested_models.length > 0
          ? message.suggested_models
          : availableModels.filter((m) => m.id !== message.model).slice(0, 2))
      : [];

  const handleCopy = async () => {
    const text = message.content || '';
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    onCopySuccess?.();
    setTimeout(() => setCopied(false), 1800);
  };

  if (isUser) {
    return (
      <div className="flex justify-end animate-fade-up group">
        <div className="max-w-[85%] sm:max-w-[75%] flex flex-col items-end">
          <div
            className="rounded-2xl rounded-tr-md px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap break-words border"
            style={{
              backgroundColor: 'var(--user-bubble)',
              borderColor: 'var(--user-bubble-border)',
              color: 'var(--text-primary)',
            }}
          >
            {message.content}
          </div>
          <div className="mt-1.5 flex items-center gap-2 px-1 text-[11px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1">
              <User className="w-3 h-3 opacity-70" />
              {userName}
            </span>
            {message.created_at && <span>• {formatTime(message.created_at)}</span>}
            <button
              onClick={handleCopy}
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity hover:text-[var(--text-primary)] inline-flex items-center gap-1"
              title="Copy message"
            >
              {copied ? <Check className="w-3 h-3 text-[#14B8A6]" /> : <Copy className="w-3 h-3" />}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3 sm:gap-3.5 animate-fade-up group">
      {/* MiniGPT Official Symbol Avatar */}
      <div className="w-8 h-8 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
        <img
          src={symbolSrc}
          alt="MiniGPT"
          className={`w-6 h-6 object-contain ${message.isStreaming ? 'animate-pulse-soft' : ''}`}
        />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center flex-wrap gap-2 mb-1">
          <span className="text-xs font-semibold text-[var(--text-primary)]">MiniGPT</span>
          {modelLabel && (
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full border ${
                message.error
                  ? 'bg-red-500/10 text-red-500 dark:text-red-300 border-red-500/25'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border-[var(--border-subtle)]'
              }`}
              title={`Model ID: ${message.model}`}
            >
              <span>{modelLabel}</span>
              {showModelId && (
                <span className="opacity-70 font-mono hidden sm:inline">({message.model})</span>
              )}
            </span>
          )}
          {message.created_at && (
            <span className="text-[11px] text-[var(--text-muted)]">
              {formatTime(message.created_at)}
            </span>
          )}
          {message.stopped && !message.isStreaming && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/20">
              <Square className="w-2.5 h-2.5 fill-current" />
              Stopped
            </span>
          )}
        </div>

        {/* Message Body */}
        {showTypingDots ? (
          <div className="inline-flex items-center gap-2 py-2.5 px-3.5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-[#14B8A6] dark:bg-[#22D3EE] animate-blink-dot" />
              <span
                className="w-2 h-2 rounded-full bg-[#14B8A6] dark:bg-[#22D3EE] animate-blink-dot"
                style={{ animationDelay: '0.18s' }}
              />
              <span
                className="w-2 h-2 rounded-full bg-[#8B5CF6] animate-blink-dot"
                style={{ animationDelay: '0.36s' }}
              />
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              {modelLabel ? `Generating with ${modelLabel}...` : 'MiniGPT is thinking...'}
            </span>
          </div>
        ) : message.error ? (
          <div className="rounded-2xl border border-red-500/35 bg-red-500/8 dark:bg-red-950/30 px-4 py-3.5 text-sm text-red-700 dark:text-red-200 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-500 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">
                <div>{message.content}</div>
                {message.model && (
                  <div className="mt-1 text-[11px] opacity-80 font-mono">
                    Model attempted: {message.model}
                  </div>
                )}
              </div>
            </div>
            {fallbackOptions.length > 0 && onRetryWithModel && (
              <div className="flex flex-wrap items-center gap-2 pl-6">
                {fallbackOptions.map((alt) => (
                  <button
                    key={alt.id}
                    type="button"
                    onClick={() => onRetryWithModel(alt.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#0D9488] hover:bg-[#14B8A6] dark:bg-[#14B8A6] dark:hover:bg-[#22D3EE] text-white dark:text-[#0B1220] transition-colors focus-ring"
                    title={`Switch to ${alt.name} (${alt.id}) and retry`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Retry with {alt.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="max-w-none">
            <MarkdownRenderer
              content={message.content}
              isDark={isDark}
              isStreaming={Boolean(message.isStreaming)}
            />
          </div>
        )}

        {/* Action Toolbar */}
        {!message.isStreaming && (
          <div className="mt-2 flex items-center flex-wrap gap-1 opacity-100 sm:opacity-75 sm:group-hover:opacity-100 transition-opacity">
            {!message.error && (
              <button
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors focus-ring"
                title="Copy response"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#14B8A6] dark:text-[#22D3EE]" />
                    <span className="text-[#14B8A6] dark:text-[#22D3EE]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Copy</span>
                  </>
                )}
              </button>
            )}

            {isLastModel && !isStreaming && (
              <button
                onClick={onRegenerate}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors focus-ring"
                title="Regenerate response"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Regenerate</span>
              </button>
            )}

            {!message.error && !message.id?.startsWith('temp-') && (
              <>
                <button
                  onClick={() => onFeedback?.(message.id, message.feedback === 'like' ? null : 'like')}
                  className={`p-1.5 rounded-lg transition-colors focus-ring ${
                    message.feedback === 'like'
                      ? 'text-[#0D9488] dark:text-[#22D3EE] bg-[#14B8A6]/12'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                  }`}
                  title="Good response"
                  aria-label="Like response"
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() =>
                    onFeedback?.(message.id, message.feedback === 'dislike' ? null : 'dislike')
                  }
                  className={`p-1.5 rounded-lg transition-colors focus-ring ${
                    message.feedback === 'dislike'
                      ? 'text-red-500 dark:text-red-400 bg-red-500/12'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                  }`}
                  title="Poor response"
                  aria-label="Dislike response"
                >
                  <ThumbsDown className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            {message.model && !message.error && (
              <span className="ml-1 text-[10px] text-[var(--text-muted)] hidden md:inline">
                {message.model}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
