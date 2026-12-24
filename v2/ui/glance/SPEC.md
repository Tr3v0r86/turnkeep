# Turnkeep v2 device interface: Two-Page Glance

Status: design round 1, 2026-12-24. Specification only. Nothing here has been built, simulated or run on glass. Every timing is a proposal to tune in the desktop simulator. Example character is the synthetic Mara Vale (Elf Eldritch Knight 4, 40 HP, AC 18). Screen frames: `screens.svg` in this folder.

## 1. Concept

Two pages and no menus. Page A is the glance: current HP as a 104 px hero number, AC and one more key stat, and a single alert line. Page B is a short list of resources drawn as pips. The left button always means less and the right button always means more, on every screen. A tap changes the value at once and the screen keeps a visible, draining window in which the change can be stepped back. Holding left at idle is a short rest and holding right at idle is a long rest, each with a progress ring, a preview of what will change, release-to-cancel, and a 10 second undo afterwards. Large numbers need no editor: after the first tap, holding the same button jumps the change to the next multiple of five (5, 10, 15, 20), and holding the other button walks it back by fives to zero. Pressing both buttons together steps to the next thing: page A, then each resource row, then page A again.

## 2. Interaction grammar

### 2.1 The hold conflict and how it is resolved

A hold cannot be both auto-repeat and rest on the same button. This design splits them by state, and the state is always visible on screen:

- **Idle on page A** (no change in progress): hold is rest. The hint band reads SHORT and LONG.
- **Burst** (a change was made in the last 4 seconds, undo bar draining): hold is "jump by fives". The hint band reads the next target, for example "to 25" and "to 20".

So a big hit is "tap, then hold", never a hold from cold. The first tap is what disarms rest. If someone holds from idle meaning to enter damage, the ring appears labelled SHORT REST with "release = cancel"; releasing does nothing at all, not even a 1 point change. That failure is visible and harmless, which is why I accept it. Auto-repeat by ones is deliberately absent: at 8 steps a second nobody can stop on 23. Fives at 400 ms per step can be counted.

### 2.2 Timing constants (all in ms, all proposals)

| Constant | Value | v1 | Why |
|---|---|---|---|
| Button poll | 10 | 20 | Finer hold timing. |
| Press debounce | 20 | n/a | To be checked on the real switches. |
| Release-stable | 40 | 100 | 100 ms caps fast tapping; 40 is unverified against switch bounce. |
| Chord pairing window | 80 | 100 | A single press is not acted on until 80 ms pass without the other button. |
| Tap maximum length | 400 | 600 | Longer than this is a hold. |
| Rest ring appears | 400 | n/a | Nothing is drawn before this, so quick taps never flash a ring. |
| Rest completes | 1500 from press | n/a | Ring fills over the last 1100 ms. Within the 1.5 to 2 s range in research_ui.md. |
| Burst hold, first jump | 450 | n/a | |
| Burst hold, repeat | 400 | n/a | 2.5 jumps a second, slow enough to count aloud. |
| Undo window (burst) | 4000 after last input | n/a | Bar drains across the alert line. |
| Rest undo window | 10000 | n/a | |
| Page B auto-return | 10000 idle | n/a | |
| 0 HP hold | 600 | n/a | Same as the v1 long press. |
| Transfer accept hold | 1000 | n/a | |
| Sleep chord | 2000 | 2000 | Kept from v1, now with a ring. |

### 2.3 Gesture by state

"Chord" means both buttons pressed within 80 ms of each other. L is the left button (minus), R is the right button (plus).

