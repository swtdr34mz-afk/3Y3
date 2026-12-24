import assert from 'node:assert/strict';
import * as M from '../web/js/music.js';
import * as A from '../web/js/aim.js';
const run = (b, from, to) => { const all = []; for (let n = from; n < to; n++) all.push(...b.tick(n, n * b.step)); return all; };

// every chord, note and hum is in the key, in every key and mood; the chords stay close together
for (let key = 0; key < 12; key++) for (const mood of M.MOOD_NAMES) {
  const inKey = (n) => M.MOODS[mood].scale.includes((((n - key) % 12) + 12) % 12), seen = new Set();
  for (let i = 0; i < 7; i++) {
    const c = M.chordNotes(key, mood, i), r = M.chordRoot(key, mood, i);
    assert.ok(c.length >= 3 && c.every(inKey) && c[0] >= 55 && c.at(-1) <= 67, `${key} ${mood} ${i} ${c}`);
    assert.ok(inKey(r) && r >= 31 && r <= 43);
    assert.ok(inKey(M.tuneNote(key, mood, i)));
    if (i) assert.ok(M.tuneNote(key, mood, i) > M.tuneNote(key, mood, i - 1));
    seen.add(M.chordName(key, mood, i));
  }
  assert.equal(seen.size, 7, `${key} ${mood}: ${[...seen]}`);
  for (let n = 40; n < 90; n += 0.3) assert.ok(inKey(M.snap(n, key, mood)) && Math.abs(M.snap(n, key, mood) - n) <= 1.6);
}
assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((i) => M.chordName(9, 'DARK', i)), ['Am', 'C', 'Dm', 'Em', 'F', 'G', 'Asus4']);
assert.deepEqual([0, 1, 5, 6].map((i) => M.chordFull(9, 'DARK', i)), ['Am7', 'Cmaj7', 'G7', 'Asus4']);
for (const mood of M.MOOD_NAMES) for (let i = 0; i < 6; i++) assert.ok(/7/.test(M.chordFull(0, mood, i)), `${mood} ${i} ${M.chordFull(0, mood, i)}`);
for (const l of M.LANES) for (const q of M.PATTERNS[l]) assert.equal(q.length, 16);

