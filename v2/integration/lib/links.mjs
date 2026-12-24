// Fake browser radio and serial port over the simulator, so that the web app's REAL transports
// (src/link/ble.js, src/link/serial.js) carry every frame.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { createBleTransport } from '../../webapp/app/src/link/ble.js';
import { createSerialTransport } from '../../webapp/app/src/link/serial.js';
import { createClient } from '../../webapp/app/src/link/client.js';
import { BUILD, EXE, WANT } from './world.mjs';

export const toHex = (u8) => Buffer.from(u8).toString('hex');

/**
 * A BluetoothDevice as Web Bluetooth shows it. `mtu` fixes the frame size the way ble.c computes it.
 * faults.write(frame, info) may return another frame, null (lost on air) or 'drop' (link lost).
 * faults.notify(frame) may return another frame, or null.
 */
export function fakeBle(world, { mtu = 247 } = {}) {
  const frameMax = Math.min(244, Math.max(20, mtu - 3));
  const listeners = { gattserverdisconnected: new Set() };
  const values = new Set();
  const faults = { write: null, notify: null };
  let connected = false;
  let attempt = 0;
  let dataCount = 0;

  const notify = (hex) => {
    let frame = Buffer.from(hex, 'hex');
    if (faults.notify) frame = faults.notify(frame);
    if (frame === null) return; // never arrived
    const value = new DataView(Uint8Array.from(frame).buffer);
    for (const fn of values) fn({ target: { value } });
  };
  const gone = () => {
    if (!connected) return Promise.resolve();
    connected = false;
    world.sink = null;
    const done = world.cmd('@ disconnect');
    for (const fn of listeners.gattserverdisconnected) fn();
    return done;
  };

  const characteristic = (uuid) => ({
    uuid,
    addEventListener: (_type, fn) => values.add(fn),
    removeEventListener: (_type, fn) => values.delete(fn),
    async startNotifications() {},
    async writeValueWithResponse(data) {
      if (!connected) throw new Error('GATT Server is disconnected');
      let frame = Buffer.from(data);
      // ble.c refuses nothing under 245 bytes, but the protocol binds the host to frame_max after HELLO.
      if (frame.length > frameMax) throw new Error(`host wrote ${frame.length} bytes, frame_max is ${frameMax}`);
      if (frame[0] === 0x03) dataCount++;
      if (faults.write) frame = faults.write(frame, { dataCount });
      if (frame === 'drop') {
        await gone();
        throw new Error('GATT Server is disconnected');
      }
      if (frame === null) return;
      world.trace.push({ t: world.now, dir: '>', hex: toHex(frame) });
      await world.cmd('> ' + toHex(frame));
    },
  });

  const device = {
    name: 'Turnkeep-1A2B',
    addEventListener: (type, fn) => listeners[type]?.add(fn),
    removeEventListener: (type, fn) => listeners[type]?.delete(fn),
    gatt: {
      async connect() {
        const mine = ++attempt;
        // A real central can only connect while the box advertises.
        for (;;) {
          const s = await world.state();
          if (mine !== attempt) throw new Error('connect abandoned');
          if (s.want & WANT.ADVERTISE) break;
          await new Promise((r) => world.clock.setTimeout(r, 200));
        }
        connected = true;
        world.sink = notify;
        await world.cmd(`@ connect ${frameMax}`);
        return { getPrimaryService: async () => ({ getCharacteristic: async (uuid) => characteristic(uuid) }) };
      },
      disconnect() {
        attempt++;
        gone();
      },
    },
  };

  // main.c: the box itself drops the link when the core asks for it.
  const followBox = async () => {
    if (connected && (await world.state()).want & WANT.DISCONNECT) await gone();
  };
  world.hooks.add(followBox);

  return {
    device,
    faults,
    frameMax,
    drop: gone,
    get connected() { return connected; },
    detach: () => world.hooks.delete(followBox),
    client() {
      return createClient(createBleTransport(device, { clock: world.clock }), { clock: world.clock });
    },
  };
}

/** The firmware's own COBS and CRC framing, through the vector runner. */
function vec(line) {
  const r = spawnSync(join(BUILD, 'vec' + EXE), [], { input: line + '\n', encoding: 'utf8' });
  if (r.status !== 0) throw new Error('vec failed ' + r.stderr);
  return JSON.parse(r.stdout.trim());
}

/** A SerialPort: bytes the app writes are unwrapped by the firmware code, replies are wrapped by it. */
export function fakeSerial(world) {
  let controller = null;
  const port = {
    readable: null,
    writable: null,
    async open() {
      world.cmd('@ carrier usb');
      this.readable = new ReadableStream({ start(c) { controller = c; } });
      this.writable = new WritableStream({
        async write(wire) {
          for (const hex of vec('unwrap ' + toHex(wire)).frames) {
            world.trace.push({ t: world.now, dir: '>', hex });
            await world.cmd('> ' + hex);
          }
        },
      });
      world.sink = (hex) => controller.enqueue(Uint8Array.from(Buffer.from(vec('wrap ' + hex).wire, 'hex')));
    },
    async close() {
      // Closing the port is not unplugging: the box sees nothing (protocol 1.3).
      world.sink = null;
    },
  };
  return {
    port,
    async unplug() {
      await world.cmd('@ disconnect');
      await world.cmd('@ carrier ble');
    },
    client() {
      return createClient(createSerialTransport(port), { clock: world.clock });
    },
  };
}
