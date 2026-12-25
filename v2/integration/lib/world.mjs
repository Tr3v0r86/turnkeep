// The firmware host simulator as a live process, plus the virtual clock that the web app runs on.
// Time moves only here: the app's timers and the box's polls share one millisecond count.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
export const BUILD = join(ROOT, 'firmware', 'build-host');
export const EXE = process.platform === 'win32' ? '.exe' : '';

export const WANT = { ADVERTISE: 1, DISCONNECT: 2, DIM: 4, SLEEP: 8 };
const POLL = 20;
const STEP = 100;
const LIMIT = 40 * 60 * 1000; // virtual ms one operation may take before it counts as hung

class SimProcess {
  constructor() {
    this.proc = spawn(join(BUILD, 'turnkeep-sim' + EXE), [], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.buffer = '';
    this.lines = [];
    this.waiting = [];
    this.stderr = '';
    this.proc.stderr.on('data', (d) => { this.stderr += d; });
    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (d) => {
      this.buffer += d;
      let at;
      while ((at = this.buffer.indexOf('\n')) >= 0) {
        const line = this.buffer.slice(0, at).replace(/\r$/, '');
        this.buffer = this.buffer.slice(at + 1);
        const w = this.waiting[0];
        if (!w) continue;
        if (line === 'ok' || line.startsWith('err ')) {
          this.waiting.shift();
          const out = w.out;
          if (line === 'ok') w.resolve(out);
          else w.reject(new Error(`simulator: ${line} after "${w.input.slice(0, 80)}"`));
        } else w.out.push(line);
      }
    });
    this.proc.on('exit', (code) => {
      for (const w of this.waiting.splice(0)) w.reject(new Error(`simulator exited ${code} ${this.stderr.slice(0, 600)}`));
      this.dead = code;
    });
  }

  send(input) {
    if (this.dead !== undefined) return Promise.reject(new Error(`simulator exited ${this.dead} ${this.stderr.slice(0, 600)}`));
    return new Promise((resolve, reject) => {
      this.waiting.push({ input, out: [], resolve, reject });
      this.proc.stdin.write(input + '\n');
    });
  }

  close() {
    this.proc.stdin.end();
  }
}

export class World {
  constructor() {
    this.sim = new SimProcess();
    this.base = 0; // world time at which the box last booted (its own clock restarts at 0)
    this.now = 0;
    this.pending = 0;
    this.timers = new Map();
    this.nextId = 1;
    this.chain = Promise.resolve();
    /** frame sink of the connected transport @type {null|((hex:string)=>void)} */
    this.sink = null;
    /** every frame on the wire: {t, dir, hex} */
    this.trace = [];
    /** party beacons the box sent (only after `@ party tx on`), oldest first; the caller takes them */
    this.beacons = [];
    /** called after every step of run(); may queue button presses */
    this.hooks = new Set();
    const world = this;
    this.clock = {
      now: () => world.now,
      setTimeout(fn, ms) {
        const id = world.nextId++;
        world.timers.set(id, { due: world.now + Math.max(0, ms), fn });
        return id;
      },
      clearTimeout(id) { world.timers.delete(id); },
    };
  }

  /** One simulator line. Frames it emits go to the trace and the connected transport. */
  cmd(input) {
    this.pending++;
    const run = this.chain.then(async () => {
      const out = await this.sim.send(input);
      for (const line of out) {
        if (line.startsWith('~ ')) this.beacons.push(line.slice(2));
        if (!line.startsWith('< ')) continue;
        const hex = line.slice(2);
        this.trace.push({ t: this.now, dir: '<', hex });
        this.sink?.(hex);
      }
      return out;
    });
    this.chain = run.catch(() => {});
    return run.finally(() => { this.pending--; });
  }

  async start(...first) {
    await this.cmd('@ start empty');
    for (const line of first) await this.cmd(line);
    await this.advanceTo(POLL);
  }

  close() {
    this.sim.close();
  }

