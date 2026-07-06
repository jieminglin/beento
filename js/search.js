// Search box backed by Nominatim (OpenStreetMap's free geocoder).
// Usage policy: max 1 request/second — we debounce and only search on demand.

import { map } from './map.js';
import { openFeature } from './panel.js';
import { addPlaceAt } from './places.js';
import { isReadOnly } from './store.js';

const NOMINATIM = 'https://nominatim.openstreetmap.org/search';

export function initSearch() {
  const input = document.getElementById('search-input');
  const list = document.getElementById('search-results');
  let timer = null;
  let lastQuery = '';

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 3) {
      hide();
      return;
    }
    timer = setTimeout(() => search(q), 500);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide();
    if (e.key === 'Enter') {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length >= 2) search(q);
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#searchbox')) hide();
  });

  async function search(q) {
    if (q === lastQuery && !list.hidden) return;
    lastQuery = q;
    const url = `${NOMINATIM}?q=${encodeURIComponent(q)}&format=jsonv2&limit=6&addressdetails=1&accept-language=en`;
    let results = [];
    try {
      const res = await fetch(url);
      if (res.ok) results = await res.json();
    } catch (err) {
      console.error('Nominatim search failed', err);
    }
    renderResults(results);
  }

  function renderResults(results) {
    list.innerHTML = '';
    if (!results.length) {
      const li = document.createElement('li');
      li.textContent = 'No results';
      li.style.color = 'var(--muted)';
      list.appendChild(li);
    }
    for (const r of results) {
      const li = document.createElement('li');
      const kind = r.addresstype || r.type || '';
      li.innerHTML = `${escapeHtml(shortName(r))} <span class="kind">${escapeHtml(kind)}</span>`;
      li.addEventListener('click', () => {
        hide();
        input.value = '';
        goTo(r);
      });
      list.appendChild(li);
    }
    list.hidden = false;
  }

  function hide() {
    list.hidden = true;
    list.innerHTML = '';
  }
}

function shortName(r) {
  return r.display_name.split(',').slice(0, 3).join(',');
}

function goTo(r) {
  const [s, n, w, e] = r.boundingbox.map(Number);
  const bounds = L.latLngBounds([s, w], [n, e]);

  if (r.addresstype === 'country') {
    map.flyToBounds(bounds, { maxZoom: 6, duration: 0.8 });
    const iso = r.address?.country_code?.toUpperCase();
    if (iso) {
      openFeature({
        type: 'country',
        ref: iso,
        name: r.address.country || r.name,
      });
    }
    return;
  }

  map.flyToBounds(bounds, { maxZoom: 13, duration: 0.8 });

  const latlng = L.latLng(Number(r.lat), Number(r.lon));
  const name = r.name || shortName(r);

  // in the published view-only version, search is just for navigating around
  if (isReadOnly()) {
    L.popup().setLatLng(latlng).setContent(`<b>${escapeHtml(name)}</b>`).openOn(map);
    return;
  }

  // offer to save this spot as a place
  const btnId = `add-place-${Date.now()}`;
  const popup = L.popup()
    .setLatLng(latlng)
    .setContent(
      `<b>${escapeHtml(name)}</b><br>` +
      `<button id="${btnId}" style="margin-top:6px;cursor:pointer;">📍 Save as visited place</button>`
    )
    .openOn(map);
  document.getElementById(btnId)?.addEventListener('click', () => {
    map.closePopup(popup);
    addPlaceAt(latlng, name);
  });
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}
