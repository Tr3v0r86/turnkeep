// @ts-check
// Start-up and hash routes.
import { h, button, replace } from './dom.js';
import { openStore } from '../model/store.js';
import { listView, handoffView } from './list.js';
import { editorView } from './editor.js';
import { sendView, boxView } from './push.js';
import { createSimulator, simView } from './box-panel.js';
import { aboutView } from './about.js';
import { printView } from './print.js';

const root = /** @type {HTMLElement} */ (document.getElementById('view'));
const banner = /** @type {HTMLElement} */ (document.getElementById('banner'));
const notice = /** @type {HTMLElement} */ (document.getElementById('notice'));

const app = {
  /** Developer switch (?dev=1): shows the simulated box. */
  dev: new URLSearchParams(location.search).get('dev') === '1',
  /** @type {any} */ store: null,
  /** @type {any} */ sim: null,
  /** Set while a link journey runs; calling it cancels. @type {null|(()=>void)} */
  busy: null,
  notice(message) {
    replace(notice, h('p', {}, message), button('OK', () => { notice.hidden = true; }, { class: 'small' }));
    notice.hidden = false;
  },
  /** A question with named answers. Resolves null when dismissed. */
  ask(message, answers) {
    return new Promise((resolve) => {
      const dialog = h('dialog', {},
        h('p', {}, message),
        h('div', { class: 'row' }, answers.map((a) => button(a, () => dialog.close(a)))));
      dialog.addEventListener('close', () => { dialog.remove(); resolve(dialog.returnValue || null); });
      document.body.append(dialog);
      dialog.showModal();
    });
  },
};

let current = null;
let turn = Promise.resolve();

async function route() {
  app.busy?.();
  await current?.leave?.();
  current = null;
  notice.hidden = true;
  const hash = location.hash || '#/';
  const [, page, id] = hash.split('/');
  root.replaceChildren();
  if (hash.startsWith('#pack=')) current = await handoffView(app, root);
  else if (page === 'edit') current = await editorView(app, root, id);
  else if (page === 'send') current = await sendView(app, root, id);
  else if (page === 'box') current = await boxView(app, root);
  else if (page === 'sim' && app.dev) current = simView(app, root);
  else if (page === 'print') await printView(app, root, id);
  else if (page === 'about') current = aboutView(app, root);
  else await listView(app, root);
  for (const a of document.querySelectorAll('nav a')) {
    const here = a.getAttribute('href') === (page && ['box', 'sim', 'about'].includes(page) ? `#/${page}` : '#/');
    if (here) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
}

const go = () => {
  turn = turn.then(route).catch((e) => {
    console.error(e);
    replace(root, h('h1', {}, 'Something went wrong'), h('p', {}, String(e?.message || e)), h('a', { href: '#/' }, 'Back to characters'));
  });
};

async function start() {
  app.store = await openStore();
  if (app.dev) {
    app.sim = createSimulator();
    document.querySelector('nav a[href="#/sim"]').removeAttribute('hidden');
  }
  if (!app.store.persistent) {
    banner.textContent = 'Storage is not available, so characters are lost when this page closes. Export a backup.';
    banner.hidden = false;
  }
  addEventListener('hashchange', go);
  go();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}

start();
