// ui.js — builds the story panels from data: type rows, year chart, owner rows,
// Africa list, debris events, rules timeline and the quiz. Every number comes from stats.json;
// every word comes from lang/<code>.json through t().
import { t, fmtDate, fmtTime, countryName } from './i18n.js';

export const COLORS = { working: '#16a6d4', rocket: '#cc8f0c', old: '#9a86f0', debris: '#ef5a4c', unknown: '#9a86f0' };
export const fmt = n => Number(n).toLocaleString('en-US');
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = s => document.querySelector(s);

/* SATCAT owner code → ISO 3166 code, so the browser can name the country in any language */
const ISO = { US: 'US', CIS: 'RU', PRC: 'CN', UK: 'GB', JPN: 'JP', FR: 'FR', IND: 'IN', ISRO: 'IN', IT: 'IT', GER: 'DE', CA: 'CA',
  SKOR: 'KR', SPN: 'ES', TURK: 'TR', AUS: 'AU', ROC: 'TW', ARGN: 'AR', FIN: 'FI', NOR: 'NO', GREC: 'GR', ISRA: 'IL', UAE: 'AE',
  BRAZ: 'BR', SING: 'SG', INDO: 'ID', SAUD: 'SA', POL: 'PL', POR: 'PT', EGYP: 'EG', SWED: 'SE', NETH: 'NL', SWTZ: 'CH', DEN: 'DK',
  BEL: 'BE', ASRA: 'AT', MEX: 'MX', THAI: 'TH', MALA: 'MY', VTNM: 'VN', PAKI: 'PK', IRAN: 'IR', KAZ: 'KZ', UKR: 'UA', NPL: 'NP',
  ALG: 'DZ', ANG: 'AO', BWA: 'BW', DJI: 'DJ', ETH: 'ET', GHA: 'GH', KEN: 'KE', MA: 'MA', MUS: 'MU', NIG: 'NG', RWA: 'RW',
  SAFR: 'ZA', SDN: 'SD', SEN: 'SN', TUN: 'TN', UGA: 'UG', ZWE: 'ZW', NZ: 'NZ', LUXE: 'LU', CZCH: 'CZ', BGD: 'BD', NKOR: 'KP' };
export function ownerName(code, english) {
  if (code === 'CIS') return t('owner.CIS');
  if (code === 'TBD' || code === 'UNK') return t('owner.unknown');
  return countryName(ISO[code], english);
}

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
  const io = stats.in_orbit, africa = stats.africa, when = new Date(stats.updated);
  const extra = {
    junk: io.old + io.rocket + io.debris + io.unknown,
    updated_human: t('ui.dateAt', { date: fmtDate(when), time: fmtTime(when) }),
    africa_first: africa.length ? `${africa[0].first_year} (${ownerName(africa[0].code, africa[0].name)})` : '—',
    africa_count: africa.length,
  };
  document.querySelectorAll('[data-stat]').forEach(el => {
    const key = el.dataset.stat;
    const v = key in extra ? extra[key] : key.split('.').reduce((o, k) => o?.[k], stats);
    if (v === undefined) return;
    el.textContent = typeof v === 'number' && !/year/.test(key) ? fmt(v) : v;
  });
}

