// The Bluetooth and serial transports against small fakes. No radio and no port is involved.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBleTransport, SERVICE, RX, TX } from '../src/link/ble.js';
import { createSerialTransport } from '../src/link/serial.js';

test('BLE: order of opening, copied notifications, writes, drop', async () => {
  const log = [];
  let onValue;
  let gone;
  const characteristic = {
    addEventListener: (_, fn) => { log.push('listen'); onValue = fn; },
    removeEventListener() {},
    startNotifications: async () => log.push('notify'),
    writeValueWithResponse: async (f) => log.push(`write ${f.length}`),
  };
  const gatt = {
    connected: false,
    async connect() {
      log.push('connect');
      gatt.connected = true;
      return {
        getPrimaryService: async (uuid) => {
          log.push(uuid);
          return { getCharacteristic: async (id) => { log.push(id); return characteristic; } };
        },
      };
    },
    disconnect() { gatt.connected = false; },
  };
  const t = createBleTransport({ name: 'Turnkeep-0001', gatt, addEventListener: (_, fn) => { gone = fn; }, removeEventListener() {} });
  let closed = 0;
  const got = [];
  t.onClose = () => closed++;
  t.onFrame = (f) => got.push(f);
  await t.open();
  assert.deepEqual(log, ['connect', SERVICE, RX, TX, 'listen', 'notify']);
  await t.write(new Uint8Array(4));
  assert.equal(log.at(-1), 'write 4');
  const buffer = new Uint8Array([9, 9, 1, 2, 3]).buffer;
  onValue({ target: { value: new DataView(buffer, 2, 3) } });
  new Uint8Array(buffer).fill(0);
  assert.deepEqual([...got[0]], [1, 2, 3]);
  gone();
  assert.equal(closed, 1);
  await assert.rejects(t.write(new Uint8Array(1)));
});

test('serial: round trip, stray log text, close, unplug and reopen', async () => {
  let input;
  const sent = [];
  let closes = 0;
  const port = {
    async open() {
      port.readable = new ReadableStream({ start(c) { input = c; } });
      port.writable = new WritableStream({ write(b) { sent.push(b); } });
    },
    async close() {
      assert.ok(!port.readable.locked && !port.writable.locked, 'locks released');
      closes++;
    },
  };
  const t = createSerialTransport(port);
  let closed = 0;
  const got = [];
  t.onClose = () => closed++;
  t.onFrame = (f) => got.push(f);
  const tick = () => new Promise((r) => setTimeout(r, 20));
  await t.open();
  await t.write(Uint8Array.of(1, 0, 2, 0));
  input.enqueue(new TextEncoder().encode('boot log\0'));
  input.enqueue(sent[0]);
  await tick();
  assert.deepEqual(got.map((f) => [...f]), [[1, 0, 2, 0]]);
  await t.close();
  assert.deepEqual([closed, closes], [0, 1]);
  await t.open();
  input.error(new Error('unplugged'));
  await tick();
  assert.equal(closed, 1);
  await t.open();
  await t.write(Uint8Array.of(6, 0));
  await t.close();
});
