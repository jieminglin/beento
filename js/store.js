// Central client-side state + API wrapper. Layers subscribe via onChange
// and re-render from state.entries after every mutation.

export const state = { entries: [] };

// Read-only "static" mode: when the app is served from plain hosting (e.g.
// GitHub Pages) there is no backend, so we load a published db.json snapshot
// and every edit function becomes a no-op. Detected automatically in load().
let readOnly = false;
export function isReadOnly() {
  return readOnly;
}

const listeners = [];

export function onChange(cb) {
  listeners.push(cb);
}

function notify() {
  for (const cb of listeners) cb();
}

// NOTE: all paths are relative (no leading slash) so the app works both at the
// server root (127.0.0.1:3000/) and under a subpath (user.github.io/beento/).
async function api(path, opts = {}) {
  const res = await fetch(path, opts);
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`API ${opts.method || 'GET'} ${path} failed (${res.status}): ${body}`);
  }
  return res.status === 204 ? null : res.json();
}

export async function load() {
  try {
    state.entries = await api('api/entries');
  } catch {
    // no backend -> static snapshot, view-only
    readOnly = true;
    const db = await fetch('data/db.json').then((r) => r.json());
    state.entries = db.entries || [];
  }
  notify();
}

// All mutating calls bail out in read-only mode as a safety net; the UI also
// hides the controls that would trigger them.
function guard() {
  if (readOnly) throw new Error('BeenTo is in view-only mode here.');
}

export async function createEntry(data) {
  guard();
  const entry = await api('api/entries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  state.entries.push(entry);
  notify();
  return entry;
}

export async function updateEntry(id, patch) {
  guard();
  const entry = await api(`api/entries/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const idx = state.entries.findIndex((e) => e.id === id);
  if (idx !== -1) state.entries[idx] = entry;
  notify();
  return entry;
}

export async function deleteEntry(id) {
  guard();
  await api(`api/entries/${id}`, { method: 'DELETE' });
  state.entries = state.entries.filter((e) => e.id !== id);
  notify();
}

export async function uploadPhoto(id, file, thumbBlob) {
  guard();
  const form = new FormData();
  form.append('photo', file);
  if (thumbBlob) form.append('thumb', thumbBlob, `thumb_${file.name}.jpg`);
  const entry = await api(`api/entries/${id}/photos`, { method: 'POST', body: form });
  const idx = state.entries.findIndex((e) => e.id === id);
  if (idx !== -1) state.entries[idx] = entry;
  notify();
  return entry;
}

export async function deletePhoto(id, file) {
  guard();
  const entry = await api(`api/entries/${id}/photos/${encodeURIComponent(file)}`, {
    method: 'DELETE',
  });
  const idx = state.entries.findIndex((e) => e.id === id);
  if (idx !== -1) state.entries[idx] = entry;
  notify();
  return entry;
}

export async function uploadTrack(id, file) {
  guard();
  const form = new FormData();
  form.append('track', file);
  const entry = await api(`api/entries/${id}/track`, { method: 'POST', body: form });
  const idx = state.entries.findIndex((e) => e.id === id);
  if (idx !== -1) state.entries[idx] = entry;
  notify();
  return entry;
}

export function entriesFor(type, ref) {
  return state.entries.filter((e) => e.type === type && (ref === undefined || e.ref === ref));
}

export function getEntry(id) {
  return state.entries.find((e) => e.id === id);
}
