// 3Y3 - aiming: from a shaky point on the screen (eyes, head, mouse, eye tracker) to one of nine big fields, and from
// resting on a field to playing it. No page in here, so it can be tested.

export const REST = 4;                                        // the middle of the 3 x 3 fields: nothing ever happens there

export class OneEuro {                                        // steady when still, quick when it moves (Casiez et al. 2012)
  constructor(min = 0.9, beta = 1.6) { this.min = min; this.beta = beta; this.x = null; this.dx = 0; this.t = 0; }
  next(x, t) {                                                // t in seconds
    if (this.x === null || t - this.t > 0.5 || t <= this.t) { this.x = x; this.dx = 0; this.t = t; return x; }
    const dt = t - this.t, a = (fc) => 1 / (1 + 1 / (2 * Math.PI * fc * dt));
    this.dx += a(1) * ((x - this.x) / dt - this.dx);
    this.x += a(this.min + this.beta * Math.abs(this.dx)) * (x - this.x);
    this.t = t;
    return this.x;
  }
}

// which field (0..8, row by row); the one you are on is a little bigger, so its border does not flicker
export function fieldAt(x, y, now = -1, grip = 0.035) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return -1;
  x = Math.min(0.9999, Math.max(0, x)); y = Math.min(0.9999, Math.max(0, y));       // past the edge still counts: eyes overshoot
  if (now >= 0) { const c = now % 3, r = Math.floor(now / 3); if (x > c / 3 - grip && x < (c + 1) / 3 + grip && y > r / 3 - grip && y < (r + 1) / 3 + grip) return now; }
  return Math.floor(y * 3) * 3 + Math.floor(x * 3);
}

// Resting on a field fills it; full = played. Looking away for a moment does not empty it at once. After that it has
// to be left before it plays again - except where `repeat` says that staying means "again".
export class Dwell {
  constructor(ms = 800) { this.ms = ms; this.fill = new Array(9).fill(0); this.done = -1; this.on = -1; this.away = 0; }
  reset() { this.fill.fill(0); this.done = this.on; this.away = 0; }
  move(field, dt, { usable = () => true, repeat = () => false, slow = () => 1, fires = true } = {}) {
    this.on = field;
    if (this.done >= 0 && field !== this.done) { this.away += dt; if (this.away > 160) this.done = -1; } else this.away = 0;
    let hit = -1;
    for (let i = 0; i < 9; i++) {
      if (i === field && i !== REST && i !== this.done && usable(i)) {
        this.fill[i] = Math.min(1, this.fill[i] + (fires ? dt / (this.ms * slow(i)) : 0));
        if (this.fill[i] >= 1) hit = i;
      } else if (i !== this.done) this.fill[i] = Math.max(0, this.fill[i] - (2 * dt) / this.ms);
      else this.fill[i] = 0;
    }
    if (hit >= 0) this.fired(hit, repeat(hit));
    return hit;
  }
  fired(i, again = false) { this.fill.fill(0); this.done = again ? -1 : i; this.away = 0; }
}

// one switch: the fields light up one after the other, the switch takes the one that is lit
export class Scan {
  constructor(ms = 1100) { this.ms = ms; this.at = 0; this.left = ms; this.order = [0, 1, 2, 5, 8, 7, 6, 3]; }
  get field() { return this.order[this.at]; }
  restart() { this.at = 0; this.left = this.ms * 1.5; }        // a new page: more time for the first
  move(dt, usable = () => true) {
    this.left -= dt;
    if (this.left > 0 && usable(this.field)) return this.field;
    for (let k = 0; k < 8; k++) { this.at = (this.at + 1) % 8; if (usable(this.field)) break; }
    this.left = this.ms;
    return this.field;
  }
}

// a sign of the face or the voice (0..1) becomes one press: held long enough, then let go before the next one
export class Press {
  constructor(on = 0.5, hold = 300) { this.on = on; this.hold = hold; this.since = 0; this.fired = false; }
  next(v, dt) {
    if (v > this.on) { this.since += dt; if (this.since >= this.hold && !this.fired) { this.fired = true; return true; } }
    else if (v < this.on * 0.7) { this.since = 0; this.fired = false; }
    return false;
  }
}

