// Canonical JSON fixtures. Every character is synthetic.
export const MARA = {
  v: [2, 0], cid: '4d41524156414c45', rev: 7,
  ident: { name: 'Mara Vale', ancestry: 'Elf', cls: 'Eldritch Knight', level: 4 },
  rules: { set: 2024, flags: 55, lr_hp_pct: 100, lr_hd_pct: 100, lr_hd_min: 1, lr_exh: 1, exh_max: 6 },
  core: { hp_max: 40, ac: 18, speed: 30, init: 2, prof: 2, pp: 13, hd_mod: 3 },
  abil: [18, 14, 16, 16, 12, 8], saves: [6, 2, 5, 3, 1, -1], save_prof: 5,
  cast: { dc: 13, atk: 5, slots: [3] },
  res: [[1, '2nd Wind', 3, 1, 255], [2, 'Surge', 1, 255, 255]],
  hd: [[10, 4]],
  quick: [
    [1, 0, 'Longsword', '+6 · 1d8+4 slash · 5 ft'],
    [2, 0, 'Handaxe', '+6 · 1d6+4 slash · 20/60'],
    [3, 2, 'Second Wind', 'Bonus · heal 1d10+4'],
    [4, 1, 'Shield', 'React · +5 AC to next turn'],
    [5, 1, 'Magic Missile', '120 ft · 3 darts 1d4+1'],
    [6, 1, 'Fire Bolt', '120 ft · +5 · 1d10 fire'],
  ],
};

export const BRAM = {
  v: [2, 0], cid: '4252414d5448524e', rev: 1,
  ident: { name: 'Bram Thorn', ancestry: 'Human', cls: 'Cleric', level: 3 },
  rules: { set: 2024, flags: 55, lr_hp_pct: 100, lr_hd_pct: 100, lr_hd_min: 1, lr_exh: 1, exh_max: 6 },
  core: { hp_max: 24, ac: 18, speed: 30, init: 0, prof: 2, pp: 13, hd_mod: 2 },
  abil: [14, 10, 14, 10, 16, 12], saves: [2, 0, 2, 0, 5, 3], save_prof: 48,
  cast: { dc: 13, atk: 5, slots: [4, 2] },
  res: [[1, 'Channel', 2, 1, 255], [2, 'Flare', 3, 0, 255]],
  hd: [[8, 3]],
  quick: [
    [1, 0, 'Mace', '+4 · 1d6+2 blunt · 5 ft'],
    [2, 1, 'Sacred Flame', '60 ft · DEX DC 13 · 1d8'],
    [3, 1, 'Cure Wounds', 'Touch · heal 1d8+3'],
    [4, 1, 'Bless', '30 ft · 3 allies · +1d4', 1],
  ],
};

export const clone = (o) => JSON.parse(JSON.stringify(o));
export const edit = (base, fn) => { const c = clone(base); fn(c); return c; };
export const MARA_REV8 = edit(MARA, (p) => { p.rev = 8; p.core.hp_max = 48; });

const nine = (x) => Array.from({ length: 9 }, () => x);
export const WORST = {
  v: [2, 255], cid: MARA.cid, rev: 4294967295,
  ident: { name: 'A'.repeat(20), ancestry: 'A'.repeat(16), cls: 'A'.repeat(24), level: 20 },
  rules: { set: 65535, flags: 255, lr_hp_pct: 100, lr_hd_pct: 100, lr_hd_min: 20, lr_exh: 6, exh_max: 10 },
  core: { hp_max: 999, ac: 99, speed: 995, init: -20, prof: 20, pp: 99, hd_mod: -20 },
  abil: Array(6).fill(30), saves: Array(6).fill(-30), save_prof: 63,
  cast: { dc: 99, atk: 99, slots: nine(99), pact: [9, 99] },
  res: Array.from({ length: 12 }, (_, i) => [250 - i, 'A'.repeat(10), 250, 255, 255]),
  hd: [[12, 40], [10, 40], [8, 40], [6, 40]],
  quick: Array.from({ length: 12 }, (_, i) => [250 - i, 1, 'A'.repeat(16), 'A'.repeat(40), 255]),
};

export const PACKS = { 'mara-vale': MARA, 'bram-thorn': BRAM, 'mara-vale-rev8': MARA_REV8, 'worst-ascii': WORST };

const mid = { temp: 5, slots_spent: [2], res_spent: { 1: 1, 2: 1 }, hd_spent: { 10: 1 }, cond: 512 };
const play = (pack, packRev, seq, hp, extra = {}) => ({ v: [2, 0], cid: pack.cid, pack_rev: packRev, seq, hp, ...extra });
export const PLAYS = {
  'fresh-first': play(MARA, 7, 1, 40),
  mid: play(MARA, 7, 23, 27, mid),
  'mid-ini': play(MARA, 7, 23, 27, { ...mid, conc: 255, ini: 17 }),
  'fresh-after-reset': play(MARA, 7, 24, 40),
  'keep-rev8': play(MARA, 8, 24, 35, mid),
  'after-rollback': play(MARA, 7, 25, 27, mid),
  'short-rest': play(MARA, 7, 24, 27, { temp: 5, slots_spent: [2], hd_spent: { 10: 1 }, cond: 512 }),
  'long-rest': play(MARA, 7, 24, 40, { cond: 512 }),
  'bram-fresh': play(BRAM, 1, 1, 24),
  'bram-switched': play(BRAM, 1, 24, 24),
};