  async advanceTo(target) {
    const t = Math.max(this.now, Math.ceil(target / POLL) * POLL);
    this.now = t;
    await this.cmd(`@ until ${t - this.base}`);
    this.fire();
  }

  fire() {
    for (const [id, timer] of [...this.timers].sort((a, b) => a[1].due - b[1].due)) {
      if (timer.due > this.now || !this.timers.has(id)) continue;
      this.timers.delete(id);
      timer.fn();
    }
  }

  /** Let every promise continuation run, including simulator round trips they start. */
  async settle() {
    let quiet = 0;
    while (quiet < 3) {
      await new Promise((r) => setImmediate(r));
      if (this.pending) {
        await this.chain;
        quiet = 0;
      } else quiet++;
    }
  }

  /** Drive virtual time until the web app's promise settles. Returns its value or throws its error. */
  async run(promise) {
    let done = false;
    let failed = false;
    let value;
    promise.then((v) => { done = true; value = v; }, (e) => { done = true; failed = true; value = e; });
    const started = this.now;
    let idle = 0;
    for (;;) {
      await this.settle();
      if (done) break;
      if (this.now - started > LIMIT) throw new Error('hung: the operation never finished in virtual time');
      // With no timer the app may be on real asynchronous work (Web Crypto for the party key): give it real
      // time first, or the box's 60 s window would run out while the app computes.
      if (!this.timers.size && idle++ < 200) {
        await new Promise((r) => setTimeout(r, 2));
        continue;
      }
      const due = Math.min(Infinity, ...[...this.timers.values()].map((x) => x.due));
      if (due <= this.now) {
        this.fire();
        continue;
      }
      await this.advanceTo(Math.max(this.now + POLL, Math.min(due, this.now + STEP)));
      for (const hook of [...this.hooks]) await hook();
    }
    // The real box polls every 20 ms whatever the app does. Without a few polls here the next press would
    // land before the button filter has restarted after the transfer, and be ignored.
    await this.advanceTo(this.now + 200);
    await this.settle();
    if (failed) throw value;
    return value;
  }

  async wait(ms) {
    const end = this.now + ms;
    while (this.now < end) await this.advanceTo(Math.min(end, this.now + 500));
    await this.settle();
  }

  /**
   * Schedule a press (L = minus = BOOT, R = plus = KEY, LR = both) without moving time.
   * @returns {Promise<number>} the world time of the release
   */
  async queuePress(sides, ms, delay = 0) {
    const down = this.now + POLL + delay;
    const up = down + ms;
    for (const side of sides) {
      await this.cmd(`@ edge ${down - this.base} ${side} 1`);
      await this.cmd(`@ edge ${up - this.base} ${side} 0`);
    }
    return up;
  }

  async press(sides, ms = 100) {
    const up = await this.queuePress(sides, ms);
    await this.advanceTo(up + 120);
    await this.settle();
  }

  /** Protocol 4.1: hold both for the rest sheet, let go, hold both again. */
  async openWindow() {
    await this.wake();
    await this.press('LR', 1300);
    await this.wait(500);
    await this.press('LR', 1300);
    const s = await this.state();
    if (s.screen !== 'link') throw new Error(`the gesture did not open the link window (screen ${s.screen})`);
  }

  /** A dimmed box swallows the first press. */
  async wake() {
    if (!(await this.state()).dim) return false;
    await this.press('L', 100);
    await this.wait(1100);
    return true;
  }

  async reboot() {
    this.sink = null;
    this.base = this.now;
    await this.cmd('@ reboot');
    await this.advanceTo(this.now + POLL);
  }

  async state() {
    const out = await this.cmd('@ state');
    return JSON.parse(out.find((l) => l.startsWith('= ')).slice(2));
  }

  async screen() {
    const out = await this.cmd('@ screen');
    return JSON.parse(out.find((l) => l.startsWith('= ')).slice(2));
  }

  async texts() {
    return (await this.screen()).cmds.filter((c) => c.op === 'text').map((c) => c.text);
  }
}
