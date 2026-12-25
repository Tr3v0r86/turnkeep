// @ts-check
// The simulated box: its screen and the things a person would do with it. Labelled as a simulation.
import { h, button, screenCanvas } from './dom.js';
import { createSimBox } from '../sim/box.js';
import { createSimTransport } from '../link/sim-transport.js';
import { MARA, MARA_MID } from '../model/examples.js';
import { encodePack } from '../core/pack.js';
import { drawMain, drawDm, drawLink, drawReceiving, drawPrompt, drawEmpty, fontsReady } from './preview.js';

/** The one simulated box of this page load. */
export function createSimulator() {
  const sim = {
    /** @type {any} */ box: null,
    /** @type {any} */ transport: null,
    frameMax: 244,
    reset(kind) {
      sim.transport?.drop();
      sim.box = createSimBox({ active: kind === 'mara' ? { packBytes: encodePack(MARA), play: MARA_MID } : null });
      sim.transport = createSimTransport(sim.box, { frameMax: sim.frameMax });
    },
  };
  sim.reset('empty');
  let last = Date.now();
  setInterval(() => {
    const now = Date.now();
    // Capped so that a throttled background tab does not jump past every timer at once.
    sim.transport.deliver(sim.box.advance(Math.min(now - last, 1000)));
    last = now;
  }, 250);
  return sim;
}

/** A panel that keeps itself up to date while it is on the page. */
export function boxPanel(sim) {
  const canvas = screenCanvas('Screen of the simulated box');
  const state = h('p', { role: 'status', class: 'muted' });
  const act = (fn) => () => { const out = fn(); if (out) sim.transport.deliver(out); draw(); };
  const open = button('Open window', act(() => { sim.box.openWindow(); }));
  const accept = button('Hold plus (accept)', act(() => sim.box.accept()));
  const decline = button('Tap minus (decline)', act(() => sim.box.decline()));
  const size = h('select', {
    'aria-label': 'Frame size',
    onchange: () => { sim.frameMax = Number(size.value); sim.transport.frameMax = sim.frameMax; },
  }, [244, 20].map((n) => h('option', { value: n, selected: sim.frameMax === n }, `${n} byte frames`)));

  function draw() {
    const s = sim.box.snapshot();
    const ctx = canvas.getContext('2d');
    let what;
    if (s.prompt) {
      drawPrompt(ctx, { pack: s.prompt.pack, reasons: s.prompt.reasons, play: s.prompt.play });
      what = 'Asking: hold plus to accept, tap minus to decline.';
    } else if (s.receiving) {
      drawReceiving(ctx, s.receiving);
      what = 'Receiving.';
    } else if (s.link && !s.succeeded && s.active) {
      drawLink(ctx, { digits: 'SIM0', seconds: Math.ceil(s.windowMs / 1000) });
      what = s.linked ? 'Link window open, connected.' : 'Link window open.';
    } else if (s.role === 1) {
      drawDm(ctx, { code: s.party });
      what = 'DM box.';
    } else if (s.active) {
      drawMain(ctx, { pack: s.active.pack, play: s.active.play });
      what = `${s.active.pack.ident.name}, HP ${s.active.play.hp} of ${s.active.pack.core.hp_max}, revision ${s.active.pack.rev}.`;
    } else {
      drawEmpty(ctx, s.link ? { digits: 'SIM0', seconds: Math.ceil(s.windowMs / 1000) } : {});
      what = 'Empty box. Open the window to send to it.';
    }
    if (state.textContent !== what) state.textContent = what;
    accept.disabled = decline.disabled = !s.prompt;
  }

  const panel = h('section', { class: 'sim' },
    h('h2', {}, 'Simulated box'),
    h('p', { class: 'muted' }, 'A pretend box running in this page. Nothing leaves your computer and no hardware is involved.'),
    canvas,
    state,
    h('div', { class: 'row' }, open, accept, decline),
    h('div', { class: 'row' },
      button('Take 7 damage', act(() => { sim.box.damage(7); })),
      button('Drop link', act(() => { sim.transport.drop(); })),
      size),
    h('div', { class: 'row' },
      button('Reset to empty', act(() => { sim.reset('empty'); })),
      button('Reset to Mara mid-session', act(() => { sim.reset('mara'); }))));

  let attached = false;
  const timer = setInterval(() => {
    if (panel.isConnected) attached = true;
    else if (attached) return clearInterval(timer);
    draw();
  }, 200);
  fontsReady().then(draw);
  draw();
  return panel;
}

export function simView(app, root) {
  root.replaceChildren(h('h1', {}, 'Simulated box'),
    h('p', {}, 'Try the whole journey without hardware: open the window here, then choose "Simulated box" when sending a character.'),
    boxPanel(app.sim));
}