/* ------------------------------------------------------------------------------------------------ the face --- */
// MediaPipe's 478 points -> what 3Y3 needs: where the irises are in the eyes, where the head points, and the signs.
// The eyes' part is learned by calibration, so its signs do not matter; the head's x is the player's right = +.
export function faceFeatures(pts, shapes = {}, aspect = 4 / 3) {
  const P = (i) => ({ x: pts[i].x * aspect, y: pts[i].y, z: (pts[i].z || 0) * aspect });
  const eye = (iris, a, b, up, lo) => {                       // the iris between the corners and between the lids
    const i = P(iris), A = P(a), B = P(b), U = P(up), L = P(lo), wx = B.x - A.x, wy = B.y - A.y, w2 = wx * wx + wy * wy || 1e-9;
    const along = ((i.x - A.x) * wx + (i.y - A.y) * wy) / w2, across = ((i.y - A.y) * wx - (i.x - A.x) * wy) / w2;
    return [along - 0.5, across, Math.hypot(U.x - L.x, U.y - L.y) / Math.sqrt(w2)];
  };
  const r = eye(468, 33, 133, 159, 145), l = eye(473, 362, 263, 386, 374);
  const n = P(1), a = P(234), b = P(454), top = P(10), chin = P(152), w = Math.hypot(b.x - a.x, b.y - a.y) || 1e-9;
  const roll = Math.atan2(b.y - a.y, b.x - a.x), dx = n.x - (a.x + b.x) / 2, dy = n.y - (top.y + chin.y) / 2;
  const yaw = -(dx * Math.cos(roll) + dy * Math.sin(roll)) / w, pitch = (dy * Math.cos(roll) - dx * Math.sin(roll)) / w;
  const s = (k) => shapes[k] || 0;
  return {
    eyes: [(r[0] + l[0]) / 2, (r[1] + l[1]) / 2, (r[2] + l[2]) / 2,
      s('eyeLookOutLeft') - s('eyeLookInLeft'), s('eyeLookInRight') - s('eyeLookOutRight'), (s('eyeLookUpLeft') + s('eyeLookUpRight') - s('eyeLookDownLeft') - s('eyeLookDownRight')) / 2],
    head: [yaw, pitch], place: [(a.x + b.x) / 2 / aspect, (a.y + b.y) / 2, w],
    blink: Math.min(s('eyeBlinkLeft'), s('eyeBlinkRight')), mouth: s('jawOpen'), brows: s('browInnerUp'),
  };
}
const vec = (f) => [...f.eyes, ...f.head, ...f.place];

// Calibration: the player looks at the nine fields in turn; a ridge regression learns where on the screen that is.
// check(): every field is left out once and guessed from the others' lesson - an honest number for "how sure".
export class Gaze {
  constructor() { this.samples = []; this.fit = null; this.dx = 0; this.dy = 0; }
  add(f, field) { this.samples.push({ v: vec(f), field, x: (field % 3 + 0.5) / 3, y: (Math.floor(field / 3) + 0.5) / 3 }); }
  static learn(samples, ridge = 0.02) {
    const n = samples.length, d = samples[0].v.length, mean = new Array(d).fill(0), sd = new Array(d).fill(0);
    for (const s of samples) s.v.forEach((v, i) => (mean[i] += v / n));
    for (const s of samples) s.v.forEach((v, i) => (sd[i] += (v - mean[i]) ** 2 / n));
    for (let i = 0; i < d; i++) sd[i] = Math.sqrt(sd[i]) || 0;
    const z = (v) => [1, ...v.map((x, i) => (sd[i] > 1e-6 ? Math.max(-4, Math.min(4, (x - mean[i]) / sd[i])) : 0))];
    const m = d + 1, A = Array.from({ length: m }, () => new Array(m + 2).fill(0));
    for (const s of samples) { const q = z(s.v); for (let i = 0; i < m; i++) { for (let j = 0; j < m; j++) A[i][j] += q[i] * q[j]; A[i][m] += q[i] * s.x; A[i][m + 1] += q[i] * s.y; } }
    for (let i = 1; i < m; i++) A[i][i] += ridge * n;
    for (let i = 0; i < m; i++) {                             // Gauss with pivots
      let k = i;
      for (let r = i + 1; r < m; r++) if (Math.abs(A[r][i]) > Math.abs(A[k][i])) k = r;
      [A[i], A[k]] = [A[k], A[i]];
      const q = A[i][i] || 1e-9;
      for (let c = i; c < m + 2; c++) A[i][c] /= q;
      for (let r = 0; r < m; r++) if (r !== i && A[r][i]) { const f = A[r][i]; for (let c = i; c < m + 2; c++) A[r][c] -= f * A[i][c]; }
    }
    const wx = A.map((r) => r[m]), wy = A.map((r) => r[m + 1]);
    return (v) => { const q = z(v); let x = 0, y = 0; for (let i = 0; i < m; i++) { x += wx[i] * q[i]; y += wy[i] * q[i]; } return [x, y]; };
  }
  finish() { if (new Set(this.samples.map((s) => s.field)).size < 9) return false; this.fit = Gaze.learn(this.samples); this.dx = this.dy = 0; return true; }
  check() {                                                   // how many of the nine fields are told apart, 0..9
    let ok = 0;
    for (let f = 0; f < 9; f++) {
      const g = Gaze.learn(this.samples.filter((s) => s.field !== f)), mine = this.samples.filter((s) => s.field === f), x = [], y = [];
      for (const s of mine) { const q = g(s.v); x.push(q[0]); y.push(q[1]); }
      const mid = (a) => a.sort((p, q) => p - q)[a.length >> 1];
      if (fieldAt(mid(x), mid(y)) === f) ok++;
    }
    return ok;
  }
  at(f) { if (!this.fit) return [NaN, NaN]; const [x, y] = this.fit(vec(f)); return [x + this.dx, y + this.dy]; }
  // a field was played: the player surely looked at its middle, more or less. Learns slow drift, a little at a time
  drift(field, x, y) {
    const lim = (v) => Math.max(-0.15, Math.min(0.15, v));
    this.dx = lim(this.dx + 0.06 * ((field % 3 + 0.5) / 3 - x)); this.dy = lim(this.dy + 0.06 * ((Math.floor(field / 3) + 0.5) / 3 - y));
  }
}