{ // a chord lands on the 8th, a note on the 16th; the newest chord wins
  const b = new M.Band();
  run(b, 0, 1);
  b.pickChord(0); b.pickChord(3); b.pickTune(2);
  const a = b.tick(1, 1), c = b.tick(2, 2);
  assert.deepEqual(a.map((e) => e.what), ['tune']);
  assert.deepEqual(c.map((e) => e.what), ['chord']);
  assert.equal(b.chord, 3);
}
{ // record: starts on a bar, holds the chord that was sounding, comes round again and again, layers stay in step
  const b = new M.Band();
  b.setBars(2); b.pickChord(1); run(b, 0, 5); b.record(); assert.equal(b.rec, 'armed');
  run(b, 5, 20); assert.equal(b.rec, 'on'); assert.equal(b.recAt, 16);
  b.pickTune(4); run(b, 20, 21); b.pickChord(2); run(b, 21, 48); assert.equal(b.rec, 'on');
  run(b, 48, 49); assert.equal(b.rec, 'off'); assert.equal(b.layers.length, 1); assert.equal(b.setBars(8), 2);
  run(b, 49, 80); const again = run(b, 80, 112);
  assert.equal(again.filter((e) => e.what === 'tune').length, 1);
  assert.equal(again.find((e) => e.what === 'tune').t, 84 * b.step);
  assert.equal(again.filter((e) => e.what === 'chord' && !e.again).length, 2);
  run(b, 112, 130); b.record(); run(b, 130, 144); assert.equal(b.rec, 'armed'); run(b, 144, 145); assert.equal(b.rec, 'on');
  b.pickTune(0); run(b, 145, 177); assert.equal(b.layers.length, 2);
  b.undo(); assert.equal(b.layers.length, 1); b.clear(); assert.equal(b.layers.length, 0);
}
{ // a hum over the end of the recording is kept whole, and follows a new key
  const b = new M.Band();
  b.setBars(2); b.record(); run(b, 0, 28); b.setHum(64); run(b, 28, 33);
  const h = b.layers[0][0];
  assert.equal(h.at, 28); assert.equal(h.dur, 4);
  b.key = 11; const e = run(b, 33, 65).find((x) => x.what === 'tune'); assert.equal(e.note, 66);
}
{ // stop leaves nothing behind; nothing played = nothing recorded
  const b = new M.Band(); b.pickChord(0); b.lanes.bass = 1; assert.ok(run(b, 0, 16).some((e) => e.what === 'bass')); b.stop();
  assert.equal(run(b, 0, 16).length, 0); b.record(); run(b, 16, 96); assert.equal(b.layers.length, 0);
}
{ // the MIDI file: read it back
  const b = new M.Band(); Object.assign(b.lanes, { kick: 2, snare: 1, hats: 3, perc: 2, bass: 2, arp: 3 }); b.pickChord(0); b.pickTune(1); b.pickTune(1);
  const ev = [...run(b, 0, 16)]; b.pickChord(4); ev.push(...run(b, 16, 32));
  const f = M.midiFile(ev, 90, 32 * b.step), dv = new DataView(f.buffer);
  assert.equal(String.fromCharCode(...f.slice(0, 4)), 'MThd'); assert.equal(dv.getUint16(10), 6);
  let at = 14, tracks = 0;
  while (at < f.length) {
    assert.equal(String.fromCharCode(...f.slice(at, at + 4)), 'MTrk');
    const end = at + 8 + dv.getUint32(at + 4); let q = at + 8, t = 0; const on = new Map();
    while (q < end) {
      let d = 0; for (;;) { const x = f[q++]; d = d * 128 + (x & 127); if (!(x & 128)) break; } t += d;
      const s = f[q++];
      if (s === 255) { q++; const l = f[q++]; q += l; }
      else { const n = f[q++], v = f[q++]; if ((s & 0xf0) === 0x90) { assert.ok(!on.get(n), `note ${n} twice at ${t}`); on.set(n, 1); assert.ok(v > 0); } else on.set(n, 0); }
    }
    assert.equal(q, end); assert.ok([...on.values()].every((x) => !x), 'a note hangs'); if (tracks) assert.equal(t, 32 * 120); at = end; tracks++;
  }
  assert.equal(tracks, 6);
}
/* ---------------------------------------------------------------------------------------------------- aiming --- */
assert.equal(A.fieldAt(0.1, 0.1), 0); assert.equal(A.fieldAt(1.4, 0.5), 5); assert.equal(A.fieldAt(-1, 2), 6); assert.equal(A.fieldAt(NaN, 0), -1);
assert.equal(A.fieldAt(0.35, 0.1, 0), 0); assert.equal(A.fieldAt(0.4, 0.1, 0), 1);
{ // dwell: plays once, the middle never, a glance away does not cost everything, again only after leaving
  const d = new A.Dwell(800); let hits = [];
  const stay = (f, ms, o) => { for (let i = 0; i < ms / 20; i++) { const h = d.move(f, 20, o); if (h >= 0) hits.push(h); } };
  stay(0, 700); assert.equal(hits.length, 0); stay(1, 60); stay(0, 240); assert.deepEqual(hits, [0]);
  stay(0, 5000); assert.deepEqual(hits, [0]); stay(4, 5000); assert.deepEqual(hits, [0]); stay(0, 820); assert.deepEqual(hits, [0, 0]);
  hits = []; stay(4, 400); stay(2, 2500, { repeat: () => true }); assert.equal(hits.length, 3);
  hits = []; stay(4, 400); stay(3, 3000, { usable: () => false }); assert.equal(hits.length, 0);
  // sweeping over the fields plays nothing
  hits = []; for (let k = 0; k < 40; k++) stay([0, 1, 2, 5, 8, 7, 6, 3][k % 8], 300); assert.equal(hits.length, 0);
}
{ const s = new A.Scan(1000), seen = []; for (let i = 0; i < 1000; i++) { const f = s.move(20, (x) => x !== 5); if (seen.at(-1) !== f) seen.push(f); } assert.deepEqual(seen.slice(0, 8), [0, 1, 2, 8, 7, 6, 3, 0]); }
{ const p = new A.Press(0.5, 300); let n = 0; const go = (v, ms) => { for (let i = 0; i < ms / 20; i++) n += p.next(v, 20); }; go(0.9, 160); go(0, 100); assert.equal(n, 0); go(0.9, 2000); assert.equal(n, 1); go(0, 100); go(0.9, 400); assert.equal(n, 2); }

