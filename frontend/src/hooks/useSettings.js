import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';

const FALLBACK_SETTINGS = {
  default_assistant: 'general',
  default_model: 'gemini-3.8-flash',
  language: 'English',
  custom_system_prompt: '',
  response_style: 'balanced',
  temperature: 0.7,
  user_name: 'MiniGPT User',
  user_email: 'Personal Workspace',
  available_models: [
    {
      id: 'gemini-3.8-flash',
      name: 'Gemini 3.8 Flash',
      description: 'Default flagship Flash model. May occasionally hit temporary high demand.',
    },
    {
      id: 'gemini-3.1-flash-lite',
      name: 'Gemini 3.1 Flash-Lite',
      description: 'Verified fastest model (~0.9s). Recommended fallback when 3.8 Flash is busy.',
    },
    {
      id: 'gemini-3.5-flash-lite',
      name: 'Gemini 3.5 Flash-Lite',
      description: 'Verified fast model (~1.0s) with balanced everyday quality.',
    },
    {
      id: 'gemini-flash-lite-latest',
      name: 'Gemini Flash-Lite Latest',
      description: 'Verified rolling latest Flash-Lite alias for fast streaming.',
    },
  ],
  api_key_configured: true,
};

export function useSettings() {
  const [settings, setSettings] = useState(FALLBACK_SETTINGS);
  const [assistants, setAssistants] = useState([]);
  const [health, setHealth] = useState(null);
  const [backendOnline, setBackendOnline] = useState(true);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    try {
      const [h, s, a] = await Promise.all([
        api.health(),
        api.getSettings(),
        api.listAssistants(),
      ]);
      setHealth(h);
      setSettings((prev) => ({ ...prev, ...s }));
      setAssistants(a);
      setBackendOnline(true);
    } catch {
      setBackendOnline(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const saveSettings = useCallback(async (patch) => {
    const updated = await api.updateSettings(patch);
    setSettings((prev) => ({ ...prev, ...updated }));
    return updated;
  }, []);

  const createAssistant = useCallback(async (payload) => {
    const created = await api.createAssistant(payload);
    setAssistants((prev) => [...prev, created]);
    return created;
  }, []);

  const updateAssistant = useCallback(async (id, payload) => {
    const updated = await api.updateAssistant(id, payload);
    setAssistants((prev) => prev.map((a) => (a.id === id ? updated : a)));
    return updated;
  }, []);

  const deleteAssistant = useCallback(async (id) => {
    await api.deleteAssistant(id);
    setAssistants((prev) => prev.filter((a) => a.id !== id));
  }, []);

  return {
    settings,
    assistants,
    health,
    backendOnline,
    loading,
    reload: loadAll,
    saveSettings,
    createAssistant,
    updateAssistant,
    deleteAssistant,
  };
}