// the head as a pointer: straight ahead = the middle
export class Head {
  constructor() { this.zero = null; this.gain = 1; }
  center(f) { this.zero = [...f.head]; }
  at(f) { if (!this.zero) this.center(f); return [0.5 + (f.head[0] - this.zero[0]) * 3.4 * this.gain, 0.5 + (f.head[1] - this.zero[1]) * 4.6 * this.gain]; }
}

/* ------------------------------------------------------------------------------------------------ the voice --- */
// the pitch of a hum (McLeod's normalised difference): { hz, sure 0..1, level }
export function pitch(x, sr, lo = 70, hi = 700) {
  const n = x.length, max = Math.min(n >> 1, Math.floor(sr / lo)), min = Math.floor(sr / hi), w = n - max;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += x[i] * x[i];
  const level = Math.sqrt(sum / n), nsdf = new Float32Array(max + 1);
  if (level < 1e-4) return { hz: 0, sure: 0, level };
  for (let k = min - 1; k <= max; k++) { let ac = 0, m = 0; for (let i = 0; i < w; i++) { const a = x[i], b = x[i + k]; ac += a * b; m += a * a + b * b; } nsdf[k] = m > 0 ? (2 * ac) / m : 0; }
  let top = 0;
  for (let k = min; k < max; k++) if (nsdf[k] > nsdf[k - 1] && nsdf[k] >= nsdf[k + 1]) top = Math.max(top, nsdf[k]);
  for (let k = min; k < max; k++) if (nsdf[k] > nsdf[k - 1] && nsdf[k] >= nsdf[k + 1] && nsdf[k] > 0.9 * top) {
    const a = nsdf[k - 1], b = nsdf[k], c = nsdf[k + 1], sh = (a - c) / (2 * (a - 2 * b + c) || 1);
    return { hz: sr / (k + sh), sure: b, level };
  }
  return { hz: 0, sure: 0, level };
}
// a hum -> steady notes: it has to stay on one for a moment, and wobbling between two keeps the first
export class Hum {
  constructor() { this.note = 0; this.next = 0; this.for = 0; this.off = 0; }
  move({ hz, sure, level }, dt, gate = 0.012) {
    if (!hz || sure < 0.82 || level < gate) { this.off += dt; if (this.off > 140) { this.note = 0; this.next = 0; } return this.note; }
    this.off = 0;
    const m = 69 + 12 * Math.log2(hz / 440), near = Math.round(m);
    if (this.note && Math.abs(m - this.note) < 0.7) { this.next = 0; return this.note; }
    if (near !== this.next) { this.next = near; this.for = 0; }
    this.for += dt;
    if (this.for > 70) { this.note = near; this.next = 0; }
    return this.note;
  }
}
