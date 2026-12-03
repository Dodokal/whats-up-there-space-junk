// main.js — loads the data, builds the globe and story, and switches the globe
// between "modes" as the reader scrolls through the chapters.
import * as THREE from 'three';
import { prepare, propagateAll, facts } from './orbit.js';
import { createGlobe, paintEarth, toScene } from './globe.js';
import { COLORS, TYPE_LABEL, fillStats, buildTypeRows, buildYears, buildOwners, rampFor, buildEvents, buildRules, buildQuiz } from './ui.js';

const $ = s => document.querySelector(s);
const fmt = n => Number(n).toLocaleString('en-US');
const PLACES = [                                  // highlighted on the globe with a pin
  { name: 'Malawi', lat: -13.3, lon: 34.0 },
  { name: 'Ethiopia', lat: 8.6, lon: 39.6 },
  { name: 'Nepal', lat: 28.3, lon: 84.1 },
];

/* ---------- load JSON with a real progress counter ---------- */
let loadedBytes = 0;
async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const reader = res.body.getReader(), parts = [];
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    parts.push(value); loadedBytes += value.length;
    $('#loading-text').textContent = `Loading the sky… ${(loadedBytes / 1e6).toFixed(1)} MB`;
  }
  return JSON.parse(await new Blob(parts).text());
}

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

