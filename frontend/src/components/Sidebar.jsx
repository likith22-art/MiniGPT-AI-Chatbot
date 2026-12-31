import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  MessageSquare,
  Trash2,
  Pencil,
  Check,
  X,
  Settings,
  Sun,
  Moon,
  Bot,
  PanelLeftClose,
} from 'lucide-react';
import BrandLogo from './BrandLogo';

function groupByDate(conversations) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 86400000;
  const weekStart = todayStart - 7 * 86400000;

  const groups = [
    { label: 'Today', items: [] },
    { label: 'Yesterday', items: [] },
    { label: 'Previous 7 Days', items: [] },
    { label: 'Earlier', items: [] },
  ];

  for (const conv of conversations) {
    const ts = new Date(conv.updated_at || conv.created_at || 0).getTime();
    if (ts >= todayStart) groups[0].items.push(conv);
    else if (ts >= yesterdayStart) groups[1].items.push(conv);
    else if (ts >= weekStart) groups[2].items.push(conv);
    else groups[3].items.push(conv);
  }

  return groups.filter((g) => g.items.length > 0);
}

export default function Sidebar({
  open,
  onClose,
  conversations,
  activeConversationId,
  searchQuery,
  onSearchChange,
  onNewChat,
  onSelectConversation,
  onRenameConversation,
  onDeleteConversation,
  onOpenAssistants,
  onOpenSettings,
  activePage,
  isDark,
  onToggleTheme,
  userName = 'MiniGPT User',
  userEmail = 'Personal Workspace',
  isLoadingList,
}) {
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');

  const grouped = useMemo(() => groupByDate(conversations), [conversations]);

  const startRename = (conv, e) => {
    e.stopPropagation();
    setEditingId(conv.id);
    setEditingTitle(conv.title || '');
  };

  const commitRename = () => {
    if (editingId && editingTitle.trim()) {
      onRenameConversation(editingId, editingTitle.trim());
    }
    setEditingId(null);
    setEditingTitle('');
  };

  const cancelRename = () => {
    setEditingId(null);
    setEditingTitle('');
  };

  const userInitial = (userName || 'M').trim().charAt(0).toUpperCase();

  const content = (
    <aside className="surface-sidebar flex flex-col h-full w-[280px] shrink-0 border-r select-none">
      {/* Header / Brand Logo */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--border-subtle)]">
        <button
          onClick={() => {
            onNewChat();
            onClose?.();
          }}
          className="focus-ring rounded-xl"
        >
          <BrandLogo size={32} showWordmark={true} showTagline={true} />
        </button>
        <button
          onClick={onClose}
          className="lg:hidden p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
          aria-label="Close sidebar"
        >
          <PanelLeftClose className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Actions */}
      <div className="p-3 space-y-2.5">
        <button
          onClick={() => {
            onNewChat();
            onClose?.();
          }}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold bg-[#0D9488] hover:bg-[#14B8A6] dark:bg-[#14B8A6] dark:hover:bg-[#22D3EE] text-white dark:text-[#0B1220] transition-all shadow-sm active:scale-[0.99] focus-ring"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>New Chat</span>
        </button>

        {/* Search Conversations */}
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search conversations..."
            aria-label="Search conversations"
            className="w-full pl-9 pr-8 py-2 rounded-xl text-xs bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[#14B8A6]/60 dark:focus:border-[#22D3EE]/50 transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Custom Assistants Quick Button */}
      <div className="px-3 pb-2">
        <button
          onClick={() => {
            onOpenAssistants();
            onClose?.();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--text-soft)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors focus-ring"
        >
          <Bot className="w-4 h-4 text-[#8B5CF6]" />
          <span>Custom Assistants</span>
        </button>
      </div>

      {/* Conversation History */}
      <div className="flex-1 overflow-y-auto px-3 py-1 space-y-4">
        {isLoadingList ? (
          <div className="space-y-2 px-1 pt-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-9 rounded-xl bg-[var(--bg-elevated)] animate-pulse opacity-60" />
            ))}
          </div>
        ) : grouped.length === 0 ? (
          <div className="text-center px-3 py-10">
            <MessageSquare className="w-6 h-6 mx-auto mb-2 text-[var(--text-muted)] opacity-45" />
            <p className="text-xs text-[var(--text-muted)]">
              {searchQuery ? 'No matching conversations.' : 'Your conversations will appear here.'}
            </p>
          </div>
        ) : (
          grouped.map((group) => (
            <div key={group.label}>
              <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((conv) => {
                  const isActive = conv.id === activeConversationId && activePage === 'chat';
                  const isEditing = editingId === conv.id;

                  return (
                    <div
                      key={conv.id}
                      onClick={() => {
                        if (!isEditing) {
                          onSelectConversation(conv.id);
                          onClose?.();
                        }
                      }}
                      className={`group flex items-center gap-2 px-2.5 py-2 rounded-xl text-[13px] cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#14B8A6]/12 text-[#0D9488] dark:text-[#22D3EE] font-medium'
                          : 'text-[var(--text-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />

                      {isEditing ? (
                        <div className="flex-1 flex items-center gap-1 min-w-0" onClick={(e) => e.stopPropagation()}>
                          <input
                            autoFocus
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename();
                              if (e.key === 'Escape') cancelRename();
                            }}
                            className="flex-1 min-w-0 bg-[var(--bg-primary)] border border-[#14B8A6]/50 rounded-md px-1.5 py-0.5 text-xs text-[var(--text-primary)] outline-none"
                          />
                          <button
                            onClick={commitRename}
                            className="p-0.5 text-[#14B8A6] hover:opacity-80"
                            aria-label="Save title"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={cancelRename}
                            className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            aria-label="Cancel rename"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="flex-1 truncate">{conv.title || 'New Chat'}</span>
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                            <button
                              onClick={(e) => startRename(conv, e)}
                              className="p-1 rounded-lg hover:bg-[var(--bg-primary)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              title="Rename conversation"
                              aria-label="Rename conversation"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteConversation(conv);
                              }}
                              className="p-1 rounded-lg hover:bg-red-500/15 text-[var(--text-muted)] hover:text-red-500 dark:hover:text-red-400"
                              title="Delete conversation"
                              aria-label="Delete conversation"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Footer: Settings, Theme Switcher & User Profile */}
      <div className="p-3 border-t border-[var(--border-subtle)] space-y-1.5">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              onOpenSettings();
              onClose?.();
            }}
            className={`flex-1 flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors focus-ring ${
              activePage === 'settings'
                ? 'bg-[#14B8A6]/12 text-[#0D9488] dark:text-[#22D3EE]'
                : 'text-[var(--text-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Settings</span>
          </button>

          <button
            onClick={onToggleTheme}
            className="p-2 rounded-xl text-[var(--text-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors focus-ring"
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label="Switch theme"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        {/* User Profile */}
        <button
          onClick={() => {
            onOpenSettings();
            onClose?.();
          }}
          className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-[var(--bg-elevated)] transition-colors text-left focus-ring"
        >
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#14B8A6] via-[#3B82F6] to-[#8B5CF6] text-white font-bold text-xs flex items-center justify-center shrink-0">
            {userInitial}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
              {userName}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] truncate">{userEmail}</div>
          </div>
        </button>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <div className="hidden lg:block h-full">{content}</div>

      {/* Mobile slide-over drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px] animate-fade-in"
            onClick={onClose}
          />
          <div className="relative z-10 h-full shadow-2xl animate-fade-in">{content}</div>
        </div>
      )}
    </>
  );
}
