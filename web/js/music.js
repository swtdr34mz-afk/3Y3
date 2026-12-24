// 3Y3 - the music: keys, moods, chords, patterns, and the band that plays them. No sound in here (that is synth.js),
// only what is played when, so it can be tested. Everything picked lands on the beat and in the key: a look takes
// its time, and the music must not suffer from it.

export const KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const MOODS = {
  DARK: { scale: [0, 2, 3, 5, 7, 8, 10], tune: [0, 3, 5, 7, 10], degrees: [0, 2, 3, 4, 5, 6] },
  BRIGHT: { scale: [0, 2, 4, 5, 7, 9, 11], tune: [0, 2, 4, 7, 9], degrees: [0, 1, 2, 3, 4, 5] },
  DREAMY: { scale: [0, 2, 4, 6, 7, 9, 11], tune: [0, 2, 4, 7, 9], degrees: [0, 1, 2, 4, 5, 6] },
  DESERT: { scale: [0, 1, 4, 5, 7, 8, 10], tune: [0, 1, 4, 5, 7], degrees: [0, 1, 3, 5, 6, 2] },
};
export const MOOD_NAMES = Object.keys(MOODS);
export const LANES = ['kick', 'snare', 'hats', 'perc', 'bass', 'arp'];

// velocities per 16th; 0 = nothing. Three per lane, every one fits every other.
const p = (s) => [...s.replace(/\s/g, '')].map((c) => (c === '.' ? 0 : Number(c) / 9));
export const PATTERNS = {
  kick: [p('9... .... 9... ....'), p('9... 9... 9... 9...'), p('9..6 ..8. ..9. ....')],
  snare: [p('.... 8... .... 8...'), p('.... 8..3 .3.. 8...'), p('.... .... 8... ....')],
  hats: [p('..6. ..6. ..6. ..6.'), p('6.4. 6.4. 6.4. 6.4.'), p('6353 6353 6353 6354')],
  perc: [p('...5 .... ..5. ....'), p('5..5 ..5. ..5. 5...'), p('.... ...5 .... .5.5')],
  bass: [p('8... .... .... ....'), p('8..7 ..7. 8... ..7.'), p('..8. ..8. ..8. ..8.')],
  arp: [p('6... 5... 6... 5...'), p('6.5. 5.6. 5.5. 6.5.'), p('6454 5464 5454 6454')],
};

export function chordNotes(key, mood, i) {   // four notes around middle C: root, third, fifth and the octave or a colour
  const m = MOODS[mood], s = m.scale;
  const at = (d) => s[d % 7] + 12 * Math.floor(d / 7);
  if (i === 6) return voice([0, s[3] === 6 ? 2 : 5, 7, 12].map((x) => 60 + key + x));     // the open one: neither sad nor happy
  const d = m.degrees[i], out = [at(d), at(d + 2), at(d + 4), at(d + 6)];
  return voice(out.map((x) => 60 + key + x));
}
function voice(n) {   // close together, always in the same place: chords flow into each other
  return n.map((x) => { while (x > 67) x -= 12; while (x < 55) x += 12; return x; }).filter((x, i, a) => a.indexOf(x) === i).sort((a, b) => a - b);
}
export function chordRoot(key, mood, i) {
  const m = MOODS[mood];
  let r = 36 + key + (i === 6 ? 0 : m.scale[m.degrees[i]]);
  while (r > 43) r -= 12;
  while (r < 31) r += 12;
  return r;
}
export function chordName(key, mood, i) {
  const m = MOODS[mood], s = m.scale;
  if (i === 6) return KEYS[key] + (s[3] === 6 ? 'sus2' : 'sus4');
  const d = m.degrees[i], at = (x) => s[x % 7] + 12 * Math.floor(x / 7), third = at(d + 2) - at(d), fifth = at(d + 4) - at(d);
  return KEYS[(key + s[d]) % 12] + (fifth === 6 ? (third === 4 ? '♭5' : 'dim') : fifth === 8 ? '+' : third === 3 ? 'm' : '');
}
// the whole name, with its seventh: what a musician reads
export function chordFull(key, mood, i) {
  const n = chordName(key, mood, i);
  if (i === 6) return n;
  const m = MOODS[mood], s = m.scale, d = m.degrees[i], at = (x) => s[x % 7] + 12 * Math.floor(x / 7), iv = [2, 4, 6].map((x) => at(d + x) - at(d)).join(' '), r = KEYS[(key + s[d]) % 12];
  return r + ({ '3 7 10': 'm7', '4 7 11': 'maj7', '4 7 10': '7', '3 6 10': 'm7♭5', '3 7 11': 'm(maj7)', '4 8 11': 'maj7♯5', '3 6 9': 'dim7', '4 6 10': '7♭5', '4 6 11': 'maj7♭5' }[iv] ?? '');
}
export function tuneNote(key, mood, i) {   // seven notes of the five-note scale, upwards
  const t = MOODS[mood].tune;
  let base = 60 + key;
  if (key > 7) base -= 12;
  return base + t[i % 5] + 12 * Math.floor(i / 5);
}
export const noteName = (n) => KEYS[((n % 12) + 12) % 12];
export function snap(note, key, mood) {    // a hummed note -> the nearest one in the scale
  let best = 0, far = 99;
  for (let n = Math.floor(note) - 3; n <= note + 3; n++) if (MOODS[mood].scale.includes((((n - key) % 12) + 12) % 12) && Math.abs(n - note) < far) { far = Math.abs(n - note); best = n; }
  return best;
}

