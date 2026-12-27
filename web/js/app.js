// 3Y3 - the page: nine big fields, what they do, and everything that can point at them
import { Band, KEYS, MOOD_NAMES, LANES, chordName, chordFull, tuneNote, noteName, snap, midiFile, CHANNELS, DRUMS } from './music.js';
import { fieldAt, REST, OneEuro, Dwell, Scan, Press, Gaze, Head, pitch, Hum } from './aim.js';
import { Synth, render, wav, CHORD_SOUNDS, TUNE_SOUNDS, SPACES } from './synth.js';
import { Tracker } from './tracker.js';
import { TEXT } from './text.js';
import { Link } from './link.js';

const $ = (id) => document.getElementById(id), el = (tag, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const S = { lang: (navigator.language || 'en').startsWith('de') ? 'de' : 'en', aim: '', press: 'dwell', dwell: 900, scan: 1300, reach: 1, dot: true, hum: false, volume: 0.9, own: true, midi: '', camera: '' };
try { Object.assign(S, JSON.parse(localStorage.getItem('3y3') || '{}')); } catch {}
const keep = () => { try { localStorage.setItem('3y3', JSON.stringify(S)); } catch {} };
const T = (k, ...a) => { const v = TEXT[S.lang][k] ?? k; return typeof v === 'function' ? v(...a) : v; };

/* -------------------------------------------------------------------------------------------- the music --- */
const band = new Band();
let ctx = null, synth = null, playing = false, n = 0, nextT = 0, song = [], songSet = null, midiAccess = null;
const sounds = () => ({ chordSound: synth.chordSound, tuneSound: synth.tuneSound, space: synth.space });
const LONGEST = 15 * 60;                                      // SAVE SONG keeps the last quarter of an hour
function note(e) {                                            // everything that sounds goes through here
  if (!song.length) songSet = sounds();
  song.push(e.what === 'tune' && !e.sound ? { ...e, sound: synth.tuneSound } : e);
  if (S.own && !e.live) synth.play(e);
  midiOut(e);
}
function go() { if (playing) return; playing = true; n = 0; nextT = ctx.currentTime + 0.08; }
function halt() {
  playing = false; band.stop(); for (const l of LANES) band.lanes[l] = 0;
  note({ what: 'chord', t: ctx.currentTime, notes: [] }); synth.quiet(); panic();
}
function clock() {
  if (!playing) return;
  if (nextT < ctx.currentTime - 0.3) nextT = ctx.currentTime + 0.05;                  // (the computer slept)
  while (nextT < ctx.currentTime + 0.13) { for (const e of band.tick(n, nextT)) note(e); shown.push([nextT, n]); nextT += band.step; n++; }
  while (song.length > 2 && song[0].t < ctx.currentTime - LONGEST) song.shift();
}
const shown = [];                                             // the steps that are on their way to the ears, for the picture

/* MIDI: the same notes to a port of this computer */
const port = () => (midiAccess && S.midi ? midiAccess.outputs.get(S.midi) : null);
const at = (t) => performance.now() + Math.max(0, t - ctx.currentTime) * 1000;
let midiChord = [], midiHum = 0;
function send(b, t) { const p = port(); if (p) try { p.send(b, at(t)); } catch {} }
function midiOut(e) {
  if (!port()) return;
  const ch = CHANNELS[e.what], v = Math.max(1, Math.round((e.vel || 0.7) * 120));
  if (e.what === 'chord') { if (e.again) return; for (const x of midiChord) send([0x80 | ch, x, 0], e.t); midiChord = e.notes; for (const x of e.notes) send([0x90 | ch, x, 84], e.t); }
  else if (e.what === 'drum') { send([0x90 | ch, DRUMS[e.name], v], e.t); send([0x80 | ch, DRUMS[e.name], 0], e.t + 0.05); }
  else if (ch !== undefined && !e.live) { send([0x90 | ch, e.note, v], e.t); send([0x80 | ch, e.note, 0], e.t + e.dur); }
}
function panic() { const p = port(); if (p) for (const c of [0, 1, 2, 3, 9]) p.send([0xb0 | c, 123, 0]); midiChord = []; midiHum = 0; }

/* D4WN: its track plays instead of 3Y3's own band. Chords and notes only, D4WN has the beat, the key and the grid */
const link = new Link(), daw = { on: false, chord: -1 };
link.onChange = () => {
  const on = link.linked;
  if (on !== daw.on) { daw.on = on; daw.chord = -1; if (ctx) { halt(); if (['BEAT', 'LOOP', 'SOUND'].includes(page)) open('CHORDS'); say(on ? 'dawOn' : 'dawOff', 5000); } }
  if (ctx) build();
};
const tellDaw = (more = {}) => link.send({
  chord: daw.chord, hum: humNow, field: field, fill: field >= 0 ? +dwell.fill[field].toFixed(2) : 0,
  v: face && performance.now() - faceAt < 700 ? [clip(face.mouth * 1.6), S.hum && mic ? clip(loud) : null, clip(0.5 + (S.aim === 'head' ? 0 : face.head[0] - (head.zero?.[0] ?? 0)) * 1.8), clip(face.brows * 1.4)] : [null, S.hum && mic ? clip(loud) : null, null, null], ...more });
const clip = (x) => +Math.min(1, Math.max(0, x)).toFixed(3);
let loud = 0, told = 0;

/* saving: played again, offline, by the same synth */
function give(blob, name) { const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
const stamp = () => `${band.bpm}bpm ${KEYS[band.key].replace('#', 's')} ${band.mood}`;
let busy = false;
async function save(make) { if (busy) return; busy = true; say('saving', 60000); try { const r = await make(); say(r ? 'saved' : 'nothing'); } catch (e) { console.error(e); say(String(e.message || e)); } busy = false; }
export function loopEvents() {                                // two rounds of the loop: the second has the first one's echoes in it
  const b = new Band();
  Object.assign(b, { bpm: band.bpm, key: band.key, mood: band.mood, bars: band.bars, lanes: { ...band.lanes }, layers: band.layers, chord: -1 });
  if (!band.layers.some((l) => l.some((e) => e.what === 'chord')) && band.chord >= 0) b.pickChord(band.chord);
  const ev = [];
  for (let k = 0; k < b.len * 2; k++) ev.push(...b.tick(k, k * b.step));
  return { ev, len: b.len * b.step };
}
const saveLoop = () => save(async () => { const { ev, len } = loopEvents(); if (!ev.length) return false; give(wav(await render(ev, len, len * 2, sounds())), `3Y3 loop ${stamp()}.wav`); return true; });
function songEvents() {
  const first = song.find((e) => e.what !== 'set' && !(e.what === 'chord' && !e.notes.length));
  if (!first) return null;
  const now = ctx.currentTime, ev = song.filter((e) => e.t <= now).map((e) => ({ ...e, t: Math.max(0, e.t - first.t) }));
  const end = Math.max(...ev.map((e) => e.t + (e.dur || 0)));
  return { ev, end: Math.min(now - first.t, end + 0.1) + 0.1 };
}
const saveSong = () => save(async () => { const s = songEvents(); if (!s) return false; give(wav(await render(s.ev, 0, s.end + 2.5, songSet)), `3Y3 song ${stamp()}.wav`); return true; });
const saveMidi = () => save(async () => { const s = songEvents(); if (!s) return false; give(new Blob([midiFile(s.ev, band.bpm, s.end)], { type: 'audio/midi' }), `3Y3 song ${stamp()}.mid`); return true; });

/* ------------------------------------------------------------------------------------------- the fields --- */
let page = 'CHORDS', before = 'CHORDS', tiles = [];
const HUES = ['#00d4ff', '#3d8bff', '#9a6bff', '#ff5fc4', '#ff7a5c', '#ffc247', '#4fe39a'];
const next = (list, v) => list[(list.indexOf(v) + 1) % list.length];
const change = (o) => { synth.play({ what: 'set', ...o }); song.push({ what: 'set', t: ctx.currentTime, ...o }); };
const PAGES = {
  CHORDS: () => (daw.on ? HUES.map((c, i) => ({ b: link.words?.chords?.[i] ?? '–', s: '', c, on: daw.chord === i, act: () => { daw.chord = i; tellDaw(); } })) : HUES.map((c, i) => ({ b: chordName(band.key, band.mood, i), s: chordFull(band.key, band.mood, i), c, on: band.chord === i, act: () => { go(); band.pickChord(i); } }))),
  MELODY: () => (daw.on ? HUES.map((c, i) => ({ b: link.words?.notes?.[i] ?? '–', s: '●'.repeat(i + 1), c, again: true, act: () => tellDaw({ pick: i }) })) : HUES.map((c, i) => ({ b: noteName(tuneNote(band.key, band.mood, i)), s: '●'.repeat(i + 1), c, again: true, act: () => { go(); band.pickTune(i); } }))),
  BEAT: () => [...LANES.map((l, i) => ({ b: T(l), dots: band.lanes[l], c: HUES[i], on: band.lanes[l] > 0, act: () => { go(); band.cycle(l); } })), { b: T('STOPALL'), s: '', c: '#ff5a5a', act: halt }],
  LOOP: () => [
    { b: T(band.rec === 'on' ? 'recording' : band.rec === 'armed' ? 'armed' : 'record'), s: T('layers', band.layers.length), c: '#ff5a5a', on: band.rec !== 'off', act: () => { go(); band.record(); } },
    { b: T('undo'), s: '', c: HUES[5], act: () => band.undo() },
    { b: String(band.bars), s: T('bars'), c: HUES[1], act: () => { const w = next([2, 4, 8], band.bars); if (band.setBars(w) !== w) say('barsFixed'); } },
    { b: T('clear'), s: '', c: HUES[4], slow: 1.6, act: () => { band.clear(); say('cleared'); } },
    { b: T('saveLoop'), s: 'WAV', c: HUES[6], act: saveLoop },
    { b: T('saveSong'), s: 'WAV', c: HUES[6], act: saveSong },
    { b: T('newSong'), s: '', c: HUES[4], slow: 2, act: () => { halt(); band.clear(); song = []; say('fresh'); } }],
  SOUND: () => [
    { b: synth.chordSound, s: T('chordSound'), c: HUES[0], act: () => change({ chordSound: next(CHORD_SOUNDS, synth.chordSound) }) },
    { b: synth.tuneSound, s: T('tuneSound'), c: HUES[3], act: () => { change({ tuneSound: next(TUNE_SOUNDS, synth.tuneSound) }); go(); band.pickTune(4); } },
    { b: synth.space, s: T('space'), c: HUES[2], act: () => change({ space: next(SPACES, synth.space) }) },
    { b: KEYS[band.key], s: T('keyT2'), c: HUES[5], act: () => { band.key = (band.key + 5) % 12; fresh(); } },
    { b: band.mood, s: T('mood'), c: HUES[4], act: () => { band.mood = next(MOOD_NAMES, band.mood); fresh(); } },
    { b: T('slower'), s: band.bpm + ' BPM', c: HUES[1], again: true, act: () => (band.bpm = Math.max(50, band.bpm - 5)) },
    { b: T('faster'), s: band.bpm + ' BPM', c: HUES[1], again: true, act: () => (band.bpm = Math.min(170, band.bpm + 5)) }],
  SETUP: () => [
    { b: T('quicker'), s: time(), c: HUES[0], again: true, act: () => pace(-1) },
    { b: T('calmer'), s: time(), c: HUES[0], again: true, act: () => pace(1) },
    S.aim === 'eyes' ? { b: T('learn'), s: '20 ' + T('sec'), c: HUES[2], act: learn } : S.aim === 'head' ? { b: T('centre'), s: '', c: HUES[2], act: () => { if (face) head.center(face); } } : { b: '', none: true },
    { b: T('humOn'), s: T(S.hum ? 'on' : 'off'), c: HUES[3], on: S.hum, act: () => setHum(!S.hum) },
    ...(daw.on ? [{ b: '', none: true }, { b: '', none: true }] : [{ b: T('softer'), s: Math.round(S.volume * 100) + ' %', c: HUES[1], again: true, act: () => volume(-0.1) },
    { b: T('louder'), s: Math.round(S.volume * 100) + ' %', c: HUES[1], again: true, act: () => volume(0.1) }]),
    { b: T('dot'), s: T(S.dot ? 'on' : 'off'), c: HUES[5], on: S.dot, act: () => { S.dot = !S.dot; keep(); } }],
  MORE: () => (daw.on ? [['CHORDS', 0], ['MELODY', 1], null, ['STOP', 4], ['SETUP', 5], ['PAUSE', 6], null].map((x) => (!x ? { b: '', none: true } : x[0] === 'STOP' ? { b: T('STOPALL'), s: '', c: '#ff5a5a', act: () => { daw.chord = -1; tellDaw(); open(before); } } : { b: T(x[0]), s: '', c: HUES[x[1]], on: x[0] === before, act: () => open(x[0]) })) : ['CHORDS', 'MELODY', 'BEAT', 'LOOP', 'SOUND', 'SETUP', 'PAUSE'].map((p, i) => ({ b: T(p), s: '', c: HUES[i], on: p === before, act: () => open(p) }))),
  PAUSE: () => [{ b: T('goon'), s: '', c: HUES[6], slow: 2.2, act: () => open(before === 'PAUSE' ? 'CHORDS' : before) }, ...Array.from({ length: 6 }, () => ({ b: '', none: true }))],
};
const time = () => ((S.aim === 'key' ? S.scan : S.dwell) / 1000).toFixed(1) + ' ' + T('sec');
function pace(d) { if (S.aim === 'key') { S.scan = Math.min(4000, Math.max(500, S.scan + d * 200)); scan.ms = S.scan; } else { S.dwell = Math.min(3000, Math.max(300, S.dwell + d * 100)); dwell.ms = S.dwell; } keep(); }
function volume(d) { S.volume = Math.min(1, Math.max(0.1, Math.round((S.volume + d) * 10) / 10)); synth.vol.gain.setTargetAtTime(S.volume, ctx.currentTime, 0.05); keep(); }
function fresh() { if (band.chord >= 0) { const c = band.chord; band.chord = -1; band.waiting.push({ what: 'chord', i: c }); } }     // the chord that sounds moves to the new key

const spots = [0, 1, 2, 3, 5, 6, 7, 8], view = [];
{
  const grid = $('grid');
  for (let i = 0; i < 9; i++) {
    if (i === REST) { const m = el('div'); m.id = 'mid'; m.innerHTML = '<b></b><div id="beats"><i></i><i></i><i></i><i></i></div><div id="turn"><i></i></div><span></span><button id="gear" class="chip"></button>'; grid.append(m); view.push(null); continue; }
    const b = el('button', 'f'); b.innerHTML = '<b></b><span></span><div class="dots"><i></i><i></i><i></i></div>'; b.tabIndex = -1; b.onclick = () => fire(i); grid.append(b);
    view.push({ box: b, name: b.children[0], sub: b.children[1], dots: b.children[2], was: '' });
  }
  $('gear').onclick = () => panel(true);
}
function open(p) { if (p !== 'MORE' && p !== 'PAUSE') before = p; page = p; build(); dwell.reset(); scan.restart(); }
function build() {
  const list = PAGES[page](), nav = page === 'MORE' ? { b: '×', s: '', nav: true, act: () => open(before) } : page === 'PAUSE' ? { b: '', none: true } : { b: T('MORE'), s: '', nav: true, act: () => open('MORE') };
  tiles = new Array(9).fill(null);
  [...list, nav].forEach((t, k) => (tiles[spots[k]] = t));
  for (const i of spots) {
    const t = tiles[i], v = view[i], sig = JSON.stringify([t.b, t.s, t.c, t.on, t.none, t.nav, t.dots]);
    if (sig === v.was) continue;
    v.was = sig; v.name.textContent = t.b; v.name.className = t.b.length > 6 ? 'long' : ''; v.sub.textContent = t.s ?? ''; v.sub.hidden = t.dots !== undefined; v.dots.hidden = t.dots === undefined;
    [...v.dots.children].forEach((d, k) => (d.className = k < t.dots ? 'on' : ''));
    v.box.className = 'f' + (t.on ? ' on' : '') + (t.none ? ' none' : '') + (t.nav ? ' nav' : ''); v.box.style.setProperty('--c', t.nav ? '' : t.c || ''); if (t.nav) v.box.style.removeProperty('--c');
  }
}
const usable = (i) => i >= 0 && i !== REST && !!tiles[i] && !tiles[i].none;
function fire(i) {
  if (!ctx || !usable(i) || learning) return;
  const t = tiles[i];
  if (S.aim === 'eyes' && gaze.fit && field === i) gaze.drift(i, raw[0], raw[1]);
  t.act(); dwell.fired(i, !!t.again); if (S.aim === 'key') scan.restart(); build();
  view[i].box.animate([{ filter: 'brightness(1.5)' }, { filter: 'brightness(1)' }], { duration: 380, easing: 'ease-out' });
}
let toastFor = 0;
function say(k, ms = 3200) { const t = $('toast'); t.textContent = T(k); t.hidden = false; clearTimeout(toastFor); toastFor = setTimeout(() => (t.hidden = true), ms); }

/* ------------------------------------------------------------------------------------------- the aiming --- */
const dwell = new Dwell(S.dwell), scan = new Scan(S.scan), gaze = new Gaze(), head = new Head(), tracker = new Tracker(), hum = new Hum();
let fx = new OneEuro(), fy = new OneEuro(), face = null, faceAt = -1e9, raw = [NaN, NaN], spot = [NaN, NaN], field = -1, held = [], stream = null, learning = null, pressed = false;
const press = { blink: new Press(0.55, 450), mouth: new Press(0.35, 220), brows: new Press(0.5, 220), sound: new Press(0.5, 40) };
const camera = () => S.aim === 'eyes' || S.aim === 'head' || ['blink', 'mouth', 'brows'].includes(S.press);
function onFace(f) {
  const now = performance.now(), dt = Math.min(100, now - faceAt);
  if (!f) { face = null; return; }
  face = f; faceAt = now;
  if (learning) { learning.see(f); return; }
  for (const k of ['blink', 'mouth', 'brows']) if (press[k].next(f[k], dt) && S.press === k) pressed = true;
  if (S.aim !== 'eyes' && S.aim !== 'head') return;
  if (S.aim === 'eyes' && f.blink > 0.4) return;              // closed eyes look nowhere: the aim stays where it was
  raw = S.aim === 'eyes' ? gaze.at(f) : head.at(f);
  if (!Number.isFinite(raw[0])) return;
  spot = [fx.next(raw[0], now / 1000), fy.next(raw[1], now / 1000)];
}
tracker.onFace = onFace;
tracker.onError = (e) => { console.warn(e); say('trackerNo', 8000); };
addEventListener('pointermove', (e) => { if (S.aim === 'pointer' && $('intro').hidden && $('panel').hidden) spot = [e.clientX / innerWidth, e.clientY / innerHeight]; });
document.addEventListener('pointerleave', () => { if (S.aim === 'pointer') spot = [NaN, NaN]; });
addEventListener('keydown', (e) => {
  if (!$('intro').hidden) return;
  if (e.key === 'Escape') { panel($('panel').hidden); return; }
  if (!$('panel').hidden || e.repeat) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (S.aim === 'key' || S.press === 'switch') pressed = true; }
  const pad = '789456123'.indexOf(e.key);                     // the number block has the same nine fields
  if (pad >= 0) fire(pad);
});

let last = performance.now();
function frame() {
  const now = performance.now(), dt = Math.min(100, now - last);
  last = now;
  requestAnimationFrame(frame);
  if (!ctx || !$('intro').hidden) return;
  if (learning) { learning.move(dt); return; }
  const lost = camera() && now - faceAt > 700, wait = lost || !$('panel').hidden;
  if (S.aim === 'key') { if (!wait || S.press === 'switch') field = $('panel').hidden ? scan.move(dt, usable) : -1; }
  else field = wait ? -1 : fieldAt(spot[0], spot[1], field);
  held.push([now, field]); while (held.length > 1 && held[1][0] < now - 250) held.shift();
  let hit = -1;
  if (S.aim !== 'key' && S.press === 'dwell') hit = dwell.move(field, dt, { usable, repeat: (i) => !!tiles[i].again, slow: (i) => tiles[i].slow || 1 });
  if (pressed) { pressed = false; hit = S.aim === 'eyes' && S.press === 'blink' ? held[0][1] : field; }
  if (hit >= 0) fire(hit);
  draw(lost, now);
}
let buildAt = 0;
function draw(lost, now) {
  if (now - buildAt > 120) { buildAt = now; build(); }
  for (const i of spots) { const b = view[i].box; b.classList.toggle('aim', i === field && usable(i)); b.style.setProperty('--p', dwell.fill[i].toFixed(3)); }
  const d = $('dot'), see = S.dot && S.aim !== 'pointer' && S.aim !== 'key' && !lost && Number.isFinite(spot[0]);
  d.hidden = !see; if (see) d.style.transform = `translate(${Math.min(0.99, Math.max(0.01, spot[0])) * innerWidth}px, ${Math.min(0.98, Math.max(0.02, spot[1])) * innerHeight}px)`;
  while (shown.length > 1 && shown[1][0] <= ctx.currentTime) shown.shift();
  const k = playing && shown.length ? shown[0][1] : -1, m = $('mid'), name = lost ? T('noFace') : page === 'PAUSE' ? T('paused') : daw.on ? link.words?.chords?.[daw.chord] ?? 'D4WN' : band.chord >= 0 ? chordName(band.key, band.mood, band.chord) : playing ? '♪' : T('first');
  if (m.children[0].textContent !== name) { m.children[0].textContent = name; m.children[0].className = name.length > 6 ? 'long' : ''; }
  [...$('beats').children].forEach((b, i) => (b.className = k >= 0 && Math.floor(k / 4) % 4 === i ? 'on' : ''));
  const rec = band.rec === 'on', loop = rec || band.layers.length > 0;
  $('turn').classList.toggle('rec', rec);
  $('turn').firstElementChild.style.transform = `scaleX(${k >= 0 && loop ? ((((k - (rec ? band.recAt : band.loopAt)) % band.len) + band.len) % band.len + 1) / band.len : 0})`;
  const sub = page === 'PAUSE' ? T('pausedT') : S.hum && hum.note ? '♪ ' + noteName(snap(hum.note, band.key, band.mood)) : T('rest');
  if (m.children[3].textContent !== sub) m.children[3].textContent = sub;
}

/* learning the eyes: nine dots, each looked at for two seconds */
function learn() {
  if (S.aim !== 'eyes') return;
  const box = $('learn'), dot = box.firstElementChild, p = box.lastElementChild, order = [4, 0, 2, 8, 6, 1, 5, 7, 3];
  gaze.samples = []; box.hidden = false; $('dot').hidden = true;
  let k = -1, t = 0, got = 0;
  const step = () => { k++; t = 0; got = 0; const f = order[k]; dot.style.left = ((f % 3 + 0.5) / 3) * 100 + '%'; dot.style.top = ((Math.floor(f / 3) + 0.5) / 3) * 100 + '%'; p.textContent = k === 0 ? T('look') : ''; };
  learning = {
    see(f) { if (k < 9 && t > (k === 0 ? 1600 : 800) && f.blink < 0.35) { gaze.add(f, order[k]); got++; } },
    move(dt) {
      if (k >= 9) return;
      if (performance.now() - faceAt > 700) { p.textContent = T('noFace') + '. ' + T('tip'); return; }
      if (p.textContent && k > 0) p.textContent = ''; else if (k === 0) p.textContent = T('look');
      t += dt; const from = k === 0 ? 1600 : 800;
      dot.style.setProperty('--p', Math.min(1, Math.max(0, (t - from) / 1100)));
      if (t > from + 1100 && got >= 8) { if (k < 8) step(); else { k = 9; this.done(); } }
    },
    done() {
      gaze.finish(); const sure = gaze.check(); api.sure = sure;
      dot.style.left = '-200px'; p.textContent = T('sure', sure) + '. ' + T(sure >= 7 ? 'good' : sure >= 5 ? 'soso' : 'bad');
      if (sure < 5) { S.aim = 'head'; if (face) head.center(face); keep(); }
      setTimeout(() => { learning = null; box.hidden = true; raw = spot = [NaN, NaN]; fx = new OneEuro(); fy = new OneEuro(); field = -1; dwell.reset(); }, sure >= 7 ? 1800 : 4500);
    },
  };
  step();
}

/* the microphone: humming, or a sound as the switch */
let mic = null, floor = 0.004;
async function micOn(want) {
  if (!want) { mic?.stream.getTracks().forEach((t) => t.stop()); mic = null; synth?.hum(0); hum.note = 0; return true; }
  if (mic) return true;
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
    const an = ctx.createAnalyser(); an.fftSize = 2048; const src = ctx.createMediaStreamSource(s); src.connect(an); mic = { stream: s, src, an, buf: new Float32Array(2048), at: performance.now() }; return true;
  } catch { say('micNo', 6000); return false; }
}
async function setHum(v) { if (v && !(await micOn(true))) v = false; S.hum = v; keep(); if (!v) { humTo(0); if (S.press !== 'sound') micOn(false); } else say('humHint', 5000); build(); }
let humNow = 0, humStart = 0;
function humTo(x) {
  if (x === humNow) return;
  const t = ctx.currentTime;
  if (humNow && !daw.on && t - humStart > 0.05) note({ what: 'tune', t: humStart, note: humNow, dur: t - humStart, vel: 0.8, sound: 'FLUTE', live: true });
  if (midiHum) send([0x80 | CHANNELS.tune, midiHum, 0], t);
  midiHum = 0; humNow = x; humStart = t; if (daw.on) { tellDaw(); return; }
  band.setHum(x); if (S.own) synth.hum(x);
  if (x) { go(); if (port()) { send([0x90 | CHANNELS.tune, x, 96], t); midiHum = x; } }
}
function listen() {
  if (!mic) return;
  const now = performance.now(), dt = Math.min(100, now - mic.at); mic.at = now;
  mic.an.getFloatTimeDomainData(mic.buf);
  const q = pitch(mic.buf, ctx.sampleRate);
  loud += (Math.min(1, Math.max(0, (20 * Math.log10(q.level + 1e-6) + 50) / 40)) - loud) * 0.3;                // -50 dB quiet, -10 dB loud
  floor += (q.level < floor ? 0.1 : 0.002) * (q.level - floor);                        // how loud the room is by itself
  if (S.press === 'sound' && !S.hum && press.sound.next(q.level > Math.max(0.035, floor * 5) ? 1 : 0, dt)) pressed = true;
  if (S.hum && page !== 'PAUSE' && !learning) { hum.move(q, dt, Math.max(0.01, floor * 2.5)); humTo(hum.note ? (daw.on ? hum.note : snap(hum.note, band.key, band.mood)) : 0); } else if (humNow) humTo(0);
}
{ // the clock runs on a thread of its own: a page's timers slow down when it is covered
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 25)'], { type: 'text/javascript' })));
  w.onmessage = () => { if (!ctx) return; clock(); listen(); if (daw.on && performance.now() - told > 20) { told = performance.now(); tellDaw(); } };
}

