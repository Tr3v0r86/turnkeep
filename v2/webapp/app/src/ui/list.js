// @ts-check
import { h, button, replace, newId, download, fileName } from './dom.js';
import { newCharacter, duplicateCharacter, replaceCharacter, fromPack, toPack } from '../model/character.js';
import { exportJson, exportTkpack, parseImport, handoffHash, parseHandoff } from '../model/files.js';
import { decodePack, encodePack } from '../core/pack.js';
import { MARA } from '../model/examples.js';

const nameOf = (c) => c.draft.ident.name || 'Unnamed character';

export async function listView(app, root) {
  const { store } = app;
  const chars = (await store.characters.all()).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const note = h('div', { role: 'status', class: 'note', hidden: true });
  const say = (msg) => { note.hidden = false; note.textContent = msg; };
  const redraw = () => listView(app, root);

  /** Save imported characters, asking about any that are already here. */
  async function addAll(characters, notes) {
    let added = 0;
    for (let c of characters) {
      const existing = await store.characters.get(c.id);
      if (existing) {
        const choice = await app.ask(`${nameOf(existing)} is already here.`, ['Replace', 'Keep both', 'Skip']);
        if (choice === 'Skip' || !choice) continue;
        if (choice === 'Keep both') c = duplicateCharacter(c, { id: newId(), now: Date.now() });
        else c = replaceCharacter(existing, c);
      }
      await store.characters.put(c);
      added++;
    }
    await redraw();
    app.notice([`Imported ${added} of ${characters.length}.`, ...notes].join(' '));
  }

  const picker = h('input', {
    type: 'file', accept: '.json,.tkpack,application/json', hidden: true,
    onchange: async () => {
      const file = picker.files[0];
      picker.value = '';
      if (!file) return;
      try {
        const { characters, notes } = parseImport(file.name, new Uint8Array(await file.arrayBuffer()), Date.now());
        await addAll(characters, notes);
      } catch (e) {
        say(`${e.message} Nothing was changed.`);
      }
    },
  });

  const card = (c) => {
    const d = c.draft;
    const issues = toPack(c, 1).issues;
    const sub = [d.ident.cls, d.ident.level && `level ${d.ident.level}`].filter(Boolean).join(', ');
    const onBox = c.lastPlay ? `revision ${c.lastPlay.play.pack_rev} last seen on a box, HP ${c.lastPlay.play.hp}` : 'not seen on a box yet';
    return h('li', { class: 'card' },
      h('h2', {}, nameOf(c)),
      h('p', {}, sub || 'No class or level yet'),
      h('p', { class: 'muted' }, c.published ? `Revision ${c.published.rev} here, ${onBox}` : 'Never sent or exported'),
      issues.length ? h('p', { class: 'error' }, `Not ready to send: ${issues[0].message}${issues.length > 1 ? ` (and ${issues.length - 1} more)` : ''}`) : null,
      h('div', { class: 'row' },
        h('a', { class: 'button primary', href: `#/edit/${c.id}` }, 'Edit'),
        h('a', { class: 'button', href: `#/send/${c.id}` }, 'Send to box'),
      ),
      h('details', {}, h('summary', {}, 'More'),
        h('div', { class: 'row' },
          button('Duplicate', async () => {
            const copy = duplicateCharacter(c, { id: newId(), now: Date.now() });
            copy.draft.ident.name = `${nameOf(c)} copy`.slice(0, 20);
            await store.characters.put(copy);
            await redraw();
          }),
          button('Export backup', () => download(`${fileName(d.ident.name)}.turnkeep.json`, exportJson([c]), 'application/json')),
          button('Export .tkpack', async () => {
            try {
              const { bytes, published } = exportTkpack(c);
              await store.characters.put({ ...c, published });
              download(`${fileName(d.ident.name)}.tkpack`, bytes, 'application/octet-stream');
            } catch (e) { say(e.message); }
          }),
          button('Copy hand-off link', async () => {
            try {
              const { bytes, published } = exportTkpack(c);
              await store.characters.put({ ...c, published });
              const link = location.origin + location.pathname + handoffHash(bytes);
              try {
                await navigator.clipboard.writeText(link);
                say('Link copied. Anyone who opens it can add this character.');
              } catch { say(link); }
            } catch (e) { say(e.message); }
          }),
          button('Delete', async () => {
            if (await app.ask(`Delete ${nameOf(c)} from this browser? This cannot be undone.`, ['Delete', 'Keep']) !== 'Delete') return;
            await store.characters.delete(c.id);
            await redraw();
          }, { class: 'danger' }),
        ),
      ),
    );
  };

  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  replace(root,
    h('h1', {}, 'Characters'),
    ios && !matchMedia('(display-mode: standalone)').matches
      ? h('p', { class: 'note' }, 'On iPhone, add this page to the Home Screen before you type a character: the installed app may keep its own storage. iPhone browsers cannot send to the box.')
      : null,
    h('div', { class: 'row' },
      button('New character', async () => {
        const c = newCharacter({ id: newId(), now: Date.now() });
        await store.characters.put(c);
        location.hash = `#/edit/${c.id}`;
      }, { class: 'primary' }),
      button('Import file', () => picker.click()),
      chars.length ? button('Back up all', () => download('characters.turnkeep.json', exportJson(chars), 'application/json')) : null,
      button('Add example (Mara Vale)', async () => {
        const bytes = encodePack(MARA);
        const c = fromPack(decodePack(bytes), bytes, Date.now());
        await addAll([c], []);
      }),
      picker,
    ),
    note,
    chars.length ? h('ul', { class: 'cards' }, chars.map(card))
      : h('p', {}, 'No characters yet. Make one, import a file, or add the example.'),
  );
  return { addAll };
}

/** A character arriving in the address bar (#pack=...). */
export async function handoffView(app, root) {
  const bytes = parseHandoff(location.hash);
  let character = null;
  let problem = 'That link is damaged.';
  if (bytes) {
    try { character = fromPack(decodePack(bytes), bytes, Date.now()); } catch (e) { problem = `That link does not hold a valid character (${e.message}).`; }
  }
  if (!character) return replace(root, h('h1', {}, 'Shared character'), h('p', { class: 'error' }, problem), h('a', { class: 'button', href: '#/' }, 'Go to characters'));
  replace(root,
    h('h1', {}, 'Shared character'),
    h('p', {}, `${character.draft.ident.name}, ${character.draft.ident.cls || 'no class'}, max HP ${character.draft.core.hp_max}.`),
    h('div', { class: 'row' },
      button('Add to this browser', async () => {
        const existing = await app.store.characters.get(character.id);
        if (existing && await app.ask(`${nameOf(existing)} is already here. Replace it?`, ['Replace', 'Cancel']) !== 'Replace') return;
        await app.store.characters.put(existing ? replaceCharacter(existing, character) : character);
        location.hash = `#/edit/${character.id}`;
      }, { class: 'primary' }),
      h('a', { class: 'button', href: '#/' }, 'Do not add'),
    ),
  );
}
