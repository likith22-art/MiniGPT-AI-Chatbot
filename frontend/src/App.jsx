import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw, ArrowDown } from 'lucide-react';
import { useTheme } from './hooks/useTheme';
import { useSettings } from './hooks/useSettings';
import { useChat } from './hooks/useChat';
import LoadingScreen from './components/LoadingScreen';
import Sidebar from './components/Sidebar';
import ChatHeader from './components/ChatHeader';
import WelcomeScreen from './components/WelcomeScreen';
import MessageBubble from './components/MessageBubble';
import ChatInput from './components/ChatInput';
import AssistantsModal from './components/AssistantsModal';
import ConfirmModal from './components/ConfirmModal';
import Toast from './components/Toast';
import SettingsPage from './pages/SettingsPage';

export default function App() {
  const { theme, isDark, setTheme, toggleTheme } = useTheme();
  const [showSplash, setShowSplash] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activePage, setActivePage] = useState('chat'); // chat | settings
  const [assistantsModalOpen, setAssistantsModalOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [toast, setToast] = useState(null);
  const [confirmState, setConfirmState] = useState({ open: false });
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const toastTimerRef = useRef(null);
  const scrollRef = useRef(null);
  const shouldAutoScrollRef = useRef(true);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const {
    settings,
    assistants,
    health,
    backendOnline,
    loading: settingsLoading,
    reload: reloadSettings,
    saveSettings,
    createAssistant,
    updateAssistant,
    deleteAssistant,
  } = useSettings();

  const chat = useChat({
    defaultAssistant: settings.default_assistant,
    defaultModel: settings.default_model,
    onToast: showToast,
  });

  // Smooth branded loading screen on initial boot
  useEffect(() => {
    if (!settingsLoading) {
      const t = setTimeout(() => setShowSplash(false), 550);
      return () => clearTimeout(t);
    }
  }, [settingsLoading]);

  // Auto-scroll to latest message during streaming unless user scrolled up
  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    shouldAutoScrollRef.current = distanceFromBottom < 120;
    setShowScrollBottom(distanceFromBottom > 260);
  }, []);

  const scrollToBottom = useCallback((smooth = true) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
    shouldAutoScrollRef.current = true;
    setShowScrollBottom(false);
  }, []);

  useEffect(() => {
    if (activePage === 'chat' && shouldAutoScrollRef.current) {
      scrollToBottom(false);
    }
  }, [chat.messages, activePage, scrollToBottom]);

  const handleSend = useCallback(() => {
    const text = draft.trim();
    if (!text || chat.isStreaming) return;
    setDraft('');
    setActivePage('chat');
    shouldAutoScrollRef.current = true;
    chat.sendMessage(text);
  }, [draft, chat]);

  const handleSelectSuggestion = useCallback(
    (prompt, assistantId) => {
      if (assistantId) {
        chat.setConversationAssistant(assistantId);
      }
      setActivePage('chat');
      shouldAutoScrollRef.current = true;
      chat.sendMessage(prompt);
    },
    [chat]
  );

  const handleDeleteConversationRequest = useCallback(
    (conv) => {
      setConfirmState({
        open: true,
        title: 'Delete Conversation?',
        description: `Are you sure you want to permanently delete "${conv.title || 'New Chat'}"? This cannot be undone.`,
        confirmLabel: 'Delete',
        destructive: true,
        onConfirm: async () => {
          setConfirmState({ open: false });
          await chat.deleteConversation(conv.id);
        },
      });
    },
    [chat]
  );

  const handleClearAllRequest = useCallback(() => {
    setConfirmState({
      open: true,
      title: 'Clear All Conversations?',
      description: 'This will permanently erase every saved conversation and message from your MiniGPT database.',
      confirmLabel: 'Clear Everything',
      destructive: true,
      onConfirm: async () => {
        setConfirmState({ open: false });
        await chat.clearAllConversations();
      },
    });
  }, [chat]);

  const apiKeyConfigured = health ? Boolean(health.api_key_configured) : Boolean(settings.api_key_configured);

  // Identify the last assistant message index for showing Regenerate
  let lastModelIndex = -1;
  for (let i = chat.messages.length - 1; i >= 0; i -= 1) {
    if (chat.messages[i].role === 'model') {
      lastModelIndex = i;
      break;
    }
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[var(--bg-primary)] text-[var(--text-primary)]">
      {showSplash && (
        <LoadingScreen
          statusText={settingsLoading ? 'Connecting to MiniGPT...' : 'Ready to chat!'}
        />
      )}

      {/* Left Sidebar */}
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        conversations={chat.conversations}
        activeConversationId={chat.activeConversationId}
        searchQuery={chat.searchQuery}
        onSearchChange={chat.setSearchQuery}
        onNewChat={() => {
          chat.startNewChat();
          setActivePage('chat');
        }}
        onSelectConversation={(id) => {
          setActivePage('chat');
          shouldAutoScrollRef.current = true;
          chat.selectConversation(id);
        }}
        onRenameConversation={chat.renameConversation}
        onDeleteConversation={handleDeleteConversationRequest}
        onOpenAssistants={() => setAssistantsModalOpen(true)}
        onOpenSettings={() => setActivePage('settings')}
        activePage={activePage}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        userName={settings.user_name}
        userEmail={settings.user_email}
        isLoadingList={chat.isLoadingList}
      />

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {activePage === 'settings' ? (
          <SettingsPage
            settings={settings}
            assistants={assistants}
            conversationsCount={chat.conversations.length}
            theme={theme}
            onSetTheme={setTheme}
            apiKeyConfigured={apiKeyConfigured}
            backendOnline={backendOnline}
            version={health?.version || '1.0.0'}
            onSaveSettings={saveSettings}
            onClearAllConversations={handleClearAllRequest}
            onBackToChat={() => setActivePage('chat')}
            onOpenSidebar={() => setSidebarOpen(true)}
            onToast={showToast}
          />
        ) : (
          <>
            <ChatHeader
              conversationTitle={chat.activeConversation?.title}
              assistants={assistants}
              selectedAssistantId={chat.selectedAssistantId}
              onSelectAssistant={chat.setConversationAssistant}
              onOpenAssistantsModal={() => setAssistantsModalOpen(true)}
              selectedModel={chat.selectedModel}
              availableModels={settings.available_models}
              onSelectModel={chat.setConversationModel}
              isDark={isDark}
              onToggleTheme={toggleTheme}
              onOpenSidebar={() => setSidebarOpen(true)}
              onNewChat={() => chat.startNewChat()}
              apiKeyConfigured={apiKeyConfigured}
              backendOnline={backendOnline}
              onOpenSettings={() => setActivePage('settings')}
            />

            {/* Helpful Setup Banners */}
            {!backendOnline && (
              <div className="mx-3 sm:mx-6 mt-3 px-4 py-2.5 rounded-2xl border border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-200 text-xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Cannot connect to the MiniGPT backend server. Make sure FastAPI is running on port 8000.
                  </span>
                </div>
                <button
                  onClick={() => {
                    reloadSettings();
                    chat.refreshConversations();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 font-semibold shrink-0"
                >
                  <RefreshCw className="w-3 h-3" /> Retry
                </button>
              </div>
            )}

            {backendOnline && !apiKeyConfigured && (
              <div className="mx-3 sm:mx-6 mt-3 px-4 py-2.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200 text-xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
                  <span>
                    <strong>API Key Setup Needed:</strong> Copy <code className="font-mono px-1 rounded bg-black/10 dark:bg-white/10">backend/.env.example</code> to <code className="font-mono px-1 rounded bg-black/10 dark:bg-white/10">backend/.env</code>, add your <code className="font-mono px-1 rounded bg-black/10 dark:bg-white/10">GEMINI_API_KEY</code>, and restart the backend.
                  </span>
                </div>
                <button
                  onClick={reloadSettings}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 font-semibold shrink-0"
                >
                  <RefreshCw className="w-3 h-3" /> Recheck
                </button>
              </div>
            )}

            {/* Chat Scroll Area */}
            <div className="relative flex-1 overflow-y-auto" ref={scrollRef} onScroll={handleScroll}>
              {chat.isLoadingChat ? (
                <div className="flex-1 h-full flex items-center justify-center p-10">
                  <div className="flex flex-col items-center gap-3 text-[var(--text-muted)] text-sm">
                    <div className="w-8 h-8 rounded-full border-2 border-[#14B8A6]/30 border-t-[#14B8A6] animate-spin" />
                    <span>Loading conversation...</span>
                  </div>
                </div>
              ) : chat.messages.length === 0 ? (
                <div className="min-h-full flex flex-col">
                  <WelcomeScreen
                    onSelectPrompt={handleSelectSuggestion}
                    assistants={assistants}
                    selectedAssistantId={chat.selectedAssistantId}
                    onSelectAssistant={chat.setConversationAssistant}
                  />
                </div>
              ) : (
                <div className="max-w-3xl mx-auto px-3 sm:px-6 py-6 sm:py-8 space-y-6">
                  {chat.messages.map((msg, idx) => (
                    <MessageBubble
                      key={msg.id}
                      message={msg}
                      isDark={isDark}
                      isLastModel={idx === lastModelIndex}
                      isStreaming={chat.isStreaming}
                      userName={settings.user_name || 'You'}
                      availableModels={settings.available_models}
                      onRegenerate={() => chat.regenerateLastResponse()}
                      onRetryWithModel={(modelId) => chat.regenerateLastResponse(modelId)}
                      onFeedback={chat.updateFeedback}
                      onCopySuccess={() => showToast('Copied to clipboard')}
                    />
                  ))}
                  <div className="h-2" />
                </div>
              )}

              {/* Scroll-to-bottom Floating Button */}
              {showScrollBottom && chat.messages.length > 0 && (
                <button
                  onClick={() => scrollToBottom(true)}
                  className="sticky bottom-3 left-1/2 -translate-x-1/2 w-9 h-9 rounded-full surface-popover flex items-center justify-center text-[var(--text-primary)] hover:border-[#14B8A6] transition-all z-10"
                  title="Scroll to latest message"
                  aria-label="Scroll to bottom"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Bottom Chat Composer */}
            <ChatInput
              value={draft}
              onChange={setDraft}
              onSend={handleSend}
              onStop={chat.stopGeneration}
              isStreaming={chat.isStreaming}
              disabled={!backendOnline}
              placeholder={
                backendOnline
                  ? 'Ask MiniGPT anything...'
                  : 'Waiting for backend server to come online...'
              }
            />
          </>
        )}
      </main>

      {/* Custom Assistants Modal */}
      <AssistantsModal
        open={assistantsModalOpen}
        assistants={assistants}
        selectedAssistantId={chat.selectedAssistantId}
        onSelectAssistant={chat.setConversationAssistant}
        onCreateAssistant={createAssistant}
        onUpdateAssistant={updateAssistant}
        onDeleteAssistant={deleteAssistant}
        onClose={() => setAssistantsModalOpen(false)}
        onToast={showToast}
      />

      {/* Delete / Clear Confirmation Modal */}
      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        destructive={confirmState.destructive}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState({ open: false })}
      />

      {/* Toast Notifications */}
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
