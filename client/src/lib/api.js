const pendingGets = new Map();

async function request(path, options) {
  const method = String(options.method || 'GET').toUpperCase();
  const headers = { ...(options.headers || {}) };
  if (options.body != null && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(path, {
    ...options,
    method,
    credentials: 'include',
    headers
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new Error(data?.error || `Begäran misslyckades: ${response.status}`);
  }

  return data;
}

export function api(path, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  if (method !== 'GET' || options.signal) return request(path, options);

  // Multiple mounted widgets can ask for the same resource in the same render.
  // Reuse only the active request; responses are never cached here.
  if (pendingGets.has(path)) return pendingGets.get(path);
  const pending = request(path, options).finally(() => pendingGets.delete(path));
  pendingGets.set(path, pending);
  return pending;
}

const dateFormatter = new Intl.DateTimeFormat('sv-SE', {
  dateStyle: 'medium',
  timeStyle: 'short'
});

export function formatDate(value) {
  if (!value) return '';
  return dateFormatter.format(new Date(value));
}

export const categoryLabels = {
  question: 'Supportfråga',
  bug: 'Bugg / Dev',
  player_report: 'Spelarrapport'
};

export const statusLabels = {
  pending: 'Under granskning',
  accepted: 'Godkänd',
  denied: 'Nekad',
  open: 'Öppen',
  closed: 'Stängd'
};
