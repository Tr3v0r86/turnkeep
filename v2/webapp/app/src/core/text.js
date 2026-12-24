// @ts-check
// Text normalisation (pack document 1.4). Allowed: U+0020 to U+007E and U+00B7. Never truncates.

const QUOTE1 = /[\u2018\u2019\u201a\u201b\u2032\u2035\u00b4\u02bc\u02bb]/g;
const QUOTE2 = /[\u201c\u201d\u201e\u201f\u2033\u00ab\u00bb]/g;
const DASH = /[\p{Pd}\u2212]/gu;
const BULLET = /[\u2022\u2023\u2043\u2219\u22c5\u25cf\u25e6\u30fb]/g;
/** Latin letters that do not decompose. */
const EXTRA = { '\u00f8': 'o', '\u00d8': 'O', '\u0142': 'l', '\u0141': 'L', '\u0111': 'd', '\u0110': 'D', '\u0131': 'i' };

const allowed = (/** @type {string} */ c) => (c >= ' ' && c <= '~') || c === '\u00b7';

/** @param {string|null|undefined} s @returns {string} */
export function normaliseText(s) {
  const t = String(s ?? '')
    .normalize('NFC')
    .replace(/\s/g, ' ')
    .replace(QUOTE1, "'")
    .replace(QUOTE2, '"')
    .replace(DASH, '-')
    .replace(BULLET, '\u00b7');
  let out = '';
  for (const c of t) {
    if (allowed(c)) { out += c; continue; }
    if (EXTRA[c]) { out += EXTRA[c]; continue; }
    const base = c.normalize('NFD').replace(/\p{M}/gu, '');
    out += [...base].every(allowed) ? base : '?';
  }
  return out.trim();
}

/** Length in code points. @param {string} s */
export const charCount = (s) => [...s].length;
