// @ts-check
// Tiny DOM builder. Text always goes in as text nodes; nothing here parses HTML.

/** @param {string} tag @param {Record<string, any>} [props] @param {...any} children @returns {any} */
export function h(tag, props = {}, ...children) {
  const el = /** @type {any} */ (document.createElement(tag));
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false).map((c) => (typeof c === 'number' ? String(c) : c)));
  return el;
}

export const button = (label, onclick, props = {}) => h('button', { type: 'button', ...props, onclick }, label);

export function replace(el, ...children) {
  el.replaceChildren(...children.flat(Infinity).filter(Boolean));
}

/** 16 hex characters from Web Crypto. */
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

export function download(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const fileName = (s) => (s || 'character').replace(/[^A-Za-z0-9 _-]/g, '').trim().replace(/\s+/g, '-') || 'character';

export const screenCanvas = (label) => h('canvas', { width: 170, height: 320, class: 'screen', role: 'img', 'aria-label': label });
