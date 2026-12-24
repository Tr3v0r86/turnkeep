// @ts-check
// Web Serial transport (protocol 1.3). Browser only. Never touches DTR or RTS. Not exercised against hardware.
import { wrap, Unwrapper } from '../core/cobs.js';

export const serialSupported = () => typeof navigator !== 'undefined' && !!(/** @type {any} */ (navigator).serial);

/** Call straight from the tap. */
export const requestPort = () => /** @type {any} */ (navigator).serial.requestPort({ filters: [{ usbVendorId: 0x303a }] });

/** @param {any} port a SerialPort */
export function createSerialTransport(port) {
  /** @type {any} */
  let reader = null;
  /** @type {any} */
  let writer = null;
  /** @type {Promise<void>|null} */
  let loop = null;
  let open = false;

  async function read() {
    const unwrapper = new Unwrapper();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const frame of unwrapper.push(value)) t.onFrame(frame);
      }
    } catch { /* unplugged */ } finally {
      reader.releaseLock();
      if (open) {
        open = false;
        t.onClose();
      }
    }
  }

  const t = {
    kind: /** @type {'usb'} */ ('usb'),
    name: 'USB cable',
    /** @type {(f:Uint8Array)=>void} */
    onFrame: () => {},
    /** @type {()=>void} */
    onClose: () => {},
    async open() {
      await t.close();
      await port.open({ baudRate: 115200 });
      reader = port.readable.getReader();
      writer = port.writable.getWriter();
      open = true;
      loop = read();
    },
    async close() {
      open = false;
      if (!writer) return;
      const w = writer;
      writer = null;
      try { await reader.cancel(); } catch { /* already released */ }
      await loop;
      try { w.releaseLock(); await port.close(); } catch { /* already closed */ }
    },
    async write(/** @type {Uint8Array} */ frame) {
      if (!open) throw new Error('not connected');
      await writer.write(wrap(frame));
    },
  };
  return t;
}
