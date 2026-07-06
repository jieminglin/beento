// Hike tracks: GPX/KML files (exported e.g. from Maps.me / Organic Maps),
// stored on the server under /data/tracks/ and rendered as polylines.

import { gpx, kml } from '../vendor/togeojson.mjs';
import { map } from './map.js';
import * as store from './store.js';
import { openEntry } from './panel.js';

const layerGroup = L.layerGroup();
const geoCache = new Map(); // track filename -> GeoJSON (or null on failure)
const trackLayers = new Map(); // entry id -> leaflet layer

const TRACK_STYLE = { color: '#dc2626', weight: 3, opacity: 0.85 };

export function initHikes() {
  layerGroup.addTo(map);
  store.onChange(render);
  render();
}

async function loadTrackGeo(filename) {
  if (geoCache.has(filename)) return geoCache.get(filename);
  let geo = null;
  try {
    const res = await fetch(`data/tracks/${encodeURIComponent(filename)}`);
    if (res.ok) {
      const text = await res.text();
      const doc = new DOMParser().parseFromString(text, 'text/xml');
      geo = filename.toLowerCase().endsWith('.kml') ? kml(doc) : gpx(doc);
    }
  } catch (err) {
    console.error(`Failed to load track ${filename}`, err);
  }
  geoCache.set(filename, geo);
  return geo;
}

async function render() {
  const hikeEntries = store.entriesFor('hike').filter((e) => e.ref);
  const wantedIds = new Set(hikeEntries.map((e) => e.id));

  for (const [id, layer] of trackLayers) {
    if (!wantedIds.has(id)) {
      layerGroup.removeLayer(layer);
      trackLayers.delete(id);
    }
  }

  for (const entry of hikeEntries) {
    if (trackLayers.has(entry.id)) continue;
    const geo = await loadTrackGeo(entry.ref);
    if (!geo) continue;
    const lineOpts = {
      pane: 'hikes',
      // waypoints inside the file would clutter the map — lines only
      filter: (f) => f.geometry && f.geometry.type !== 'Point',
    };
    // invisible thick casing under the visible line so the thin track is easy to click
    const casing = L.geoJSON(geo, { ...lineOpts, style: { color: '#dc2626', weight: 16, opacity: 0 } });
    const line = L.geoJSON(geo, { ...lineOpts, style: TRACK_STYLE });
    const layer = L.featureGroup([casing, line]);
    layer.bindTooltip(() => store.getEntry(entry.id)?.name || 'Hike', { sticky: true });
    layer.on('click', (e) => {
      L.DomEvent.stopPropagation(e);
      openEntry(entry.id);
    });
    layerGroup.addLayer(layer);
    trackLayers.set(entry.id, layer);
  }
}

export async function importHike(file) {
  const name = file.name.replace(/\.(gpx|kml)$/i, '');
  const entry = await store.createEntry({ type: 'hike', name });
  await store.uploadTrack(entry.id, file);
  await render();
  zoomToHike(store.getEntry(entry.id));
  openEntry(entry.id, { focusName: true });
}

export function zoomToHike(entry) {
  const layer = trackLayers.get(entry.id);
  if (layer && layer.getBounds().isValid()) {
    map.flyToBounds(layer.getBounds(), { padding: [40, 40], duration: 0.8 });
  }
}

// Track stats computed from the geometry: total length and elevation gain.
export function hikeStats(entry) {
  const geo = geoCache.get(entry.ref);
  if (!geo) return null;
  let dist = 0;
  let gain = 0;
  for (const f of geo.features || []) {
    const lines =
      f.geometry?.type === 'LineString' ? [f.geometry.coordinates]
      : f.geometry?.type === 'MultiLineString' ? f.geometry.coordinates
      : [];
    for (const line of lines) {
      for (let i = 1; i < line.length; i++) {
        dist += haversine(line[i - 1], line[i]);
        const dz = (line[i][2] ?? 0) - (line[i - 1][2] ?? 0);
        if (dz > 0) gain += dz;
      }
    }
  }
  if (dist === 0) return null;
  return { km: dist / 1000, gain: Math.round(gain) };
}

function haversine([lng1, lat1], [lng2, lat2]) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function setHikesVisible(on) {
  if (on) layerGroup.addTo(map);
  else map.removeLayer(layerGroup);
}
