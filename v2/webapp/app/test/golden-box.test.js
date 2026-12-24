import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimBox } from '../src/sim/box.js';
import { decodeFrame } from '../src/core/frames.js';
import { toHex, fromHex } from '../src/core/bytes.js';
import { bytes, json, list, parseFrames } from './scripted.js';

for (const file of list('frames/')) {
  test(`simulated box replays ${file}`, () => {
    const lines = parseFrames(file);
    const items = lines.filter((l) => l.kind === '@').map((l) => l.text);
    const usb = items.includes('carrier usb');
    const active = items[0] === 'start mid' ? { packBytes: bytes('packs/mara-vale.cbor'), play: json('play/mid.json') } : null;
    const box = createSimBox({ active, window: usb ? 0 : 42000, carrier: usb ? 'usb' : 'ble' });
    // The link size of a connection is the one its next HELLO_ACK states (Q3).
    const sizeFrom = (i) => {
      const ack = lines.slice(i).find((l) => l.kind === '<' && l.text.startsWith('81'));
      return decodeFrame(fromHex(ack.text)).frame_max;
    };
    let got = box.connect(sizeFrom(0));
    const take = (frames) => { got = got.concat(frames); };
    lines.forEach((line, i) => {
      if (line.kind === '<') {
        assert.ok(got.length, `line ${i}: box sent nothing, want ${line.text}`);
        assert.equal(toHex(got.shift()), line.text, `line ${i}`);
        return;
      }
      assert.deepEqual(got.map(toHex), [], `line ${i}: unexpected frames`);
      if (line.kind === '>') { take(box.receive(fromHex(line.text))); return; }
      const [verb, a, b] = line.text.split(' ');
      if (verb === 'connect') take(box.connect(sizeFrom(i)));
      else if (verb === 'disconnect') take(box.disconnect());
      else if (verb === 'window') box.openWindow();
      else if (verb === 'prompt') take(box.accept());
      else if (verb === 'wait') take(box.advance(Number(a)));
      else if (verb === 'end') {
        const snap = box.snapshot();
        if (a === 'empty') assert.equal(snap.active, null);
        else {
          assert.deepEqual(snap.active.packBytes, bytes(`packs/${a}.cbor`), 'end pack');
          assert.deepEqual(snap.active.play, json(`play/${b}.json`), 'end play');
        }
      } else assert.ok(['start', 'carrier', 'player'].includes(verb), `unknown item ${line.text}`);
    });
    assert.deepEqual(got.map(toHex), []);
  });
}