// The band. tick(n, t) is called once per 16th, ahead of time, and says what sounds at t:
//   { what: 'chord', t, notes, root, again }   replaces the chord before; [] = silence; again: the same one, a new bar
//   { what: 'tune', t, note, dur, vel }  { what: 'bass' | 'arp', ... the same }  { what: 'drum', t, name, vel }
export class Band {
  constructor() {
    this.bpm = 90; this.key = 9; this.mood = 'DARK';
    this.lanes = { kick: 0, snare: 0, hats: 0, perc: 0, bass: 0, arp: 0 };
    this.chord = -1; this.bars = 4;
    this.layers = []; this.rec = 'off'; this.recAt = 0; this.layer = null; this.loopAt = 0; this.n = -1;
    this.waiting = []; this.hum = 0; this.humFrom = -1; this.humNote = 0; this.arpAt = 0;
  }
  get step() { return 60 / this.bpm / 4; }
  get len() { return this.bars * 16; }
  // what the player does; it sounds on the next 8th (a chord) or 16th (a note)
  pickChord(i) { this.waiting = this.waiting.filter((w) => w.what !== 'chord'); this.waiting.push({ what: 'chord', i }); }
  pickTune(i) { if (this.waiting.length < 8) this.waiting.push({ what: 'tune', i }); }
  setHum(note) { this.hum = note; }            // 0 = quiet
  cycle(lane) { this.lanes[lane] = (this.lanes[lane] + 1) % 4; return this.lanes[lane]; }
  record() {
    if (this.rec === 'armed') { this.rec = 'off'; return; }
    if (this.rec === 'on') { this.finish(); return; }
    this.rec = 'armed';
  }
  undo() { if (this.rec === 'on') { this.rec = 'off'; this.layer = null; } else this.layers.pop(); }
  clear() { this.layers = []; this.rec = 'off'; this.layer = null; }
  setBars(b) { if (!this.layers.length && this.rec === 'off') this.bars = b; return this.bars; }
  stop() { this.rec = 'off'; this.layer = null; this.waiting = []; this.chord = -1; this.hum = 0; this.humFrom = -1; this.n = -1; }
  finish() { if (this.layer && this.layer.length) this.layers.push(this.layer); this.layer = null; this.rec = 'off'; }

  tick(n, t) {
    const out = [], bar0 = n % 16 === 0, dt = this.step;
    this.n = n;
    if (this.rec === 'on' && n - this.recAt >= this.len) { this.endHum(n); this.finish(); }
    if (this.rec === 'armed' && bar0) {
      // the first layer says where the loop starts, the others start with it
      if (!this.layers.length) this.loopAt = n;
      if ((n - this.loopAt) % this.len === 0) {
        this.rec = 'on'; this.recAt = n; this.layer = [];
        if (this.chord >= 0 && !this.layers.some((l) => l.some((e) => e.what === 'chord')) && !this.waiting.some((w) => w.what === 'chord')) this.layer.push({ at: 0, what: 'chord', i: this.chord });
      }
    }
    const pos = (n - this.loopAt) % this.len;
    let chord = null;
    for (const l of this.layers) for (const e of l) if (e.at === pos) e.what === 'chord' ? (chord = e.i) : out.push(this.tune(e, t, dt));
    const later = [];
    for (const w of this.waiting) {
      if (w.what === 'chord') {
        if (n % 2) { later.push(w); continue; }
        chord = w.i;
        if (this.rec === 'on') this.layer.push({ at: n - this.recAt, what: 'chord', i: w.i });
      } else if (out.some((e) => e.what === 'tune' && e.picked)) later.push(w);      // one note a 16th
      else {
        const e = { at: n - this.recAt, what: 'tune', i: w.i, dur: 3, vel: 0.8 };
        out.push({ ...this.tune(e, t, dt), picked: true });
        if (this.rec === 'on') this.layer.push(e);
      }
    }
    this.waiting = later;
    if (chord !== null && chord !== this.chord) { this.chord = chord; out.push(this.chordEvent(t, false)); }
    else if (bar0 && this.chord >= 0) out.push(this.chordEvent(t, true));
    if (this.hum !== this.humNote) { this.endHum(n); this.humNote = this.hum; this.humFrom = this.hum ? n : -1; }
    for (const name of ['kick', 'snare', 'hats', 'perc']) {
      const v = this.lanes[name] ? PATTERNS[name][this.lanes[name] - 1][n % 16] : 0;
      if (v) out.push({ what: 'drum', t, name, vel: v });
    }
    if (this.chord >= 0) {
      const b = this.lanes.bass ? PATTERNS.bass[this.lanes.bass - 1][n % 16] : 0, a = this.lanes.arp ? PATTERNS.arp[this.lanes.arp - 1][n % 16] : 0;
      if (b) out.push({ what: 'bass', t, note: chordRoot(this.key, this.mood, this.chord), dur: dt * (this.lanes.bass === 1 ? 14 : 1.8), vel: b });
      if (a) {
        const c = chordNotes(this.key, this.mood, this.chord), up = [...c, ...c.map((x) => x + 12)], turn = up.length * 2 - 2, k = this.arpAt++ % turn;
        out.push({ what: 'arp', t, note: up[k < up.length ? k : turn - k] + 12, dur: dt * 1.6, vel: a });
      }
    }
    if (bar0) this.arpAt = 0;
    return out;
  }
  endHum(n) {
    if (this.rec === 'on' && this.humFrom >= 0 && this.humNote) {
      const from = Math.max(this.recAt, this.humFrom);
      if (n > from) this.layer.push({ at: from - this.recAt, what: 'tune', note: this.humNote - this.key, dur: n - from, vel: 0.8 });
    }
    if (this.humFrom >= 0) this.humFrom = n;
  }
  // (a hummed note is kept relative to the key and put back into the scale: loops follow KEY and MOOD)
  tune(e, t, dt) { return { what: 'tune', t, note: 'note' in e ? snap(e.note + this.key, this.key, this.mood) : tuneNote(this.key, this.mood, e.i), dur: e.dur * dt, vel: e.vel }; }
  chordEvent(t, again) { return { what: 'chord', t, notes: this.chord < 0 ? [] : chordNotes(this.key, this.mood, this.chord), root: this.chord < 0 ? 0 : chordRoot(this.key, this.mood, this.chord), again }; }
}

