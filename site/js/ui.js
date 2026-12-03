// ui.js — builds the story panels from data: type rows, year chart, owner rows,
// Africa list, debris events, rules timeline and the quiz. Every number comes from stats.json
// except the few outside facts written in index.html (with their sources in the footer).

export const COLORS = { working: '#16a6d4', rocket: '#cc8f0c', old: '#9a86f0', debris: '#ef5a4c', unknown: '#9a86f0' };
export const TYPE_LABEL = { working: 'Working satellites', rocket: 'Rocket parts', old: 'Old, broken satellites', debris: 'Junk pieces', unknown: 'Unknown objects' };
const fmt = n => Number(n).toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = s => document.querySelector(s);

/* tooltip shared by charts */
const tip = $('#tip');
export function showTip(text, x, y) {
  tip.textContent = text; tip.hidden = false;
  const w = tip.offsetWidth;
  tip.style.left = Math.min(window.innerWidth - w - 8, Math.max(8, x - w / 2)) + 'px';
  tip.style.top = Math.max(8, y - 44) + 'px';
}
export const hideTip = () => { tip.hidden = true; };

/* ---------- numbers in the text ---------- */
export function fillStats(stats) {
  const io = stats.in_orbit;
  const africa = stats.africa;
  const when = new Date(stats.updated);
  const extra = {
    junk: io.old + io.rocket + io.debris + io.unknown,
    updated_human: when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) + ' at ' +
      when.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
    africa_first: africa.length ? `${africa[0].first_year} (${africa[0].name})` : '—',
    africa_count: africa.length,
  };
  document.querySelectorAll('[data-stat]').forEach(el => {
    const key = el.dataset.stat;
    let v = key in extra ? extra[key] : key.split('.').reduce((o, k) => o?.[k], stats);
    if (v === undefined) return;
    el.textContent = typeof v === 'number' && !/year/.test(key) ? fmt(v) : v;
  });
}

/* ---------- chapter 1: object types ---------- */
export function buildTypeRows(stats, shown, onToggle) {
  const io = stats.in_orbit, order = ['working', 'rocket', 'old', 'debris'];
  const max = Math.max(...order.map(k => io[k]));
  const box = $('#type-rows');
  box.innerHTML = order.map(k => `
    <button class="row" data-type="${k}" aria-pressed="${shown[k]}">
      <div class="row-top"><span><i style="background:${COLORS[k]}"></i>${TYPE_LABEL[k]}</span><b>${fmt(io[k])}</b></div>
      <div class="bar"><i style="width:${(io[k] / max * 100).toFixed(1)}%;background:${COLORS[k]}"></i></div>
    </button>`).join('');
  box.addEventListener('click', e => {
    const b = e.target.closest('.row'); if (!b) return;
    const k = b.dataset.type; shown[k] = !shown[k];
    if (k === 'old') shown.unknown = shown.old;
    b.setAttribute('aria-pressed', shown[k]); onToggle();
  });
}

