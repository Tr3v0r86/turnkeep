// @ts-check
// Sending a character, reading play state back and rolling back.
import { h, button, replace, newId } from './dom.js';
import { createClient } from '../link/client.js';
import { pushCharacter, readBox, rollbackBox, setParty, setRole } from '../link/flow.js';
import { normalise, keyFor, tagFor, makeCode } from '../core/party.js';
import { sessionLines } from '../model/session.js';
import { playerMessage, Cancelled } from '../link/errors.js';
import { bleSupported, requestBox, createBleTransport } from '../link/ble.js';
import { serialSupported, requestPort, createSerialTransport } from '../link/serial.js';
import { toPack, fromPack, textChanges } from '../model/character.js';
import { fullPlay } from '../core/pack.js';
import { poolRows, reasonWords } from './preview.js';
import { boxPanel } from './box-panel.js';
import { noRadioNote } from '../link/support.js';

const CODE_KEY = 'turnkeep.party';
const GESTURE = 'If the box screen is dim, press one button once to wake it. On the box: hold both buttons until the rest sheet shows. Let go. Hold both again. Then pick the box with the same four digits.';

/**
 * The link choices, progress, questions and errors shared by every journey.
 * @param {any} app @param {(client:any, ui:any)=>Promise<any>} journey @param {(result:any, usedKind:string)=>any} success
 */