async function start() {
  const globe = createGlobe($('#globe'), { onPick: pickObject });
  let world, stats, obj;
  try {
    [world, stats, obj] = await Promise.all([getJSON('data/world.json'), getJSON('data/stats.json'), getJSON('data/objects.json')]);
  } catch (err) {
    $('#loading-text').textContent = 'Sorry, the satellite data could not load. Please refresh the page.';
    console.error(err); return;
  }
  const big = Math.min(window.innerWidth, window.innerHeight) > 700 ? 4096 : 2048;
  const earthPlain = paintEarth(world, { size: big });
  const ramp = rampFor(stats);
  let earthOwners = null;                       // painted the first time chapter 4 is shown
  globe.setEarth(earthPlain);

  fillStats(stats);
  const P = prepare(obj), N = P.N;
  const A = globe.setObjects(N);
  const types = obj.types;                       // ['working','old','rocket','debris','unknown']
  const tname = new Array(N); for (let k = 0; k < N; k++) tname[k] = types[obj.t[k]];
  const typeRGB = Object.fromEntries(types.map(t => [t, hex(COLORS[t])]));
  const visible = new Uint8Array(N).fill(1);

  /* ---------- state ---------- */
  const state = { mode: 'intro', shown: { working: true, rocket: true, old: true, debris: true, unknown: true },
                  year: stats.years[stats.years.length - 1], owners: ['US'], event: 0 };
  const ownerIndex = new Map(obj.owners.map(([c], i) => [c, i]));

  function paint() {
    const m = state.mode, dim = [0.42, 0.45, 0.68];
    const ownerSet = new Set(state.owners.map(c => ownerIndex.get(c)));
    for (let k = 0; k < N; k++) {
      const t = tname[k];
      let rgb = typeRGB[t], a = state.shown[t] ? 1 : 0, s = 2.4;
      if (t === 'debris') s = 2.0;
      if (m === 'years') { if (obj.y[k] > state.year) a = 0; }
      else if (m === 'owners') {
        const mine = ownerSet.has(obj.o[k]) && obj.t[k] <= 1;
        rgb = mine ? [1, 0.91, 0.66] : dim; a = mine ? 1 : 0.18; s = mine ? 3.4 : 1.8;
      } else if (m === 'events') {
        const mine = obj.ev[k] === state.event;
        rgb = mine ? typeRGB.debris : dim; a = mine ? 1 : 0.12; s = mine ? 3.4 : 1.8;
      } else if (m === 'rules' || m === 'quiz' || m === 'clean') { a = 1; }
      A.col[3 * k] = rgb[0]; A.col[3 * k + 1] = rgb[1]; A.col[3 * k + 2] = rgb[2];
      A.alpha[k] = a; A.size[k] = s; visible[k] = a > 0 ? 1 : 0;
    }
    propagateAll(P, simMs, A.pos, visible);
    globe.touched();
  }

  /* ---------- time ---------- */
  const speeds = [[1, 'Real speed'], [60, '60× faster'], [600, '600× faster']];
  let speedI = 0, playing = true, simMs = Date.now(), lastReal = performance.now(), lastProp = 0;
  globe.onFrame(() => {
    const now = performance.now(), dt = now - lastReal; lastReal = now;
    if (playing) simMs += dt * speeds[speedI][0];
    const every = speeds[speedI][0] === 1 ? 500 : 0;          // real speed: update twice a second
    if (playing && now - lastProp >= every) { propagateAll(P, simMs, A.pos, visible); globe.touchPos(); lastProp = now; }
    placeOverlays();
    if (cardIndex >= 0 && now - lastCard > 1000) { renderCard(); lastCard = now; }
  });
  $('#t-play').addEventListener('click', e => {
    playing = !playing; e.currentTarget.textContent = playing ? 'Pause' : 'Play'; e.currentTarget.setAttribute('aria-pressed', playing);
  });
  $('#t-speed').addEventListener('click', e => { speedI = (speedI + 1) % speeds.length; e.currentTarget.textContent = speeds[speedI][1]; });
  $('#t-in').addEventListener('click', () => globe.zoomBy(0.8));
  $('#t-out').addEventListener('click', () => globe.zoomBy(1.25));

  /* ---------- overlays: country pins + ring labels ---------- */
  const pins = PLACES.map(pl => {
    const el = document.createElement('div'); el.className = 'pin'; el.hidden = true;
    const span = document.createElement('span'); span.textContent = pl.name; el.appendChild(span);
    $('#stage').appendChild(el);
    return { el, pos: toScene(pl.lat, pl.lon, 1.0) };
  });
  const labels = ['Low orbit', 'Middle orbit', 'High orbit'].map(t => {
    const d = document.createElement('div'); d.className = 'ring-label'; d.textContent = t; d.hidden = true; $('#stage').appendChild(d); return d;
  });
  const front = new THREE.Vector3();
  function placeOverlays() {
    for (const { el, pos } of pins) {
      const s = globe.screenOf(pos);
      const show = state.mode !== 'zones' && globe.facing(pos.clone().multiplyScalar(1.001)) && s.z < 1;
      el.hidden = !show;
      if (show) { el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; }
    }
    const on = state.mode === 'zones';
    front.copy(globe.camera.position); front.y = 0; front.normalize();   // nearest point of each ring
    labels.forEach((el, i) => {
      el.hidden = !on; if (!on) return;
      const p = globe.screenOf(front.clone().multiplyScalar(globe.ringRadii[i]));
      el.style.left = p.x + 'px'; el.style.top = (p.y + 16) + 'px';
    });
  }

  /* ---------- tap a dot ---------- */
  let cardIndex = -1, lastCard = 0;
  const ownerName = i => obj.owners[i][1];
  function pickObject(i) {
    cardIndex = i; globe.select(i);
    $('#card').hidden = i < 0;
    if (i >= 0) renderCard();
  }
  function renderCard() {
    const k = cardIndex, f = facts(P, k, simMs), t = tname[k];
    $('#card-kind').innerHTML = `<i style="background:${COLORS[t]}"></i>${TYPE_LABEL[t].replace(/s$/, '')}`;
    $('#card-name').textContent = obj.n[k];
    const period = f.periodMin < 180 ? `${Math.round(f.periodMin)} minutes` : `${(f.periodMin / 60).toFixed(1)} hours`;
    const rows = [
      ['Belongs to', ownerName(obj.o[k])],
      [t === 'debris' ? 'From a launch in' : 'Launched', obj.y[k] || 'not known'],
      ['Height now', `${fmt(Math.round(f.height))} km`],
      ['Speed', `${fmt(Math.round(f.speedKmh / 100) * 100)} km/h`],
      ['Once around Earth', period],
    ];
    $('#card-facts').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd></dd>`).join('');
    $('#card-facts').querySelectorAll('dd').forEach((dd, j) => { dd.textContent = rows[j][1]; });
    $('#card-note').textContent = (obj.x[k] ? 'Real position from today’s orbit data.' : 'Real height and tilt; its spot along the orbit is estimated.') + ` Catalogue number ${obj.id[k]}.`;
  }
  $('#card-x').addEventListener('click', () => pickObject(-1));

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
    rules: { dist: 3.8 }, clean: { dist: 3.4 }, quiz: { dist: 3.8 },
  };
  function setMode(m) {
    if (m === state.mode) return;
    state.mode = m;
    const c = CAMERA[m] || {};
    if (c.dist) globe.zoom(c.dist);
    if (c.lat !== undefined) globe.lookAt(c.lat, c.lon ?? globe.view.tLon);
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

start();