| State | Tap L | Tap R | Hold L | Hold R | Chord tap | Chord hold 2000 |
|---|---|---|---|---|---|---|
| A idle (HP above 0) | Open burst at -1 | Open burst at +1 | Short rest ring, completes at 1500, release cancels | Long rest ring, same | Go to page B, first row | Sleep ring, then sleep |
| A burst (undo bar visible) | Delta -1, restart 4000 window | Delta +1, restart window | Jump delta to next multiple of 5 further negative; if delta is positive, walk back by fives and stop at 0 | Mirror of hold L | Save now, go to page B | Save now, sleep |
| B, pip row lit | Spend 1 (no-op with a shake at 0) | Restore 1 (no-op at max) | Spend repeats every 400 | Restore repeats every 400 | Next row; after last row, page A | Sleep |
| B, Temp HP row lit | Temp -1 | Temp +1 | Jump down to previous multiple of 5 | Jump up to next multiple of 5 (first jump at 450) | Next row | Sleep |
| Rest ring showing | n/a (button is held) | n/a | Release before 1500 cancels | Release before 1500 cancels | Other button is ignored while one is held | n/a |
| Rest summary (10000) | UNDO the whole rest | OK, keep it | Same as tap | Same as tap | Ignored | Keep it, sleep |
| 0 HP, dying | Mark 1 failed save | Mark 1 passed save | 600: remove the last mark | 600: "healed": HP becomes 1 and a heal burst opens at +1 | Go to page B | Sleep |
| 0 HP, stable (3 passes) | Back to dying with 1 fail (took damage) | No-op | No-op | 600: healed, as above | Go to page B | Sleep |
| Dead (3 fails) | No-op | No-op | 600: remove the last fail (mistake) | 1500 with ring: revive at 1 HP | Go to page B | Sleep |
| Transfer in progress | No-op | No-op | 600: stop transfer, keep old pack | No-op | Ignored | Ignored |
| Transfer confirm | Reject, keep old pack | No-op (hint flashes "hold") | Reject | 1000 with ring: activate new pack | Ignored | Ignored |
| Screen dimmed | Acts normally and restores brightness | Same | Same | Same | Same | Same |
| Screen off (still awake) | Wakes screen only, press is consumed | Same | Same | Same | Same | Same |
| Deep sleep | Wakes (reboot to page A), press is consumed | Same | n/a | n/a | n/a | n/a |

Rules that fall out of the table:

1. **Burst is a snapshot plus a signed delta.** The screen shows `apply(snapshot, delta)` immediately, but nothing is written to flash until the 4000 ms window ends (or the device leaves page A or sleeps). Returning the delta to 0 restores the snapshot exactly, including temp HP that the damage had eaten. The delta is what the player typed, not what HP actually moved: taking 23 at 12 HP shows 0 HP and "-23", so stepping back still works on 23.
2. **A hold toward zero stops at zero.** It never crosses into the opposite sign; that needs a fresh press.
3. **In a burst the first tap from idle registers on release** (it has to wait to see whether it is a hold). Later presses in the same burst register 80 ms after press-down, so repeated tapping feels immediate.
4. **Rests are only on page A at idle with HP above 0.** They are never reachable from page B, a burst, or 0 HP.
5. **Chord is always "next".** It has no second meaning anywhere, so a sloppy chord can never corrupt a number. The only thing it can do wrong is move the highlight.
6. **Page B has no undo window because it does not need one.** L spends and R restores; the opposite button is the undo.

## 3. Main screen layout (page A, 170 x 320, portrait, USB and buttons at the bottom)