// an invented face that turns its eyes and head, with noise: calibration finds the fields; the head points the right way
const rnd = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; }; })(), g = () => (rnd() + rnd() + rnd()) * 1.15;
function face(gx, gy, { yaw = 0, pit = 0, noise = 0.0006, ox = 0 } = {}) {      // gx, gy: -1..1 on the screen; yaw > 0: to the player's right
  const pts = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 })), set = (i, x, y) => (pts[i] = { x: 0.5 + ox + x + g() * noise, y: 0.5 + y + g() * noise, z: 0 });
  set(234, -0.12, 0); set(454, 0.12, 0); set(10, 0, -0.18); set(152, 0, 0.18); set(1, -yaw * 0.12, 0.02 + pit * 0.1);
  for (const [iris, a, b, up, lo, x] of [[468, 33, 133, 159, 145, -0.055], [473, 362, 263, 386, 374, 0.055]]) {
    set(a, x - 0.022, -0.04); set(b, x + 0.022, -0.04); set(up, x, -0.05); set(lo, x, -0.03); set(iris, x - gx * 0.008, -0.04 + gy * 0.005);
  }
  return A.faceFeatures(pts, {});
}
{ const h = new A.Head(); h.center(face(0, 0)); const r = h.at(face(0, 0, { yaw: 0.5 })), d = h.at(face(0, 0, { pit: 0.5 })); assert.ok(r[0] > 0.6 && Math.abs(r[1] - 0.5) < 0.1, `head right ${r}`); assert.ok(d[1] > 0.6, `head down ${d}`); }
{
  const z = new A.Gaze(); assert.ok(Number.isNaN(z.at(face(0, 0))[0]));
  for (let f = 0; f < 9; f++) { const j = g() * 0.05, k = g() * 0.05; for (let i = 0; i < 30; i++) z.add(face((f % 3 - 1) * 0.67, (Math.floor(f / 3) - 1) * 0.67, { yaw: j, pit: k }), f); }
  assert.ok(z.finish()); const sure = z.check(); assert.ok(sure >= 7, `sure ${sure}`);
  let ok = 0, all = 0;
  for (let f = 0; f < 9; f++) { const fx = new A.OneEuro(), fy = new A.OneEuro(); for (let i = 0; i < 30; i++) { const q = z.at(face((f % 3 - 1) * 0.67, (Math.floor(f / 3) - 1) * 0.67, { yaw: g() * 0.02, pit: g() * 0.02 })); const x = fx.next(q[0], i / 30), y = fy.next(q[1], i / 30); if (i > 5) { all++; ok += A.fieldAt(x, y) === f; } } }
  assert.ok(ok / all > 0.95, `right field ${ok}/${all}`);
  // a camera that tells nothing about the eyes says so
  const blind = new A.Gaze(); for (let f = 0; f < 9; f++) for (let i = 0; i < 30; i++) blind.add(face(0, 0, { noise: 0.004 }), f); blind.finish(); assert.ok(blind.check() <= 4, `blind ${blind.check()}`);
  // drift pulls back, and never far
  for (let i = 0; i < 200; i++) z.drift(8, 0, 0); assert.ok(z.dx <= 0.15 && z.dy <= 0.15);
}
for (const hz of [82, 110, 196, 330, 523]) for (const sr of [44100, 48000]) {   // a hum with overtones and some noise
  const x = Float32Array.from({ length: 2048 }, (_, i) => 0.1 * Math.sin((2 * Math.PI * hz * i) / sr) + 0.07 * Math.sin((4 * Math.PI * hz * i) / sr + 1) + 0.03 * Math.sin((6 * Math.PI * hz * i) / sr) + g() * 0.01), q = A.pitch(x, sr);
  assert.ok(Math.abs(1200 * Math.log2(q.hz / hz)) < 25 && q.sure > 0.85, `${hz} -> ${q.hz} ${q.sure}`);
}
{ const q = A.pitch(Float32Array.from({ length: 2048 }, () => g() * 0.1), 48000); assert.ok(q.sure < 0.6, `noise ${q.sure}`); const h = new A.Hum(); for (let i = 0; i < 6; i++) h.move({ hz: 220, sure: 1, level: 0.1 }, 20); assert.equal(h.note, 57); for (let i = 0; i < 9; i++) h.move({ hz: 0, sure: 0, level: 0 }, 20); assert.equal(h.note, 0); }
console.log('logic: ok');
