// main.js — loads the language and data, builds the globe and story, and switches the globe
// between "modes" as the reader scrolls through the chapters.
import * as THREE from 'three';
import { prepare, propagateAll, facts } from './orbit.js';
import { createGlobe, paintEarth, toScene } from './globe.js';
import { loadLang, applyDOM, t, getLang, fmtDate, fmtTime, fmtDay, countryName, LANGS } from './i18n.js';
import { COLORS, fmt, esc, ownerName, fillStats, buildTypeRows, buildYears, buildOwners, rampFor, buildEvents, buildRules, buildQuiz } from './ui.js';
import { CITIES, BRIGHTNESS, visiblePasses, compass } from './passes.js';

const $ = s => document.querySelector(s);
const PLACES = [                                  // highlighted on the globe with a pin
  { iso: 'MW', name: 'Malawi', lat: -13.3, lon: 34.0 },
  { iso: 'ET', name: 'Ethiopia', lat: 8.6, lon: 39.6 },
  { iso: 'NP', name: 'Nepal', lat: 28.3, lon: 84.1 },
];

/* ---------- settings: language + lite, kept in the address (#am, #ny-lite …) and remembered ---------- */
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
                set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage off: fine */ } } };
function readSettings() {
  const tok = location.hash.slice(1).split('-').filter(Boolean);
  const lang = tok.find(x => x in LANGS) || store.get('wut-lang') || 'en';
  const conn = navigator.connection || {};
  const slow = conn.saveData || /(^|-)2g|3g/.test(conn.effectiveType || '');
  const lite = tok.includes('lite') || (tok.includes('full') ? false : (store.get('wut-lite') ?? (slow ? '1' : '0')) === '1');
  return { lang, lite };
}
function saveSettings(s) {
  store.set('wut-lang', s.lang); store.set('wut-lite', s.lite ? '1' : '0');
  location.hash = [s.lang, s.lite ? 'lite' : 'full'].join('-');
  location.reload();
}

/* ---------- load JSON with a real progress counter ---------- */
let loadedBytes = 0;
async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const reader = res.body.getReader(), parts = [];
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    parts.push(value); loadedBytes += value.length;
    $('#loading-text').textContent = t('ui.loading', { mb: (loadedBytes / 1e6).toFixed(1) });
  }
  return JSON.parse(await new Blob(parts).text());
}
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