/* ------------------------------------------------------------------------------------- start, settings --- */
async function camOn() {
  if (!camera()) { stream?.getTracks().forEach((t) => t.stop()); stream = null; tracker.stop(); return true; }
  if (stream) return true;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, ...(S.camera ? { deviceId: { ideal: S.camera } } : { facingMode: 'user' }) } }); } catch { stream = null; say('camNo', 9000); return false; }
  $('cam').srcObject = stream; await $('cam').play().catch(() => {});
  say('loading', 60000);
  try { await tracker.start(stream.getVideoTracks()[0], $('cam'), { cpu: /[?&]cpu/.test(location.search) }); $('toast').hidden = true; } catch (e) { console.warn(e); stream.getTracks().forEach((t) => t.stop()); stream = null; say('trackerNo', 9000); return false; }
  return true;
}
async function aimWith(way) {
  S.aim = way; if (way === 'key' && S.press === 'dwell') S.press = 'switch'; if (way !== 'key' && S.press === 'switch') S.press = 'dwell';
  keep(); field = -1; spot = [NaN, NaN]; dwell.reset(); scan.restart();
  if (S.press === 'sound') await micOn(true);
  if (!(await camOn())) { S.press = way === 'key' ? 'switch' : 'dwell'; S.aim = way === 'key' ? 'key' : 'pointer'; build(); return; }
  if (way === 'eyes') learn(); else if (way === 'head') { head.zero = null; head.gain = S.reach; }
  build();
}
async function start(way) {
  if (!ctx) { ctx = new AudioContext({ latencyHint: 'interactive' }); synth = new Synth(ctx); synth.vol.gain.value = S.volume; }
  await ctx.resume(); $('intro').hidden = true; open('CHORDS');
  navigator.wakeLock?.request('screen').catch(() => {});
  if (S.hum) { S.hum = false; await setHum(true); }
  if (S.midi) await midiOpen();
  link.start();
  await aimWith(way);
}
async function midiOpen() { try { midiAccess ||= await navigator.requestMIDIAccess(); } catch { S.midi = ''; } }

