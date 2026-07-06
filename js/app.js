import { initMap } from './map.js';
import * as store from './store.js';
import { initCountries, setCountriesVisible, setRegionsVisible } from './countries.js';
import { initPlaces, enterAddPlaceMode, exitAddPlaceMode, isPlacing, setPlacesVisible } from './places.js';
import { initHikes, importHike, setHikesVisible } from './hikes.js';
import { initSearch } from './search.js';
import { initPanel } from './panel.js';

async function main() {
  initMap();
  initPanel();
  await store.load();
  initPlaces();
  initHikes();
  initSearch();
  await initCountries();

  // ---------- toolbar ----------
  if (store.isReadOnly()) {
    // published phone version: no editing controls
    document.getElementById('toolbar').hidden = true;
    const badge = document.createElement('div');
    badge.id = 'viewonly';
    badge.textContent = '👀 View only';
    badge.title = 'This is the published copy. Edit on the laptop app.';
    document.getElementById('toolbar').after(badge);
  } else {
    document.getElementById('btn-add-place').addEventListener('click', () => {
      if (isPlacing()) exitAddPlaceMode();
      else enterAddPlaceMode();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isPlacing()) exitAddPlaceMode();
    });

    const trackFile = document.getElementById('track-file');
    document.getElementById('btn-add-hike').addEventListener('click', () => trackFile.click());
    trackFile.addEventListener('change', async () => {
      for (const file of [...trackFile.files]) {
        await importHike(file);
      }
      trackFile.value = '';
    });
  }

  // ---------- layer toggles ----------
  document.getElementById('layer-countries').addEventListener('change', (e) => setCountriesVisible(e.target.checked));
  document.getElementById('layer-regions').addEventListener('change', (e) => setRegionsVisible(e.target.checked));
  document.getElementById('layer-places').addEventListener('change', (e) => setPlacesVisible(e.target.checked));
  document.getElementById('layer-hikes').addEventListener('change', (e) => setHikesVisible(e.target.checked));

  // ---------- stats ----------
  store.onChange(renderStats);
  renderStats();
}

function renderStats() {
  const countries = new Set(store.entriesFor('country').map((e) => e.ref)).size;
  const regions = new Set(store.entriesFor('region').map((e) => e.ref)).size;
  const places = store.entriesFor('place').length;
  const hikes = store.entriesFor('hike').length;
  const parts = [`${countries} ${countries === 1 ? 'country' : 'countries'}`];
  if (regions) parts.push(`${regions} region${regions === 1 ? '' : 's'}`);
  parts.push(`${places} place${places === 1 ? '' : 's'}`, `${hikes} hike${hikes === 1 ? '' : 's'}`);
  document.getElementById('stats').textContent = parts.join(' · ');
}

main().catch((err) => {
  console.error(err);
  alert('BeenTo failed to start: ' + err.message);
});
