// Side panel: shows either a "feature" (country/region with its list of
// visits) or a single entry editor (dates, companions, notes, photos).

import * as store from './store.js';
import {
  toggleRegionEdit,
  isRegionEditActive,
  stopRegionEdit,
  zoomToCountry,
} from './countries.js';
import { zoomToPlace } from './places.js';
import { zoomToHike, hikeStats } from './hikes.js';

const panel = () => document.getElementById('panel');
const content = () => document.getElementById('panel-content');

let current = null; // {view:'feature', ctx} | {view:'entry', id, backCtx}

export function initPanel() {
  document.getElementById('panel-close').addEventListener('click', closePanel);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.getElementById('lightbox').hidden) {
      hideLightbox();
    } else if (e.key === 'Escape' && !panel().hidden) {
      closePanel();
    }
  });
  document.getElementById('lightbox').addEventListener('click', hideLightbox);
  // keep panel in sync when entries change (e.g. photo upload finished)
  store.onChange(() => {
    if (current?.view === 'feature') openFeature(current.ctx, true);
  });
}

export function closePanel() {
  panel().hidden = true;
  current = null;
  stopRegionEdit();
}

function show() {
  panel().hidden = false;
}

// ---------- feature view (country / region) ----------

export function openFeature(ctx, keepScroll = false) {
  const scroll = keepScroll ? panel().scrollTop : 0;
  current = { view: 'feature', ctx };
  const visits = store.entriesFor(ctx.type, ctx.ref);
  const c = content();
  c.innerHTML = '';

  c.appendChild(el('span', { class: `type-badge ${ctx.type}` }, ctx.type));
  c.appendChild(el('h2', {}, ctx.name));

  if (visits.length === 0) {
    c.appendChild(el('p', { class: 'meta' }, 'Not visited yet.'));
  } else {
    c.appendChild(el('p', { class: 'meta' }, `${visits.length} visit${visits.length > 1 ? 's' : ''}`));
    for (const v of visits) {
      const card = el('div', { class: 'visit-card' });
      card.appendChild(el('div', { class: 'dates' }, formatDates(v) || '(no dates yet)'));
      const sub = [
        v.companions?.length ? `with ${v.companions.join(', ')}` : '',
        v.photos?.length ? `📷 ${v.photos.length}` : '',
      ].filter(Boolean).join(' · ');
      if (sub) card.appendChild(el('div', { class: 'sub' }, sub));
      if (v.notes) card.appendChild(el('div', { class: 'sub' }, truncate(v.notes, 90)));
      card.addEventListener('click', () => openEntry(v.id, { backCtx: ctx }));
      c.appendChild(card);
    }
  }

  const ro = store.isReadOnly();
  const btnrow = el('div', { class: 'btnrow' });
  if (!ro) {
    const addBtn = el('button', { class: 'primary' }, visits.length ? '+ Add another visit' : '✓ Mark as visited');
    addBtn.addEventListener('click', async () => {
      const entry = await store.createEntry({
        type: ctx.type,
        name: ctx.name,
        ref: ctx.ref,
        ...(ctx.type === 'region' ? { country: ctx.country } : {}),
      });
      openEntry(entry.id, { backCtx: ctx });
    });
    btnrow.appendChild(addBtn);
  }

  if (ctx.type === 'country') {
    const zoomBtn = el('button', { class: 'secondary' }, '🔍 Zoom to');
    zoomBtn.addEventListener('click', () => zoomToCountry(ctx.ref));
    btnrow.appendChild(zoomBtn);

    if (!ro) {
      const regBtn = el(
        'button',
        { class: 'secondary' },
        isRegionEditActive(ctx.ref) ? '✅ Done selecting regions' : '🗺️ Select regions…'
      );
      regBtn.addEventListener('click', async () => {
        const active = await toggleRegionEdit(ctx.ref);
        regBtn.textContent = active ? '✅ Done selecting regions' : '🗺️ Select regions…';
        if (active) {
          zoomToCountry(ctx.ref);
        }
      });
      btnrow.appendChild(regBtn);
    }
  }
  if (btnrow.children.length) c.appendChild(btnrow);

  if (!ro && ctx.type === 'country' && isRegionEditActive(ctx.ref)) {
    c.appendChild(el('p', { class: 'meta' }, 'Click regions on the map to mark them as visited.'));
  }

  show();
  panel().scrollTop = scroll;
}

// ---------- entry editor ----------

