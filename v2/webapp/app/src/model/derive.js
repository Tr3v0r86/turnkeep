// @ts-check
// Values the app works out from typed ones (SRD 5.1 arithmetic). A missing input gives null, never 0.

export const ABILITIES = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];
export const modifier = (/** @type {any} */ score) => (Number.isInteger(score) ? Math.floor((score - 10) / 2) : null);
export const profBonus = (/** @type {any} */ level) => (Number.isInteger(level) && level >= 1 ? 2 + Math.floor((level - 1) / 4) : null);

const add = (/** @type {(number|null)[]} */ ...n) => (n.some((x) => x === null || x === undefined) ? null
  : n.reduce((a, b) => /** @type {number} */ (a) + /** @type {number} */ (b), 0));

/** Every derived value for a draft, using the draft's own prof where it is overridden. */
export function derivedValues(/** @type {any} */ draft, /** @type {any} */ app) {
  const prof = app.auto.prof ? profBonus(draft.ident.level) : draft.core.prof;
  const mods = draft.abil.map(modifier);
  const cast = app.castAbility === null || app.castAbility === undefined ? null : mods[app.castAbility];
  return {
    prof: profBonus(draft.ident.level),
    init: mods[1],
    pp: add(10, mods[4]),
    hd_mod: mods[2],
    dc: add(8, prof, cast),
    atk: add(prof, cast),
    saves: mods.map((m, i) => (((draft.save_prof || 0) >> i) & 1 ? add(m, prof) : m)),
  };
}

/** The draft with every field still on "auto" filled in. Does not change its argument. */
export function derive(/** @type {any} */ draft, /** @type {any} */ app) {
  const d = derivedValues(draft, app);
  const core = { ...draft.core };
  for (const key of /** @type {const} */ (['prof', 'init', 'pp', 'hd_mod'])) if (app.auto[key]) core[key] = d[key];
  const cast = { ...draft.cast };
  for (const key of /** @type {const} */ (['dc', 'atk'])) if (app.auto[key]) cast[key] = d[key];
  const saves = draft.saves.map((v, i) => (app.auto.saves[i] ? d.saves[i] : v));
  return { ...draft, core, cast, saves };
}
