// 3Y3 - the face tracker: Google's MediaPipe face landmarker, in the browser. The picture never leaves the computer.
// Its files come with the page (vendor/, put there when the page is built); a copy run from disk takes them from the CDN.
import { faceFeatures } from './aim.js';
const MP_VERSION = '0.10.14';
const LOCAL = new URL('../vendor/', import.meta.url).href;
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const MODEL_CDN = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const exists = async (url) => { try { return (await fetch(url, { method: 'HEAD' })).ok; } catch { return false; } };

export async function where() {
  const local = await exists(LOCAL + 'tasks-vision/vision_bundle.mjs');
  return { base: local ? LOCAL + 'tasks-vision' : CDN, model: local && (await exists(LOCAL + 'face_landmarker.task')) ? LOCAL + 'face_landmarker.task' : MODEL_CDN };
}
export const options = (model, delegate, canvas) => ({ baseOptions: { modelAssetPath: model, delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, ...(canvas ? { canvas } : {}) });
export function toFace(r, aspect) {
  const p = r.faceLandmarks?.[0];
  if (!p || p.length < 478) return null;
  const s = {};
  for (const c of r.faceBlendshapes?.[0]?.categories || []) s[c.categoryName] = c.score;
  return faceFeatures(p, s, aspect);
}

// onFace(features | null) for every picture of the camera. On its own thread where the browser can (Chrome, Edge).
export class Tracker {
  constructor() { this.onFace = () => {}; this.onError = () => {}; this.run = 0; }
  static canThread() { return typeof MediaStreamTrackProcessor !== 'undefined' && typeof OffscreenCanvas !== 'undefined'; }
  async start(track, video, { cpu = false } = {}) {
    if (Tracker.canThread()) {
      try { return await this.startThread(track, cpu); } catch (e) { console.warn('3Y3: tracking on the page,', e); this.worker?.terminate(); this.worker = null; }
    }
    return this.startPage(video, cpu);
  }
  async startThread(track, cpu) {
    const { readable } = new MediaStreamTrackProcessor({ track: track.clone(), maxBufferSize: 1 });   // (1: always the newest picture)
    if (this.worker) { this.worker.postMessage({ type: 'stream', readable }, [readable]); return; }
    const at = await where(), w = (this.worker = new Worker(new URL('./track-worker.js', import.meta.url)));
    await new Promise((ok, no) => {
      let up = false;
      w.onerror = (e) => (up ? this.onError(e.message) : no(new Error(e.message || 'worker')));
      w.onmessage = ({ data: m }) => {
        if (m.type === 'face') this.onFace(m.face); else if (m.type === 'ready') { up = true; ok(); } else if (m.type === 'error') up ? this.onError(m.text) : no(new Error(m.text));
      };
      w.postMessage({ type: 'start', readable, ...at, cpu }, [readable]);
    });
  }
  async startPage(video, cpu) {
    if (!this.landmarker) {
      const at = await where(), mp = await import(at.base + '/vision_bundle.mjs'), files = await mp.FilesetResolver.forVisionTasks(at.base + '/wasm');
      const make = (d) => mp.FaceLandmarker.createFromOptions(files, options(at.model, d));
      try { if (cpu) throw 0; this.landmarker = await make('GPU'); } catch { this.landmarker = await make('CPU'); }
    }
    const me = ++this.run; let last = -1;
    const step = () => {
      if (me !== this.run) return;
      if (video.readyState >= 2 && video.currentTime !== last && video.videoWidth) { last = video.currentTime; this.onFace(toFace(this.landmarker.detectForVideo(video, performance.now()), video.videoWidth / video.videoHeight)); }
      requestAnimationFrame(step);
    };
    step();
  }
  stop() { this.run++; this.worker?.postMessage({ type: 'stop' }); }
}
