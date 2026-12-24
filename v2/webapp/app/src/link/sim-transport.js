// @ts-check
// Transport to the in-page simulated box. Behaves like a radio link: latency, chooser wait, drops.
import { realClock } from './client.js';
import { Cancelled } from './errors.js';

/** @param {any} box from createSimBox @param {{clock?:any, latencyMs?:number, frameMax?:number, openTimeoutMs?:number}} [opts] */
export function createSimTransport(box, { clock = realClock, latencyMs = 40, frameMax = 244, openTimeoutMs = 60000 } = {}) {
  let connected = false;
  let opening = 0;
  const wait = (/** @type {number} */ ms) => new Promise((r) => clock.setTimeout(() => r(undefined), ms));
  const lost = () => {
    if (!connected) return;
    connected = false;
    t.onClose();
  };

  const t = {
    kind: /** @type {'sim'} */ ('sim'),
    name: 'Turnkeep-SIM0',
    frameMax,
    /** @type {(f:Uint8Array)=>void} */
    onFrame: () => {},
    /** @type {()=>void} */
    onClose: () => {},
    /** Like a browser chooser: waits until the box's link window is open. */
    async open() {
      const attempt = ++opening;
      for (let waited = 0; !box.snapshot().link; waited += 200) {
        if (waited >= openTimeoutMs) throw new Error('no box found: the link window never opened');
        await wait(200);
        if (attempt !== opening) throw new Cancelled('discard');
      }
      await wait(latencyMs);
      if (attempt !== opening) throw new Cancelled('discard');
      box.onDrop = lost;
      box.connect(t.frameMax);
      connected = true;
    },
    async close() {
      opening++;
      if (!connected) return;
      connected = false;
      box.disconnect();
    },
    async write(/** @type {Uint8Array} */ frame) {
      if (!connected) throw new Error('not connected');
      await wait(latencyMs);
      if (!connected) throw new Error('not connected');
      t.deliver(box.receive(frame));
    },
    /** Frames the box emitted outside a write (timers, prompt answers). */
    deliver(/** @type {Uint8Array[]} */ frames) {
      if (!connected) return;
      for (const f of frames) t.onFrame(f);
    },
    /** Simulate walking out of range. */
    drop() {
      if (!connected) return;
      box.disconnect();
      lost();
    },
  };
  return t;
}
