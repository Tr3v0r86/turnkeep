# Prototype build plan: Ledger against Glance

Output: one throwaway `index.html`. `../REVIEW.md` overrides the specs; this plan overrides both. Times are ms.

## 1. Structure

Pure sections: `CHARS`, `core`, `filter`, `ledger`, `glance`, `draw`; then `shell`, the only one touching DOM or clock. Reducers are `(state, gesture, time) -> newState` and never mutate input.

Page: grammar switch (keeps the character, drops pending input), device, two buttons, side panel. Canvas backing is exactly 170 x 320, CSS-scaled 2x or 3x (largest that fits, or selector), pixelated.

## 2. Input filter (shared)

Raw left/right levels come from pointer (capture, multi-touch) and keys (F/ArrowLeft, J/ArrowRight; ignore `event.repeat`). Track sources per side. A small "Both" helper gives mouse users a chord. Blur releases everything.

Queue timestamped edges and sample on fixed 20 ms steps of virtual time. Stretch shorter presses to one poll. After a stall over 250, release all.

- PAIR 100, GUARD 100, CHORD_TAP_MAX 500, CHORD_HOLD 1200.
- HOLD: Ledger 400, Glance 500.
- Repeats from press: 900, 1300, 1700, then Ledger 2100 and every 280; Glance every 280.

Events carry `btn`, `pressAt`, `t`:

- `tap`: on release before HOLD. Nothing changes earlier.
- `holdStart`, `repeat`, `release`, and `tick(down)` every poll.
- Second button within 100: chord. `chordTap` once both are up, if first release came by 500. `chordHold` fires at 1200 while held. Between: `cancel`.
- Second button after 100 but before HOLD: `cancel`, no change.
- Second button after HOLD: Ledger emits `squeeze` at once, then every 360; coarse repeats freeze for the rest of that hold. Glance emits `cancel`.
- After chord, cancel or squeeze, ignore input until both are up for 100. Plain taps have no guard.

## 3. Shared core

State: `hp, temp, slots[], res{}, hd, death[pass, fail]`. Functions: `damage` (temp first), `heal`, `setTemp`, `step(row)`, `mark`, `rest(kind)`, `diff`, `undo`.

- `rest` follows contract section 4. Previews diff the character against `rest(copy)`.
- Undo: 8 labelled snapshots. Same-target commits within 3000 coalesce. A rest is one entry.
- HP above 0 clears death marks.
- Reaching 0 HP on commit starts a 1500 lockout: single-button gestures with `pressAt` inside it are ignored.
- Walls: zero, max HP (heal), HP + temp (damage). Holds stop at zero. A fresh damage tap may exceed its wall; healing never does.

Characters: Mara Vale from the contract. Synthetic "Bram Thorn": Cleric 3, HP 24, AC 18, DC 13, slots [4, 2], Channel 2 (sr 1, lr 255), Flare 3 (sr 0, lr 255), 3d8, Mara's rules.

## 4. Ledger

**Counting.** Tap: signed delta 1. Hold: 1 at `holdStart`, then repeats snap to multiples of five. Squeeze adds 1 in the held direction; its automatic ticks stop before the next multiple of five. Opposite tap steps back; opposite hold walks back to 0.

**Pending.** Hero shows projected HP; beneath it, the signed delta (28 px) and "was 40"; the strip names the target. Commits after 1200 with no button down (2500 plus toast for TEMP).

**Targets.** Minus is DAMAGE. Plus is HEAL, or TEMP at full HP. TEMP keeps the higher value.

**Chord tap, first match wins:**

1. Rest sheet: close it.
2. Pending: HEAL moves to TEMP, PASS to HEAL; any other target is dropped.
3. Pools page: next row; after the last, HP page.
4. HP page with fresh undo: undo last entry. Fresh means within 5000 of a commit or previous undo, so repeated chords walk back 8. A page change ends freshness.
5. Otherwise: open pools at row 1.

The hint band names the current meaning ("both: undo -7" with a drain line, or "both: pools"). Older entries: the last pools row, UNDO, shows the entry; minus reverts it. Known cost to feel: a slot spend straight after damage hits rule 4.

**Pools page.** Rows: slot levels, resources, hit dice, UNDO. Minus spends, plus restores, immediately. A hold is one step. Returns after 10 s.

**Rest.** Chord hold (ring from 500) commits any pending delta, then opens a sheet listing SHORT and LONG changes and hit dice ("4d10+12"). After both are up for 300: minus = short, plus = long. Closes at 6000. No dice-entry state: spend dice on the pools page, enter the roll as healing.

**0 HP.** Plus = passed, minus = failed, pending, capped at 3. A hold is one mark; no repeat or squeeze. Three passes STABLE, three fails DEAD; in both, plus starts on HEAL. Minus while STABLE sets [0, 1]; while DEAD, nothing.