/* ---------- chapter 3: launches per year ---------- */
export function buildYears(stats, onYear) {
  const fig = $('#years-fig'), ys = stats.years, vals = stats.launched;
  const last = ys[ys.length - 1];
  const range = $('#y-range'); range.min = ys[0]; range.max = last; range.value = last;
  let year = last;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); fig.appendChild(svg);
  const draw = () => {
    const W = fig.clientWidth, H = fig.clientHeight, padL = 44, padB = 26, padT = 34;
    const max = Math.max(...vals), step = max > 3000 ? 2000 : 500, top = Math.ceil(max / step) * step;
    const bw = (W - padL) / ys.length, y = v => padT + (H - padT - padB) * (1 - v / top);
    let s = '';
    for (let t = 0; t <= top; t += step) s += `<line x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}" stroke="rgba(255,255,255,${t ? .08 : .3})"/><text x="${padL - 6}" y="${y(t) + 5}" text-anchor="end">${t ? fmt(t) : 0}</text>`;
    ys.forEach((yr, i) => {
      const h = Math.max(vals[i] ? 1.5 : 0, y(0) - y(vals[i]));
      const x = padL + i * bw + Math.min(1, bw * 0.15);
      const w = Math.max(1, bw - Math.min(2, bw * 0.3));
      s += `<rect x="${x}" y="${y(0) - h}" width="${w}" height="${h}" rx="${Math.min(2, w / 2)}" fill="${yr <= year ? '#ffe9a8' : 'rgba(255,233,168,.25)'}"/>`;
      if (yr % 20 === 0 && W > 360 || (W <= 360 && yr % 40 === 0)) s += `<text x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${yr}</text>`;
    });
    // two notes
    const i0 = 0, iS = ys.indexOf(2019);
    s += `<text x="${padL + 4}" y="${y(vals[i0]) - 10}" fill="#f4f2ff">Sputnik 1</text>`;
    if (iS > 0 && W > 360) s += `<text x="${padL + iS * bw - 6}" y="${y(vals[ys.indexOf(2020)] || 0) - 8}" text-anchor="end" fill="#f4f2ff">Internet satellites take off →</text>`;
    svg.innerHTML = s;
    svg.dataset.bw = bw; svg.dataset.padL = padL;
  };
  const ro = new ResizeObserver(draw); ro.observe(fig);
  svg.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect(), i = Math.floor((e.clientX - r.left - +svg.dataset.padL) / +svg.dataset.bw);
    if (i < 0 || i >= ys.length) return hideTip();
    showTip(`${ys[i]}${ys[i] === last ? ' (so far)' : ''}: ${fmt(vals[i])} satellites launched`, e.clientX, r.top + 10);
  });
  svg.addEventListener('pointerleave', hideTip);
  $('#years-table').innerHTML = `<table><thead><tr><th>Year</th><th>Launched</th><th>Still up today</th></tr></thead><tbody>${ys.map((yr, i) => `<tr><td>${yr}</td><td>${fmt(vals[i])}</td><td>${fmt(stats.still_up[i])}</td></tr>`).reverse().join('')}</tbody></table>`;

  const set = v => {
    year = +v; range.value = year; $('#y-out').textContent = year; draw(); onYear(year);
  };
  range.addEventListener('input', () => { stop(); set(range.value); });
  let timer = null;
  const stop = () => { clearInterval(timer); timer = null; $('#y-play').textContent = '▶ Play'; };
  $('#y-play').addEventListener('click', () => {
    if (timer) return stop();
    if (year >= last) set(ys[0]);
    $('#y-play').textContent = '❚❚ Pause';
    timer = setInterval(() => { if (year >= last) return stop(); set(year + 1); }, 140);
  });
  return { set, stop };
}

/* ---------- chapter 4: owners + Africa ---------- */
export const AFRICA = ['ALG', 'ANG', 'BWA', 'DJI', 'EGYP', 'ETH', 'GHA', 'KEN', 'MA', 'MUS', 'NIG', 'RWA', 'SAFR', 'SDN', 'SEN', 'TUN', 'UGA', 'ZWE'];
export function buildOwners(stats, onSelect) {
  const list = stats.countries.filter(c => !['TBD', 'UNK'].includes(c.code)).slice(0, 7);
  const af = stats.countries.filter(c => AFRICA.includes(c.code));
  list.push({ code: 'AFRICA', name: 'All African countries together', up: af.reduce((s, c) => s + c.up, 0), codes: AFRICA });
  const max = Math.max(...list.map(c => c.up));
  const box = $('#owner-rows');
  box.innerHTML = list.map((c, i) => `
    <button class="row ${i ? '' : 'sel'}" data-i="${i}" aria-pressed="${i ? 'false' : 'true'}" style="opacity:1">
      <div class="row-top"><span>${esc(c.name)}</span><b>${fmt(c.up)}</b></div>
      <div class="bar"><i style="width:${Math.max(0.6, c.up / max * 100).toFixed(1)}%;background:#ffe9a8"></i></div>
    </button>`).join('');
  box.addEventListener('click', e => {
    const b = e.target.closest('.row'); if (!b) return;
    box.querySelectorAll('.row').forEach(r => { r.classList.remove('sel'); r.setAttribute('aria-pressed', 'false'); });
    b.classList.add('sel'); b.setAttribute('aria-pressed', 'true');
    const c = list[+b.dataset.i]; onSelect(c.codes || [c.code], c.name);
  });
  $('#africa-list').innerHTML = stats.africa.map(a => `
    <li><b>${esc(a.name)}</b>first in ${a.first_year}<br><span>${fmt(a.ever)} launched · ${fmt(a.up)} still up</span></li>`).join('');
  return list;
}

