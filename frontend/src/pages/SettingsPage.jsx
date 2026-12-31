import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Sliders,
  Palette,
  Cpu,
  Shield,
  Info,
  Sun,
  Moon,
  Monitor,
  Trash2,
  Check,
  AlertTriangle,
  CheckCircle2,
  Menu,
  Save,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';

const TABS = [
  { id: 'general', label: 'General', icon: Sliders },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'ai', label: 'AI Settings', icon: Cpu },
  { id: 'privacy', label: 'Data & Privacy', icon: Shield },
  { id: 'about', label: 'About', icon: Info },
];

const LANGUAGES = ['English', 'Auto', 'Hindi', 'Spanish', 'French', 'German', 'Japanese', 'Telugu', 'Tamil'];

export default function SettingsPage({
  settings,
  assistants = [],
  conversationsCount = 0,
  theme,
  onSetTheme,
  apiKeyConfigured,
  backendOnline,
  version = '1.0.0',
  onSaveSettings,
  onClearAllConversations,
  onBackToChat,
  onOpenSidebar,
  onToast,
}) {
  const [activeTab, setActiveTab] = useState('general');
  const [form, setForm] = useState({
    default_assistant: settings.default_assistant || 'general',
    default_model: settings.default_model || 'gemini-3.8-flash',
    language: settings.language || 'English',
    custom_system_prompt: settings.custom_system_prompt || '',
    response_style: settings.response_style || 'balanced',
    temperature: settings.temperature ?? 0.7,
    user_name: settings.user_name || 'MiniGPT User',
    user_email: settings.user_email || 'Personal Workspace',
  });
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    setForm({
      default_assistant: settings.default_assistant || 'general',
      default_model: settings.default_model || 'gemini-3.8-flash',
      language: settings.language || 'English',
      custom_system_prompt: settings.custom_system_prompt || '',
      response_style: settings.response_style || 'balanced',
      temperature: settings.temperature ?? 0.7,
      user_name: settings.user_name || 'MiniGPT User',
      user_email: settings.user_email || 'Personal Workspace',
    });
    setDirty(false);
  }, [settings]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveSettings(form);
      setDirty(false);
      onToast?.('Settings saved');
    } catch (err) {
      onToast?.(err.message || 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const models = settings.available_models || [
    { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', description: 'Default flagship Flash model. May occasionally hit temporary high demand.' },
    { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash-Lite', description: 'Verified fastest model (~0.9s). Recommended fallback when 3.8 Flash is busy.' },
    { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', description: 'Verified fast model (~1.0s) with balanced everyday quality.' },
    { id: 'gemini-flash-lite-latest', name: 'Gemini Flash-Lite Latest', description: 'Verified rolling latest Flash-Lite alias for fast streaming.' },
  ];

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      {/* Top Bar */}
      <header className="h-14 sm:h-16 px-3 sm:px-6 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-primary)]/85 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            onClick={onOpenSidebar}
            className="lg:hidden p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            aria-label="Open sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            onClick={onBackToChat}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium text-[var(--text-soft)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors focus-ring"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Chat</span>
          </button>
          <span className="text-[var(--border-strong)]">/</span>
          <h1 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">Settings</h1>
        </div>

        {(activeTab === 'general' || activeTab === 'ai') && (
          <button
            onClick={handleSave}
            disabled={saving || !dirty}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all focus-ring ${
              dirty
                ? 'bg-[#0D9488] hover:bg-[#14B8A6] dark:bg-[#14B8A6] dark:hover:bg-[#22D3EE] text-white dark:text-[#0B1220] shadow-sm'
                : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] opacity-65 cursor-not-allowed'
            }`}
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        )}
      </header>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {/* Tabs */}
          <div className="flex overflow-x-auto gap-1.5 pb-2 mb-6 border-b border-[var(--border-subtle)]">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-colors focus-ring ${
                    active
                      ? 'bg-[#14B8A6]/12 text-[#0D9488] dark:text-[#22D3EE]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* GENERAL */}
          {activeTab === 'general' && (
            <div className="space-y-5 animate-fade-up">
              <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-5">
                <div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">Profile & Preferences</h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Personalize your MiniGPT workspace, default assistant, and preferred language.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-soft)] mb-1.5">
                      Display Name
                    </label>
                    <input
                      value={form.user_name}
                      onChange={(e) => updateField('user_name', e.target.value)}
                      maxLength={80}
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[#14B8A6]/60"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-soft)] mb-1.5">
                      Workspace Label
                    </label>
                    <input
                      value={form.user_email}
                      onChange={(e) => updateField('user_email', e.target.value)}
                      maxLength={120}
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[#14B8A6]/60"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-soft)] mb-1.5">
                      Default AI Assistant
                    </label>
                    <select
                      value={form.default_assistant}
                      onChange={(e) => updateField('default_assistant', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[#14B8A6]/60"
                    >
                      {assistants.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--text-soft)] mb-1.5">
                      Language Preference
                    </label>
                    <select
                      value={form.language}
                      onChange={(e) => updateField('language', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[#14B8A6]/60"
                    >
                      {LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang === 'Auto' ? 'Auto (Match my message)' : lang}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* System Status Card */}
              <div className="surface-card rounded-2xl p-5 sm:p-6">
                <h3 className="text-sm font-bold text-[var(--text-primary)] mb-3">
                  Application Status
                </h3>
                <div className="space-y-2.5 text-xs sm:text-sm">
                  <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
                    <span className="text-[var(--text-muted)]">Backend API Server</span>
                    <span
                      className={`inline-flex items-center gap-1.5 font-medium ${
                        backendOnline ? 'text-[#0D9488] dark:text-[#22D3EE]' : 'text-red-500'
                      }`}
                    >
                      {backendOnline ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <AlertTriangle className="w-4 h-4" />
                      )}
                      {backendOnline ? 'Connected' : 'Offline'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-[var(--border-subtle)]">
                    <span className="text-[var(--text-muted)]">Gemini API Key</span>
                    <span
                      className={`inline-flex items-center gap-1.5 font-medium ${
                        apiKeyConfigured ? 'text-[#0D9488] dark:text-[#22D3EE]' : 'text-amber-500'
                      }`}
                    >
                      {apiKeyConfigured ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <AlertTriangle className="w-4 h-4" />
                      )}
                      {apiKeyConfigured ? 'Configured securely on backend' : 'Not configured in backend/.env'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="text-[var(--text-muted)]">Saved Conversations</span>
                    <span className="font-semibold text-[var(--text-primary)]">{conversationsCount}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* APPEARANCE */}
          {activeTab === 'appearance' && (
            <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-5 animate-fade-up">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">Appearance</h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Switch between MiniGPT&apos;s Premium Dark Mode, crisp Light Mode, or follow your device theme.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {[
                  {
                    id: 'dark',
                    label: 'Dark Mode',
                    desc: 'Deep navy slate with cyan & teal accents',
                    icon: Moon,
                    preview: 'bg-[#0B1220] border-[#1E293B]',
                    bar: 'bg-[#172337]',
                    accent: 'bg-[#22D3EE]',
                  },
                  {
                    id: 'light',
                    label: 'Light Mode',
                    desc: 'Clean white workspace with teal highlights',
                    icon: Sun,
                    preview: 'bg-[#F8FAFC] border-[#CBD5E1]',
                    bar: 'bg-white',
                    accent: 'bg-[#0D9488]',
                  },
                  {
                    id: 'system',
                    label: 'System',
                    desc: 'Automatically match your OS appearance',
                    icon: Monitor,
                    preview: 'bg-gradient-to-br from-[#0B1220] via-[#111B2D] to-[#F8FAFC] border-[#94A3B8]/40',
                    bar: 'bg-[#14B8A6]/40',
                    accent: 'bg-[#8B5CF6]',
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = theme === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => onSetTheme(item.id)}
                      className={`p-3.5 rounded-2xl border text-left transition-all focus-ring ${
                        active
                          ? 'border-[#14B8A6] bg-[#14B8A6]/8 ring-1 ring-[#14B8A6]/40'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className={`h-20 rounded-xl border p-2.5 flex flex-col justify-between mb-3 ${item.preview}`}>
                        <div className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${item.accent}`} />
                          <span className={`h-1.5 w-10 rounded-full ${item.bar}`} />
                        </div>
                        <div className="space-y-1.5">
                          <div className={`h-2 w-3/4 rounded-full ${item.bar}`} />
                          <div className={`h-2 w-1/2 rounded-full ${item.bar}`} />
                        </div>
                      </div>
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                          <Icon className="w-4 h-4" />
                          {item.label}
                        </span>
                        {active && <Check className="w-4 h-4 text-[#0D9488] dark:text-[#22D3EE]" />}
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] leading-snug">{item.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* AI SETTINGS */}
          {activeTab === 'ai' && (
            <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-6 animate-fade-up">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">AI Configuration</h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Powered by the official Google GenAI SDK and Gemini models.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-soft)] mb-2">
                  Default Gemini Model
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {models.map((m) => {
                    const active = form.default_model === m.id;
                    return (
                      <button
                        type="button"
                        key={m.id}
                        onClick={() => updateField('default_model', m.id)}
                        className={`p-3.5 rounded-2xl border text-left transition-all focus-ring ${
                          active
                            ? 'border-[#14B8A6] bg-[#14B8A6]/10'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-semibold text-[var(--text-primary)]">
                            {m.name}
                          </span>
                          {active && <Check className="w-4 h-4 text-[#0D9488] dark:text-[#22D3EE]" />}
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                          {m.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-soft)] mb-2">
                  Response Preference
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { id: 'concise', label: 'Concise', desc: 'Short & direct' },
                    { id: 'balanced', label: 'Balanced', desc: 'Adaptive depth' },
                    { id: 'detailed', label: 'Detailed', desc: 'In-depth & thorough' },
                  ].map((s) => (
                    <button
                      type="button"
                      key={s.id}
                      onClick={() => updateField('response_style', s.id)}
                      className={`p-3 rounded-xl border text-center transition-all focus-ring ${
                        form.response_style === s.id
                          ? 'border-[#14B8A6] bg-[#14B8A6]/10 text-[#0D9488] dark:text-[#22D3EE]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-primary)] text-[var(--text-soft)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="text-xs font-semibold">{s.label}</div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{s.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[var(--text-soft)]">
                    Creativity (Temperature)
                  </label>
                  <span className="text-xs font-mono font-semibold text-[#0D9488] dark:text-[#22D3EE]">
                    {Number(form.temperature).toFixed(1)}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="2"
                  step="0.1"
                  value={form.temperature}
                  onChange={(e) => updateField('temperature', parseFloat(e.target.value))}
                  className="w-full accent-[#14B8A6]"
                />
                <div className="flex justify-between text-[11px] text-[var(--text-muted)] mt-1">
                  <span>0.0 (More Focused)</span>
                  <span>1.0 (Balanced)</span>
                  <span>2.0 (More Creative)</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-soft)] mb-1.5">
                  Custom Global System Prompt
                </label>
                <textarea
                  rows={4}
                  maxLength={4000}
                  value={form.custom_system_prompt}
                  onChange={(e) => updateField('custom_system_prompt', e.target.value)}
                  placeholder="Optional instructions added to every conversation (e.g., 'Always show examples in Python 3.12' or 'Explain concepts simply for a beginner')."
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[#14B8A6]/60 resize-y leading-relaxed"
                />
                <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                  Combined automatically with the active Assistant Mode prompt.
                </p>
              </div>
            </div>
          )}

          {/* DATA & PRIVACY */}
          {activeTab === 'privacy' && (
            <div className="space-y-5 animate-fade-up">
              <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-3">
                <h2 className="text-base font-bold text-[var(--text-primary)]">Data Management & Security</h2>
                <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                  All of your conversations, custom assistants, and settings are stored locally in your
                  SQLite database (<code className="font-mono text-xs px-1.5 py-0.5 rounded bg-[var(--bg-elevated)]">backend/minigpt.db</code>).
                  Your Google Gemini API key is kept strictly on the backend server via environment variables
                  and is never exposed to the browser.
                </p>
              </div>

              <div className="surface-card rounded-2xl p-5 sm:p-6 border-red-500/25">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">Clear All Chat History</h3>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      Permanently delete all {conversationsCount} saved conversation{conversationsCount === 1 ? '' : 's'} and messages from SQLite. This cannot be undone.
                    </p>
                  </div>
                  <button
                    onClick={onClearAllConversations}
                    disabled={conversationsCount === 0}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors disabled:opacity-45 disabled:cursor-not-allowed shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Clear History</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ABOUT */}
          {activeTab === 'about' && (
            <div className="surface-card rounded-2xl p-8 flex flex-col items-center text-center animate-fade-up">
              <div className="relative mb-4">
                <div
                  className="absolute -inset-4 rounded-full blur-2xl opacity-25 pointer-events-none"
                  style={{
                    background: 'radial-gradient(circle, #22D3EE 0%, #14B8A6 50%, #8B5CF6 100%)',
                  }}
                />
                <BrandLogo size={76} showWordmark={false} className="relative" />
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
                Mini<span className="text-[#0D9488] dark:text-[#22D3EE]">GPT</span>
              </h2>
              <p className="text-xs font-semibold tracking-[0.2em] uppercase text-[var(--text-muted)] mt-1">
                Chat • Learn • Create
              </p>
              <div className="mt-4 inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-[#14B8A6]/10 text-[#0D9488] dark:text-[#22D3EE] border border-[#14B8A6]/25">
                Version {version}
              </div>
              <p className="mt-5 text-sm text-[var(--text-muted)] max-w-md leading-relaxed">
                A fast, modern, and private personal AI chatbot built with React, Vite, Tailwind CSS,
                FastAPI, SQLite, and Google&apos;s official Gemini GenAI SDK with real-time streaming responses.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-[var(--text-soft)]">
                {['React', 'Tailwind CSS', 'FastAPI', 'SQLite', 'Google Gemini', 'SSE Streaming'].map((tech) => (
                  <span
                    key={tech}
                    className="px-3 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
