import React, { useEffect, useState } from 'react';
import { X, Plus, Trash2, Pencil, Check, Bot } from 'lucide-react';
import { AssistantIcon, ICON_OPTIONS } from './assistantIcons';

export default function AssistantsModal({
  open,
  assistants = [],
  selectedAssistantId,
  onSelectAssistant,
  onCreateAssistant,
  onUpdateAssistant,
  onDeleteAssistant,
  onClose,
  onToast,
}) {
  const [mode, setMode] = useState('list'); // list | create | edit
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [icon, setIcon] = useState('Sparkles');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode('list');
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setSystemPrompt('');
    setIcon('Sparkles');
    setMode('create');
  };

  const openEdit = (assistant) => {
    setEditingId(assistant.id);
    setName(assistant.name);
    setDescription(assistant.description || '');
    setSystemPrompt(assistant.system_prompt || '');
    setIcon(assistant.icon || 'Sparkles');
    setMode('edit');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim() || !systemPrompt.trim()) return;
    setSaving(true);
    try {
      if (mode === 'create') {
        const created = await onCreateAssistant({
          name: name.trim(),
          description: description.trim(),
          system_prompt: systemPrompt.trim(),
          icon,
        });
        onSelectAssistant?.(created.id);
        onToast?.(`Created "${created.name}"`);
      } else if (editingId) {
        await onUpdateAssistant(editingId, {
          name: name.trim(),
          description: description.trim(),
          system_prompt: systemPrompt.trim(),
          icon,
        });
        onToast?.('Assistant updated');
      }
      setMode('list');
    } catch (err) {
      onToast?.(err.message || 'Could not save assistant', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (assistant) => {
    try {
      await onDeleteAssistant(assistant.id);
      if (selectedAssistantId === assistant.id) {
        onSelectAssistant?.('general');
      }
      onToast?.(`Deleted "${assistant.name}"`);
    } catch (err) {
      onToast?.(err.message || 'Could not delete assistant', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="surface-popover w-full max-w-2xl max-h-[85vh] flex flex-col rounded-3xl overflow-hidden animate-fade-up"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#8B5CF6]/15 text-[#8B5CF6] flex items-center justify-center">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                {mode === 'create'
                  ? 'Create Custom Assistant'
                  : mode === 'edit'
                  ? 'Edit Custom Assistant'
                  : 'Custom AI Assistants'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Choose a specialized mode or craft your own system instructions.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1">
          {mode === 'list' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Available Assistants ({assistants.length})
                </span>
                <button
                  onClick={openCreate}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#0D9488] hover:bg-[#14B8A6] dark:bg-[#14B8A6] dark:hover:bg-[#22D3EE] text-white dark:text-[#0B1220] transition-colors focus-ring"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Custom Assistant</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {assistants.map((a) => {
                  const active = a.id === selectedAssistantId;
                  return (
                    <div
                      key={a.id}
                      onClick={() => {
                        onSelectAssistant?.(a.id);
                        onClose?.();
                      }}
                      className={`group rounded-2xl p-4 border cursor-pointer transition-all ${
                        active
                          ? 'border-[#14B8A6]/60 bg-[#14B8A6]/8'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-[#14B8A6]/18 text-[#0D9488] dark:text-[#22D3EE]'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-soft)]'
                          }`}
                        >
                          <AssistantIcon name={a.icon} className="w-4 h-4" />
                        </div>

                        <div className="flex items-center gap-1">
                          {active && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#14B8A6]/15 text-[#0D9488] dark:text-[#22D3EE]">
                              <Check className="w-3 h-3" /> Active
                            </span>
                          )}
                          {!a.is_builtin && (
                            <>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEdit(a);
                                }}
                                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                                title="Edit assistant"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDelete(a);
                                }}
                                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10"
                                title="Delete assistant"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="text-sm font-semibold text-[var(--text-primary)] mb-1 flex items-center gap-1.5">
                        <span className="truncate">{a.name}</span>
                        {!a.is_builtin && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#8B5CF6]/15 text-[#8B5CF6] font-medium">
                            Custom
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed">
                        {a.description || a.system_prompt}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-soft)] mb-1.5">
                  Assistant Name *
                </label>
                <input
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Interview Coach"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[#14B8A6]/60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-soft)] mb-1.5">
                  Short Description
                </label>
                <input
                  maxLength={240}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Briefly describe what this assistant specializes in"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[#14B8A6]/60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-soft)] mb-1.5">
                  Icon
                </label>
                <div className="flex flex-wrap gap-2">
                  {ICON_OPTIONS.map((ic) => (
                    <button
                      type="button"
                      key={ic}
                      onClick={() => setIcon(ic)}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-all ${
                        icon === ic
                          ? 'border-[#14B8A6] bg-[#14B8A6]/15 text-[#0D9488] dark:text-[#22D3EE]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-primary)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <AssistantIcon name={ic} className="w-4 h-4" />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-soft)] mb-1.5">
                  Custom Instructions (System Prompt) *
                </label>
                <textarea
                  required
                  rows={5}
                  maxLength={4000}
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  placeholder="Tell MiniGPT how to behave, its tone, expertise, and formatting style..."
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-[#14B8A6]/60 resize-y leading-relaxed"
                />
                <div className="mt-1 text-right text-[11px] text-[var(--text-muted)]">
                  {systemPrompt.length} / 4000
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setMode('list')}
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:opacity-90"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl text-sm font-semibold bg-[#0D9488] hover:bg-[#14B8A6] dark:bg-[#14B8A6] dark:hover:bg-[#22D3EE] text-white dark:text-[#0B1220] transition-colors disabled:opacity-60"
                >
                  {saving ? 'Saving...' : mode === 'create' ? 'Create Assistant' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
