// 3Y3 - the link to D4WN: its NOTE FX 3Y3 listens on this computer only (127.0.0.1, ports 47861-47868, the ones H4ND uses
// too). It gets where you look, what you picked, hummed and how you move, 30 times a second; back come the words on the fields.
export const PORTS = [47861, 47862, 47863, 47864, 47865, 47866, 47867, 47868];

export class Link {
  constructor(Socket = globalThis.WebSocket) { this.Socket = Socket; this.socks = new Map(); this.words = null; this.onChange = () => {}; this.timer = null; }
  start() { if (this.timer) return; this.scan(); this.timer = setInterval(() => this.scan(), 2000); }
  scan() {
    for (const port of PORTS) {
      if (this.socks.has(port)) continue;
      let ws;
      try { ws = new this.Socket(`ws://127.0.0.1:${port}/3y3`); } catch { continue; }
      const s = { ws, d4wn: false };
      this.socks.set(port, s);
      ws.onmessage = (m) => {
        let j; try { j = JSON.parse(m.data); } catch { return; }
        if (j.product !== 'D4WN') { ws.close(); return; }                 // (H4ND LINK in another DAW: not for us)
        const was = JSON.stringify(this.words), before = s.d4wn;
        s.d4wn = true; this.words = j.look || null;
        if (!before || was !== JSON.stringify(this.words)) this.onChange();
      };
      ws.onclose = () => { this.socks.delete(port); if (s.d4wn) { if (!this.linked) this.words = null; this.onChange(); } };
      ws.onerror = () => {};
    }
  }
  get linked() { return [...this.socks.values()].some((s) => s.d4wn && s.ws.readyState === 1); }
  send(o) { const m = JSON.stringify({ type: 'look', ...o }); for (const s of this.socks.values()) if (s.d4wn && s.ws.readyState === 1 && s.ws.bufferedAmount < 65536) s.ws.send(m); }
}