async function start() {
  const settings = readSettings();
  try { await loadLang(settings.lang); } catch (e) { console.error(e); }
  applyDOM();
  $('#t-lang').value = getLang();
  $('#t-lang').addEventListener('change', e => saveSettings({ ...settings, lang: e.target.value }));
  $('#t-lite').setAttribute('aria-pressed', settings.lite);
  $('#t-lite').textContent = settings.lite ? t('ui.liteOn') : t('ui.lite');
  $('#t-lite').addEventListener('click', () => saveSettings({ ...settings, lite: !settings.lite }));
  $('#draft-note').hidden = getLang() === 'en';
  $('#lite-note').hidden = !settings.lite;
  $('#loading-text').textContent = t('ui.loading', { mb: '0.0' });

  const globe = createGlobe($('#globe'), { onPick: pickObject });
  let world, stats, obj, bright;
  try {
    [world, stats, obj, bright] = await Promise.all([getJSON('data/world.json'), getJSON('data/stats.json'),
      getJSON(settings.lite ? 'data/objects-lite.json' : 'data/objects.json'), getJSON('data/bright.json').catch(() => ({ sats: [] }))]);
  } catch (err) {
    $('#loading-text').textContent = t('ui.loadError');
    console.error(err); return;
  }
  const big = !settings.lite && Math.min(window.innerWidth, window.innerHeight) > 700 ? 4096 : 2048;
  const earthPlain = paintEarth(world, { size: big });
  const ramp = rampFor(stats);
  let earthOwners = null;
  globe.setEarth(earthPlain);

  fillStats(stats);
  const P = prepare(obj), N = P.N;
  const A = globe.setObjects(N);
  const types = obj.types;
  const tname = new Array(N); for (let k = 0; k < N; k++) tname[k] = types[obj.t[k]];
  const typeRGB = Object.fromEntries(types.map(x => [x, hex(COLORS[x])]));
  const visible = new Uint8Array(N).fill(1);
  const brightIds = new Set(bright.sats.map(s => s.id));

  /* ---------- state ---------- */
  const state = { mode: 'intro', shown: { working: true, rocket: true, old: true, debris: true, unknown: true },
                  year: stats.years[stats.years.length - 1], owners: ['US'], event: 0, city: CITIES[0] };
  const ownerIndex = new Map(obj.owners.map(([c], i) => [c, i]));

  function paint() {
    const m = state.mode, dim = [0.42, 0.45, 0.68];
    const ownerSet = new Set(state.owners.map(c => ownerIndex.get(c)));
    for (let k = 0; k < N; k++) {
      const ty = tname[k];
      let rgb = typeRGB[ty], a = state.shown[ty] ? 1 : 0, s = ty === 'debris' ? 2.0 : 2.4;
      if (m === 'years') { if (obj.y[k] > state.year) a = 0; }
      else if (m === 'owners') {
        const mine = ownerSet.has(obj.o[k]) && obj.t[k] <= 1;
        rgb = mine ? [1, 0.91, 0.66] : dim; a = mine ? 1 : 0.18; s = mine ? 3.4 : 1.8;
      } else if (m === 'events') {
        const mine = obj.ev[k] === state.event;
        rgb = mine ? typeRGB.debris : dim; a = mine ? 1 : 0.12; s = mine ? 3.4 : 1.8;
      } else if (m === 'sky') {
        const mine = brightIds.has(obj.id[k]);
        rgb = mine ? [1, 0.91, 0.66] : dim; a = mine ? 1 : 0.15; s = mine ? 7 : 1.8;
      } else if (m === 'rules' || m === 'quiz' || m === 'clean') { a = 1; }
      A.col[3 * k] = rgb[0]; A.col[3 * k + 1] = rgb[1]; A.col[3 * k + 2] = rgb[2];
      A.alpha[k] = a; A.size[k] = s; visible[k] = a > 0 ? 1 : 0;
    }
    propagateAll(P, simMs, A.pos, visible);
    globe.touched();
  }

  /* ---------- time ---------- */
  const speeds = [[1, 'ui.speed1'], [60, 'ui.speed2'], [600, 'ui.speed3']];
  let speedI = 0, playing = true, simMs = Date.now(), lastReal = performance.now(), lastProp = 0;
  globe.onFrame(() => {
    const now = performance.now(), dt = now - lastReal; lastReal = now;
    if (playing) simMs += dt * speeds[speedI][0];
    const every = speeds[speedI][0] === 1 ? 500 : 0;
    if (playing && now - lastProp >= every) { propagateAll(P, simMs, A.pos, visible); globe.touchPos(); lastProp = now; }
    placeOverlays();
    if (cardIndex >= 0 && now - lastCard > 1000) { renderCard(); lastCard = now; }
  });
  $('#t-play').addEventListener('click', e => {
    playing = !playing; e.currentTarget.textContent = playing ? t('ui.pause') : t('ui.play'); e.currentTarget.setAttribute('aria-pressed', playing);
  });
  $('#t-speed').addEventListener('click', e => { speedI = (speedI + 1) % speeds.length; e.currentTarget.textContent = t(speeds[speedI][1]); });
  $('#t-in').addEventListener('click', () => globe.zoomBy(0.8));
  $('#t-out').addEventListener('click', () => globe.zoomBy(1.25));

  /* ---------- overlays: country pins, city pin, ring labels ---------- */
  const mkPin = (label, cls = '') => {
    const el = document.createElement('div'); el.className = 'pin ' + cls; el.hidden = true;
    const span = document.createElement('span'); span.textContent = label; el.appendChild(span);
    $('#stage').appendChild(el); return el;
  };
  const pins = PLACES.map(pl => ({ el: mkPin(t('place.' + pl.iso)), pos: toScene(pl.lat, pl.lon, 1.0), kind: 'country' }));
  const cityPin = { el: mkPin('', 'city'), pos: new THREE.Vector3(), kind: 'city' };
  pins.push(cityPin);
  const labels = ['zone.lowTitle', 'zone.midTitle', 'zone.highTitle'].map(k => {
    const d = document.createElement('div'); d.className = 'ring-label'; d.textContent = t(k); d.hidden = true; $('#stage').appendChild(d); return d;
  });
  const front = new THREE.Vector3();
  function placeOverlays() {
    for (const p of pins) {
      const wanted = p.kind === 'city' ? state.mode === 'sky' : (state.mode !== 'zones' && state.mode !== 'sky');
      const s = globe.screenOf(p.pos);
      const show = wanted && globe.facing(p.pos.clone().multiplyScalar(1.001)) && s.z < 1;
      p.el.hidden = !show;
      if (show) { p.el.style.left = s.x + 'px'; p.el.style.top = s.y + 'px'; }
    }
    const on = state.mode === 'zones';
    front.copy(globe.camera.position); front.y = 0; front.normalize();
    labels.forEach((el, i) => {
      el.hidden = !on; if (!on) return;
      const p = globe.screenOf(front.clone().multiplyScalar(globe.ringRadii[i]));
      el.style.left = p.x + 'px'; el.style.top = (p.y + 16) + 'px';
    });
  }

  /* ---------- tap a dot ---------- */
  let cardIndex = -1, lastCard = 0;
  function pickObject(i) {
    cardIndex = i; globe.select(i);
    $('#card').hidden = i < 0;
    if (i >= 0) renderCard();
  }
  function renderCard() {
    const k = cardIndex, f = facts(P, k, simMs), ty = tname[k];
    $('#card-kind').innerHTML = `<i style="background:${COLORS[ty]}"></i>${esc(t('type1.' + ty))}`;
    $('#card-name').textContent = obj.n[k];
    const period = f.periodMin < 180 ? t('card.minutes', { n: Math.round(f.periodMin) }) : t('card.hours', { n: (f.periodMin / 60).toFixed(1) });
    const [code, eng] = obj.owners[obj.o[k]];
    const rows = [
      [t('card.owner'), ownerName(code, eng)],
      [ty === 'debris' ? t('card.fromLaunch') : t('card.launched'), obj.y[k] || t('card.unknown')],
      [t('card.height'), `${fmt(Math.round(f.height))} km`],
      [t('card.speed'), `${fmt(Math.round(f.speedKmh / 100) * 100)} km/h`],
      [t('card.period'), period],
    ];
    $('#card-facts').innerHTML = rows.map(() => '<dt></dt><dd></dd>').join('');
    $('#card-facts').querySelectorAll('dt').forEach((el, j) => { el.textContent = rows[j][0]; });
    $('#card-facts').querySelectorAll('dd').forEach((el, j) => { el.textContent = rows[j][1]; });
    $('#card-note').textContent = (obj.x[k] ? t('card.exact') : t('card.estimated')) + ' ' + t('card.catalogue', { id: obj.id[k] });
  }
  $('#card-x').addEventListener('click', () => pickObject(-1));

  /* ---------- tonight's sky ---------- */
  function renderSky() {
    const c = state.city, cityName = t('city.' + c.key);
    cityPin.pos.copy(toScene(c.lat, c.lon, 1.0));
    cityPin.el.firstChild.textContent = cityName;
    const list = visiblePasses(bright.sats, c, Date.now(), 24);
    const box = $('#passes');
    if (!list.length) { box.innerHTML = `<p class="callout">${esc(t('sky.none', { city: cityName }))}</p>`; }
    else box.innerHTML = list.slice(0, 8).map(p => {
      const d = new Date(p.start), name = t('sat.' + p.sat.id) !== 'sat.' + p.sat.id ? t('sat.' + p.sat.id) : p.sat.name;
      const level = BRIGHTNESS[p.sat.id] || 'faint';
      return `<div class="pass">
        <div class="pass-time"><b>${esc(fmtTime(d, c.tz))}</b><span>${esc(fmtDay(d, c.tz))}</span></div>
        <div class="pass-body"><h4>${esc(name)} <span class="lvl ${level}">${esc(t('sky.' + level))}</span></h4>
          <p>${esc(t('sky.path', { from: t('dir.' + compass(p.fromAz)), to: t('dir.' + compass(p.toAz)), el: p.maxEl, min: p.minutes }))}</p></div>
      </div>`;
    }).join('');
    const tleDate = new Date(bright.updated || stats.updated);
    $('#sky-note').textContent = t('sky.note', { city: cityName, date: fmtDate(tleDate) });
    if (state.mode === 'sky') globe.lookAt(c.lat, c.lon);
  }
  $('#city-btns').innerHTML = CITIES.map((c, i) => `<button class="chip" data-i="${i}" aria-pressed="${i === 0}">${esc(t('city.' + c.key))}</button>`).join('');
  $('#city-btns').addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    $('#city-btns').querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', 'false'));
    b.setAttribute('aria-pressed', 'true'); state.city = CITIES[+b.dataset.i]; renderSky();
  });
  renderSky();

  /* ---------- build the chapters ---------- */
  buildTypeRows(stats, state.shown, paint);
  const years = buildYears(stats, y => { state.year = y; if (state.mode === 'years') paint(); });
  buildOwners(stats, codes => { state.owners = codes; paint(); });
  buildEvents(stats, i => { state.event = i; paint(); });
  buildRules();
  buildQuiz(stats);

  /* ---------- scrolling switches the mode ---------- */
  const CAMERA = {
    intro: { dist: 3.4, lat: 6, lon: 58 }, types: { dist: 3.6 }, zones: { dist: 17, lat: 22 },
    years: { dist: 4.2 }, owners: { dist: 3.3, lat: 20 }, events: { dist: 3.6, lat: 30 },
    rules: { dist: 3.8 }, clean: { dist: 3.4 }, sky: { dist: 3.2 }, quiz: { dist: 3.8 },
  };
  function setMode(m) {
    if (m === state.mode) return;
    state.mode = m;
    const c = CAMERA[m] || {};
    if (c.dist) globe.zoom(c.dist);
    if (c.lat !== undefined) globe.lookAt(c.lat, c.lon ?? globe.view.tLon);
    if (m === 'sky') globe.lookAt(state.city.lat, state.city.lon);
    globe.showRings(m === 'zones');
    if (m === 'owners') { earthOwners = earthOwners || paintEarth(world, { size: big, fill: ramp, highlight: null }); globe.setEarth(earthOwners); }
    else globe.setEarth(earthPlain);
    if (m !== 'years') years.stop();
    paint();
  }
  const io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) setMode(e.target.dataset.mode);
  }, { rootMargin: window.innerWidth <= 760 ? '-55% 0px -40% 0px' : '-45% 0px -45% 0px' });
  document.querySelectorAll('.step').forEach(s => io.observe(s));

  paint();
  $('#loading').classList.add('done');
  globe.lookAt(CAMERA.intro.lat, CAMERA.intro.lon); globe.zoom(CAMERA.intro.dist);
}

/* offline support on the real website (not inside preview frames) */
if ('serviceWorker' in navigator && window.top === window && /^(https:|http:\/\/localhost)/.test(location.href)) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

start();
