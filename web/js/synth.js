// 3Y3 - the sound: Web Audio only, no samples. The same class plays live and renders a song or a loop to a file.
export const CHORD_SOUNDS = ['PAD', 'KEYS', 'ORGAN', 'GLASS'], TUNE_SOUNDS = ['BELL', 'FLUTE', 'PLUCK'], SPACES = ['DRY', 'ROOM', 'HALL'];
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

export class Synth {
  constructor(ctx, out = ctx.destination) {
    this.ctx = ctx; this.chordSound = 'PAD'; this.tuneSound = 'BELL'; this.space = 'ROOM'; this.held = []; this.humming = null;
    const g = (v, to) => { const x = ctx.createGain(); x.gain.value = v; if (to) x.connect(to); return x; };
    this.vol = g(0.9, out);
    // the last stop: soft and never above -1 dB, whatever is played
    const clip = ctx.createWaveShaper(), curve = new Float32Array(4097);
    for (let i = 0; i < 4097; i++) { const x = (i / 2048 - 1) * 2, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.29 * Math.tanh((a - 0.6) / 0.29)); }
    clip.curve = curve; clip.connect(this.vol);
    const half = g(0.5, clip), comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.008; comp.release.value = 0.18; comp.connect(half);
    this.mix = g(0.85, comp);
    this.rev = ctx.createConvolver(); this.rev.buffer = room(ctx); this.revOut = g(0.5, this.mix); this.rev.connect(this.revOut);
    this.bus = {};
    for (const [k, dry, wet] of [['chord', 1, 0.5], ['tune', 1, 0.55], ['bass', 1, 0], ['arp', 1, 0.45], ['drum', 1, 0.07]]) { const b = g(dry, this.mix); b.connect(g(wet, this.rev)); this.bus[k] = b; }
    this.duck = g(1, this.bus.chord);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let s = 1234567; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1; }
    this.setSpace('ROOM');
  }
  setSpace(v) { this.space = v; this.revOut.gain.setTargetAtTime({ DRY: 0.08, ROOM: 0.5, HALL: 1.1 }[v], this.ctx.currentTime, 0.1); }
  play(e) {
    if (e.what === 'set') { if (e.space) this.setSpace(e.space); if (e.chordSound) this.chordSound = e.chordSound; if (e.tuneSound) this.tuneSound = e.tuneSound; }
    else if (e.what === 'chord') this.chord(e);
    else if (e.what === 'drum') this.drum(e);
    else if (e.what === 'bass') this.bass(e);
    else this.tune(e, e.what === 'arp' ? 'PLUCK' : e.sound || this.tuneSound, this.bus[e.what], e.what === 'arp' ? 0.55 : 1);
  }
  osc(type, f, t, end, to, detune = 0) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(to); o.start(t); o.stop(end); return o; }
  gain(to, v = 0) { const x = this.ctx.createGain(); x.gain.value = v; x.connect(to); return x; }
  filter(type, f, q, to) { const x = this.ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; x.connect(to); return x; }
  pan(p, to) { const x = this.ctx.createStereoPanner(); x.pan.value = p; x.connect(to); return x; }
  hiss(t, dur, to) { const n = this.ctx.createBufferSource(); n.buffer = this.noise; n.loop = true; n.connect(to); n.start(t, (t * 0.37) % 0.9); n.stop(t + dur); return n; }

  chord({ t, notes, again }) {
    const kind = this.chordSound, struck = kind === 'KEYS';
    if (again && !struck && this.heldKind === kind) return;
    for (const h of this.held) { h.g.gain.cancelScheduledValues(t); h.g.gain.setTargetAtTime(0, t, struck ? 0.09 : 0.28); for (const o of h.o) try { o.stop(t + 2.2); } catch {} }
    this.held = []; this.heldKind = kind;
    const far = t + 600;                                      // (stopped by the next chord)
    notes.forEach((n, i) => {
      const f = hz(n), p = notes.length > 1 ? (i / (notes.length - 1) - 0.5) * 0.7 : 0, out = this.pan(p, this.duck), g = this.gain(out), o = [], add = (...a) => { const x = this.osc(...a); o.push(x); return x; };
      if (kind === 'PAD') {
        const lp = this.filter('lowpass', 500, 0.6, g); lp.frequency.setTargetAtTime(1500, t, 0.7);
        for (const d of [-9, 8]) add('sawtooth', f, t, far, this.gain(lp, 0.5), d);
        add('triangle', f / 2, t, far, this.gain(lp, 0.45), 3);
        g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(0.105, t, 0.16);
      } else if (kind === 'ORGAN') {
        [[1, 0.6], [2, 0.42], [3, 0.2], [4, 0.14], [6, 0.05]].forEach(([m, v], k) => add('sine', f * m, t, far, this.gain(g, v), (k - 2) * 1.5));
        g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(0.1, t, 0.03);
        const lfo = add('sine', 5.2 + i * 0.11, t, far, this.gain(g.gain, 0)); lfo.disconnect(); const am = this.ctx.createGain(); am.gain.value = 0.012; lfo.connect(am); am.connect(g.gain);
      } else if (kind === 'GLASS') {
        [[1, 0.7, -4], [1, 0.5, 5], [2, 0.3, 3], [3.01, 0.12, 0]].forEach(([m, v, d]) => add('sine', f * m, t, far, this.gain(g, v), d));
        g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(0.115, t, 0.3);
      } else {                                                // KEYS: an electric piano, struck again every bar
        const car = add('sine', f, t, t + 5, this.gain(g, 0.9)), amt = this.ctx.createGain(); amt.connect(car.frequency); amt.gain.setValueAtTime(f * 1.5, t); amt.gain.setTargetAtTime(f * 0.25, t, 0.22); add('sine', f, t, t + 5, amt);
        const tine = this.gain(g, 0); tine.gain.setValueAtTime(0.16, t); tine.gain.setTargetAtTime(0, t, 0.05); add('sine', f * 7, t, t + 0.6, tine);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.004); g.gain.setTargetAtTime(0.0, t + 0.01, 1.3);
      }
      this.held.push({ g, o });
    });
  }
  tune({ t, note, dur, vel }, kind, bus, loud = 1) {
    const f = hz(note), g = this.gain(bus), end = t + dur;
    if (kind === 'BELL') {
      const stop = t + 3, car = this.osc('sine', f, t, stop, this.gain(g, 0.8)), amt = this.ctx.createGain(); amt.connect(car.frequency);
      amt.gain.setValueAtTime(f * 2.2 * vel, t); amt.gain.setTargetAtTime(0, t, 0.35); this.osc('sine', f * 3.5, t, stop, amt); this.osc('sine', f * 2, t, stop, this.gain(g, 0.18), 4);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.2 * vel * loud, t + 0.003); g.gain.setTargetAtTime(0, t + 0.01, 0.55);
    } else if (kind === 'PLUCK') {
      const stop = t + 1.2, lp = this.filter('lowpass', 400, 3, g); lp.frequency.setValueAtTime(Math.min(9000, f * 9), t); lp.frequency.setTargetAtTime(f * 1.4, t, 0.09);
      this.osc('sawtooth', f, t, stop, this.gain(lp, 0.5), -5); this.osc('triangle', f, t, stop, this.gain(lp, 0.7), 5);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.2 * vel * loud, t + 0.003); g.gain.setTargetAtTime(0, t + 0.01, 0.22);
    } else {
      const stop = end + 0.6, o = this.osc('triangle', f, t, stop, this.gain(g, 0.9)), v = this.ctx.createGain(); this.osc('sine', f * 2, t, stop, this.gain(g, 0.12));
      v.gain.setValueAtTime(0, t); v.gain.setTargetAtTime(f * 0.006, t + 0.2, 0.2); v.connect(o.frequency); this.osc('sine', 5.1, t, stop, v);
      this.hiss(t, stop - t, this.filter('bandpass', f * 2, 2, this.gain(g, 0.09)));
      g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(0.2 * vel * loud, t, 0.03); g.gain.setTargetAtTime(0, Math.max(t + 0.08, end), 0.09);
    }
  }
  bass({ t, note, dur, vel }) {
    const f = hz(note), g = this.gain(this.bus.bass), lp = this.filter('lowpass', 220, 2, g), stop = t + dur + 0.4;
    lp.frequency.setValueAtTime(900, t); lp.frequency.setTargetAtTime(260, t, 0.12);
    this.osc('sawtooth', f, t, stop, this.gain(lp, 0.5)); this.osc('sine', f, t, stop, this.gain(g, 0.8));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3 * vel, t + 0.006); g.gain.setTargetAtTime(0.22 * vel, t + 0.02, 0.2); g.gain.setTargetAtTime(0, t + dur, 0.05);
  }
  drum({ t, name, vel }) {
    const out = this.bus.drum, g = this.gain(name === 'hats' ? this.pan(0.22, out) : name === 'perc' ? this.pan(-0.35, out) : out);
    const env = (peak, tc, at = 0.001) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak * vel, t + at); g.gain.setTargetAtTime(0, t + at, tc); };
    if (name === 'kick') {
      const o = this.osc('sine', 50, t, t + 0.6, g); o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.09); env(0.75, 0.13);
      this.duck.gain.cancelScheduledValues(t); this.duck.gain.setTargetAtTime(0.55, t, 0.01); this.duck.gain.setTargetAtTime(1, t + 0.06, 0.09);
    } else if (name === 'snare') { this.hiss(t, 0.5, this.filter('highpass', 1300, 0.7, this.gain(g, 0.55))); const o = this.osc('triangle', 190, t, t + 0.3, this.gain(g, 0.7)); o.frequency.setTargetAtTime(150, t, 0.03); env(0.42, 0.065); }
    else if (name === 'hats') { this.hiss(t, 0.25, this.filter('highpass', 7800, 0.8, g)); env(0.17, vel > 0.5 ? 0.034 : 0.02); }
    else { this.osc('sine', 830, t, t + 0.2, this.gain(g, 0.6)); this.osc('triangle', 1240, t, t + 0.2, this.gain(g, 0.3)); env(0.2, 0.035); }
  }
  // a hum: one voice that glides, heard at once
  hum(note) {
    const t = this.ctx.currentTime;
    if (note) {
      if (!this.humming) {
        const g = this.gain(this.bus.tune), lp = this.filter('lowpass', 2200, 0.5, g), a = this.ctx.createOscillator(), b = this.ctx.createOscillator();
        a.type = 'triangle'; b.type = 'sawtooth'; b.detune.value = 6; a.connect(this.gain(lp, 0.8)); b.connect(this.gain(lp, 0.16)); a.start(); b.start();
        for (const o of [a, b]) o.frequency.value = hz(note);
        this.humming = { g, a, b };
      }
      for (const o of [this.humming.a, this.humming.b]) o.frequency.setTargetAtTime(hz(note), t, 0.025);
      this.humming.g.gain.setTargetAtTime(0.19, t, 0.05);
    } else if (this.humming) { const h = this.humming; this.humming = null; h.g.gain.setTargetAtTime(0, t, 0.1); h.a.stop(t + 1); h.b.stop(t + 1); }
  }
  quiet() { this.play({ what: 'chord', t: this.ctx.currentTime, notes: [] }); this.hum(0); }
}
function room(ctx) {                                          // a hall of 2.6 s that gets darker as it dies away
  const sr = ctx.sampleRate, n = Math.floor(sr * 2.6), b = ctx.createBuffer(2, n, sr);
  let s = 99;
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let lp = 0, e = 0;
    for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; const x = s / 1073741823.5 - 1, k = 0.5 * Math.exp(-i / (sr * 0.7)) + 0.04; lp += k * (x - lp); d[i] = lp * Math.exp(-i / (sr * 0.42)) * Math.min(1, i / (sr * 0.012)); e += d[i] * d[i]; }
    const g = 0.8 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= g;
  }
  return b;
}

// events -> stereo at 44.1 kHz: [left, right], from `from` to `to` seconds
export async function render(events, from, to, set) {
  const sr = 44100, ctx = new OfflineAudioContext(2, Math.ceil(to * sr), sr), y = new Synth(ctx);
  y.vol.gain.value = 1; y.play({ what: 'set', ...set });
  for (const e of [...events].sort((a, b) => a.t - b.t)) if (e.t < to) y.play(e);
  const b = await ctx.startRendering(), a = Math.round(from * sr), z = Math.round(to * sr);
  return [b.getChannelData(0).slice(a, z), b.getChannelData(1).slice(a, z)];
}
export function wav([l, r], sr = 44100) {
  const n = l.length, b = new ArrayBuffer(44 + n * 4), d = new DataView(b), s = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { d.setInt16(44 + i * 4, Math.max(-1, Math.min(1, l[i])) * 32767, true); d.setInt16(46 + i * 4, Math.max(-1, Math.min(1, r[i])) * 32767, true); }
  return new Blob([b], { type: 'audio/wav' });
}
