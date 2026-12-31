const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

function apiUrl(path) {
  return `${API_BASE}${path}`;
}

async function parseError(res) {
  try {
    const data = await res.json();
    return data?.detail || data?.message || `Request failed (${res.status})`;
  } catch {
    return `Request failed (${res.status})`;
  }
}

async function request(path, options = {}) {
  const res = await fetch(apiUrl(path), {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    const msg = await parseError(res);
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  health: () => request('/api/health'),

  // Conversations
  listConversations: (query = '') => {
    const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
    return request(`/api/conversations${qs}`);
  },
  createConversation: (payload = {}) =>
    request('/api/conversations', { method: 'POST', body: JSON.stringify(payload) }),
  getConversation: (id) => request(`/api/conversations/${encodeURIComponent(id)}`),
  updateConversation: (id, payload) =>
    request(`/api/conversations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteConversation: (id) =>
    request(`/api/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  clearAllConversations: () => request('/api/conversations', { method: 'DELETE' }),

  // Messages
  updateFeedback: (messageId, feedback) =>
    request(`/api/messages/${encodeURIComponent(messageId)}/feedback`, {
      method: 'PATCH',
      body: JSON.stringify({ feedback }),
    }),
  deleteMessage: (messageId) =>
    request(`/api/messages/${encodeURIComponent(messageId)}`, { method: 'DELETE' }),

  // Assistants
  listAssistants: () => request('/api/assistants'),
  createAssistant: (payload) =>
    request('/api/assistants', { method: 'POST', body: JSON.stringify(payload) }),
  updateAssistant: (id, payload) =>
    request(`/api/assistants/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteAssistant: (id) =>
    request(`/api/assistants/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  // Settings
  getSettings: () => request('/api/settings'),
  updateSettings: (payload) =>
    request('/api/settings', { method: 'PATCH', body: JSON.stringify(payload) }),

  // Stop active stream
  stopStream: ({ stream_id, conversation_id }) =>
    fetch(apiUrl('/api/chat/stop'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stream_id, conversation_id }),
    }).catch(() => {}),
};

/**
 * Real Server-Sent Events (SSE) streaming over POST using fetch + ReadableStream.
 */
export async function streamChat({
  payload,
  signal,
  onMeta,
  onDelta,
  onError,
  onDone,
}) {
  const res = await fetch(apiUrl('/api/chat/stream'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok) {
    const msg = await parseError(res);
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  if (!res.body) {
    throw new Error('Streaming is not supported by this browser.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const processBlock = (block) => {
    const lines = block.split(/\r?\n/);
    let eventName = 'message';
    const dataLines = [];

    for (const line of lines) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;
    let parsed;
    try {
      parsed = JSON.parse(dataLines.join('\n'));
    } catch {
      return;
    }

    if (eventName === 'meta' && onMeta) onMeta(parsed);
    else if (eventName === 'delta' && onDelta) onDelta(parsed);
    else if (eventName === 'error' && onError) onError(parsed);
    else if (eventName === 'done' && onDone) onDone(parsed);
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let sepIndex = buffer.indexOf('\n\n');
    while (sepIndex !== -1) {
      const rawBlock = buffer.slice(0, sepIndex).trim();
      buffer = buffer.slice(sepIndex + 2);
      if (rawBlock) processBlock(rawBlock);
      sepIndex = buffer.indexOf('\n\n');
    }
  }

  // Flush remaining bytes/block
  const tail = buffer.trim();
  if (tail) processBlock(tail);
}