export function openEntry(id, opts = {}) {
  const entry = store.getEntry(id);
  if (!entry) return closePanel();
  current = { view: 'entry', id, backCtx: opts.backCtx };
  const c = content();
  c.innerHTML = '';

  if (store.isReadOnly()) return renderReadOnlyEntry(entry, opts);

  if (opts.backCtx) {
    const back = el('a', { href: '#', style: 'font-size:13px;color:var(--muted);text-decoration:none;' }, `← ${opts.backCtx.name}`);
    back.addEventListener('click', (e) => {
      e.preventDefault();
      openFeature(opts.backCtx);
    });
    c.appendChild(back);
  }

  c.appendChild(el('span', { class: `type-badge ${entry.type}` }, entry.type));

  const form = el('form');
  form.addEventListener('submit', (e) => e.preventDefault());

  // name is editable for places & hikes; fixed for countries/regions
  let nameInput = null;
  if (entry.type === 'place' || entry.type === 'hike') {
    nameInput = el('input', { type: 'text', value: entry.name || '' });
    const lbl = el('label', { class: 'field' }, 'Name');
    lbl.appendChild(nameInput);
    form.appendChild(lbl);
  } else {
    c.appendChild(el('h2', {}, entry.name));
  }

  if (entry.type === 'hike') {
    const stats = hikeStats(entry);
    if (stats) {
      const row = el('div', { class: 'hike-stats' });
      row.appendChild(el('span', {}, `📏 ${stats.km.toFixed(1)} km`));
      if (stats.gain > 0) row.appendChild(el('span', {}, `⛰️ ${stats.gain} m up`));
      c.appendChild(row);
    }
  }

  const dateRow = el('div', { class: 'daterow' });
  const fromInput = el('input', { type: 'date', value: entry.dateFrom || '' });
  const toInput = el('input', { type: 'date', value: entry.dateTo || '' });
  const fromLbl = el('label', { class: 'field' }, 'From');
  fromLbl.appendChild(fromInput);
  const toLbl = el('label', { class: 'field' }, 'To');
  toLbl.appendChild(toInput);
  dateRow.appendChild(fromLbl);
  dateRow.appendChild(toLbl);
  form.appendChild(dateRow);

  const compInput = el('input', {
    type: 'text',
    value: (entry.companions || []).join(', '),
    placeholder: 'Anna, Tom…',
  });
  const compLbl = el('label', { class: 'field' }, 'Who was with you (comma-separated)');
  compLbl.appendChild(compInput);
  form.appendChild(compLbl);

  const notesInput = el('textarea', { placeholder: 'Memories, highlights, weather…' });
  notesInput.value = entry.notes || '';
  const notesLbl = el('label', { class: 'field' }, 'Notes');
  notesLbl.appendChild(notesInput);
  form.appendChild(notesLbl);

  const btnrow = el('div', { class: 'btnrow' });
  const saveBtn = el('button', { class: 'primary', type: 'button' }, '💾 Save');
  saveBtn.addEventListener('click', async () => {
    await store.updateEntry(entry.id, {
      ...(nameInput ? { name: nameInput.value.trim() || entry.name } : {}),
      dateFrom: fromInput.value || null,
      dateTo: toInput.value || null,
      companions: compInput.value.split(',').map((s) => s.trim()).filter(Boolean),
      notes: notesInput.value,
    });
    saveBtn.textContent = '✅ Saved';
    setTimeout(() => (saveBtn.textContent = '💾 Save'), 1200);
  });
  btnrow.appendChild(saveBtn);

  if (entry.type === 'place') {
    const zoomBtn = el('button', { class: 'secondary', type: 'button' }, '🔍 Zoom to');
    zoomBtn.addEventListener('click', () => zoomToPlace(entry));
    btnrow.appendChild(zoomBtn);
  }
  if (entry.type === 'hike') {
    const zoomBtn = el('button', { class: 'secondary', type: 'button' }, '🔍 Zoom to track');
    zoomBtn.addEventListener('click', () => zoomToHike(entry));
    btnrow.appendChild(zoomBtn);
  }

  const delBtn = el('button', { class: 'secondary danger', type: 'button' }, '🗑 Delete');
  delBtn.addEventListener('click', async () => {
    if (!confirm(`Delete this ${entry.type === 'country' || entry.type === 'region' ? 'visit' : entry.type}?`)) return;
    await store.deleteEntry(entry.id);
    if (opts.backCtx) openFeature(opts.backCtx);
    else closePanel();
  });
  btnrow.appendChild(delBtn);
  form.appendChild(btnrow);
  c.appendChild(form);

  // ---------- photos ----------
  c.appendChild(el('h3', { style: 'margin:18px 0 4px;font-size:15px;' }, 'Photos'));
  const grid = el('div', { class: 'photo-grid' });
  for (const photo of entry.photos || []) {
    const wrap = el('div', { class: 'ph' });
    const img = el('img', {
      src: `data/photos/${entry.id}/${encodeURIComponent(photo.thumb)}`,
      loading: 'lazy',
      alt: photo.file,
    });
    img.addEventListener('click', () =>
      showLightbox(`data/photos/${entry.id}/${encodeURIComponent(photo.file)}`)
    );
    wrap.appendChild(img);
    const del = el('button', { class: 'del', title: 'Remove photo' }, '✕');
    del.addEventListener('click', async () => {
      if (!confirm('Remove this photo?')) return;
      await store.deletePhoto(entry.id, photo.file);
      openEntry(entry.id, opts);
    });
    wrap.appendChild(del);
    grid.appendChild(wrap);
  }
  c.appendChild(grid);

  const photoInput = el('input', { type: 'file', accept: 'image/*', multiple: '' });
  photoInput.hidden = true;
  const addPhotoBtn = el('button', { class: 'secondary', type: 'button', style: 'margin-top:10px;' }, '📷 Add photos');
  addPhotoBtn.addEventListener('click', () => photoInput.click());
  photoInput.addEventListener('change', async () => {
    const files = [...photoInput.files];
    if (!files.length) return;
    addPhotoBtn.disabled = true;
    addPhotoBtn.textContent = `Uploading 0/${files.length}…`;
    for (let i = 0; i < files.length; i++) {
      addPhotoBtn.textContent = `Uploading ${i + 1}/${files.length}…`;
      const thumb = await makeThumbnail(files[i]).catch(() => null);
      await store.uploadPhoto(entry.id, files[i], thumb);
    }
    openEntry(entry.id, opts);
  });
  c.appendChild(addPhotoBtn);
  c.appendChild(photoInput);

  show();
  panel().scrollTop = 0;
  if (opts.focusName && nameInput) {
    nameInput.focus();
    nameInput.select();
  }
}

