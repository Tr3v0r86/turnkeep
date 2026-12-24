// @ts-check
// The synthetic example character of the pack document, section 6.
export const MARA = Object.freeze({
  v: [2, 0],
  cid: '4d41524156414c45',
  rev: 7,
  ident: { name: 'Mara Vale', ancestry: 'Elf', cls: 'Eldritch Knight', level: 4 },
  rules: { set: 2024, flags: 55, lr_hp_pct: 100, lr_hd_pct: 100, lr_hd_min: 1, lr_exh: 1, exh_max: 6 },
  core: { hp_max: 40, ac: 18, speed: 30, init: 2, prof: 2, pp: 13, hd_mod: 3 },
  abil: [18, 14, 16, 16, 12, 8],
  saves: [6, 2, 5, 3, 1, -1],
  save_prof: 5,
  cast: { dc: 13, atk: 5, slots: [3] },
  res: [[1, '2nd Wind', 3, 1, 255], [2, 'Surge', 1, 255, 255]],
  hd: [[10, 4]],
  quick: [
    [1, 0, 'Longsword', '+6 \u00b7 1d8+4 slash \u00b7 5 ft'],
    [2, 0, 'Handaxe', '+6 \u00b7 1d6+4 slash \u00b7 20/60'],
    [3, 2, 'Second Wind', 'Bonus \u00b7 heal 1d10+4'],
    [4, 1, 'Shield', 'React \u00b7 +5 AC to next turn'],
    [5, 1, 'Magic Missile', '120 ft \u00b7 3 darts 1d4+1'],
    [6, 1, 'Fire Bolt', '120 ft \u00b7 +5 \u00b7 1d10 fire'],
  ],
});

/** Mara mid-session: 27 of 40, for the simulated box. */
export const MARA_MID = Object.freeze({
  v: [2, 0], cid: MARA.cid, pack_rev: 7, seq: 23, hp: 27, temp: 5, slots_spent: [2],
  res_spent: { 1: 1, 2: 1 }, hd_spent: { 10: 1 }, cond: 512,
});
