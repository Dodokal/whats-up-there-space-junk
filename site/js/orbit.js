// orbit.js — moves every object along its orbit (two-body Kepler + J2 drift).
// Simple on purpose: good for teaching, not for steering spacecraft (no air drag, no SGP4).
// Units: km, seconds. Output positions are in Earth radii, in the globe's (three.js) axes.

const MU = 398600.4418, RE = 6378.137, J2 = 1.08263e-3;
const TAU = Math.PI * 2, D2R = Math.PI / 180;

/** Turn the column arrays from objects.json into fast typed arrays. */
export function prepare(o) {
  const N = o.id.length;
  const f64 = () => new Float64Array(N);
  const P = { N, a: f64(), e: f64(), sq: f64(), ci: f64(), si: f64(), raan: f64(), argp: f64(),
              M0: f64(), n: f64(), ep: f64(), dRaan: f64(), dArgp: f64() };
  for (let k = 0; k < N; k++) {
    const a = o.a[k], e = o.e[k], i = o.i[k] * D2R;
    const n = o.mm[k] * TAU / 86400;                 // rad/s
    const p = a * (1 - e * e);
    const f = n * J2 * (RE / p) ** 2;
    P.a[k] = a; P.e[k] = e; P.sq[k] = Math.sqrt(1 - e * e);
    P.ci[k] = Math.cos(i); P.si[k] = Math.sin(i);
    P.raan[k] = o.raan[k] * D2R; P.argp[k] = o.argp[k] * D2R; P.M0[k] = o.M[k] * D2R;
    P.n[k] = n; P.ep[k] = o.ep[k];
    P.dRaan[k] = -1.5 * f * P.ci[k];
    P.dArgp[k] = 0.75 * f * (5 * P.ci[k] * P.ci[k] - 1);
  }
  return P;
}

/** Greenwich sidereal angle (radians) for a time in ms. */
export function gmst(ms) {
  const jd = ms / 86400000 + 2440587.5;
  return (((280.46061837 + 360.98564736629 * (jd - 2451545.0)) % 360) + 360) % 360 * D2R;
}

function solveE(M, e) {
  let E = e < 0.8 ? M : Math.PI;
  for (let j = 0; j < 6; j++) {
    const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-7) break;
  }
  return E;
}

/** Earth-fixed position of object k at time ms → [x, y, z] in km (ECEF). */
export function ecef(P, k, ms, out = [0, 0, 0], th = gmst(ms)) {
  const dt = ms / 1000 - P.ep[k];
  const a = P.a[k], e = P.e[k];
  const M = (P.M0[k] + P.n[k] * dt) % TAU;
  const E = solveE(M, e);
  const xp = a * (Math.cos(E) - e), yp = a * P.sq[k] * Math.sin(E);
  const O = P.raan[k] + P.dRaan[k] * dt, w = P.argp[k] + P.dArgp[k] * dt;
  const cO = Math.cos(O), sO = Math.sin(O), cw = Math.cos(w), sw = Math.sin(w), ci = P.ci[k], si = P.si[k];
  const x = (cO * cw - sO * sw * ci) * xp + (-cO * sw - sO * cw * ci) * yp;
  const y = (sO * cw + cO * sw * ci) * xp + (-sO * sw + cO * cw * ci) * yp;
  const z = (sw * si) * xp + (cw * si) * yp;
  const ct = Math.cos(th), st = Math.sin(th);
  out[0] = ct * x + st * y; out[1] = -st * x + ct * y; out[2] = z;
  return out;
}

/** Fill a Float32Array (3 per object) with globe-space positions (Earth radius = 1). */
export function propagateAll(P, ms, pos, visible) {
  const th = gmst(ms), v = [0, 0, 0];
  for (let k = 0; k < P.N; k++) {
    if (visible && !visible[k]) continue;           // hidden dots don't need maths
    ecef(P, k, ms, v, th);
    // ECEF → three.js axes: x = x, y = north (z), z = -y
    pos[3 * k] = v[0] / RE; pos[3 * k + 1] = v[2] / RE; pos[3 * k + 2] = -v[1] / RE;
  }
}

/** Kid-friendly facts for one object right now. */
export function facts(P, k, ms) {
  const v = ecef(P, k, ms);
  const r = Math.hypot(v[0], v[1], v[2]);
  const speed = Math.sqrt(MU * (2 / r - 1 / P.a[k]));     // km/s
  const lat = Math.asin(v[2] / r) / D2R, lon = Math.atan2(v[1], v[0]) / D2R;
  const periodMin = TAU / P.n[k] / 60;
  return { height: r - RE, speedKmh: speed * 3600, lat, lon, periodMin };
}

export const EARTH_RADIUS_KM = RE;