/** Sequential ramp (one hue, light → dark) for the map, on a log scale. */
export function rampFor(stats) {
  const byMap = {};
  for (const c of stats.countries) if (c.map) byMap[c.map] = (byMap[c.map] || 0) + c.up;
  const max = Math.log10(Math.max(...Object.values(byMap)) + 1);
  const stops = [[253, 227, 181], [244, 163, 92], [196, 80, 27]];
  return name => {
    const v = byMap[name]; if (!v) return null;
    const t = Math.log10(v + 1) / max, s = t < 0.5 ? 0 : 1, u = t < 0.5 ? t / 0.5 : (t - 0.5) / 0.5;
    const c = stops[s].map((a, j) => Math.round(a + (stops[s + 1][j] - a) * u));
    return `rgb(${c})`;
  };
}

/* ---------- chapter 5: debris events ---------- */
export function buildEvents(stats, onSelect) {
  const box = $('#event-list');
  box.innerHTML = stats.events.map((e, i) => `
    <button class="ev" data-i="${i}" aria-pressed="${i === 0}">
      <h4>${esc(e.name)} <span>${esc(e.date)} · ${esc(e.who)}</span></h4>
      <p>${esc(e.what)}</p>
      <div class="nums"><span><b>${fmt(e.pieces)}</b> pieces tracked</span><span><b>${fmt(e.still_up)}</b> still in orbit today</span></div>
    </button>`).join('');
  box.addEventListener('click', e => {
    const b = e.target.closest('.ev'); if (!b) return;
    box.querySelectorAll('.ev').forEach(x => x.setAttribute('aria-pressed', 'false'));
    b.setAttribute('aria-pressed', 'true'); onSelect(+b.dataset.i);
  });
}

/* ---------- chapter 6: rules ---------- */
const RULES = [
  ['1967', 'Outer Space Treaty', 'law', 'Space is free for every country to explore, and nobody can own the Moon. Each country is responsible for everything it sends up.'],
  ['1972', 'Liability Convention', 'law', 'If your satellite damages something, your country has to pay.'],
  ['1975', 'Registration Convention', 'law', 'Countries tell the United Nations about every object they launch, like a birth certificate for satellites.'],
  ['2002', 'Space agency debris guidelines', 'promise', 'The world’s space agencies agreed to stop leaving dead satellites in low orbit for more than 25 years.'],
  ['2007', 'UN space debris guidelines', 'promise', 'Seven simple rules backed by the UN: don’t let things explode, avoid crashes, clean up when the job is done.'],
  ['2022', 'Five-year rule (USA)', 'law', 'Satellites licensed by the United States in low orbit must come down within 5 years after their job ends.'],
  ['2022', 'Stop blowing up satellites', 'promise', '155 countries voted at the UN to stop missile tests that smash satellites into junk.'],
  ['2023', 'Zero Debris Charter', 'promise', 'A plan to stop making new space junk by 2030. Countries, companies and universities can sign it.'],
];
export function buildRules() {
  $('#rules-list').innerHTML = RULES.map(([y, t, k, p]) => `
    <li><h4><span class="yr">${y}</span>${t} <span class="tag ${k}">${k}</span></h4><p>${p}</p></li>`).join('');
}

