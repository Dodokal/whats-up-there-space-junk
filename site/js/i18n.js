// i18n.js — tiny translation helper. Text lives in lang/<code>.json (flat "key": "text").
// Missing keys fall back to English, so a half-finished translation still works.

export const LANGS = { en: 'English', ny: 'Chichewa', am: 'አማርኛ', ne: 'नेपाली' };
const LOCALE = { en: 'en-GB', ny: 'en-GB', am: 'am-ET', ne: 'ne-NP' };   // ny has no browser locale yet
let en = {}, dict = {}, lang = 'en';

async function getJSON(url) { const r = await fetch(url); if (!r.ok) throw new Error(url); return r.json(); }

export async function loadLang(code) {
  en = await getJSON('lang/en.json');
  dict = en;
  if (code !== 'en') {
    try { dict = { ...en, ...(await getJSON(`lang/${code}.json`)) }; } catch (e) { code = 'en'; }
  }
  lang = code;
  document.documentElement.lang = code;
  document.body.dataset.lang = code;
  return code;
}

/** t('key', {n: 5}) → text with {n} filled in. */
export function t(key, vars) {
  let s = dict[key] ?? en[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
  return s;
}

/** Put translated text into every element with data-i18n (strings are ours, so markup is allowed). */
export function applyDOM() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const v = dict[el.dataset.i18n];
    if (v !== undefined && v !== '') el.innerHTML = v;
  });
}

export const getLang = () => lang;
/** Does this browser know the language's dates and country names? (Older/smaller browsers may not.) */
const supported = () => lang !== 'ny' && Intl.DateTimeFormat.supportedLocalesOf([LOCALE[lang]]).length > 0;
export const locale = () => LOCALE[lang] || 'en-GB';

/** Date like "3 December 2026" in the current language. */
export function fmtDate(d, opts = { day: 'numeric', month: 'long', year: 'numeric' }) {
  if (lang !== 'en' && !supported() && dict['months']) {
    const m = dict['months'].split(',');
    return `${d.getDate()} ${m[d.getMonth()]} ${d.getFullYear()}`;
  }
  return d.toLocaleDateString(locale(), opts);
}
/** 12-hour time, e.g. 7:08 PM. */
export function fmtTime(d, timeZone) {
  const o = { hour: 'numeric', minute: '2-digit', hour12: true };
  if (timeZone) o.timeZone = timeZone;
  return d.toLocaleTimeString(lang === 'en' || !supported() ? 'en-US' : locale(), o);
}
export function fmtDay(d, timeZone) {
  if (lang !== 'en' && !supported() && dict['days']) {
    const wd = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone }).formatToParts(d)[0].value;
    const i = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(wd);
    return dict['days'].split(',')[i];
  }
  return d.toLocaleDateString(locale(), { weekday: 'long', timeZone });
}

/** Country name in the current language, from an ISO code (falls back to the given English name). */
let regionNames = null;
export function countryName(iso, fallback) {
  if (!iso || lang === 'en' || !supported()) return fallback;
  try {
    regionNames = regionNames && regionNames.lang === lang ? regionNames : Object.assign(new Intl.DisplayNames([locale()], { type: 'region' }), { lang });
    return regionNames.of(iso) || fallback;
  } catch (e) { return fallback; }
}