| Band | y range | Content | Type |
|---|---|---|---|
| Status strip | 0 to 30 | Name, truncated to 9 characters, left at x 8. Battery outline 24 x 13 at x 134. Small blue dot at x 124 while a phone is connected. | Sans bold 20, muted |
| Hero | 30 to 136 | Current HP, centred, baseline y 122. One or two digits at 104 px. Three digits at 90 px (Plex Mono bold advances 0.6 em, so 3 x 54 = 162 px of 170). | Mono bold 104 or 90, digits only |
| Max and temp | 136 to 164 | "/ 40" centred. With temp HP: "/ 40" left at x 12 and "+5 TMP" right-aligned at x 158 in cyan. In a burst: delta at 28 px bold left ("-23") and "was 40" right. | Sans 24; bold 28 for delta |
| HP bar | 166 to 180 | Track x 10 to 160, 10 px tall, radius 5. Fill length = 150 x HP / max. Temp HP is a cyan segment after the fill. In a burst the lost span stays as a 35 percent ghost. | none |
| Key stats | 184 to 244 | Two tiles split at x 85. Label at baseline 206, value at baseline 240. Left tile is always AC. Right tile is chosen by the pack (spell save DC for Mara Vale; could be speed, initiative or passive perception). | Label sans 20 muted; value sans bold 36 |
| Alert or summary line | 246 to 274 | One line, baseline 267. Priority order: NOT SAVED, low battery, undo bar (burst), concentration, otherwise the first resource as a label and pips. | Sans bold 20 |
| Hint band | 276 to 320 | Rule at y 276. Line 1 (baseline 296): what a tap does, left and right halves. Line 2 (baseline 316): what a hold does, with a small broken ring between the two words meaning "hold". | Sans bold 20, sans 20 muted |

**Legibility, stated honestly.** The smallest text is 20 px font size, which is about a 14 px cap height (2.0 mm at 0.133 mm pitch). By the 16 arcminute rule in research_ui.md that reads at 40 cm, not at 60 cm. Everything a player glances at from a distance is larger: HP at 104 px (cap about 74 px, 9.9 mm), AC and DC at 36 px (cap about 26 px, 3.4 mm, good to roughly 70 cm by the same rule). The 20 px text is labels and hints you read with the box in front of you. If the brief's 20 px means cap height, the status strip, labels and hint band must grow to 28 px font and the key stats band loses its labels; that variant is not drawn.