function linkRunner(app, journey, success) {
  const status = h('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const question = h('div', { class: 'question' });
  // Outside the live region, so a screen reader is not told every second.
  const seconds = h('p', { class: 'warn' });
  const bar = h('progress', { max: 1, value: 0, hidden: true, 'aria-label': 'Transfer progress' });
  const cancel = button('Cancel', () => stop(), { hidden: true });
  const choices = h('div', { class: 'row' });
  const simSlot = h('div', {});
  let running = null;
  let countdown = 0;

  const line = (title, body, cls = '') => replace(status, h('p', { class: cls }, h('strong', {}, title)), body ? h('p', {}, body) : null);

  function stop() {
    if (!running) return;
    running.signal.aborted = true;
    running.answer?.(false);
    running.client?.cancel('discard');
  }

  function onEvent(e) {
    clearInterval(countdown);
    seconds.textContent = '';
    if (e.type === 'opening') line('Connecting', running.kind === 'sim' ? 'Waiting for the window: press "Open window" on the simulated box below.' : GESTURE);
    if (e.type === 'connected') line('Connected', '');
    if (e.type === 'window_closed') line('Waiting for the box', 'Open the link window: hold both buttons, let go, hold both again.');
    if (e.type === 'sending') {
      bar.hidden = false;
      bar.value = e.total ? e.offset / e.total : 0;
      line('Sending', `${e.offset} of ${e.total} bytes`);
    }
    if (e.type === 'prompt') {
      let left = e.seconds;
      const why = reasonWords(e.reasons).join(', ');
      line('Look at the box', `It asks you to accept (${why}). Hold plus (right) to accept, tap minus to decline. You have ${e.seconds} seconds.`, 'warn');
      const show = () => { seconds.textContent = `${left} s left.`; };
      show();
      countdown = setInterval(() => { if (left > 0) { left--; show(); } }, 1000);
    }
    if (e.type === 'portrait') {
      bar.hidden = false;
      bar.value = e.total ? e.offset / e.total : 0;
      line('Sending the portrait', `${e.offset} of ${e.total} bytes`);
    }
    if (e.type === 'reconnecting') line('Lost the link, trying again', `Attempt ${e.attempt} of 3.`);
    if (e.type === 'reading') line('Reading from the box', '');
    if (e.type === 'checking') line('No reply, checking the box', '');
  }

  const confirm = (q) => new Promise((resolve) => {
    const text = {
      other_character: `The box holds a different character (revision ${q.boxRev}). Sending replaces it; the box keeps it for "bring back".`,
      unseen_sheet: `The box already holds this character at revision ${q.boxRev}, which this browser has not seen there. Replace its sheet?`,
      newer_sheet: `The box has revision ${q.boxRev}, which is newer than the sheet here (revision ${q.lastSeen || 'none'}). Sending replaces the newer sheet.`,
      rev_moved: `The box has revision ${q.boxRev}; this browser last saw ${q.lastSeen ?? 'an older one'}. Replace it?`,
    }[q.kind];
    running.answer = (yes) => {
      running.answer = null;
      replace(question);
      resolve(yes);
    };
    replace(question, h('p', {}, text), h('div', { class: 'row' },
      button('Yes, send', () => running.answer(true), { class: 'primary' }),
      button('No', () => running.answer(false))));
  });

  async function start(kind) {
    if (running) return;
    // One journey at a time: two clients on one link would steal each other's replies.
    if (app.busy) { line('Another transfer is running', 'Wait for it to finish or cancel it.', 'warn'); return; }
    // Claimed before the chooser opens, so a second tap cannot start another journey behind it.
    const job = { kind, client: null, signal: { aborted: false }, answer: null };
    running = job;
    app.busy = stop;
    for (const b of choices.children) b.disabled = true;
    try {
      // The chooser must be asked for straight from the tap.
      let picked = null;
      if (kind === 'ble') picked = requestBox();
      if (kind === 'usb') picked = requestPort();
      if (picked) line('Choose your box', GESTURE);
      if (kind === 'sim') replace(simSlot, boxPanel(app.sim));
      let transport;
      try {
        if (kind === 'ble') transport = createBleTransport(await picked);
        else if (kind === 'usb') transport = createSerialTransport(await picked);
        else transport = app.sim.transport;
      } catch (e) {
        line('No box chosen', e.name === 'NotFoundError' ? GESTURE : e.message, 'error');
        return;
      }
      if (job.signal.aborted) return;
      job.client = createClient(transport);
      cancel.hidden = false;
      const result = await journey(job.client, { onEvent, confirm, signal: job.signal });
      await success(result, kind);
      line('Done', result.message, 'ok');
      for (const note of result.notes || []) status.append(h('p', { class: 'warn' }, note));
      if (result.session) status.append(h('p', {}, h('strong', {}, `Last session: ${result.sessionName}`)), ...sessionLines(result.session).map((t) => h('p', {}, t)));
    } catch (e) {
      // After Cancel, a plain link error is just the cancel. An unknown outcome or a box error is kept.
      const byCancel = job.signal.aborted && !e.outcomeUnknown && !e.commitSent && (e.name === 'LinkLost' || e.name === 'ReplyTimeout');
      const m = playerMessage(byCancel ? new Cancelled() : e);
      line(m.title, m.body, 'error');
      if (m.retry) status.append(button('Try again', () => start(kind), { class: 'primary' }));
    } finally {
      clearInterval(countdown);
      seconds.textContent = '';
      replace(question);
      bar.hidden = true;
      cancel.hidden = true;
      for (const b of choices.children) b.disabled = false;
      running = null;
      app.busy = null;
    }
  }

  replace(choices,
    bleSupported() ? button('Bluetooth', () => start('ble'), { class: 'primary' }) : null,
    serialSupported() ? button('USB cable', () => start('usb')) : null,
    app.dev ? button('Simulated box', () => start('sim')) : null);

  const radio = noRadioNote(navigator, bleSupported(), serialSupported());
  const node = h('div', {},
    choices,
    radio ? h('p', { class: 'note' }, radio) : null,
    status, seconds, question, bar, cancel, simSlot);
  return { node };
}

export async function sendView(app, root, id) {
  const { store } = app;
  let character = await store.characters.get(id);
  if (!character) return replace(root, h('h1', {}, 'Not found'), h('a', { class: 'back', href: '#/' }, 'Back to characters'));
  const { issues, pack } = toPack(character, character.published?.rev || 1);
  if (issues.length) {
    return replace(root, h('h1', {}, 'Not ready to send'), h('ul', {}, issues.map((i) => h('li', {}, i.message))),
      h('a', { class: 'button primary', href: `#/edit/${id}` }, 'Fix in the editor'));
  }
  const fresh = h('input', { type: 'checkbox' });
  const runner = linkRunner(app, async (client, ui) => {
    character = await store.characters.get(id);
    const done = await pushCharacter({
      client, character, boxes: store.boxes, reset: fresh.checked,
      getCharacter: (cid) => store.characters.get(cid),
      saveCharacter: (c) => store.characters.put(c), ...ui,
    });
    const hp = done.play ? `HP ${done.play.hp} of ${pack.core.hp_max}, ` : `max HP ${pack.core.hp_max}, `;
    return {
      ...done,
      message: `${done.unchanged ? 'The box already had this sheet. ' : ''}The box should read: ${pack.ident.name}, ${hp}AC ${pack.core.ac ?? '--'}, revision ${done.rev}.`,
    };
  }, () => { fresh.checked = false; });

  const changes = textChanges(character.draft);
  replace(root,
    h('p', {}, h('a', { class: 'back', href: `#/edit/${id}` }, 'Back to the editor')),
    h('h1', {}, `Send ${pack.ident.name}`),
    h('p', {}, 'Damage taken and uses spent are kept when you send the same character again.'),
    changes.length ? h('p', { class: 'note' }, `The box has a small font: ${changes.join('; ')}.`) : null,
    h('label', { class: 'check' }, fresh, 'Start fresh (full HP, nothing spent)'),
    runner.node);
}

export async function boxView(app, root) {
  const { store } = app;
  const review = h('div', {});

  const findMine = (cid) => store.characters.get(cid);
  const local = { getCharacter: findMine, saveCharacter: (c) => store.characters.put(c) };

  async function showRead(got) {
    const { pack, play, packBytes, epoch } = got;
    const mine = await findMine(pack.cid);
    const before = mine?.lastPlay?.play;
    const max = pack.core.hp_max;
    const nowF = fullPlay(play);
    const oldF = fullPlay(before || { cid: pack.cid, hp: max });
    const oldRows = poolRows(pack, oldF);
    const table = [['HP', before ? oldF.hp : max, nowF.hp], ['Temp HP', oldF.temp, nowF.temp],
      ...poolRows(pack, nowF).map((r, i) => [r.label, oldRows[i].left, r.left]),
      ['Concentrating', oldF.conc ? 'yes' : 'no', nowF.conc ? 'yes' : 'no'],
      ['Initiative', oldF.ini ?? '--', nowF.ini ?? '--']];
    const save = async () => {
      // Read again: the log summary may have been saved since.
      let c = await findMine(pack.cid);
      if (!c) c = fromPack(pack, packBytes, Date.now());
      c.lastPlay = { play, epoch, readAt: Date.now() };
      await store.characters.put(c);
      // A character added from the box is, by construction, the sheet the box holds.
      if (!mine) await store.boxes.put({ epoch, cid: pack.cid, rev: pack.rev, seq: play.seq });
      replace(review, h('p', { class: 'ok' }, `Saved for ${pack.ident.name}.`));
    };
    replace(review,
      h('h2', {}, `${pack.ident.name}, revision ${pack.rev}`),
      mine ? null : h('p', { class: 'note' }, 'This box holds a character this browser does not have.'),
      mine && pack.rev > (mine.published?.rev || 0)
        ? h('p', { class: 'note' }, `The sheet on the box (revision ${pack.rev}) is newer than the sheet here (revision ${mine.published?.rev || 'none'}). Saving keeps the play state only; sending from here would replace the newer sheet.`)
        : null,
      h('table', {},
        h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, before ? 'Saved' : 'Full'), h('th', {}, 'On the box'))),
        h('tbody', {}, table.map(([label, a, b]) => h('tr', { class: a === b ? '' : 'changed' }, h('th', {}, label), h('td', {}, a), h('td', {}, b))))),
      h('div', { class: 'row' }, button(mine ? 'Save this play state here' : 'Add this character', save, { class: 'primary' }),
        button('Discard', () => replace(review))),
      h('p', { class: 'muted' }, 'Reading changes nothing on the box.'));
  }

  const reader = linkRunner(app, async (client, ui) => ({ ...(await readBox({ client, boxes: store.boxes, ...local, ...ui })), message: 'Read the box.' }), showRead);
  const roller = linkRunner(app, async (client, ui) => {
    const back = await rollbackBox({ client, boxes: store.boxes, ...local, ...ui });
    return { ...back, message: back.pack ? `The box now shows ${back.pack.ident.name}, HP ${back.play?.hp ?? '--'}, revision ${back.rev}.` : `The previous character is back, revision ${back.rev}.` };
  }, () => {});

  const storedCode = () => { try { return localStorage.getItem(CODE_KEY) || ''; } catch { return ''; } };
  const tag = h('p', { class: 'muted', role: 'status' });
  let asked = 0;
  const showTag = async () => {
    const mine = ++asked;
    const text = normalise(codeInput.value);
    const words = !codeInput.value ? '' : !text ? 'A code is 6 to 12 letters or digits.' : `Tag ${tagFor(await keyFor(text))}. The box shows the same four.`;
    if (mine === asked) tag.textContent = words;
  };
  const codeInput = h('input', {
    type: 'text', id: 'party-code', autocomplete: 'off', autocapitalize: 'characters', maxlength: 24, value: storedCode(), oninput: () => { showTag(); },
  });
  const joiner = linkRunner(app, async (client, ui) => {
    const code = codeInput.value;
    const got = await setParty({ client, code, ...ui });
    try { localStorage.setItem(CODE_KEY, normalise(code)); } catch { /* typed again next time */ }
    return { message: `The box has the party code, tag ${got.tag}.` };
  }, () => {});
  const leaver = linkRunner(app, async (client, ui) => {
    await setParty({ client, code: null, ...ui });
    return { message: 'The box has left the party.' };
  }, () => {});

  const roleSelect = h('select', { id: 'box-role' }, h('option', { value: 0 }, 'a player'), h('option', { value: 1 }, 'the DM'));
  const roler = linkRunner(app, async (client, ui) => {
    const got = await setRole({ client, role: Number(roleSelect.value), ...ui });
    return { message: got.role === 1 ? 'The box is now a DM box. It needs a party code.' : 'The box is now a player box.' };
  }, () => {});

  replace(root,
    h('h1', {}, 'Box'),
    h('h2', {}, 'Read play state'),
    h('p', {}, 'Open the link window on the box, then choose how to connect.'),
    reader.node,
    review,
    h('h2', {}, 'Bring back the previous character'),
    h('p', {}, 'The box keeps one earlier sheet with its play state. It asks you to confirm on the box.'),
    roller.node,
    h('h2', {}, 'Party'),
    h('p', {}, 'Boxes with the same code show each other. Open the link window on the box first.'),
    h('div', { class: 'field' }, h('label', { for: 'party-code' }, 'Party code'), codeInput),
    h('div', { class: 'row' }, button('Make a code', () => { codeInput.value = makeCode(); showTag(); })),
    tag,
    h('h3', {}, 'Set on the box'),
    joiner.node,
    h('h3', {}, 'Leave the party'),
    leaver.node,
    h('h2', {}, 'This box is for'),
    h('div', { class: 'field' }, h('label', { for: 'box-role' }, 'Who uses it'), roleSelect),
    h('h3', {}, 'Set on the box'),
    roler.node);
  showTag();
}
