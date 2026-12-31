import React, { useEffect, useRef, useState } from 'react';
import {
  Menu,
  ChevronDown,
  Sun,
  Moon,
  Sparkles,
  SquarePen,
  Settings2,
} from 'lucide-react';
import { AssistantIcon } from './assistantIcons';

export default function ChatHeader({
  conversationTitle,
  assistants = [],
  selectedAssistantId,
  onSelectAssistant,
  onOpenAssistantsModal,
  selectedModel,
  availableModels = [],
  onSelectModel,
  isDark,
  onToggleTheme,
  onOpenSidebar,
  onNewChat,
  apiKeyConfigured = true,
  backendOnline = true,
  onOpenSettings,
}) {
  const [assistantMenuOpen, setAssistantMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setAssistantMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const currentAssistant =
    assistants.find((a) => a.id === selectedAssistantId) ||
    assistants[0] || { id: 'general', name: 'General AI Assistant', icon: 'Sparkles' };

  return (
    <header className="sticky top-0 z-20 h-14 sm:h-16 px-3 sm:px-5 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-primary)]/85 backdrop-blur-md">
      <div className="flex items-center gap-2 min-w-0">
        <button
          onClick={onOpenSidebar}
          className="lg:hidden p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors focus-ring"
          aria-label="Open sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Assistant Selector Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setAssistantMenuOpen((v) => !v)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-all text-sm font-semibold text-[var(--text-primary)] max-w-[200px] sm:max-w-[260px] focus-ring"
            title="Switch AI Assistant"
          >
            <AssistantIcon
              name={currentAssistant.icon}
              className="w-4 h-4 text-[#0D9488] dark:text-[#22D3EE] shrink-0"
            />
            <span className="truncate">{currentAssistant.name}</span>
            <ChevronDown
              className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform ${
                assistantMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {assistantMenuOpen && (
            <div className="surface-popover absolute left-0 mt-2 w-72 rounded-2xl p-2 z-40 animate-fade-up">
              <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                AI Assistants
              </div>
              <div className="max-h-64 overflow-y-auto space-y-0.5">
                {assistants.map((a) => {
                  const active = a.id === selectedAssistantId;
                  return (
                    <button
                      key={a.id}
                      onClick={() => {
                        onSelectAssistant?.(a.id);
                        setAssistantMenuOpen(false);
                      }}
                      className={`w-full flex items-start gap-2.5 p-2.5 rounded-xl text-left transition-colors ${
                        active
                          ? 'bg-[#14B8A6]/12 text-[#0D9488] dark:text-[#22D3EE]'
                          : 'hover:bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                      }`}
                    >
                      <AssistantIcon name={a.icon} className="w-4 h-4 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{a.name}</div>
                        <div className="text-[11px] text-[var(--text-muted)] line-clamp-1">
                          {a.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="mt-1.5 pt-1.5 border-t border-[var(--border-subtle)]">
                <button
                  onClick={() => {
                    setAssistantMenuOpen(false);
                    onOpenAssistantsModal?.();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-[#0D9488] dark:text-[#22D3EE] hover:bg-[#14B8A6]/10 transition-colors"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>Manage & Create Custom Assistants</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {conversationTitle && conversationTitle !== 'New Chat' && (
          <span className="hidden md:inline-block text-xs text-[var(--text-muted)] truncate max-w-[200px] lg:max-w-[280px] pl-1">
            / {conversationTitle}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        {/* Status Pill if API Key missing or Backend offline */}
        {!backendOnline ? (
          <button
            onClick={onOpenSettings}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-red-500/12 text-red-500 dark:text-red-400 border border-red-500/30"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
            Backend Offline
          </button>
        ) : !apiKeyConfigured ? (
          <button
            onClick={onOpenSettings}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-500/12 text-amber-600 dark:text-amber-400 border border-amber-500/30"
            title="Configure GEMINI_API_KEY in backend/.env"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            API Key Needed
          </button>
        ) : null}

        {/* Quick Model Picker (visible on both desktop & mobile) */}
        <div
          className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs max-w-[145px] sm:max-w-none"
          title={
            availableModels.find((m) => m.id === selectedModel)?.description ||
            `Active model ID: ${selectedModel}`
          }
        >
          <Sparkles className="w-3.5 h-3.5 text-[#8B5CF6] shrink-0" />
          <select
            value={selectedModel}
            onChange={(e) => onSelectModel?.(e.target.value)}
            aria-label="Select Gemini model"
            className="bg-transparent text-[var(--text-primary)] font-medium outline-none cursor-pointer pr-0.5 sm:pr-1 truncate w-full"
          >
            {(() => {
              const list =
                availableModels.length > 0
                  ? availableModels
                  : [{ id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' }];
              const hasSelected = list.some((m) => m.id === selectedModel);
              const options =
                selectedModel && !hasSelected
                  ? [...list, { id: selectedModel, name: `${selectedModel} (saved)` }]
                  : list;
              return options.map((m) => (
                <option key={m.id} value={m.id} className="bg-[#111B2D] text-white">
                  {m.name}
                </option>
              ));
            })()}
          </select>
        </div>

        <button
          onClick={onNewChat}
          className="sm:hidden p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors focus-ring"
          aria-label="New chat"
          title="New Chat"
        >
          <SquarePen className="w-4 h-4" />
        </button>

        <button
          onClick={onToggleTheme}
          className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors focus-ring"
          title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle theme"
        >
          {isDark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
        </button>
      </div>
    </header>
  );
}