**Colour.** Background pure black (#000000). Text off-white (#ECE8DC), labels muted (#9A968A). HP band colours: above 50 percent off-white hero with green bar (#3DDC84); 50 percent down to above 25 percent amber (#FFB020); 25 percent and below red (#FF5A4D); 0 is its own screen. Temp HP cyan (#4DD0E1), Bluetooth blue (#5B9BFF). Colour is never the only cue: bar length carries the band, and death saves use round marks for passes and square marks for fails. No dim-room contrast figure was found in research, so these values are untested proposals.

**HP above 999** is not supported on the hero. The pack schema allows up to 9999; this design asks the contract to cap max HP at 999.

## 4. Every other state

### 4.1 Rest (short and long)

- **Trigger:** hold L (short) or R (long) at idle on page A. Ring appears at 400 ms, centred at (85, 108), radius 58, 10 px stroke, with the rest name inside. Below it, up to three preview lines from the pack rest table (frame 5). Release before 1500 ms cancels with no change.
- **On completion:** the device applies the pack's operation list for that rest in one atomic save, then shows the summary (frame 6) listing every value that changed. L is UNDO (restores the full pre-rest snapshot), R is OK. With no press it keeps the rest after 10 s. This is the confirm: one deliberate gesture, a preview before, a reversible result after.
- **Rules live in the pack, not the firmware.** The web app compiles the ruleset into two lists, `rest.short` and `rest.long`. Each entry is `{target, op, n}` where target is `hp`, `temp_hp`, `hit_dice`, `death_saves`, `concentration` or a resource id, and op is `set_max`, `set` or `add` (add clamps to max). The firmware runs the list and knows no edition.
  - Mara Vale, 2014 pack: long = hp set_max, temp_hp set 0, slots_1 set_max, second_wind set_max, action_surge set_max, hit_dice add 2 (half of 4, computed by the web app). Short = second_wind set_max, action_surge set_max.
  - Same character, 2024 pack: long = as above but hit_dice set_max. Short = second_wind add 1, action_surge set_max. The 2024 Second Wind and long rest details are from the research notes and are marked unverified there; the point is that only the pack changes.
- **Hit dice on a short rest** are not a wizard. The summary shows "Hit dice: 4 left". The player rolls real dice (they are in the box), spends dice on the Hit dice row of page B with L, and enters the total with R on page A. That is two separate manual steps and the device does not check them against each other. It is the price of no wizard.
- **Guards:** the pack may set `long_min_hp` (2024 needs 1 HP). Rests are disabled at 0 HP in this design regardless, because the holds mean something else there. A 2014 player who long-rests from 0 while stable must first use "healed".

### 4.2 0 HP and death saves

- When a burst that ends at 0 HP closes, page A becomes frame 7: red 0, DYING, three round pass marks, three square fail marks. During the burst window itself the buttons still edit the delta, so an overshoot can be corrected before the state changes.
- Tap L = failed save or damage taken while down (a critical hit is two taps). Tap R = passed save. Hold L 600 ms removes the last mark. Hold R 600 ms = healed: HP becomes 1 and a heal burst opens at +1, so "healed for 7" is hold R (HP 1), hold R one jump (+5), tap R, tap R (HP 7), four presses. A natural 20 is hold R and nothing else.
- Three passes: STABLE (saves cleared, 0 HP stays). Three fails: DEAD screen, with hold R 1500 ms to revive after a mistake or a spell.
- Massive-damage instant death is not automated. Death saves work the same in both editions, so nothing here depends on the ruleset.

### 4.3 Temp HP

- Shown on page A as a cyan "+5 TMP" badge and a cyan bar segment; hidden at 0.
- Edited on the Temp HP row of page B: tap is plus or minus 1, hold jumps to the next multiple of 5. No first tap is needed there, because page B has no rest gesture to protect.
- Damage drains temp HP first (as in v1 core). Healing never touches it. It is a plain number; the "temp HP does not stack, keep the higher" rule is left to the player.

### 4.4 Spell slots and class resources (page B, frame 8)

- Top strip 0 to 32: "HP 17/40" in the band colour at 22 px bold, so HP is never off screen.
- Rows are 48 px tall from y 32; five fit (32 to 272). Line 1: short label (pack supplies at most 8 characters) and "cur/max", both 20 px bold. Line 2: pips of radius 6 at an 18 px pitch, up to 8; above 8 the row shows the number only. More rows scroll with the highlight; a small triangle at the lower right says there are more.
- The lit row has a #1A1A1A fill and a 4 px off-white bar on its left edge.
- Row order comes from the pack. The web app's default: the character's primary resource first (lowest spell slot level for a caster, else the first class resource), Temp HP second, then everything else, Hit dice and Concentration last. The player can reorder in the web app.
- Entering page B always lights row 1. The page returns to A after 10 s idle.

### 4.5 Concentration and conditions

- **Concentration: included, small.** If the pack sets `show_concentration`, page B gets a one-pip Concentration row (R sets, L clears). While set, the page A alert line shows a cyan diamond and "CONC ON". When a damage burst commits while concentrating, the alert line shows "CON SAVE DC 11" for 8 s. The DC uses two pack numbers, `conc_dc_min` (10) and `conc_dc_div` (2), so the firmware still holds no rule: DC = max(10, 23 / 2 rounded down) = 11 for the 23 point hit.
- **Conditions: excluded.** No room, no clean two-button entry, and v1 never shipped them either. Exhaustion and inspiration are excluded for the same reason.

### 4.6 Low battery

- Battery outline in the status strip at all times, fill proportional to the estimate.
- At 15 percent or below: outline turns amber and the alert line reads "BATTERY 12%" (frame 3). It outranks everything except NOT SAVED.
- At 5 percent or below: full-screen "CHARGE ME" for 3 s, state saved, deep sleep. Wake attempts show the same screen until the cell recovers.
- The percentage needs the GPIO4 divider calibrated and a voltage-to-percent curve. Neither exists. Whether charging can be detected at all on this board is unknown.

### 4.7 Bluetooth transfer

- The UI does not own the protocol (see `v2/contract/`). It needs four events from the transport: started (with pack name), progress (percent), verified (with a summary), failed (with a reason).
- **In progress (frame 9):** full-screen takeover, percent at 64 px, bar, pack name, "old pack still safe". Hold L 600 ms stops it.
- **Confirm (frame 10):** name, class and level, max HP, AC, ruleset, and one green line saying what happens to play state: "same hero: keeps 17 HP" when the character id matches (current HP is clamped to the new max, spent counts carry over, clamped), or "new hero: starts full" when it differs. Tap L rejects. Hold R 1000 ms accepts. No press for 60 s rejects.
- The physical accept is deliberate. Friends' phones will be near this box; nothing should replace a character without a press on it.
- A USB or file fallback route shows the same two screens with "USB" in place of "BLUETOOTH".
- A transfer that arrives during a burst commits the burst first. One that arrives at 0 HP or on the rest summary waits for that screen to finish.

### 4.8 Sleep and wake

- Chord hold 2000 ms on any play screen: a ring labelled SLEEP, then save and deep sleep, as v1.
- Wake is any button. The wake press is consumed (v1 behaviour) and the device boots to page A with the saved state. Boot-to-first-frame time is unmeasured.
- Idle behaviour is in section 7.

### 4.9 Errors

| Error | What the player sees | Recovery |
|---|---|---|
| Save failed | Value rolls back to the last saved state (v1 behaviour), alert line "NOT SAVED" in red for 5 s | Repeat the change |
| No character loaded | "NO CHARACTER", the device's Bluetooth name, "open the web app" | Push a pack |
| Transfer failed or pack invalid | "TRANSFER FAILED", a short reason, "kept Mara Vale" | Any button returns to page A |
| Saved state corrupt or from another pack | "STATE RESET", character starts full | Any button |
| Pack newer than firmware understands | "UPDATE BOX FIRST", pack rejected, old pack kept | Any button |

## 5. Press counts

A press is one button going down. A hold counts as one press however long it lasts. A chord counts as one. Times are my estimates from the timing table, assuming 250 ms per tap; none are measured.

| Task | Sequence | Presses | Est. time | v1 |
|---|---|---|---|---|
| Take 7 damage | tap L (1), hold L one jump (5), tap L, tap L (7) | 4 | 1.3 s | 9 |
| Take 23 damage | tap L (1), hold L four jumps (5, 10, 15, 20), tap L x 3 | 5 | 2.7 s | 25 |
| Take 23, shorter | tap L, hold L five jumps (25), tap R x 2 | 4 | 2.8 s | 25 |
| Heal 5 | tap R (1), hold R one jump (5) | 2 | 0.8 s | 8 |
| Add 5 temp HP | chord (row 1), chord (Temp HP row), hold R one jump (5) | 3 | 1.1 s | n/a in the brief; my reading of v1 is 9 |
| Spend a spell slot | chord (row 1 = Slots 1), tap L | 2 | 0.5 s | 6 |
| Short rest | hold L 1500 ms | 1 (plus 1 optional OK) | 1.5 s | not possible |
| Long rest | hold R 1500 ms | 1 (plus 1 optional OK) | 1.5 s | 8, no confirm |
| Undo a mistake | hold the opposite button until the delta reads 0 | 1 | 0.9 s for a 7, 2.1 s for a 23 | 4+ |

Arithmetic and caveats:

- Hold duration = 450 + 400 x (jumps - 1). Four jumps = 1650 ms. Five jumps = 2050 ms.
- Take 7 is 4 presses, not the 3 that a "plus 5 per jump" scheme would give. I chose snap-to-multiple because the numbers that pass under your thumb are round (5, 10, 15, 20) and the remainder is added after, which is how people say damage aloud. The cost is one press on numbers like 7. Plain tapping (7 presses, about 1.8 s) also works.
- Worst cases for any amount N: presses = 1 + 1 + (N mod 5) going up, or 1 + 1 + (5 - N mod 5) coming back, so at most 5 presses for any N from 5 upward. Time grows by 400 ms per 5 points; a 60 point hit is about 5.5 s of holding. That is slow and I have no fix that keeps rest on the same hold.
- Spend a slot is 2 only for the row the web app puts first. A second-level slot for a higher caster is 3 or 4 presses depending on order. Temp HP is 3 with the default order and 2 if the player pins it first.
- Undo is 1 press only inside the 4 s window. After that, a wrong HP change is fixed by entering the opposite amount (2 to 5 presses), and temp HP eaten by the wrong damage has to be put back by hand on page B. There is no persistent undo history in this design.
- Check AC: 0 presses on page A. From page B it is not visible; wait 10 s or chord through.

## 6. What the device needs in the character data

Per character (the pack, read-only on the device):

- `character_id`, `name` (device shows the first 9 characters; a `short_name` field is better), `class_label`, `level`, `ruleset_label` (display only, for the confirm screen).
- `max_hp` (1 to 999), `ac`.
- `key_stat`: `{label (at most 4 characters), value}` for the right-hand tile.
- `resources[]`: `{id, short_label (at most 8 characters), max, kind: pips or number}`. Spell slots are ordinary resources, one per slot level, plus a pact pool if present.
- `hit_dice`: `{max, die_label}` (one pool in this design; multiclass pools would be separate resource rows).
- `row_order[]`: ids for page B, including the built-in ids `temp_hp`, `hit_dice`, `concentration`.
- `rest.short[]`, `rest.long[]`: operation lists as in 4.1, plus optional `long_min_hp`.
- `show_concentration`, `conc_dc_min`, `conc_dc_div` (optional).
- Character set: whatever the font repertoire holds. Today that is printable ASCII and the middle dot.

Play state (owned by the device, never overwritten by a re-push of the same character): HP, temp HP, current count per resource, hit dice remaining, death save passes and fails, stable flag, concentration flag, pack id and revision, and a sequence number. One pre-rest snapshot is held in RAM for the 10 s undo.

Not needed by this interface: ability scores, skills, saves, attacks, spell lists. The glance has nowhere to put them. If the contract carries them for the web app or a later page, the device ignores them.

## 7. Power behaviour

No current has ever been measured on this board (review_power.md), so there is no runtime claim here. The behaviour below is a proposal; the timeouts exist to be tuned once currents are known.

| Idle time | On battery | On USB power |
|---|---|---|
| 0 to 30 s | Full play brightness (proposal: about 60 percent, never 100 in a dim room) | Same |
| 30 s | Dim to about 15 percent. Still readable. A press acts normally and restores brightness. | Same |
| 3 min | Screen and backlight off, CPU in light sleep if the Bluetooth link allows it. First press only wakes the screen. | Stays dimmed, never off |
| 15 min | Save and deep sleep. Wake is a reboot to page A. | Stays dimmed |

- Any pending burst is committed before the screen turns off.
- Runtime, when someone measures it, is cell capacity divided by average current. With the 500 to 700 mAh cell in the brief, an average of 40 mA would give roughly 12 to 17 hours. The 40 mA figure is a placeholder I made up to show the sum, not an estimate of this board.
- Dimming needs a controllable backlight. v1 drives GPIO38 as plain on or off. Whether Trevor's board revision accepts ordinary PWM on that pin or uses a stepped pulse-count driver is unknown and must be checked on the bench. If only steps are available, "60 percent" and "15 percent" become the nearest steps.
- Bluetooth: advertise while awake so the web app can find the box, stop in deep sleep. The current cost of advertising is unknown. If it turns out to matter, advertise only for 2 minutes after wake and on the NO CHARACTER screen.
- CPU frequency scaling (v1 is fixed at 240 MHz) is a firmware-team decision outside this spec.

## 8. What changes in the existing firmware, by file

Paths are under `firmware/`. This is an impact list, not a task plan.

| File | Change |
|---|---|
| `apps/character/core/character_core.h`, `character_core.c` | Extend the pure reducer: resources array in place of one slot pool and one resource; hit dice; death saves and stable flag; concentration; burst as snapshot plus signed delta with commit and cancel; rest as "run an operation list" with a snapshot for undo. Keep temp-HP-first damage and heal-caps-at-max. Remove the old one-level undo. |
| `apps/character/core/test_character_core.c` | New host tests for every rule in section 2.3 and 4: burst clamp and exact restore at delta 0, snap arithmetic in both directions, stop at zero, rest lists for the 2014 and 2024 fixtures, death save transitions, same-id state carry-over with clamping. |
| `apps/character/character_app.c` | Replace the 11 views and the menu tree with the states in 2.3. Rewrite all render functions for 170 x 320 using the bands in section 3 and 4.4. Read the pack from a runtime struct instead of `#define`s (the `#if CHARACTER_PACK_RESOURCE_MAX` branches go). Keep the NOT SAVED rollback path. |
| `apps/character/include/character_pack_generated.h` | Retired as the source of truth. May survive as a built-in demo pack so a fresh device and the simulator have something to show. |
| `boards/tdisplay-s3/main/button_filter.c`, `.h` | New event set: press-down (after the chord window), tap, hold-start, hold-progress, hold-repeat tick, hold-complete, release, chord tap, chord hold. Per-state hold thresholds are passed in by the app, so the filter stays policy-free. New timing constants from 2.2. Today's filter fires one long-press event and suppresses a late second button; both behaviours change. |
| `boards/tdisplay-s3/test/test_button_filter.c` | Rewrite for the new events, especially: tap never emitted after a cancelled hold, chord within 80 ms, second button ignored during a hold. |
| `boards/tdisplay-s3/main/bsp_display.c`, `.h` | Portrait: 170 x 320, `swap_xy` off, gap moved to X. The correct mirror flags are unknown until tried on glass (the review found a comment that contradicts the code). Backlight level control instead of on or off. |
| `boards/tdisplay-s3/main/bsp_buttons.c` | Confirm which GPIO (0 or 14) is physically left in portrait with USB down; unknown until checked on the board. |
| `boards/tdisplay-s3/main/main_character.c` | Idle timer for dim, screen off and deep sleep. Battery read on GPIO4 and the low-battery events. Hooks for transfer events. Commit a pending burst before any sleep. |
| `os/trevos/include/trevos_theme.h`, `os/trevos/ui/fonts/` | New fonts: mono bold 104 and 90 (digits only), sans bold 36 (digits), sans bold 20 and 24, sans regular 20 and 24. Existing sans bold 28 and 22 are reused. Flash cost not measured; the factory slot has about 2.4 MB free, and digit-only faces are small. |
| `sim/sim_main.c`, `sim/stubs/` | Portrait window. Keyboard mapping for L, R and a true simultaneous chord. Scripted input files with millisecond timestamps so the tests in section 9 are repeatable. Fake battery level, fake transfer events, fake save failure. |
| `tools/character/dev.py`, `schemas/character/`, `fixtures/character/` | Follow the v2 contract. From this spec: the fields in section 6 and two Mara Vale fixtures (2014 and 2024 rest tables). |
| `boards/tdisplay-s3/sdkconfig.defaults`, `partitions.csv` | Bluetooth, pack storage and a larger NVS belong to the transport work, not this spec; listed so nobody assumes the UI is free of them. |

Kept as is: the TrevOS app contract, the save-failure rollback, the host-test and simulator approach.

## 9. Top five risks and how to test each in the desktop simulator

| # | Risk | Simulator test | Pass |
|---|---|---|---|
| 1 | **Rest fires by accident, or a slow tap is swallowed.** A press between 400 and 1500 ms does nothing, and a full 1500 ms hold changes a lot. | Scripted presses of 100, 250, 390, 410, 800, 1490 and 1510 ms at idle. Then a human run: 50 dictated HP changes, with the tester's press lengths logged. | Scripts: only the last triggers a rest, the first three give exactly one step, the middle three give nothing. Human run: zero rests fired, and fewer than 2 of 50 taps swallowed. If more are swallowed, raise the tap limit and ring start together. |
| 2 | **People hold from idle to enter big damage** and get the rest ring instead of fives. | Give five people who have not read this spec the device in the simulator and the words "take 23 damage". Record the first gesture. Repeat three more amounts. | By the third amount, everyone uses tap-then-hold without prompting, and nobody completed a rest by mistake. If not, this concept's core grammar has failed and Ledger-style pending delta should win. |
| 3 | **Snap by fives overshoots.** 400 ms per jump may be too fast to stop on 20, or too slow to bear at 40. | Scripted: verify each jump lands on a multiple of 5 from every starting delta from -9 to 9. Human: enter 20 random amounts between 1 and 60; log final delta, corrections and time. | Scripts exact. Human: correct final value 20 of 20, median under 3 s for amounts up to 30, at most one corrected overshoot per 10 entries. Tune the 400 ms if not. |
| 4 | **Chord detection is flaky.** A sloppy chord could register as a tap on one button and change HP. | Scripted pairs of presses with offsets of 0, 20, 40, 79, 81, 120 and 200 ms, on page A idle and in a burst. Also "chord released unevenly" (one button up 150 ms after the other). | Offsets up to 79 ms: exactly one chord event and HP unchanged. 81 ms and above: defined as one tap followed by one tap, and the test asserts that exact result so it is a decision, not an accident. Uneven release produces no extra tap. |
| 5 | **Burst state is lost or doubled** around sleep, page change, save failure or an incoming transfer, because the screen shows a value that is not yet saved. | Scripted: open a burst of -7, then separately (a) chord to page B at 1 s, (b) sleep chord at 1 s, (c) inject save failure at commit, (d) inject transfer-started at 1 s, (e) kill the simulator process at 1 s and restart. | (a), (b), (d): saved HP is exactly 33 afterwards. (c): HP shows 40 and NOT SAVED. (e): HP is 40 on restart, the documented cost of saving once per burst. If losing up to 4 s of input on a hard power cut is not acceptable, save on every step and accept the flash wear. |

Also worth a scripted check, though not top five: the three-digit hero at 90 px with the real Plex font does not clip at 170 px, and every label in the frames fits its band with the firmware font, since `screens.svg` was drawn with a system font whose widths differ.

## 10. Self-score

| Criterion | Score | Reason |
|---|---|---|
| Glanceability | 8 | HP is 104 px with colour and bar length, AC and one stat at 36 px, nothing else competes. Loses points because page B hides AC and because 20 px labels do not read at 60 cm. |
| Speed | 7 | Everything common is 1 to 5 presses against v1's 6 to 25. Loses points because the first tap from idle waits for release, 7 damage costs 4 presses, and very large hits are a long hold. A pending-delta design with auto-repeat from idle is faster on big numbers. |
| Learnability | 8 | Left is less, right is more, both is next, on every screen, and the hint band always names the current tap and hold. Loses points for the one real trap: hold means rest at idle and fives in a burst. |
| Error recovery | 7 | Visible undo window, exact restore at zero, rest preview plus 10 s undo, physical accept on transfers. Loses points because there is no undo after 4 s and no history. |
| Scope | 7 | Two pages, no menus, no editor, no conditions, rules in data. Still a full rewrite of the app layer and the button filter, plus seven new font faces, and it depends on a runtime pack that does not exist yet. |