// View-only rendering of an entry for the published phone version: same info,
// no inputs or edit buttons.
function renderReadOnlyEntry(entry, opts = {}) {
  const c = content();
  c.innerHTML = '';

  if (opts.backCtx) {
    const back = el('a', { href: '#', style: 'font-size:13px;color:var(--muted);text-decoration:none;' }, `← ${opts.backCtx.name}`);
    back.addEventListener('click', (e) => {
      e.preventDefault();
      openFeature(opts.backCtx);
    });
    c.appendChild(back);
  }

  c.appendChild(el('span', { class: `type-badge ${entry.type}` }, entry.type));
  c.appendChild(el('h2', {}, entry.name || '(unnamed)'));

  if (entry.type === 'hike') {
    const stats = hikeStats(entry);
    if (stats) {
      const row = el('div', { class: 'hike-stats' });
      row.appendChild(el('span', {}, `📏 ${stats.km.toFixed(1)} km`));
      if (stats.gain > 0) row.appendChild(el('span', {}, `⛰️ ${stats.gain} m up`));
      c.appendChild(row);
    }
  }

  const dates = formatDates(entry);
  if (dates) c.appendChild(el('p', { class: 'meta' }, `🗓 ${dates}`));
  if (entry.companions?.length) c.appendChild(el('p', { class: 'meta' }, `👥 ${entry.companions.join(', ')}`));
  if (entry.notes) {
    const notes = el('p', { style: 'margin:10px 0;white-space:pre-wrap;line-height:1.45;' });
    notes.textContent = entry.notes;
    c.appendChild(notes);
  }
  if (!dates && !entry.companions?.length && !entry.notes) {
    c.appendChild(el('p', { class: 'meta' }, 'No details recorded.'));
  }

  const btnrow = el('div', { class: 'btnrow' });
  if (entry.type === 'place') {
    const zoomBtn = el('button', { class: 'secondary', type: 'button' }, '🔍 Zoom to');
    zoomBtn.addEventListener('click', () => zoomToPlace(entry));
    btnrow.appendChild(zoomBtn);
  }
  if (entry.type === 'hike') {
    const zoomBtn = el('button', { class: 'secondary', type: 'button' }, '🔍 Zoom to track');
    zoomBtn.addEventListener('click', () => zoomToHike(entry));
    btnrow.appendChild(zoomBtn);
  }
  if (btnrow.children.length) c.appendChild(btnrow);

  if (entry.photos?.length) {
    c.appendChild(el('h3', { style: 'margin:18px 0 4px;font-size:15px;' }, 'Photos'));
    const grid = el('div', { class: 'photo-grid' });
    for (const photo of entry.photos) {
      const img = el('img', {
        src: `data/photos/${entry.id}/${encodeURIComponent(photo.thumb)}`,
        loading: 'lazy',
        alt: photo.file,
      });
      img.addEventListener('click', () =>
        showLightbox(`data/photos/${entry.id}/${encodeURIComponent(photo.file)}`)
      );
      grid.appendChild(img);
    }
    c.appendChild(grid);
  }

  show();
  panel().scrollTop = 0;
}

// Downscale to a small JPEG so the photo grid stays fast even with big originals.
async function makeThumbnail(file, size = 400) {
  const bitmap = await createImageBitmap(file);
  const scale = size / Math.max(bitmap.width, bitmap.height);
  if (scale >= 1) return null; // already small, reuse original as thumb
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
}

// ---------- lightbox ----------

function showLightbox(src) {
  document.getElementById('lightbox-img').src = src;
  document.getElementById('lightbox').hidden = false;
}

function hideLightbox() {
  document.getElementById('lightbox').hidden = true;
  document.getElementById('lightbox-img').src = '';
}

// ---------- helpers ----------

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatDates(entry) {
  if (!entry.dateFrom && !entry.dateTo) return '';
  const fmt = (d) => new Date(d + 'T00:00').toLocaleDateString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
  });
  if (entry.dateFrom && entry.dateTo && entry.dateFrom !== entry.dateTo) {
    return `${fmt(entry.dateFrom)} – ${fmt(entry.dateTo)}`;
  }
  return fmt(entry.dateFrom || entry.dateTo);
}

function truncate(s, n) {
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}