/* ---------- quiz ---------- */
export function buildQuiz(stats) {
  const io = stats.in_orbit, junk = io.old + io.rocket + io.debris + io.unknown;
  const top = stats.countries.filter(c => c.map)[0];
  const zones = Object.entries(stats.zones).sort((a, b) => b[1] - a[1]);
  const zoneName = { low: 'Low orbit', middle: 'Middle orbit', high: 'High orbit' };
  const c1408 = stats.events.find(e => e.key === 'c1408');
  const others = stats.countries.filter(c => c.map && c.code !== top.code).slice(0, 3).map(c => c.name);
  const Q = [
    { q: 'What was the very first satellite?', opts: ['Sputnik 1', 'The International Space Station', 'Starlink', 'The Hubble Space Telescope'], a: 0,
      why: 'Sputnik 1 was launched by the Soviet Union on 4 October 1957.' },
    { q: 'Which is there more of in orbit right now?', opts: ['Working satellites', 'Junk, old satellites and rocket parts'], a: junk > io.working ? 1 : 0,
      why: `${fmt(io.working)} working satellites and ${fmt(junk)} pieces of junk, old satellites and rocket parts, in the latest data.` },
    { q: 'Which country has the most satellites in orbit?', opts: [top.name, ...others], a: 0, why: `${top.name} has ${fmt(top.up)} satellites in orbit.` },
    { q: 'At which height do most objects fly?', opts: ['Low orbit', 'Middle orbit', 'High orbit'], a: ['low', 'middle', 'high'].indexOf(zones[0][0]),
      why: `${fmt(zones[0][1])} objects are in ${zoneName[zones[0][0]].toLowerCase()}.` },
    { q: 'Russia smashed its old satellite Cosmos 1408 in 2021. What happened to most of the pieces?', opts: ['They fell and burned up in the air', 'They flew to the Moon', 'Astronauts collected them', 'They are all still up there'], a: 0,
      why: c1408 ? `Of ${fmt(c1408.pieces)} tracked pieces, only ${fmt(c1408.still_up)} are still in orbit. Low junk slowly falls back down.` : 'Low junk slowly falls back down.' },
    { q: 'Is the Zero Debris Charter a law or a promise?', opts: ['A law', 'A promise'], a: 1, why: 'It is a promise: nobody is forced to sign it or follow it.' },
  ];
  for (const x of Q) if (x.opts.length > 2) {          // mix the options so the answer isn't always first
    const idx = x.opts.map((_, i) => i).sort(() => Math.random() - 0.5);
    x.opts = idx.map(i => x.opts[i]); x.a = idx.indexOf(x.a);
  }
  const box = $('#quiz-box');
  let score = 0, done = 0;
  const render = () => {
    score = 0; done = 0;
    box.innerHTML = Q.map((x, i) => `
      <div class="q" data-i="${i}"><h4>${i + 1}. ${esc(x.q)}</h4>
        <div class="opts">${x.opts.map((o, j) => `<button class="opt" data-j="${j}">${esc(o)}</button>`).join('')}</div>
        <p class="why" hidden></p></div>`).join('') +
      `<div class="quiz-foot"><p class="score" aria-live="polite">Score: 0 / ${Q.length}</p><button class="btn" id="quiz-again">Try again</button></div>`;
    box.querySelector('#quiz-again').addEventListener('click', render);
  };
  box.addEventListener('click', e => {
    const b = e.target.closest('.opt'); if (!b) return;
    const qd = b.closest('.q'), x = Q[+qd.dataset.i], j = +b.dataset.j;
    qd.querySelectorAll('.opt').forEach((o, k) => { o.disabled = true; if (k === x.a) o.classList.add('right'); });
    if (j !== x.a) b.classList.add('wrong'); else score++;
    const w = qd.querySelector('.why'); w.hidden = false; w.textContent = (j === x.a ? 'Yes! ' : 'Not quite. ') + x.why;
    done++;
    box.querySelector('.score').textContent = `Score: ${score} / ${Q.length}` + (done === Q.length ? (score === Q.length ? ' · Space expert!' : ' · Well done!') : '');
  });
  render();
}