// what was played, as a MIDI file: chords, melody, bass, arp, drums - a track each
export const CHANNELS = { chord: 0, tune: 1, bass: 2, arp: 3, drum: 9 };
export const DRUMS = { kick: 36, snare: 38, hats: 42, perc: 37 };
export function midiFile(events, bpm, end) {
  const TPQ = 480, tick = (t) => Math.max(0, Math.round((t * bpm / 60) * TPQ)), last = tick(end);
  const vlq = (v) => { const b = [v & 127]; while ((v >>= 7)) b.unshift((v & 127) | 128); return b; };
  const str = (s) => [...s].map((c) => c.charCodeAt(0));
  const chunk = (body) => [...str('MTrk'), ...[24, 16, 8, 0].map((s) => (body.length >>> s) & 255), ...body];
  const us = Math.round(6e7 / bpm), tracks = [chunk([0, 255, 81, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255, 0, 255, 88, 4, 4, 2, 24, 8, 0, 255, 47, 0])];
  const names = { chord: 'CHORDS', tune: 'MELODY', bass: 'BASS', arp: 'ARP', drum: 'DRUMS' };
  for (const what of Object.keys(names)) {
    const list = [], ch = CHANNELS[what], note = (n, a, b, v) => { if (b > a) list.push([a, 1, n, Math.max(1, Math.min(127, Math.round(v * 127)))], [b, 0, n, 0]); };
    const mine = events.filter((e) => e.what === what);
    if (what === 'chord') {
      const ch2 = mine.filter((e) => !e.again);
      ch2.forEach((e, i) => { for (const n of e.notes) note(n, tick(e.t), i + 1 < ch2.length ? tick(ch2[i + 1].t) : last, 0.7); });
    } else if (what === 'drum') for (const e of mine) note(DRUMS[e.name], tick(e.t), tick(e.t) + 60, e.vel);
    else {
      // a note that starts again while it still sounds is ended first; twice at the same moment is once
      const by = {};
      for (const e of mine.sort((a, b) => a.t - b.t)) { const l = (by[e.note] ||= []); if (!l.length || tick(l.at(-1).t) !== tick(e.t)) l.push(e); }
      for (const l of Object.values(by)) l.forEach((e, i) => note(e.note, tick(e.t), Math.min(last, tick(e.t + e.dur), i + 1 < l.length ? tick(l[i + 1].t) : last), e.vel));
    }
    if (!list.length) continue;
    list.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let at = 0;
    const body = [0, 255, 3, names[what].length, ...str(names[what])];
    for (const [t, on, n, v] of list) { body.push(...vlq(t - at), (on ? 0x90 : 0x80) | ch, n, v); at = t; }
    body.push(...vlq(Math.max(0, last - at)), 255, 47, 0);
    tracks.push(chunk(body));
  }
  return new Uint8Array([...str('MThd'), 0, 0, 0, 6, 0, 1, 0, tracks.length, TPQ >> 8, TPQ & 255, ...tracks.flat()]);
}
