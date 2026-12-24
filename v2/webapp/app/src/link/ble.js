// @ts-check
// Web Bluetooth transport (protocol 1.1). Browser only. Not exercised against hardware.
import { Cancelled } from './errors.js';

export const SERVICE = '73410001-7f06-4b82-8176-12364f21eb6f';
export const RX = '73410002-7f06-4b82-8176-12364f21eb6f';
export const TX = '73410003-7f06-4b82-8176-12364f21eb6f';

export const bleSupported = () => typeof navigator !== 'undefined' && !!(/** @type {any} */ (navigator).bluetooth);

/** Call straight from the tap: the chooser needs the user gesture. */
export const requestBox = () => /** @type {any} */ (navigator).bluetooth.requestDevice({ filters: [{ services: [SERVICE] }] });

/** @param {any} device a BluetoothDevice @param {{clock?:any, openTimeoutMs?:number}} [opts] */
export function createBleTransport(device, { clock = globalThis, openTimeoutMs = 20000 } = {}) {
  /** @type {any} */
  let rx = null;
  /** @type {any} */
  let tx = null;
  let open = false;
  let generation = 0;
  /** @type {null|((e:Error)=>void)} rejects the open() in progress */
  let abortOpen = null;

  const onValue = (/** @type {any} */ ev) => {
    const v = ev.target.value;
    t.onFrame(new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)));
  };
  const onGone = () => {
    if (!open) return;
    open = false;
    t.onClose();
  };

  const t = {
    kind: /** @type {'ble'} */ ('ble'),
    name: device.name || null,
    /** @type {(f:Uint8Array)=>void} */
    onFrame: () => {},
    /** @type {()=>void} */
    onClose: () => {},
    async open() {
      const mine = ++generation;
      device.removeEventListener('gattserverdisconnected', onGone);
      device.addEventListener('gattserverdisconnected', onGone);
      let timer;
      const stopped = new Promise((_, reject) => {
        abortOpen = reject;
        timer = clock.setTimeout(() => reject(new Error('the box did not connect in time')), openTimeoutMs);
      });
      const alive = () => { if (mine !== generation) throw new Cancelled('discard'); };
      const steps = (async () => {
        const server = await device.gatt.connect();
        alive();
        const service = await server.getPrimaryService(SERVICE);
        const nextRx = await service.getCharacteristic(RX);
        const nextTx = await service.getCharacteristic(TX);
        alive();
        rx = nextRx;
        tx?.removeEventListener('characteristicvaluechanged', onValue);
        tx = nextTx;
        tx.addEventListener('characteristicvaluechanged', onValue);
        await tx.startNotifications();
        alive();
        open = true;
      })();
      try {
        await Promise.race([steps, stopped]);
      } catch (e) {
        steps.catch(() => {});
        if (mine === generation) {
          generation++;
          device.gatt.disconnect();
        }
        throw e;
      } finally {
        clock.clearTimeout(timer);
      }
    },
    async close() {
      open = false;
      generation++;
      abortOpen?.(new Cancelled('discard'));
      abortOpen = null;
      tx?.removeEventListener('characteristicvaluechanged', onValue);
      // Also when not connected yet: this is how Web Bluetooth abandons a pending connect.
      device.gatt.disconnect();
    },
    async write(/** @type {Uint8Array} */ frame) {
      if (!open) throw new Error('not connected');
      await rx.writeValueWithResponse(frame);
    },
  };
  return t;
}
