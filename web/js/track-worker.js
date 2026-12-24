// 3Y3 - the tracking on its own thread, so the music and the page never wait for it.
// A classic worker on purpose: MediaPipe loads its engine with importScripts, which module workers do not have.
// in: { type: 'start', readable, base, model, cpu } · { type: 'stream', readable } · { type: 'stop' }   out: 'ready' · 'face' · 'error'
/* global self */
let conv = null, landmarker = null, reader = null, run = 0, last = -1;
async function engine(m) {
  const [mp, c] = await Promise.all([import(m.base + '/vision_bundle.mjs'), import('./tracker.js')]);
  conv = c;
  const files = await mp.FilesetResolver.forVisionTasks(m.base + '/wasm'), make = (d) => mp.FaceLandmarker.createFromOptions(files, conv.options(m.model, d, new OffscreenCanvas(1, 1)));
  try { if (m.cpu) throw 0; landmarker = await make('GPU'); } catch { landmarker = await make('CPU'); }
}
async function pump(readable, first) {
  const me = ++run;
  if (reader) try { await reader.cancel(); } catch {}
  const mine = (reader = readable.getReader());
  for (;;) {
    let r;
    try { r = await mine.read(); } catch { break; }
    if (r.done || me !== run) { r.value?.close?.(); break; }
    const pic = r.value;
    try {
      last = Math.max(last + 1, Math.round(performance.now()));
      const face = conv.toFace(landmarker.detectForVideo(pic, last), pic.displayWidth / pic.displayHeight);
      if (first) { self.postMessage({ type: 'ready' }); first = false; }                // (only now: the first picture shows whether it really works here)
      self.postMessage({ type: 'face', face });
    } catch (e) { self.postMessage({ type: 'error', text: String(e?.message || e) }); break; } finally { pic.close(); }
  }
}
self.onmessage = async ({ data: m }) => {
  if (m.type === 'start') { try { await engine(m); pump(m.readable, true); } catch (e) { self.postMessage({ type: 'error', text: String(e?.message || e) }); } }
  else if (m.type === 'stream') pump(m.readable, false);
  else if (m.type === 'stop') { run++; try { await reader?.cancel(); } catch {} }
};