/* ---------- chapter 1: object types ---------- */
export function buildTypeRows(stats, shown, onToggle, lite) {
  const io = stats.in_orbit, order = ['working', 'rocket', 'old', 'debris'];
  const max = Math.max(...order.map(k => io[k]));
  const box = $('#type-rows');
  box.setAttribute('aria-label', t('c1.rowsLabel'));
  box.innerHTML = order.map(k => `
    <button class="row" data-type="${k}" aria-pressed="${shown[k]}">
      <div class="row-top"><span><i style="background:${COLORS[k]}"></i>${t('type.' + k)}</span><b>${fmt(io[k])}</b></div>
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
    if (!W) return;
    const max = Math.max(...vals), step = max > 3000 ? 2000 : 500, top = Math.ceil(max / step) * step;
    const bw = (W - padL) / ys.length, y = v => padT + (H - padT - padB) * (1 - v / top);
    let s = '';
    for (let v = 0; v <= top; v += step) s += `<line x1="${padL}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(255,255,255,${v ? .08 : .3})"/><text x="${padL - 6}" y="${y(v) + 5}" text-anchor="end">${v ? fmt(v) : 0}</text>`;
    ys.forEach((yr, i) => {
      const h = Math.max(vals[i] ? 1.5 : 0, y(0) - y(vals[i]));
      const x = padL + i * bw + Math.min(1, bw * 0.15);
      const w = Math.max(1, bw - Math.min(2, bw * 0.3));
      s += `<rect x="${x}" y="${y(0) - h}" width="${w}" height="${h}" rx="${Math.min(2, w / 2)}" fill="${yr <= year ? '#ffe9a8' : 'rgba(255,233,168,.25)'}"/>`;
      if ((W > 360 && yr % 20 === 0) || (W <= 360 && yr % 40 === 0)) s += `<text x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${yr}</text>`;
    });
    const iS = ys.indexOf(2019);
    s += `<text x="${padL + 4}" y="${y(vals[0]) - 10}" fill="#f4f2ff">Sputnik 1</text>`;
    if (iS > 0 && W > 360) s += `<text x="${padL + iS * bw - 6}" y="${y(vals[ys.indexOf(2020)] || 0) - 8}" text-anchor="end" fill="#f4f2ff">${esc(t('chart.internet'))}</text>`;
    svg.innerHTML = s;
    svg.dataset.bw = bw; svg.dataset.padL = padL;
  };
  const ro = new ResizeObserver(draw); ro.observe(fig);
  svg.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect(), i = Math.floor((e.clientX - r.left - +svg.dataset.padL) / +svg.dataset.bw);
    if (i < 0 || i >= ys.length) return hideTip();
    showTip(t('chart.tip', { year: ys[i] + (ys[i] === last ? ' ' + t('chart.soFar') : ''), n: fmt(vals[i]) }), e.clientX, r.top + 10);
  });
  svg.addEventListener('pointerleave', hideTip);
  $('#years-table').innerHTML = `<table><thead><tr><th>${t('table.year')}</th><th>${t('table.launched')}</th><th>${t('table.stillUp')}</th></tr></thead><tbody>${ys.map((yr, i) => `<tr><td>${yr}</td><td>${fmt(vals[i])}</td><td>${fmt(stats.still_up[i])}</td></tr>`).reverse().join('')}</tbody></table>`;

  const set = v => { year = +v; range.value = year; $('#y-out').textContent = year; draw(); onYear(year); };
  range.addEventListener('input', () => { stop(); set(range.value); });
  let timer = null;
  const stop = () => { clearInterval(timer); timer = null; $('#y-play').textContent = t('c3.play'); };
  $('#y-play').addEventListener('click', () => {
    if (timer) return stop();
    if (year >= last) set(ys[0]);
    $('#y-play').textContent = t('c3.pause');
    timer = setInterval(() => { if (year >= last) return stop(); set(year + 1); }, 140);
  });
  return { set, stop };
}

/* ---------- chapter 4: owners + Africa ---------- */
export const AFRICA = ['ALG', 'ANG', 'BWA', 'DJI', 'EGYP', 'ETH', 'GHA', 'KEN', 'MA', 'MUS', 'NIG', 'RWA', 'SAFR', 'SDN', 'SEN', 'TUN', 'UGA', 'ZWE'];
export function buildOwners(stats, onSelect) {
  const list = stats.countries.filter(c => !['TBD', 'UNK'].includes(c.code)).slice(0, 7);
  const af = stats.countries.filter(c => AFRICA.includes(c.code));
  list.push({ code: 'AFRICA', name: t('owner.africaAll'), up: af.reduce((s, c) => s + c.up, 0), codes: AFRICA });
  const max = Math.max(...list.map(c => c.up));
  const box = $('#owner-rows');
  box.setAttribute('aria-label', t('c4.rowsLabel'));
  box.innerHTML = list.map((c, i) => `
    <button class="row ${i ? '' : 'sel'}" data-i="${i}" aria-pressed="${i ? 'false' : 'true'}" style="opacity:1">
      <div class="row-top"><span>${esc(c.codes ? c.name : ownerName(c.code, c.name))}</span><b>${fmt(c.up)}</b></div>
      <div class="bar"><i style="width:${Math.max(0.6, c.up / max * 100).toFixed(1)}%;background:#ffe9a8"></i></div>
    </button>`).join('');
  box.addEventListener('click', e => {
    const b = e.target.closest('.row'); if (!b) return;
    box.querySelectorAll('.row').forEach(r => { r.classList.remove('sel'); r.setAttribute('aria-pressed', 'false'); });
    b.classList.add('sel'); b.setAttribute('aria-pressed', 'true');
    const c = list[+b.dataset.i]; onSelect(c.codes || [c.code]);
  });
  $('#africa-list').innerHTML = stats.africa.map(a => `
    <li><b>${esc(ownerName(a.code, a.name))}</b>${esc(t('africa.first', { year: a.first_year }))}<br><span>${esc(t('africa.counts', { ever: fmt(a.ever), up: fmt(a.up) }))}</span></li>`).join('');
}

/** Sequential ramp (one hue, light → dark) for the map, on a log scale. */
export function rampFor(stats) {
  const byMap = {};
  for (const c of stats.countries) if (c.map) byMap[c.map] = (byMap[c.map] || 0) + c.up;
  const max = Math.log10(Math.max(...Object.values(byMap)) + 1);
  const stops = [[253, 227, 181], [244, 163, 92], [196, 80, 27]];
  return name => {
    const v = byMap[name]; if (!v) return null;
    const x = Math.log10(v + 1) / max, s = x < 0.5 ? 0 : 1, u = x < 0.5 ? x / 0.5 : (x - 0.5) / 0.5;
    return `rgb(${stops[s].map((a, j) => Math.round(a + (stops[s + 1][j] - a) * u))})`;
  };
}

/* ---------- chapter 5: debris events ---------- */
export function buildEvents(stats, onSelect) {
  const box = $('#event-list');
  box.setAttribute('aria-label', t('c5.rowsLabel'));
  box.innerHTML = stats.events.map((e, i) => `
    <button class="ev" data-i="${i}" aria-pressed="${i === 0}">
      <h4>${esc(e.name)} <span>${esc(t(`ev.${e.key}.date`))} · ${esc(t(`ev.${e.key}.who`))}</span></h4>
      <p>${esc(t(`ev.${e.key}.what`))}</p>
      <div class="nums"><span><b>${fmt(e.pieces)}</b> ${esc(t('ev.pieces'))}</span><span><b>${fmt(e.still_up)}</b> ${esc(t('ev.still'))}</span></div>
    </button>`).join('');
  box.addEventListener('click', e => {
    const b = e.target.closest('.ev'); if (!b) return;
    box.querySelectorAll('.ev').forEach(x => x.setAttribute('aria-pressed', 'false'));
    b.setAttribute('aria-pressed', 'true'); onSelect(+b.dataset.i);
  });
}

/* ---------- chapter 6: rules ---------- */
const RULES = [['1967', 'law'], ['1972', 'law'], ['1975', 'law'], ['2002', 'promise'], ['2007', 'promise'], ['2022', 'law'], ['2022', 'promise'], ['2023', 'promise']];
export function buildRules() {
  $('#rules-list').innerHTML = RULES.map(([y, k], i) => `
    <li><h4><span class="yr">${y}</span>${esc(t(`rule${i + 1}.title`))} <span class="tag ${k}">${esc(t('tag.' + k))}</span></h4><p>${esc(t(`rule${i + 1}.text`))}</p></li>`).join('');
}

/* ---------- quiz ---------- */
export function buildQuiz(stats) {
  const io = stats.in_orbit, junk = io.old + io.rocket + io.debris + io.unknown;
  const nat = stats.countries.filter(c => c.map);
  const top = nat[0];
  const zones = Object.entries(stats.zones).sort((a, b) => b[1] - a[1]);
  const c1408 = stats.events.find(e => e.key === 'c1408') || { pieces: 0, still_up: 0 };
  const Q = [
    { k: 'q1', a: 0, n: 4 },
    { k: 'q2', a: junk > io.working ? 1 : 0, n: 2, v: { working: fmt(io.working), junk: fmt(junk) } },
    { k: 'q3', a: 0, n: 4, opts: nat.slice(0, 4).map(c => ownerName(c.code, c.name)), v: { name: ownerName(top.code, top.name), n: fmt(top.up) } },
    { k: 'q4', a: ['low', 'middle', 'high'].indexOf(zones[0][0]), n: 3, v: { n: fmt(zones[0][1]), zone: t('zone.' + zones[0][0]) } },
    { k: 'q5', a: 0, n: 4, v: { pieces: fmt(c1408.pieces), still: fmt(c1408.still_up) } },
    { k: 'q6', a: 1, n: 2 },
  ].map(x => {
    let opts = x.opts || Array.from({ length: x.n }, (_, j) => t(`${x.k}.o${j + 1}`));
    let a = x.a;
    if (opts.length > 2) {                       // mix the options so the answer isn't always first
      const idx = opts.map((_, i) => i).sort(() => Math.random() - 0.5);
      opts = idx.map(i => opts[i]); a = idx.indexOf(a);
    }
    return { q: t(`${x.k}.q`), opts, a, why: t(`${x.k}.why`, x.v) };
  });
  const box = $('#quiz-box');
  let score = 0, done = 0;
  const render = () => {
    score = 0; done = 0;
    box.innerHTML = Q.map((x, i) => `
      <div class="q" data-i="${i}"><h4>${i + 1}. ${esc(x.q)}</h4>
        <div class="opts">${x.opts.map((o, j) => `<button class="opt" data-j="${j}">${esc(o)}</button>`).join('')}</div>
        <p class="why" hidden></p></div>`).join('') +
      `<div class="quiz-foot"><p class="score" aria-live="polite">${esc(t('quiz.score', { s: 0, n: Q.length }))}</p><button class="btn" id="quiz-again">${esc(t('quiz.again'))}</button></div>`;
    box.querySelector('#quiz-again').addEventListener('click', render);
  };
  box.addEventListener('click', e => {
    const b = e.target.closest('.opt'); if (!b) return;
    const qd = b.closest('.q'), x = Q[+qd.dataset.i], j = +b.dataset.j;
    qd.querySelectorAll('.opt').forEach((o, k) => { o.disabled = true; if (k === x.a) o.classList.add('right'); });
    if (j !== x.a) b.classList.add('wrong'); else score++;
    const w = qd.querySelector('.why'); w.hidden = false; w.textContent = (j === x.a ? t('quiz.yes') : t('quiz.no')) + ' ' + x.why;
    done++;
    box.querySelector('.score').textContent = t('quiz.score', { s: score, n: Q.length }) +
      (done === Q.length ? ' · ' + (score === Q.length ? t('quiz.expert') : t('quiz.well')) : '');
  });
  render();
}
