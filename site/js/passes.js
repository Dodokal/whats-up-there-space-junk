// passes.js — which bright satellites can you see from a town tonight?
// Uses SGP4 (satellite.js, global `satellite`) with real TLE lines from data/bright.json.
// A pass is "visible" when the satellite is above 10°, the sky is dark (Sun below −6°)
// and the satellite itself is still in sunlight (outside Earth's shadow).

const D2R = Math.PI / 180, RE = 6378.137;

export const CITIES = [
  { key: 'lilongwe', lat: -13.9626, lon: 33.7741, tz: 'Africa/Blantyre' },
  { key: 'blantyre', lat: -15.7861, lon: 35.0058, tz: 'Africa/Blantyre' },
  { key: 'addis', lat: 9.0300, lon: 38.7400, tz: 'Africa/Addis_Ababa' },
  { key: 'kathmandu', lat: 27.7172, lon: 85.3240, tz: 'Asia/Kathmandu' },
];

/** How bright each famous satellite usually looks (for kids: "very bright" etc.). */
export const BRIGHTNESS = { 25544: 'vbright', 48274: 'bright', 20580: 'medium' };

/** Direction of the Sun in Earth-centred inertial axes (low-precision almanac formula). */
function sunDir(ms) {
  const n = ms / 86400000 + 2440587.5 - 2451545.0;
  const L = (280.460 + 0.9856474 * n) % 360, g = ((357.528 + 0.9856003 * n) % 360) * D2R;
  const lam = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * D2R, eps = (23.439 - 0.0000004 * n) * D2R;
  return [Math.cos(lam), Math.cos(eps) * Math.sin(lam), Math.sin(eps) * Math.sin(lam)];
}

/** Sun height above the horizon (degrees) at a place and time. */
export function sunElevation(ms, lat, lon) {
  const s = sunDir(ms), gm = satellite.gstime(new Date(ms));
  const x = s[0] * Math.cos(gm) + s[1] * Math.sin(gm), y = -s[0] * Math.sin(gm) + s[1] * Math.cos(gm), z = s[2];
  const la = lat * D2R, lo = lon * D2R;
  return Math.asin(x * Math.cos(la) * Math.cos(lo) + y * Math.cos(la) * Math.sin(lo) + z * Math.sin(la)) / D2R;
}

function inSunlight(p, s) {                        // p: satellite ECI (km), s: unit Sun direction
  const d = p.x * s[0] + p.y * s[1] + p.z * s[2];
  if (d > 0) return true;
  return p.x * p.x + p.y * p.y + p.z * p.z - d * d > RE * RE;
}

/** Visible passes for one place over the next `hours` hours, sorted by time. */
export function visiblePasses(sats, city, startMs = Date.now(), hours = 24) {
  const obs = { latitude: city.lat * D2R, longitude: city.lon * D2R, height: 0.5 };
  const out = [], step = 20000;
  for (const sat of sats) {
    let rec;
    try { rec = satellite.twoline2satrec(sat.l1, sat.l2); } catch (e) { continue; }
    let cur = null;
    for (let ms = startMs; ms < startMs + hours * 3600e3; ms += step) {
      const d = new Date(ms), pv = satellite.propagate(rec, d);
      if (!pv || !pv.position) break;
      const look = satellite.ecfToLookAngles(obs, satellite.eciToEcf(pv.position, satellite.gstime(d)));
      const el = look.elevation / D2R;
      if (el > 10) {
        cur = cur || { sat, maxEl: 0, vis: [] };
        const visible = sunElevation(ms, city.lat, city.lon) < -6 && inSunlight(pv.position, sunDir(ms));
        if (visible) {
          cur.vis.push({ ms, az: look.azimuth / D2R, el });
          if (el > cur.maxEl) cur.maxEl = el;
        }
      } else if (cur) {
        if (cur.vis.length) out.push(finish(cur));
        cur = null;
      }
    }
    if (cur && cur.vis.length) out.push(finish(cur));
  }
  return out.sort((a, b) => a.start - b.start);
}

function finish(p) {
  const a = p.vis[0], b = p.vis[p.vis.length - 1];
  return { sat: p.sat, start: a.ms, end: b.ms, fromAz: a.az, toAz: b.az, maxEl: Math.round(p.maxEl),
           minutes: Math.max(1, Math.round((b.ms - a.ms) / 60000)) };
}

/** Compass direction key (n, ne, e …) for an azimuth in degrees. */
export const compass = az => ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'][Math.round(((az % 360) + 360) % 360 / 45) % 8];
