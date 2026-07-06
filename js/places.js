// Place markers: one pin per entry of type "place" (ref = {lat, lng}).

import { map, showHint, hideHint } from './map.js';
import * as store from './store.js';
import { openEntry } from './panel.js';

const layerGroup = L.layerGroup();
let placing = false;

export function initPlaces() {
  layerGroup.addTo(map);
  store.onChange(render);
  render();

  map.on('click', async (e) => {
    if (!placing) return;
    exitAddPlaceMode();
    const entry = await store.createEntry({
      type: 'place',
      name: 'New place',
      ref: { lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) },
    });
    openEntry(entry.id, { focusName: true });
  });
}

function render() {
  layerGroup.clearLayers();
  for (const entry of store.entriesFor('place')) {
    if (!entry.ref) continue;
    const marker = L.marker([entry.ref.lat, entry.ref.lng], { title: entry.name });
    marker.bindTooltip(entry.name || 'Place');
    marker.on('click', () => openEntry(entry.id));
    layerGroup.addLayer(marker);
  }
}

export function enterAddPlaceMode() {
  placing = true;
  document.body.classList.add('placing');
  document.getElementById('btn-add-place').classList.add('active');
  showHint('Click the map where you want to add the place (Esc to cancel)');
}

export function exitAddPlaceMode() {
  placing = false;
  document.body.classList.remove('placing');
  document.getElementById('btn-add-place').classList.remove('active');
  hideHint();
}

export function isPlacing() {
  return placing;
}

export async function addPlaceAt(latlng, name) {
  const entry = await store.createEntry({
    type: 'place',
    name: name || 'New place',
    ref: { lat: +latlng.lat.toFixed(6), lng: +latlng.lng.toFixed(6) },
  });
  openEntry(entry.id);
  return entry;
}

export function zoomToPlace(entry) {
  if (entry.ref) map.flyTo([entry.ref.lat, entry.ref.lng], Math.max(map.getZoom(), 11), { duration: 0.8 });
}

export function setPlacesVisible(on) {
  if (on) layerGroup.addTo(map);
  else map.removeLayer(layerGroup);
}
