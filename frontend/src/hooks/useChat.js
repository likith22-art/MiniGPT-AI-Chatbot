import { useCallback, useEffect, useRef, useState } from 'react';
import { api, streamChat } from '../services/api';

const ACTIVE_CONV_KEY = 'minigpt-active-conversation';

function generateId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function useChat({ defaultAssistant = 'general', defaultModel = 'gemini-3.8-flash', onToast }) {
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAssistantId, setSelectedAssistantId] = useState(defaultAssistant);
  const [selectedModel, setSelectedModel] = useState(defaultModel);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isLoadingChat, setIsLoadingChat] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [chatError, setChatError] = useState(null);

  const abortRef = useRef(null);
  const streamMetaRef = useRef({ stream_id: null, conversation_id: null, assistant_message_id: null });
  const sendingRef = useRef(false);
  const initialRestoredRef = useRef(false);
  const selectedModelRef = useRef(defaultModel || 'gemini-3.8-flash');
  const selectedAssistantRef = useRef(defaultAssistant || 'general');

  // Always keep refs synced synchronously to eliminate stale closure mismatches
  useEffect(() => {
    selectedModelRef.current = selectedModel;
  }, [selectedModel]);

  useEffect(() => {
    selectedAssistantRef.current = selectedAssistantId;
  }, [selectedAssistantId]);

  // Keep draft assistant/model synced with settings when not inside an existing chat
  useEffect(() => {
    if (!activeConversationId) {
      const nextAssistant = defaultAssistant || 'general';
      selectedAssistantRef.current = nextAssistant;
      setSelectedAssistantId(nextAssistant);
    }
  }, [defaultAssistant, activeConversationId]);

  useEffect(() => {
    if (!activeConversationId && defaultModel) {
      selectedModelRef.current = defaultModel;
      setSelectedModel(defaultModel);
    }
  }, [defaultModel, activeConversationId]);

  const fetchConversations = useCallback(async (query = '') => {
    try {
      const data = await api.listConversations(query);
      setConversations(data);
      return data;
    } catch {
      return [];
    } finally {
      setIsLoadingList(false);
    }
  }, []);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchConversations(searchQuery);
    }, searchQuery ? 200 : 0);
    return () => clearTimeout(timer);
  }, [searchQuery, fetchConversations]);

  const selectConversation = useCallback(async (id) => {
    if (!id) return;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsStreaming(false);
    setChatError(null);
    setIsLoadingChat(true);
    try {
      const detail = await api.getConversation(id);
      setActiveConversationId(detail.id);
      setActiveConversation(detail);
      setMessages(detail.messages || []);
      const convAssistant = detail.assistant_id || 'general';
      selectedAssistantRef.current = convAssistant;
      setSelectedAssistantId(convAssistant);
      const convModel = detail.model || defaultModel || 'gemini-3.8-flash';
      selectedModelRef.current = convModel;
      setSelectedModel(convModel);
      try {
        localStorage.setItem(ACTIVE_CONV_KEY, detail.id);
      } catch {
        // ignore
      }
    } catch (err) {
      setChatError(err.message || 'Could not load conversation.');
      try {
        localStorage.removeItem(ACTIVE_CONV_KEY);
      } catch {
        // ignore
      }
    } finally {
      setIsLoadingChat(false);
    }
  }, []);

  // Restore last active conversation on page refresh
  useEffect(() => {
    if (initialRestoredRef.current) return;
    initialRestoredRef.current = true;
    try {
      const savedId = localStorage.getItem(ACTIVE_CONV_KEY);
      if (savedId) {
        selectConversation(savedId);
      }
    } catch {
      // ignore
    }
  }, [selectConversation]);

  const startNewChat = useCallback((assistantOverride) => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsStreaming(false);
    setChatError(null);
    setActiveConversationId(null);
    setActiveConversation(null);
    setMessages([]);
    const nextAssistant = assistantOverride || defaultAssistant || 'general';
    const nextModel = defaultModel || 'gemini-3.8-flash';
    selectedAssistantRef.current = nextAssistant;
    selectedModelRef.current = nextModel;
    setSelectedAssistantId(nextAssistant);
    setSelectedModel(nextModel);
    try {
      localStorage.removeItem(ACTIVE_CONV_KEY);
    } catch {
      // ignore
    }
  }, [defaultAssistant, defaultModel]);

  const upsertConversationInList = useCallback((conv) => {
    if (!conv || !conv.id) return;
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === conv.id);
      const next = exists
        ? prev.map((c) => (c.id === conv.id ? { ...c, ...conv } : c))
        : [conv, ...prev];
      return [...next].sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
    });
  }, []);

  const stopGeneration = useCallback(() => {
    const meta = streamMetaRef.current;
    if (meta.stream_id || meta.conversation_id) {
      api.stopStream({ stream_id: meta.stream_id, conversation_id: meta.conversation_id });
    }
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsStreaming(false);
    sendingRef.current = false;
    setMessages((prev) =>
      prev.map((m) =>
        m.isStreaming
          ? {
              ...m,
              isStreaming: false,
              stopped: true,
              content: m.content || '_Response stopped._',
            }
          : m
      )
    );
  }, []);

  const sendMessage = useCallback(
    async (rawText, { regenerate = false, modelOverride = null } = {}) => {
      const text = (rawText || '').trim();
      if (!regenerate && !text) return;
      if (sendingRef.current || isStreaming) return;

      sendingRef.current = true;
      setIsStreaming(true);
      setChatError(null);

      // Use explicit override or latest synchronous ref value so UI & backend never mismatch
      const activeModelId = modelOverride || selectedModelRef.current || selectedModel;
      const activeAssistantId = selectedAssistantRef.current || selectedAssistantId;

      if (modelOverride) {
        selectedModelRef.current = modelOverride;
        setSelectedModel(modelOverride);
      }

      const tempUserId = `temp-user-${generateId()}`;
      const tempAssistantId = `temp-model-${generateId()}`;
      const nowIso = new Date().toISOString();

      if (regenerate) {
        setMessages((prev) => {
          const copy = [...prev];
          if (copy.length > 0 && copy[copy.length - 1].role === 'model') {
            copy.pop();
          }
          return [
            ...copy,
            {
              id: tempAssistantId,
              conversation_id: activeConversationId,
              role: 'model',
              content: '',
              model: activeModelId,
              created_at: nowIso,
              isStreaming: true,
            },
          ];
        });
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: tempUserId,
            conversation_id: activeConversationId,
            role: 'user',
            content: text,
            created_at: nowIso,
          },
          {
            id: tempAssistantId,
            conversation_id: activeConversationId,
            role: 'model',
            content: '',
            model: activeModelId,
            created_at: nowIso,
            isStreaming: true,
          },
        ]);
      }

      const controller = new AbortController();
      abortRef.current = controller;
      streamMetaRef.current = { stream_id: null, conversation_id: activeConversationId, assistant_message_id: null };

      let currentAssistantId = tempAssistantId;
      let receivedAnyError = false;
      let lastSuggestedModels = [];
      let lastErrorModel = activeModelId;

      try {
        await streamChat({
          payload: {
            conversation_id: activeConversationId || undefined,
            message: regenerate ? undefined : text,
            assistant_id: activeAssistantId,
            model: activeModelId,
            regenerate,
            request_id: generateId(),
          },
          signal: controller.signal,
          onMeta: (meta) => {
            streamMetaRef.current = {
              stream_id: meta.stream_id,
              conversation_id: meta.conversation_id,
              assistant_message_id: meta.assistant_message_id,
            };
            currentAssistantId = meta.assistant_message_id || tempAssistantId;
            if (meta.model) {
              lastErrorModel = meta.model;
            }

            if (meta.conversation) {
              setActiveConversationId(meta.conversation.id);
              setActiveConversation(meta.conversation);
              upsertConversationInList(meta.conversation);
              try {
                localStorage.setItem(ACTIVE_CONV_KEY, meta.conversation.id);
              } catch {
                // ignore
              }
            }

            setMessages((prev) =>
              prev.map((m) => {
                if (!regenerate && m.id === tempUserId && meta.user_message) {
                  return meta.user_message;
                }
                if (m.id === tempAssistantId) {
                  return {
                    ...m,
                    id: currentAssistantId,
                    conversation_id: meta.conversation_id,
                    model: meta.model || activeModelId,
                    model_name: meta.model_name,
                  };
                }
                return m;
              })
            );
          },
          onDelta: ({ text: chunk }) => {
            if (!chunk) return;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === currentAssistantId ? { ...m, content: (m.content || '') + chunk } : m
              )
            );
          },
          onError: (errPayload) => {
            receivedAnyError = true;
            const msg = errPayload?.message || 'Unable to generate response right now.';
            lastSuggestedModels = Array.isArray(errPayload?.suggested_models)
              ? errPayload.suggested_models
              : [];
            lastErrorModel = errPayload?.model || lastErrorModel || activeModelId;
            setChatError(msg);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === currentAssistantId
                  ? {
                      ...m,
                      isStreaming: false,
                      error: true,
                      model: lastErrorModel,
                      model_name: errPayload?.model_name,
                      suggested_models: lastSuggestedModels,
                      content: m.content ? m.content : msg,
                    }
                  : m
              )
            );
          },
          onDone: (donePayload) => {
            const finalMsg = donePayload?.assistant_message;
            if (donePayload?.conversation) {
              setActiveConversation(donePayload.conversation);
              upsertConversationInList(donePayload.conversation);
            }
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id === currentAssistantId) {
                  if (finalMsg) {
                    return {
                      ...finalMsg,
                      isStreaming: false,
                      suggested_models: finalMsg.error ? lastSuggestedModels : undefined,
                    };
                  }
                  return {
                    ...m,
                    isStreaming: false,
                    stopped: Boolean(donePayload?.stopped),
                  };
                }
                return m;
              })
            );
          },
        });
      } catch (err) {
        if (err.name === 'AbortError') {
          // User stopped generation intentionally
          return;
        }
        const msg =
          err.message || 'Network connection lost. Please make sure the MiniGPT backend is running.';
        setChatError(msg);
        if (!receivedAnyError) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === currentAssistantId
                ? {
                    ...m,
                    isStreaming: false,
                    error: true,
                    model: activeModelId,
                    content: m.content || msg,
                  }
                : m
            )
          );
        }
      } finally {
        abortRef.current = null;
        sendingRef.current = false;
        setIsStreaming(false);
        fetchConversations(searchQuery);
      }
    },
    [
      activeConversationId,
      fetchConversations,
      isStreaming,
      searchQuery,
      selectedAssistantId,
      selectedModel,
      upsertConversationInList,
    ]
  );

  const regenerateLastResponse = useCallback(
    (modelOverride = null) => {
      if (!activeConversationId || isStreaming) return;
      sendMessage('', { regenerate: true, modelOverride });
    },
    [activeConversationId, isStreaming, sendMessage]
  );

  const renameConversation = useCallback(
    async (id, newTitle) => {
      const clean = (newTitle || '').trim();
      if (!clean) return;
      try {
        const updated = await api.updateConversation(id, { title: clean });
        upsertConversationInList(updated);
        if (activeConversationId === id) {
          setActiveConversation((prev) => (prev ? { ...prev, ...updated } : updated));
        }
        onToast?.('Conversation renamed');
      } catch (err) {
        onToast?.(err.message || 'Failed to rename conversation', 'error');
      }
    },
    [activeConversationId, onToast, upsertConversationInList]
  );

  const deleteConversation = useCallback(
    async (id) => {
      try {
        await api.deleteConversation(id);
        setConversations((prev) => prev.filter((c) => c.id !== id));
        if (activeConversationId === id) {
          startNewChat();
        }
        onToast?.('Conversation deleted');
      } catch (err) {
        onToast?.(err.message || 'Failed to delete conversation', 'error');
      }
    },
    [activeConversationId, onToast, startNewChat]
  );

  const clearAllConversations = useCallback(async () => {
    try {
      await api.clearAllConversations();
      setConversations([]);
      startNewChat();
      onToast?.('All conversations cleared');
    } catch (err) {
      onToast?.(err.message || 'Failed to clear conversations', 'error');
    }
  }, [onToast, startNewChat]);

  const setConversationAssistant = useCallback(
    async (assistantId) => {
      selectedAssistantRef.current = assistantId;
      setSelectedAssistantId(assistantId);
      if (activeConversationId) {
        try {
          const updated = await api.updateConversation(activeConversationId, {
            assistant_id: assistantId,
          });
          setActiveConversation((prev) => (prev ? { ...prev, ...updated } : updated));
          upsertConversationInList(updated);
        } catch {
          // ignore
        }
      }
    },
    [activeConversationId, upsertConversationInList]
  );

  const setConversationModel = useCallback(
    async (modelId) => {
      selectedModelRef.current = modelId;
      setSelectedModel(modelId);
      if (activeConversationId) {
        try {
          const updated = await api.updateConversation(activeConversationId, {
            model: modelId,
          });
          setActiveConversation((prev) => (prev ? { ...prev, ...updated } : updated));
          upsertConversationInList(updated);
        } catch {
          // ignore
        }
      }
    },
    [activeConversationId, upsertConversationInList]
  );

  const updateFeedback = useCallback(
    async (messageId, nextFeedback) => {
      if (!messageId || messageId.startsWith('temp-')) return;
      try {
        const updated = await api.updateFeedback(messageId, nextFeedback);
        setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, feedback: updated.feedback } : m)));
        if (nextFeedback) {
          onToast?.(nextFeedback === 'like' ? 'Thanks for the feedback!' : 'Feedback recorded');
        }
      } catch {
        onToast?.('Could not save feedback', 'error');
      }
    },
    [onToast]
  );

  return {
    conversations,
    activeConversationId,
    activeConversation,
    messages,
    searchQuery,
    setSearchQuery,
    selectedAssistantId,
    selectedModel,
    isLoadingList,
    isLoadingChat,
    isStreaming,
    chatError,
    setChatError,
    selectConversation,
    startNewChat,
    sendMessage,
    stopGeneration,
    regenerateLastResponse,
    renameConversation,
    deleteConversation,
    clearAllConversations,
    setConversationAssistant,
    setConversationModel,
    updateFeedback,
    refreshConversations: () => fetchConversations(searchQuery),
  };
}