const ICONS = { eyes: '<path d="M4 26c7-11 14-15 22-15s15 4 22 15c-7 11-14 15-22 15S11 37 4 26z"/><circle cx="26" cy="26" r="6.5"/>', head: '<circle cx="26" cy="23" r="13"/><path d="M12 47c2-7 7-10 14-10s12 3 14 10M4 23h5M8 18l-5 5 5 5M48 23h-5M44 18l5 5-5 5"/>',
  pointer: '<path d="M15 8l24 19-11 2 7 13-6 3-7-13-8 7z"/>', key: '<rect x="8" y="10" width="36" height="32" rx="7"/><path d="M18 32h16"/>' };
function words() {
  document.documentElement.lang = S.lang;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = T(e.dataset.t);
  $('lang').textContent = T('lang'); $('gear').textContent = T('settings');
  $('ways').replaceChildren(...['eyes', 'head', 'pointer', 'key'].map((w) => { const b = el('button', 'way'); b.id = 'way-' + w; b.innerHTML = `<svg viewBox="0 0 52 52" aria-hidden="true">${ICONS[w]}</svg>`; b.append(el('b', '', T(w)), el('span', '', T(w + 'T'))); b.onclick = () => start(w); return b; }));
  if (ctx) build();
}
$('lang').onclick = () => { S.lang = S.lang === 'de' ? 'en' : 'de'; keep(); words(); };
async function panel(on) {
  $('panel').hidden = !on; if (!on) { dwell.reset(); return; }
  const rows = $('rows'), row = (name, ...v) => { const r = el('div', 'row'), b = el('div', 'v'); b.append(...v); r.append(el('div', '', name), b); return r; };
  const choice = (list, now, pick) => list.map((k) => { const b = el('button', 'chip' + (k === now ? ' on' : ''), T(k)); b.onclick = async () => { await pick(k); if (!$('panel').hidden) panel(true); }; return b; });
  const slide = (lo, hi, step, v, show, set) => { const i = el('input'), o = el('output', '', show(v)); Object.assign(i, { type: 'range', min: lo, max: hi, step }); i.value = v; i.oninput = () => { set(+i.value); o.textContent = show(+i.value); keep(); }; return [i, o]; };
  const pick = (list, now, set) => { const s = el('select'); for (const [v, t] of list) s.append(new Option(t, v, false, v === now)); s.onchange = () => set(s.value); return s; };
  const sec = (v) => (v / 1000).toFixed(1) + ' ' + T('sec'), out = [];
  out.push(row(T('aim'), ...choice(['eyes', 'head', 'pointer', 'key'], S.aim, async (k) => { if (k === 'eyes') $('panel').hidden = true; await aimWith(k); })));
  out.push(row(T('press'), ...choice(S.aim === 'key' ? ['switch', 'blink', 'mouth', 'brows', 'sound'] : ['dwell', 'blink', 'mouth', 'brows', 'sound', 'switch'], S.press, async (k) => { S.press = k; keep(); dwell.reset(); if (k === 'sound') { if (!(await micOn(true))) S.press = S.aim === 'key' ? 'switch' : 'dwell'; } else if (!S.hum) micOn(false); if (!(await camOn())) S.press = S.aim === 'key' ? 'switch' : 'dwell'; })));
  out.push(S.aim === 'key' ? row(T('pace'), ...slide(500, 4000, 100, S.scan, sec, (v) => (scan.ms = S.scan = v))) : row(T('time'), ...slide(300, 3000, 100, S.dwell, sec, (v) => (dwell.ms = S.dwell = v))));
  if (S.aim === 'head') out.push(row(T('reach'), ...slide(0.5, 2.5, 0.1, S.reach, (v) => v.toFixed(1) + ' x', (v) => (head.gain = S.reach = v))));
  if (stream) { const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); out.push(row(T('camera'), pick(cams.map((d, i) => [d.deviceId, d.label || T('camera') + ' ' + (i + 1)]), stream.getVideoTracks()[0]?.getSettings().deviceId, async (v) => { S.camera = v; keep(); stream.getTracks().forEach((t) => t.stop()); stream = null; await camOn(); if (S.aim === 'eyes') { $('panel').hidden = true; learn(); } }), el('small', '', T('tip')))); }
  const ports = midiAccess ? [...midiAccess.outputs.values()].map((p) => [p.id, p.name]) : [], own = el('button', 'chip' + (S.own ? ' on' : ''), T('own'));
  own.onclick = () => { S.own = !S.own; keep(); if (!S.own) synth.quiet(); panel(true); };
  const midi = navigator.requestMIDIAccess ? (midiAccess ? pick([['', T('midiOff')], ...ports], S.midi, (v) => { panic(); S.midi = v; keep(); }) : Object.assign(el('button', 'chip', 'MIDI ...'), { onclick: async () => { await midiOpen(); panel(true); } })) : el('span', '', '–');
  const file = el('button', 'chip', T('midiFile')); file.onclick = saveMidi;
  out.push(row(T('midi'), midi, own, file, el('small', '', T('midiHint'))));
  const lang = el('button', 'chip', T('lang')); lang.onclick = () => { $('lang').click(); panel(true); };
  out.push(row('3Y3', lang, Object.assign(el('a', '', 'Discord'), { href: 'https://discord.gg/QEp8KqBcdG', target: '_blank', style: 'color:var(--cyan)' }), Object.assign(el('a', '', 'Ko-fi'), { href: 'https://ko-fi.com/swtdr34mz', target: '_blank', style: 'color:var(--cyan)' })));
  if (!$('panel').hidden) rows.replaceChildren(...out);
}
$('close').onclick = () => panel(false);
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
words();
requestAnimationFrame(frame);

const api = { S, band, link, daw, gaze, head, fire, open, onFace, loopEvents, songEvents, render, wav, learn, humTo, say, sure: -1, get ctx() { return ctx; }, get synth() { return synth; }, get song() { return song; }, get songSet() { return songSet; }, get field() { return field; }, get page() { return page; }, get tiles() { return tiles; }, get learning() { return learning; } };
window.y3 = api;                                              // (for the tests)
