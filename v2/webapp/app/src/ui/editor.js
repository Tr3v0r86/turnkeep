// @ts-check
// One form holding exactly the CharacterPack v2 fields and the inputs their derivations need.
import { h, button, replace, screenCanvas } from './dom.js';
import { toPack, addResource, addQuick, textChanges } from '../model/character.js';
import { derive, ABILITIES, modifier } from '../model/derive.js';
import { encodePack } from '../core/pack.js';
import { RULES_2014, RULES_2024 } from '../core/rules.js';
import { drawMain, drawPools, drawRest, drawFace, portraitCanvas, fontsReady } from './preview.js';
import { portraitPixels } from '../core/portrait.js';
import { planLevelUp, applyLevelUp, canLevelUp, CASTERS } from '../model/levelup.js';
import { sessionLines } from '../model/session.js';
import { cropper } from './crop.js';

const num = (v) => (v === '' ? null : Number(v));
// "1e" or "--" reads as an empty value: keep it as NaN so it is reported, not taken for blank.
const typed = (input) => (input.validity.badInput ? NaN : num(input.value));
const shownValue = (v) => (Number.isNaN(v) ? '' : v ?? '');

export async function editorView(app, root, id) {
  const c = await app.store.characters.get(id);
  if (!c) return replace(root, h('h1', {}, 'Not found'), h('a', { class: 'back', href: '#/' }, 'Back to characters'));
  const d = c.draft;

  /** @type {Map<string, {input:any, error:any}>} */
  let fields = new Map();
  /** path -> function returning the value an "auto" field should show */
  let shown = [];
  let timer = 0;
  let dirty = false;
  let tab = 'Main';

  const saveNow = async () => {
    clearTimeout(timer);
    if (!dirty) return;
    dirty = false;
    c.updatedAt = Date.now();
    try {
      await app.store.characters.put(c);
      status.textContent = 'Saved';
    } catch {
      dirty = true;
      status.textContent = 'Could not save. Export a backup.';
    }
  };
  const changed = () => {
    dirty = true;
    status.textContent = 'Saving';
    clearTimeout(timer);
    timer = setTimeout(saveNow, 400);
    refresh();
  };

  function field(path, label, input, extra) {
    const eid = `f-${path.replace(/\./g, '-')}`;
    input.id = eid;
    input.setAttribute('aria-describedby', `${eid}-err`);
    const error = h('span', { class: 'error', id: `${eid}-err` });
    fields.set(path, { input, error });
    return h('div', { class: 'field' }, h('label', { for: eid }, label), h('div', { class: 'control' }, input, extra), error);
  }
  const text = (path, label, obj, key, max) => field(path, label, h('input', {
    type: 'text', value: obj[key] ?? '', autocomplete: 'off', maxlength: max * 3,
    oninput: (e) => { obj[key] = e.target.value === '' ? null : e.target.value; changed(); },
  }));
  const number = (path, label, obj, key, after) => field(path, label, h('input', {
    type: 'number', step: 1, value: shownValue(obj[key]),
    oninput: (e) => { obj[key] = typed(e.target); after?.(); changed(); },
  }));

  /** A derived field: shows the computed value until the player types over it. */
  function auto(path, label, obj, key, isAuto, setAuto) {
    const restore = button('Auto', () => { setAuto(true); changed(); }, { class: 'small', 'aria-label': `Work out ${label} automatically` });
    const input = h('input', {
      type: 'number', step: 1,
      oninput: (e) => { setAuto(false); obj[key] = typed(e.target); changed(); },
    });
    const node = field(path, label, input, restore);
    shown.push((derived) => {
      restore.hidden = isAuto();
      input.classList.toggle('auto', isAuto());
      if (document.activeElement === input) return;
      const value = isAuto() ? derived(path) : obj[key];
      input.value = shownValue(value);
    });
    return node;
  }
  const autoKey = (path, label, group, key) => auto(path, label, d[group], key, () => c.app.auto[key], (v) => { c.app.auto[key] = v; });

  const section = (title, ...body) => h('fieldset', {}, h('legend', {}, title), body);
  const form = h('form', { novalidate: true, onsubmit: (e) => e.preventDefault() });

  function rows(title, list, path, addLabel, add, render, limitNote) {
    return [
      list.map((row, i) => h('div', { class: 'entry' }, render(row, i),
        button('Remove', () => { list.splice(i, 1); build(); changed(); }, { class: 'small', 'aria-label': `Remove ${title} ${i + 1}` }))),
      button(addLabel, () => {
        if (add() === null) { app.notice(limitNote); return; }
        build();
        changed();
      }),
      h('span', { class: 'error', id: `f-${path}-err` }),
    ];
  }

  function resetControl(row, col, path, label) {
    const value = row[col];
    const mode = value === 0 ? 'none' : value === 255 ? 'all' : 'some';
    const amount = h('input', {
      type: 'number', min: 1, max: 254, value: mode === 'some' ? shownValue(value) : '', 'aria-label': `${label}: how many`, hidden: mode !== 'some',
      oninput: (e) => { row[col] = typed(e.target); changed(); },
    });
    const select = h('select', {
      onchange: () => {
        row[col] = select.value === 'none' ? 0 : select.value === 'all' ? 255 : 1;
        amount.hidden = select.value !== 'some';
        amount.value = select.value === 'some' ? '1' : '';
        changed();
      },
    }, [['none', 'Nothing back'], ['all', 'All back'], ['some', 'A number back']].map(([v, t]) => h('option', { value: v, selected: v === mode }, t)));
    return field(path, label, select, amount);
  }

  function spellSection() {
    const castSelect = h('select', {
      onchange: () => { c.app.castAbility = castSelect.value === '' ? null : Number(castSelect.value); changed(); },
    }, h('option', { value: '' }, 'None'), ABILITIES.map((a, i) => h('option', { value: i, selected: c.app.castAbility === i }, a)));
    const pact = h('div', { class: 'grid' });
    const drawPact = () => replace(pact, d.cast.pact ? [
      number('cast.pact.level', 'Pact slot level', d.cast.pact, 'level'),
      number('cast.pact.max', 'Pact slots', d.cast.pact, 'max'),
    ] : []);
    drawPact();
    const box = h('input', {
      type: 'checkbox', checked: !!d.cast.pact,
      onchange: () => { d.cast.pact = box.checked ? { level: null, max: null } : null; fields.delete('cast.pact.level'); fields.delete('cast.pact.max'); drawPact(); changed(); },
    });
    return section('Spellcasting',
      h('div', { class: 'grid' },
        field('castAbility', 'Spellcasting ability', castSelect),
        auto('cast.dc', 'Spell save DC', d.cast, 'dc', () => c.app.auto.dc, (v) => { c.app.auto.dc = v; }),
        auto('cast.atk', 'Spell attack bonus', d.cast, 'atk', () => c.app.auto.atk, (v) => { c.app.auto.atk = v; })),
      h('p', {}, 'Spell slots by level'),
      h('div', { class: 'grid tight' }, d.cast.slots.map((_, i) => number(`cast.slots.${i}`, `Level ${i + 1}`, d.cast.slots, i))),
      h('label', { class: 'check' }, box, 'Has pact slots'),
      pact);
  }

  function rulesSection() {
    const r = d.rules;
    const which = r.set === 2014 || r.set === 2024 ? String(r.set) : 'custom';
    const select = h('select', {
      onchange: () => {
        Object.assign(r, select.value === '2014' ? RULES_2014 : select.value === '2024' ? RULES_2024 : { set: 0 });
        build();
        changed();
      },
    }, [['2014', '2014 rules'], ['2024', '2024 rules (check with your table)'], ['custom', 'Custom']].map(([v, t]) => h('option', { value: v, selected: v === which }, t)));
    const flags = [[1, 'Long rest restores spell slots'], [2, 'Long rest restores pact slots'], [4, 'Short rest restores pact slots'],
      [8, 'Short rest restores spell slots'], [16, 'Long rest clears temporary HP'], [32, 'Hit dice can be spent on a short rest']];
    return section('Rest rules', field('rules.set', 'Preset', select),
      h('details', { open: which === 'custom' }, h('summary', {}, 'Numbers'),
        flags.map(([bit, label]) => {
          const box = h('input', {
            type: 'checkbox', checked: (r.flags & Number(bit)) !== 0,
            onchange: () => { r.flags = box.checked ? r.flags | Number(bit) : r.flags & ~Number(bit); changed(); },
          });
          return h('label', { class: 'check' }, box, label);
        }),
        h('div', { class: 'grid' },
          number('rules.lr_hp_pct', 'Long rest HP, percent', r, 'lr_hp_pct'),
          number('rules.lr_hd_pct', 'Hit dice back, percent', r, 'lr_hd_pct'),
          number('rules.lr_hd_min', 'Minimum dice back', r, 'lr_hd_min'),
          number('rules.lr_exh', 'Exhaustion removed', r, 'lr_exh'),
          number('rules.exh_max', 'Exhaustion maximum', r, 'exh_max'))));
  }

  function portraitSection() {
    const body = h('div', {});
    const picker = h('input', {
      type: 'file', accept: 'image/*', hidden: true,
      onchange: async () => {
        const file = picker.files[0];
        picker.value = '';
        if (!file) return;
        try {
          replace(body, await cropper(file, (pixels) => {
            if (pixels) {
              c.portrait = pixels;
              delete c.portraitRemoved;
              changed();
            }
            draw();
          }));
        } catch (e) {
          app.notice(e?.name === 'PictureError' ? e.message : 'That picture could not be read.');
        }
      },
    });
    function draw() {
      const pixels = portraitPixels(c.portrait);
      replace(body,
        pixels ? portraitCanvas(pixels) : h('p', { class: 'muted' }, c.portraitRemoved ? 'Removed. The next send takes it off the box too.' : 'No portrait.'),
        h('div', { class: 'row' },
          button(pixels ? 'Choose another picture' : 'Choose a picture', () => picker.click()),
          pixels ? button('Remove portrait', () => {
            delete c.portrait;
            c.portraitRemoved = true;
            changed();
            draw();
          }) : null));
    }
    draw();
    return section('Portrait', picker, body, h('p', { class: 'muted' }, 'It goes to the box with the next send, and into backup files.'));
  }

  function levelSection() {
    const panel = h('div', {});
    const start = button('Level up', () => open({}));
    shown.push(() => { start.hidden = !canLevelUp(c); });
    function open(choice) {
      if (!canLevelUp(c)) return replace(panel);
      const plan = planLevelUp(c, choice);
      const ticks = plan.rows.map((r) => h('input', { type: 'checkbox', checked: r.tick }));
      const caster = h('select', { onchange: () => open({ ...choice, caster: caster.value || null }) },
        h('option', { value: '', selected: !plan.caster }, 'Pick one'),
        CASTERS.map((t) => h('option', { value: t, selected: plan.caster === t }, t)));
      const die = h('select', { onchange: () => open({ ...choice, die: Number(die.value) }) },
        plan.dice.map((d6) => h('option', { value: d6, selected: plan.die === d6 }, `d${d6}`)));
      replace(panel,
        h('div', { class: 'grid' },
          h('label', {}, 'Spellcaster type', caster),
          plan.dice.length > 1 ? h('label', {}, 'Hit die gained', die) : null),
        plan.rows.map((r, i) => h('label', { class: 'check' }, ticks[i], `${r.label}: ${r.from} to ${r.to}`)),
        plan.caster === 'half' && d.rules.set === 2024
          ? h('p', { class: 'note' }, 'Under the 2024 rules a half caster has slots at level 1: check with your table.') : null,
        h('p', { class: 'muted' }, 'Check class features and resource uses by hand.'),
        h('div', { class: 'row' },
          button('Apply', () => {
            applyLevelUp(c, plan, new Set(plan.rows.filter((r, i) => ticks[i].checked).map((r) => r.id)));
            build();
            changed();
          }, { class: 'primary' }),
          button('Cancel', () => replace(panel))));
    }
    return h('div', {}, start, panel);
  }

  function sessionSection() {
    const last = c.sessions?.at(-1);
    if (!last) return null;
    return section('Last session',
      h('p', { class: 'muted' }, `Read ${new Date(last.at).toLocaleString()}.`),
      sessionLines(last).map((t) => h('p', {}, t)));
  }

  function build() {
    fields = new Map();
    shown = [];
    replace(form,
      sessionSection(),
      section('Identity', h('div', { class: 'grid' },
        text('ident.name', 'Name (20)', d.ident, 'name', 20),
        text('ident.ancestry', 'Ancestry (16)', d.ident, 'ancestry', 16),
        text('ident.cls', 'Class as shown (24)', d.ident, 'cls', 24),
        number('ident.level', 'Total level', d.ident, 'level')), levelSection()),
      portraitSection(),
      section('Abilities and saves', ABILITIES.map((name, i) => {
        const prof = h('input', {
          type: 'checkbox', checked: (((d.save_prof || 0) >> i) & 1) === 1,
          onchange: () => { d.save_prof = prof.checked ? (d.save_prof || 0) | (1 << i) : (d.save_prof || 0) & ~(1 << i); changed(); },
        });
        const mod = h('span', { class: 'muted' });
        shown.push(() => { const m = modifier(d.abil[i]); mod.textContent = m === null ? '--' : (m < 0 ? String(m) : `+${m}`); });
        return h('div', { class: 'ability' },
          number(`abil.${i}`, `${name} score`, d.abil, i), mod,
          h('label', { class: 'check' }, prof, 'Proficient'),
          auto(`saves.${i}`, `${name} save`, d.saves, i, () => c.app.auto.saves[i], (v) => { c.app.auto.saves[i] = v; }));
      })),
      section('Combat', h('div', { class: 'grid' },
        number('core.hp_max', 'Max HP', d.core, 'hp_max'),
        number('core.ac', 'AC', d.core, 'ac'),
        number('core.speed', 'Speed, feet', d.core, 'speed'),
        autoKey('core.prof', 'Proficiency bonus', 'core', 'prof'),
        autoKey('core.init', 'Initiative', 'core', 'init'),
        autoKey('core.pp', 'Passive perception', 'core', 'pp'),
        autoKey('core.hd_mod', 'Bonus per hit die', 'core', 'hd_mod'))),
      spellSection(),
      section('Class resources', h('p', { class: 'muted' }, 'Label up to 10 characters, for example Surge.'),
        rows('resource', d.res, 'res', 'Add resource', () => addResource(c), (row, i) => h('div', { class: 'grid' },
          text(`res.${i}.label`, 'Label (10)', row, 1, 10),
          number(`res.${i}.max`, 'Uses', row, 2),
          resetControl(row, 3, `res.${i}.sr`, 'On a short rest'),
          resetControl(row, 4, `res.${i}.lr`, 'On a long rest')), 'The box holds at most 12 resources.')),
      section('Hit dice', rows('hit die', d.hd, 'hd', 'Add hit die',
        () => (d.hd.length >= 4 ? null : d.hd.push([[10, 8, 12, 6].find((x) => !d.hd.some((e) => e[0] === x)), null])),
        (row, i) => {
          const select = h('select', { onchange: () => { row[0] = Number(select.value); changed(); } },
            [6, 8, 10, 12].map((die) => h('option', { value: die, selected: row[0] === die }, `d${die}`)));
          return h('div', { class: 'grid' }, field(`hd.${i}.die`, 'Die', select), number(`hd.${i}.max`, 'How many', row, 1));
        }, 'The box holds at most 4 hit die sizes.')),
      section('Quick reference lines', h('p', { class: 'muted' }, 'Stored on the box. The first Ledger screens do not draw them yet.'),
        rows('line', d.quick, 'quick', 'Add line', () => addQuick(c), (row, i) => {
          const kind = h('select', { onchange: () => { row[1] = Number(kind.value); changed(); } },
            ['Attack', 'Spell', 'Feature', 'Note'].map((t, k) => h('option', { value: k, selected: row[1] === k }, t)));
          const conc = h('input', { type: 'checkbox', checked: (row[4] & 1) === 1, onchange: () => { row[4] = conc.checked ? row[4] | 1 : row[4] & ~1; changed(); } });
          return h('div', { class: 'grid' }, field(`quick.${i}.kind`, 'Kind', kind),
            text(`quick.${i}.label`, 'Name (16)', row, 2, 16),
            text(`quick.${i}.detail`, 'Detail (40)', row, 3, 40),
            h('label', { class: 'check' }, conc, 'Concentration'));
        }, 'The box holds at most 12 quick lines.')),
      rulesSection(),
    );
  }

  const status = h('span', { role: 'status', class: 'muted' });
  const summary = h('div', { class: 'summary' });
  const info = h('div', { class: 'muted' });
  const title = h('h1', {});
  const canvas = screenCanvas('Preview of the box screen');
  const tabs = ['Main', 'Pools', 'Rest', 'Face'].map((t) => button(t, () => { tab = t; refresh(); }, { class: 'small' }));
  const send = h('a', { class: 'button primary', href: `#/send/${c.id}` }, 'Send to box');
  let row = 0;
  const nextRow = () => { row++; refresh(); };
  canvas.addEventListener('click', nextRow);
  // The same for a keyboard or a screen reader.
  const stepper = button('Next row', nextRow, { class: 'small' });

  function refresh() {
    const derivedDraft = derive(d, c.app);
    const lookup = (path) => {
      const [group, key] = path.split('.');
      return group === 'saves' ? derivedDraft.saves[key] : derivedDraft[group][key];
    };
    for (const update of shown) update(lookup);
    title.textContent = d.ident.name || 'New character';

    const { pack, issues } = toPack(c, c.published?.rev || 1);
    for (const { input, error } of fields.values()) {
      error.textContent = '';
      input.removeAttribute('aria-invalid');
    }
    for (const el of form.querySelectorAll('#f-res-err, #f-hd-err, #f-quick-err')) el.textContent = '';
    for (const { path, message } of issues) {
      const f = fields.get(path);
      if (f) {
        f.error.textContent = message;
        f.input.setAttribute('aria-invalid', 'true');
      } else {
        const el = form.querySelector(`#f-${path}-err`);
        if (el) el.textContent = message;
      }
    }
    replace(summary, issues.length ? [
      h('p', { class: 'error' }, `${issues.length} thing${issues.length > 1 ? 's' : ''} to fix before sending:`),
      h('ul', {}, issues.map((i) => h('li', {}, button(i.message, () => fields.get(i.path)?.input.focus(), { class: 'link' })))),
    ] : h('p', { class: 'ok' }, 'Ready to send.'));
    send.classList.toggle('disabled', issues.length > 0);

    const cleaned = textChanges(d);
    let size = null;
    try { size = encodePack(pack).length; } catch { /* a value that cannot be encoded is already an issue */ }
    replace(info,
      size === null ? null : h('p', {}, `Size on the box: ${size} of 4096 bytes.`),
      cleaned.length ? h('p', {}, `The box has a small font: ${cleaned.join('; ')}.`) : null);

    for (const t of tabs) t.setAttribute('aria-pressed', String(t.textContent === tab));
    stepper.hidden = tab !== 'Pools';
    // Preview only needs a max HP and a name; blanks show as unknown.
    const previewPack = { ...pack, ident: { ...pack.ident, name: pack.ident.name || 'Name' }, core: { ...pack.core, hp_max: pack.core.hp_max > 0 ? pack.core.hp_max : 1 } };
    const rowsForPool = (previewPack.cast?.slots?.filter(Boolean).length || 0) + (previewPack.cast?.pact ? 1 : 0) + (previewPack.res?.length || 0) + (previewPack.hd?.length || 0) + 1;
    try {
      const draw = { Main: drawMain, Pools: drawPools, Rest: drawRest, Face: drawFace }[tab];
      draw(canvas.getContext('2d'), { pack: previewPack, row: row % rowsForPool, portrait: portraitPixels(c.portrait) });
    } catch { /* half-typed values can be unpaintable; the errors above say why */ }
  }

  build();
  replace(root,
    h('p', {}, h('a', { class: 'back', href: '#/' }, 'Back to characters')),
    title,
    h('div', { class: 'editor' },
      h('div', {}, summary, form),
      h('aside', { class: 'preview' },
        h('div', { class: 'row' }, tabs),
        canvas,
        stepper,
        h('p', { class: 'muted' }, 'A fresh character at full HP. On Pools, tap the picture or press Next row to move down.'),
        info,
        h('div', { class: 'row' }, send, h('a', { class: 'button', href: `#/print/${c.id}` }, 'Print card'), status))),
  );
  refresh();
  fontsReady().then(refresh);

  addEventListener('pagehide', saveNow);
  return {
    leave: async () => {
      removeEventListener('pagehide', saveNow);
      await saveNow();
    },
  };
}
