// Country shading layer + per-country region (admin-1) layers.
//
// Countries: one GeoJSON layer for the whole world; visited countries are
// filled, unvisited ones are invisible but clickable.
//
// Regions: loaded lazily per country from /geodata/regions/<ISO>.geojson.
// Passive mode shows only visited regions of countries that have region
// entries; "edit mode" (toggled from the country panel) shows all regions of
// one country so they can be clicked and marked.

import { map } from './map.js';
import * as store from './store.js';
import { openFeature } from './panel.js';

let countryLayer = null;
let countriesVisible = true;
let regionsVisible = true;

// iso -> { geo, layer }  (layer is rebuilt on every render)
const regionCache = new Map();
const regionLayers = new Map();
let editIso = null; // country whose regions are in edit mode

const COUNTRY_STYLE_VISITED = {
  fillColor: '#0d9488',
  fillOpacity: 0.45,
  color: '#0f766e',
  weight: 1,
  opacity: 0.7,
};
const COUNTRY_STYLE_BLANK = {
  fillColor: '#000',
  fillOpacity: 0,
  color: '#000',
  weight: 0,
  opacity: 0,
  fill: true, // keep the polygon clickable
};

function isCountryVisited(iso) {
  return store.entriesFor('country', iso).length > 0;
}

function styleCountry(feature) {
  return isCountryVisited(feature.properties.iso)
    ? COUNTRY_STYLE_VISITED
    : COUNTRY_STYLE_BLANK;
}

export async function initCountries() {
  const geo = await fetch('geodata/countries.geojson').then((r) => r.json());
  countryLayer = L.geoJSON(geo, {
    pane: 'countries',
    style: styleCountry,
    onEachFeature(feature, layer) {
      layer.on('click', () => {
        const { iso, name } = feature.properties;
        openFeature({ type: 'country', ref: iso, name });
      });
    },
  }).addTo(map);

  store.onChange(render);
  await render();
}

async function render() {
  if (countryLayer) countryLayer.setStyle(styleCountry);
  await renderRegions();
}

// ---------- regions ----------

async function loadRegionGeo(iso) {
  if (regionCache.has(iso)) return regionCache.get(iso);
  const res = await fetch(`geodata/regions/${iso}.geojson`);
  if (!res.ok) {
    regionCache.set(iso, null);
    return null;
  }
  const geo = await res.json();
  regionCache.set(iso, geo);
  return geo;
}

function isRegionVisited(id) {
  return store.entriesFor('region', id).length > 0;
}

function styleRegion(feature) {
  const visited = isRegionVisited(feature.properties.id);
  if (visited) {
    return {
      fillColor: '#f59e0b',
      fillOpacity: 0.5,
      color: '#b45309',
      weight: 1,
      opacity: 0.8,
    };
  }
  // only shown in edit mode
  return {
    fillColor: '#f59e0b',
    fillOpacity: 0.04,
    color: '#b45309',
    weight: 1,
    opacity: 0.6,
    dashArray: '3 3',
  };
}

async function renderRegions() {
  // countries that need a region layer: any with region entries + the one in edit mode
  const wanted = new Set(
    store.entriesFor('region').map((e) => e.country).filter(Boolean)
  );
  if (editIso) wanted.add(editIso);

  // drop layers no longer needed
  for (const [iso, layer] of regionLayers) {
    map.removeLayer(layer);
    regionLayers.delete(iso);
  }
  if (!regionsVisible) return;

  for (const iso of wanted) {
    const geo = await loadRegionGeo(iso);
    if (!geo) continue;
    const inEdit = iso === editIso;
    const layer = L.geoJSON(geo, {
      pane: 'regions',
      // passive mode: only visited regions exist on the map at all
      filter: (f) => inEdit || isRegionVisited(f.properties.id),
      style: styleRegion,
      onEachFeature(feature, lyr) {
        const { id, name } = feature.properties;
        lyr.bindTooltip(name, { sticky: true });
        lyr.on('click', (e) => {
          L.DomEvent.stopPropagation(e); // don't also trigger the country click
          openFeature({ type: 'region', ref: id, name, country: iso });
        });
      },
    }).addTo(map);
    regionLayers.set(iso, layer);
  }
}

export async function toggleRegionEdit(iso) {
  editIso = editIso === iso ? null : iso;
  await renderRegions();
  return editIso === iso;
}

export function isRegionEditActive(iso) {
  return editIso === iso;
}

export async function stopRegionEdit() {
  if (editIso === null) return;
  editIso = null;
  await renderRegions();
}

export function zoomToCountry(iso) {
  if (!countryLayer) return;
  for (const lyr of countryLayer.getLayers()) {
    if (lyr.feature.properties.iso === iso) {
      map.flyToBounds(lyr.getBounds(), { maxZoom: 6, duration: 0.8 });
      return;
    }
  }
}

export function countryNameFor(iso) {
  if (!countryLayer) return iso;
  for (const lyr of countryLayer.getLayers()) {
    if (lyr.feature.properties.iso === iso) return lyr.feature.properties.name;
  }
  return iso;
}

// ---------- layer visibility toggles ----------

export function setCountriesVisible(on) {
  countriesVisible = on;
  if (!countryLayer) return;
  if (on) countryLayer.addTo(map);
  else map.removeLayer(countryLayer);
}

export async function setRegionsVisible(on) {
  regionsVisible = on;
  await renderRegions();
}
