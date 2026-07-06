// Leaflet map setup + small UI helpers shared by all layers.

export let map;

export function initMap() {
  map = L.map('map', {
    worldCopyJump: true,
    minZoom: 2,
    zoomControl: false,
  }).setView([25, 10], 3);

  L.control.zoom({ position: 'bottomright' }).addTo(map);

  // Dedicated panes fix the stacking order regardless of which layer finishes
  // loading first: countries at the bottom, regions above them, hike tracks on
  // top (markers live in Leaflet's own markerPane at 600, above everything).
  map.createPane('countries').style.zIndex = 380;
  map.createPane('regions').style.zIndex = 390;
  map.createPane('hikes').style.zIndex = 410;

  window.beentoMap = map; // handy for debugging in the browser console

  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);

  return map;
}

const hintEl = () => document.getElementById('hint');
let hintTimer;

export function showHint(text, ms = 0) {
  const el = hintEl();
  el.textContent = text;
  el.hidden = false;
  clearTimeout(hintTimer);
  if (ms > 0) hintTimer = setTimeout(hideHint, ms);
}

export function hideHint() {
  hintEl().hidden = true;
}