## 5. Glance

**Page A idle.** Tap opens a burst, even at full HP (delta stays 0). Hold minus = short rest, plus = long: ring and preview from 500, complete at 1500, release cancels. Completion only opens CONFIRM.

**CONFIRM.** Lists changes. After both are up for 300: hold plus applies, tap plus flashes "hold", minus cancels, 6000 cancels.

**Burst.** Lasts 4000 from last input, drain bar visible. Taps step 1; `holdStart` and repeats jump to multiples of five; opposite hold walks back to 0. Same hero display as Ledger. Closing commits one undo entry. A hold here is never a rest.

**Chord tap** is always "next": commit burst, page B row 1, each row, page A. Ignored on CONFIRM.

**Chord hold** is undo at any age: ring labelled "UNDO -7", release cancels. Replaces the sleep chord.

**Page B.** Rows: slot levels, resources, temp HP, hit dice. Hold repeats; on temp HP it jumps by fives. Returns after 10 s.

**0 HP.** Entered when the burst closes, with lockout. Tap plus = pass, minus = fail, saved at once. Hold minus removes the last mark. Hold plus sets HP 1 and opens a heal burst, ignoring repeats until release. DEAD: hold plus 1500 with ring revives. No rests.

## 6. Dim and wake

Dim to 15 percent after 20 s idle, never while something is pending or open. Toggle "First press only wakes", default on: the gesture is swallowed, the device shows AWAKE for 1 s, the log says "consumed". Off: it wakes and counts. A hold with `pressAt` before wake + 1000 never starts a rest.

## 7. Drawing

The text helper throws below 20 px and records overflow outside x 4 to 166.

- 0 to 28: name (cut at 110 px) or target; band word right.
- 30 to 118: hero, bold 104, three digits 90.
- 122 to 148: "of 40" and "+5 temp", or delta and "was N".
- 152 to 162: HP bar, cyan temp, loss ghost, ticks at 25 and 50 percent.
- 166 to 200: AC and DC, values 28 px.
- 204 to 272: first two pools as pips, toast, or drain bar.
- 276 to 320: two hint lines, tap and hold.

Bands: above 50 percent #E8E6E0; 26 to 50 #FFB020 "HURT"; 25 or less #FF5A4F "LOW"; 0 "DOWN". Passes round, fails square. Pools pages keep "HP 17/40" on top; 48 px rows scroll; over 8 pips, a number.

## 8. Side panel

- Character and scale selectors, wake toggle, Dim now, Reset. Undo window: 0, 3, 5, 8 s.
- Gesture log, last 60: time, event, effect. Collapse repeats.
- Six task buttons: load a start state; the timer starts at first button-down and ends when settled state deep-equals the state `core` computes. A settled wrong value counts as a miss.
- Start states: damage and slot full; heal at max minus 20; rests with everything partly spent.
- Results by task and grammar: gestures, button-downs, seconds to last input, seconds to saved, misses. Tap, hold, chord and squeeze count one each.
- One-paragraph cheat sheet per grammar.

`TK.run(grammar, charId, edges, untilMs)` replays `[ms, "L"|"R", down]` headlessly and returns `{events, state}`. "Self-check" runs checks 4 to 16 in the panel.

## 9. Acceptance checks

**Reading**

1. One file; no network, `alert`, `confirm`, `prompt`, em-dashes or CR.
2. Reducers have no DOM, clock or randomness, and accept deep-frozen input.
3. Pointer and keys only write raw levels.

**Scripted**

4. Second-button offset 0 to 80: one `chordTap`. 120 to 380: `cancel`, state unchanged.
5. Chord released 150 apart: no extra event.
6. Ledger: hold L to 1000, two squeezes: HP 33, one entry. To 2200, three squeezes: HP 17.
7. Ledger: hold L 5 s at HP 12, temp 5: stops at 17.
8. Ledger: chord 2 s after a damage commit: undo. At 6 s: pools.
9. Ledger: ten spaced commits; exactly eight undo.
10. Ledger: chord hold with -7 pending: 33 committed, sheet open, no rest.
11. Both: a tap inside the lockout marks nothing.
12. Glance: hold R 1400: nothing. 1600 then silence: nothing. 1600 then hold R: long rest.
13. Glance: tap L, hold L 4 s: no rest.
14. Glance: undo works 60 s later.
15. Mara short rest from 2nd Wind 1/3, Surge 0/1: 2/3, 1/1, slots and HP unchanged.
16. Wake press changes nothing with toggle on, counts with it off.

**Browser**

17. Mouse, touch and keys all give press, hold and chord.
18. Target gestures in task order: Ledger 2, 2, 1, 2, 2, 2; Glance 4, 4, 2, 2, 2, 2.
19. Every state, both characters: no overflow or console errors.
20. HP band readable in greyscale.
