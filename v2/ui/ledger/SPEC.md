# Ledger: device interface spec for Turnkeep v2

Status: design round 1, 2026-12-24. Specification only. Nothing here is built, simulated or tested. Every timing is a proposal to tune in the desktop simulator. Example character is the synthetic Mara Vale (Elf Eldritch Knight 4, 40 HP, AC 18, 2014 rules). Derived example values that the brief does not give (CON +3, hit dice 4d10, spell save DC 12, three 1st-level slots, Second Wind 1, Action Surge 1) are my assumptions for the mockups.

Drawings: `screens.svg` in this folder (16 frames at 170 x 320).

## 1. Concept

Ledger is one screen that behaves like a till. The left button is minus and the right button is plus, always. Pressing either starts a pending number shown in the hero position ("-7"), and that number is applied by itself after a 1.2 s pause; there is no confirm press and no editor to open. Holding a button repeats and then accelerates in fives. The opposite button steps the pending number back. A pending number goes to HP unless you say otherwise: tapping both buttons while it is pending moves it to the next target (temp HP, a spell slot level, a class resource), so "build a number, then say what it is for" is the whole grammar. With nothing pending, tapping both buttons undoes the last entry. Holding both buttons opens the rest sheet, where minus is short rest and plus is long rest. There are no menus, no cursor at rest and no pages.

One honest deviation from the brief wording. Trevor asked for "long press for short or long rest". A long press on a single button cannot be both auto-repeat and rest, so Ledger makes the long press a both-button hold (1.2 s) and then one press picks short or long. This is listed as an open question.

## 2. Interaction grammar

### 2.1 Physical input

- L = left button = minus. R = right button = plus. Portrait, USB end down. Which GPIO (0 or 14) is physically left in portrait is unknown until checked on the board; it is one constant in the BSP.
- "Chord" means both buttons down together.
- A "press" in the counts below is one gesture: one tap, one hold, or one chord. A chord uses two fingers and is counted as one press.

### 2.2 Timing constants (all proposals, all tunable)

| Name | Value | Meaning |
|---|---|---|
| POLL | 10 ms | Button sample period (v1 is 20 ms). |
| DEBOUNCE | 30 ms | A level must be stable this long to count. |
| STEP_LATCH | 80 ms | A single-button step is drawn at release or 80 ms after press, whichever is first. Gives the second finger of a chord time to land. |
| CHORD_JOIN | 400 ms | If the second button goes down while the first is still down and has been down less than 400 ms, the gesture is a chord and the first button's step is retracted. |
| REPEAT_DELAY | 400 ms | Hold time before auto-repeat starts. |
| REPEAT_1 | 160 ms | Repeat period for steps of 1 (8 steps). |
| REPEAT_5 | 280 ms | Repeat period for steps of 5 (after the 8 single steps). |
| COMMIT | 1200 ms | Idle time after the last release before a pending number is applied. |
| COALESCE | 3000 ms | A new pending number started within 3 s of a commit to the same target joins that commit's undo entry. |
| CHORD_TAP_MAX | 500 ms | Chord released within 500 ms is a chord tap. |
| CANCEL_HOLD | 700 ms | Chord held this long while a number is pending cancels the pending number. |
| REST_HOLD | 1200 ms | Chord held this long with nothing pending opens the rest sheet. Ring is drawn from 500 ms. |
| SLEEP_HOLD | 3500 ms | Chord still held at 3.5 s saves and sleeps. |
| SHEET_ARM | 300 ms | After the rest sheet opens, both buttons must be released for 300 ms before it accepts a choice. |
| SHEET_TIMEOUT | 6000 ms | Rest sheet with no input closes with no change. |
| DOWN_LOCKOUT | 1500 ms | After HP reaches 0, L and R are ignored for 1.5 s. |
| TOAST | 2500 ms | Result toast duration. |

Why 1200 ms for COMMIT: published idle windows found by the research are 400 ms (click window) to 1000 ms (OneButton idle). Counting taps aloud has gaps well under 1 s. A commit that fires early is harmless for HP because the next taps simply start a second entry and the two are coalesced into one undo step. The one case where an early commit matters (crossing 0 HP) is covered by DOWN_LOCKOUT. The value itself is unproven.

### 2.3 Hold-repeat schedule

Times are from the press. The first step always lands at the latch.

| Time held | Value (starting from 0) | Phase |
|---|---|---|
| 0 to 80 ms | 1 | First step |
| 400 ms | 2 | Singles, one per 160 ms |
| 560, 720, 880, 1040 ms | 3, 4, 5, 6 | Singles |
| 1200, 1360, 1520, 1680 ms | 7, 8, 9, 10 | Singles |
| 1960 ms | 15 | Fives, one per 280 ms. First step of this phase snaps to the next multiple of 5. |
| 2240, 2520, 2800 ms | 20, 25, 30 | Fives |
| 3920 ms | 50 | Fives |

Rules: the pending number is clamped to plus or minus 999. A hold toward zero (stepping back) stops at exactly 0 and never crosses the sign; a fresh tap crosses. A second button pressed after repeat has started freezes the repeat and does nothing else until both are released.

### 2.4 Resolving the hold conflict

A hold on one button is always auto-repeat, in every state, with no exception. Rest is never on a single button. Rest is the both-button hold, and only when nothing is pending. That removes the conflict at the cost of the brief's literal wording (see section 1).

### 2.5 Grammar table (gesture by state)

States: IDLE (main screen, nothing pending), PENDING (a number is showing), DOWN (0 HP; behaves as IDLE with different defaults), REST SHEET, DICE (short rest hit dice entry), OFFER (a pushed character waits for acceptance), RECEIVING, SCREEN OFF.

| Gesture | IDLE | PENDING | DOWN (0 HP) | REST SHEET | DICE | OFFER | RECEIVING | SCREEN OFF |
|---|---|---|---|---|---|---|---|---|
| L tap | Start pending -1 (damage) | Step -1 | Start pending: 1 failed save | Short rest | Dice to spend -1 | Reject, keep current | Ignored | Wake only, press consumed |
| R tap | Start pending +1 (heal) | Step +1 | Start pending +1 heal | Long rest | Dice to spend +1 | Accept and load | Ignored | Wake only, press consumed |
| L hold | Repeat per 2.3 | Repeat per 2.3 | Repeat, clamped to 3 fails | Same as tap at release | Repeat singles | Same as tap | Ignored | Wake only |
| R hold | Repeat per 2.3 | Repeat per 2.3 | Repeat per 2.3 (heal) | Same as tap at release | Repeat singles | Same as tap | Ignored | Wake only |
| Chord tap (under 500 ms) | Undo last entry | Move pending to next target | Undo last entry | Cancel sheet | Skip dice, finish rest | Reject | Ignored | Wake only |
| Chord hold 700 ms | (ring filling) | Cancel pending | (ring filling) | Nothing | Nothing | Nothing | Abort transfer | Wake only |
| Chord hold 1200 ms | Open rest sheet | n/a (already cancelled) | Open rest sheet | Nothing | Nothing | Nothing | n/a | Wake only |
| Chord hold 3500 ms | Save and sleep | n/a | Save and sleep | Save and sleep | Nothing | Nothing | n/a | n/a |
| Idle | Dim at 20 s | Commit at 1200 ms | Dim at 20 s | Close at 6000 ms | Commit at 2000 ms (0 dice closes at 4000 ms) | Reject at 30 s | Fail at 10 s with no data | Deep sleep at 30 min |

### 2.6 Targets and the retarget cycle

A pending number has a target, named in words in the top strip and in the hero colour.

- Negative pending cycle on chord tap: DAMAGE (HP) then each pool that has something left, in the order the web app set, then TEMP (only if temp HP is above 0), then back to DAMAGE.
- Positive pending cycle: HEAL (HP) then TEMP then each pool that is not full, then back to HEAL.
- A target where the number would do nothing is skipped as the default. At full HP a positive number starts on TEMP. At 0 HP a negative number starts on FAIL.
- At 0 HP the positive cycle is HEAL then SAVE (death save success) then TEMP then pools.
- Amounts are clamped to what the target can take (three slots left means at most -3) and the clamp is shown.
- The middle of the hint bar always names what a chord tap will do next: "undo" in IDLE, or the next target ("> SLOT 1") in PENDING.
- A chord tap that lands just after an automatic commit is an undo of that commit. The net result is "nothing happened", which is the safe side of the race.

Temp HP entry replaces the current temp HP value (the player chose to enter it). Damage drains temp HP first, as v1 does.

## 3. Main screen layout

Portrait 170 x 320, origin top left. True black background (#000000). 4 px safe margin at the left and right edges in case the case bezel overlaps. No text smaller than 20 px. Text sizes are font pixel sizes.

| Band | y range | Content | Type |
|---|---|---|---|
| A Status strip | 0 to 26 | Character name left (max 11 characters, then cut). Battery glyph right (20 x 11 px icon, no text). Bluetooth dot beside it while advertising. In PENDING the name is replaced by the target word (DAMAGE, HEAL, TEMP HP, SLOT 1). | Sans bold 20 |
| B Hero | 30 to 118 | Current HP, centred, baseline y 112. In PENDING: the signed pending number. | Mono bold 104 for one or two characters; 90 for three; 64 for four |
| B2 Commit line | 118 to 121 | 3 px line that shrinks over the 1200 ms commit window. PENDING only. | Graphic |
| C Sub line | 122 to 146 | Left "of 40". Right "+5 temp" in cyan when temp HP is above 0. In PENDING: "40 > 33" before and after, centred. | Sans regular 22 |
| D HP bar | 150 to 158 | 154 px wide, x 8 to 162. Fill length = HP / max. Temp HP is a cyan segment after the fill. In PENDING the part about to be lost is a dull red ghost. | Graphic |
| E Stat row | 164 to 196 | "AC 18" left cell, "DC 12" right cell (the second cell is set by the web app: DC, speed, or initiative). | Label sans regular 20, value sans bold 28 |
| Rule | 200 | 1 px divider | Graphic |
| F Tray | 204 to 290 | Pools. Three rows at baselines 226, 255, 284. | Label sans regular 20, counts sans bold 22 |
| G Hint bar | 294 to 320 | Minus glyph at x 6 to 22, plus glyph at x 148 to 164 (drawn bars, directly above the physical buttons, which sit about 136 px apart: 18.1 mm at 0.133 mm per pixel). Centre: what the chord does now. | Sans regular 20 |

Hero width arithmetic. IBM Plex Mono has a 600 unit advance per 1000 unit em, so each character is 0.6 x size. Two characters at 104 px = 125 px. Three characters at 90 px = 162 px. Four characters at 64 px = 154 px. All fit 170 px with at least 4 px each side. So HP up to 99 is drawn at 104 px and HP 100 to 999 at 90 px, both inside the 90 to 110 px hero range. A pending number of three digits plus its sign ("-123") drops to 64 px; that is the one case below 90 px and it lasts only while pending. The 0.6 advance is the font's design metric; the generated bitmaps have not been measured.

Tray modes (set automatically by pool count):

- Pips mode, 1 to 3 pools: one pool per row. Label left (max 6 characters). Pips right-aligned, 12 px diameter on a 16 px pitch, up to 5. A pool with max above 5 shows "7/10" instead of pips.
- Grid mode, 4 to 6 pools: two cells per row, each cell a 2 character short label and the remaining count, with a 3 px remaining/max bar under the cell.
- More than 6 pools: the first 6 show, a chevron marks the overflow, and the tray scrolls to keep the target visible during retargeting. This is a real limit for high-level full casters and is scored as such.

Colour and dim-room rules:

| Use | Colour |
|---|---|
| Background | #000000 |
| Primary text, HP above 50 percent | #E8E6E0 off-white |
| Labels | #8A8A85 |
| HP 26 to 50 percent (digits and bar) | #FFB020 amber |
| HP 1 to 25 percent, damage, DOWN | #FF5A4F red |
| Healthy bar, heal | #4CD97B green |
| Temp HP, Bluetooth | #4FC3F7 cyan |

Colour never carries meaning alone: the HP band also shows as bar length, a pending number always has its target word and its sign, and death saves are labelled rows. No animation at rest. No full-screen flashes. Contrast figures for a dim room were not found in the research; the palette is a proposal to check on glass.

## 4. Every other state

### 4.1 Pending (frames 4 to 7)

Hero shows the signed number in the target colour. Strip shows the target word. Sub line shows before and after. The commit line drains over 1200 ms and restarts on every press. On commit the hero returns to HP and the result stays without a toast (the HP number itself is the confirmation). Commits to pools give a 2.5 s toast in the tray only if the pool is not visible.

### 4.2 Rest (frames 8 to 10)

Hold both buttons with nothing pending. From 500 ms a ring labelled REST fills over the dimmed main screen. Release before 1200 ms and nothing happens. At 1200 ms the rest sheet opens.

The sheet has two blocks. SHORT and LONG each list up to three lines of what will change, computed from the pack's rest table against current state, with "+N more" if there are more. The ruleset label from the pack (for example "2014") is shown in the corner as text only. L applies short, R applies long, chord tap or 6 s of nothing cancels. The sheet is the confirm: it is a second deliberate press, made after releasing, on a screen that states the consequences. A whole rest is one undo entry.

Firmware stays rules-agnostic. It executes a table pushed by the web app; it contains no knowledge of editions or classes.

| Rest table operation | Meaning |
|---|---|
| NONE | No change |
| ALL | Set to max |
| ADD n | Add n, capped at max |
| HALF_MAX_MIN1 | Add half of max rounded down, at least 1, capped at max |
| CLEAR | Set to 0 |

Each of HP, temp HP, hit dice and every pool carries one operation for short rest and one for long rest. How the two editions come out of the same table (rules content is from the research notes and partly unverified there; the web app owns it):

| Item | 2014 short | 2014 long | 2024 short | 2024 long |
|---|---|---|---|---|
| HP | NONE | ALL | NONE | ALL |
| Temp HP | NONE | CLEAR | NONE | CLEAR (unverified) |
| Hit dice | NONE | HALF_MAX_MIN1 | NONE | ALL |
| Spell slots | NONE | ALL | NONE | ALL |
| Pact slots | ALL | ALL | ALL (unverified) | ALL |
| Second Wind | ALL | ALL | ADD 1 | ALL |
| Action Surge | ALL | ALL | ALL (unverified) | ALL |

Short rest continues into hit dice (frame 10) only if the pack has hit dice and at least one is left. DICE state: hero is the number of dice to spend, starting at 0. R adds a die, L removes one. The sub line shows what is left and the die ("of 4 - d10+3"); the stat row shows the possible range for the chosen count, computed as count x (1 + bonus) to count x (die + bonus), each die at least 1. The player rolls the real dice from the box. After a 2 s pause the dice are spent and the screen becomes an ordinary pending HEAL with the prompt "enter roll"; the player enters the rolled total with R and it commits like any heal. Zero dice for 4 s, or a chord tap, finishes the rest with no dice.

Long rest applies at once on R and returns to the main screen with a 2.5 s toast ("LONG REST").

### 4.3 0 HP and death saves (frame 11)

When a commit takes HP to 0 the screen becomes DOWN: strip "DOWN" in red, hero "0" in red, empty bar. If the hit exceeded remaining HP the sub line shows the overflow ("12 over") so the player can judge instant death against max HP; the device does not judge. The stat row becomes SAVE with three pips and the first tray row becomes FAIL with three pips. L and R are ignored for 1.5 s so that the tail of a damage count is not read as failed saves.

- L tap: one failed save (pending, commits at 1200 ms; two taps for a critical hit or damage taken while down).
- R: heal, as everywhere. Any heal above 0 leaves DOWN and clears both save rows.
- R then chord tap: the +1 moves to SAVE. A death save success is therefore 2 presses. This is slower than a dedicated button and is the price of plus always meaning health.
- Three successes: strip reads "STABLE", pips stay. Three failures: strip reads "DEAD". Neither locks the device; heal and undo still work.

### 4.4 Temp HP (frames 3 and 7)

Enter a positive number, chord tap once to move it to TEMP. At full HP the number starts on TEMP by default. Shown as "+5 temp" in cyan on the sub line and a cyan bar segment. Damage drains it first. Cleared by the rest table.

### 4.5 Spell slots and class resources (frames 5 and 15)

They live in the tray on the main screen as pools. A pool is spent by L (pending -1) then chord taps until the strip names it; the tray row gets a white outline and the sub line shows "3 > 2". The first pool in the web app's order costs 2 presses, the second 3, and so on; empty pools are skipped. Restoring (for example Arcane Recovery) is R then chord taps. Amounts larger than 1 work the same way (Lay on Hands 7: seven minus steps, then retarget).

### 4.6 Concentration and conditions

Not in round 1. A concentration flag fits the model as a pool with max 1 and no rest operation, which costs no new code, and I recommend the web app offers it. A "CON save DC n" reminder on damage would put a rule in firmware, so it is left out. Conditions are out of scope: they need text and a list, and that is where the clicking came from in v1.

### 4.7 Low battery (frame 14)

Battery glyph is always present. At or below 15 percent the name in the strip is replaced by "BATT 12%" in amber. At or below 5 percent the device shows "CHARGE" for 3 s, saves and deep sleeps. Percent comes from the GPIO4 reading; the divider ratio and the voltage curve are unknown until calibrated, so the thresholds are placeholders.

### 4.8 Bluetooth transfer (frames 12 and 13)

The interface does not depend on the transport; the contract team owns that. What the device shows:

- Advertising: a cyan dot in the status strip. Proposed window: 120 s after every wake or boot, and always while no character is loaded. Reopening the window is sleep then wake. This avoids a menu and is clumsy; see open questions.
- RECEIVING: strip "BLUETOOTH", hero is percent received, bar is progress, the incoming name below. L and R ignored. Chord hold 700 ms aborts. A transfer never interrupts a pending number; the pending number commits first.
- OFFER: after the pack is fully received and verified, the device shows the new name, level, HP and AC, what it replaces, and whether play state is kept (same character id) or reset (different id). R loads, L or 30 s keeps the current character. The physical press also stops a nearby stranger overwriting the box.
- Failure at any point keeps the last good character and shows the error screen.

### 4.9 Sleep and wake

See section 7. Screen off: any press wakes and is consumed. Dimmed: a press brightens and also counts, because the dimmed screen is still readable. Deep sleep: either button wakes through a reboot; the press is consumed. Boot time to the main screen is unknown (never measured).

### 4.10 Errors and empty states (frame 16)

| State | Screen | Exit |
|---|---|---|
| No character | "TURNKEEP", "no character", "open the web app and connect", Bluetooth dot on | Transfer |
| Save failed | Change is rolled back (v1 behaviour kept), red toast "NOT SAVED" | Automatic |
| Transfer failed | "TRANSFER FAILED", reason word (LINK, CHECK, SIZE, VERSION), "kept: Mara Vale" | Any press |
| Pack too new for firmware | "UPDATE BOX" | Any press |
| Pool list too long | First 12 pools load; web app is told | n/a |

## 5. Press counts

A press is one tap, one hold or one chord. Waiting for the 1.2 s commit is not a press but it is real time, so it is listed. Hold counts assume the schedule in 2.3 and that a person can release inside a 160 ms or 280 ms window; that is unproven, so each hold figure is given with its correction taps.

| Action | v1 | Ledger, taps only | Ledger, with hold | Notes |
|---|---|---|---|---|
| Take 7 damage | 9 | 7 | 1 to 3 | Hold L about 1.2 s (lands on 7 in a 160 ms window), 0 to 2 taps to correct. Plus 1.2 s wait. |
| Take 23 damage | 25 | 23 | 3 to 4 | Hold to 25 (2.52 s), R twice. Or hold to 20 (2.24 s), L three times. About 4.5 s in total including the commit wait; 23 fast taps take about the same time. |
| Heal 5 | 8 | 5 | 1 to 2 | Hold R about 0.9 s. |
| Add 5 temp HP | n/a (4 to open editor, plus steps) | 6 | 2 to 3 | Five plus steps then one chord tap. At full HP the chord tap is not needed. |
| Spend a spell slot | 6 | 2 | 2 | L, chord tap. A pool that is k-th in the order costs 1 + k. A level 5 slot on a 9-level caster would cost 6, no better than v1. |
| Short rest | Not possible | 2 | 2 | Chord hold, L. Then hit dice are optional: one press per die and the rolled total as a heal. |
| Long rest | 8 | 2 | 2 | Chord hold, R. |
| Undo a mistake | 4 or more | 1 | 1 | Chord tap after commit. Before commit: step back with the opposite button, or chord hold 700 ms to cancel. |

Arithmetic check for 23: singles reach 10 at 1680 ms; fives give 15 at 1960, 20 at 2240, 25 at 2520. Release between 2520 and 2800 ms leaves 25; two R taps give 23. Three presses.

## 6. What the device needs in the character data

For the contract team. The device needs far less than the full sheet.

| Field | Type and bound | Used for |
|---|---|---|
| character_id | Stable id | Keep or reset play state on a new push |
| name | Text, device shows first 11 characters | Strip, offer screen |
| summary | Text up to 24 characters ("Elf Eldritch Knight 4") | Offer screen only |
| level | 1 to 20 | Offer screen |
| ruleset_label | Text up to 4 characters ("2014") | Rest sheet corner. Never interpreted. |
| hp_max | 1 to 999 | Hero, bar |
| stat cells | Two cells, each a label of 2 characters and a value up to 3 characters | Stat row. Cell 1 is AC by convention. |
| pools | Up to 12, in display order. Each: id, label (6 characters), short label (2 characters), max 1 to 99, short-rest operation, long-rest operation | Tray, retarget cycle, rest |
| hit dice | Count max, die size, flat bonus per die, short and long operations | Short rest dice step. Multiclass with mixed dice: unknown how to show; round 1 supports one die size. |
| hp rest ops, temp rest ops | One operation each for short and long | Rest |
| display prefs | Brightness 1 to 5, dim and sleep times | Power |

Play state stays on the device and is not in the pack: HP, temp HP, remaining count per pool, hit dice left, death save successes and failures, undo ring, sequence number. A re-push of the same character id keeps play state and clamps it to the new maximums. Text needs ASCII plus the minus sign and the right arrow in the font set; the device draws check, cross, battery and chevron as graphics.

Not needed by this interface: ability scores, skills, spell lists, attacks, features text.

## 7. Power behaviour

No current has ever been measured on this board, so no runtime figure is claimed. The states are designed so the power team can measure each one.

| State | Enters after | Backlight | CPU and radio | Leaves on |
|---|---|---|---|---|
| ACTIVE | Any press | User brightness (PWM on GPIO38, new) | Running | 20 s idle |
| DIM | 20 s idle | About 10 percent duty, still readable in a dim room | Running, Bluetooth only inside its window | Press (counts as input), or 5 min idle |
| SCREEN OFF | 5 min idle | Off | Light sleep with button wake | Press (consumed) or 30 min |
| DEEP SLEEP | 30 min idle, or 3.5 s chord, or battery at 5 percent | Off, panel power low | Deep sleep, v1 sequence kept | Either button, full reboot |

The glance promise ("look down and see HP") only holds in ACTIVE and DIM. Whether a 500 to 700 mAh cell can hold DIM for a whole session is unknown; if it cannot, the 5 minute figure drops and the first press after a long gap is spent on waking. Light sleep with GPIO wake on these two pins is a standard ESP32-S3 feature but is unverified on this board. All play state is saved on every commit, so any sleep or power loss loses at most an uncommitted pending number.

## 8. Changes to the existing firmware, by file

Paths are under `firmware/`. This is a list of what changes, not a task plan.

| File | Change |
|---|---|
| `boards/tdisplay-s3/main/button_filter.c`, `.h` | Replace the press, long and sleep-chord events with the gesture set in section 2: step (with size), chord tap, chord hold progress, cancel, rest, sleep. Keep it a pure sampled function so it stays host-tested. Largest single change. |
| `boards/tdisplay-s3/main/bsp_buttons.c`, `.h` | Poll at 10 ms. Name the buttons left and right for portrait. Callback carries the new events. |
| `boards/tdisplay-s3/main/bsp_display.c`, `.h` | Portrait 170 x 320, gap moved to X. Mirror flags are unknown until tried on glass (the v1 review found the comment and code disagree). Backlight becomes PWM. |
| `boards/tdisplay-s3/main/main_character.c` | Portrait rotation, new event mapping, idle timers for dim, screen off and deep sleep, battery read on GPIO4, hooks for the transfer service. |
| `apps/character/core/character_core.c`, `.h` | State grows: pool array, hit dice, death saves. New pure functions: apply signed amount to a target, rest by table, undo ring of 8 snapshots with coalescing. The pending number and target cycle also live here as a pure reducer so the whole grammar is host-testable. |
| `apps/character/core/test_character_core.c` | Tests for all of the above, including the split-commit and 0 HP cases in section 9. |
| `apps/character/character_app.c` | The 11 views and their menus are removed. One screen with overlays (ring, sheet, dice, down, offer, receiving, toasts). Render functions rewritten for portrait bands. |
| `apps/character/include/character_pack_generated.h` | Removed as the source of truth. A runtime pack struct replaces the macros. Mara Vale stays as a built-in fixture for the simulator. |
| `os/trevos/include/trevos_theme.h` and font sources | New bitmaps: mono bold 104, 90 and 64 (digits, plus, minus only); sans bold 20; sans regular 20 and 22. Add the minus sign and right arrow glyphs. Flash cost is unmeasured; estimate under 150 KB. |
| `os/trevos` app contract | v1 maps buttons to turn, commit and back. Ledger needs timed gestures, so the contract needs a gesture event or the character app must own input directly. Decision for the task plan. |
| `sim/stubs/sim_buttons.c`, `sim/sim_main.c` | The simulator takes finished events from stdin today, with no timing. It needs raw timed input (left down, left up, right down, right up, wait n ms), a virtual clock for scripted runs, and real key down and up in the SDL window. Without this none of section 9 can be tested. |
| `tools/character/dev.py`, tests | Validate the v2 pack and emit the fixture the simulator loads. |
| New: pack store, transfer service, battery gauge | Owned by the contract and power work; the interface only needs their status. |

## 9. Top five risks and how to test each in the simulator

All five need the timed-input simulator described above first.

1. **The commit pause is wrong.** Too short splits a count into two entries or, at 0 HP, turns the tail of a hit into failed saves. Too long feels laggy. Test: record real tapping (keyboard in the SDL window) for 20 damage entries each at COMMIT 900, 1200 and 1500 ms; log split commits and time to commit. Scripted host tests: every split of 7 damage into two entries inside COALESCE gives the same state and one undo entry as a single entry; a split across 0 HP inside DOWN_LOCKOUT records no failed save.
2. **Chord detection misfires.** A sloppy chord becomes a stray plus or minus 1, or fast alternating taps become a false undo. Test: table-driven host test of the filter with the second button offset from 0 to 600 ms in 10 ms steps, asserting chord below 400 ms and no step left behind; fuzz 10,000 random two-button traces and assert no step is ever applied during a chord. Then a hand test: 30 intended chords and 30 fast alternations, count misreads.
3. **Retargeting is not discovered, or a spend lands on HP.** If the player forgets the chord tap, a slot spend commits as 1 damage. Test: script each target cycle and compare screenshots (SIM_SHOT) of strip word and outline; hand test with someone who has not read this spec, five tasks (spend a slot, spend Second Wind, add temp HP, death save success, undo), count wrong commits and whether the hint bar was enough.
4. **Hold acceleration overshoots.** If people cannot stop on a value, hold saves nothing over tapping. Test: in the SDL simulator enter 7, 12, 23 and 38 ten times each by hold; record presses, time and overshoot. Compare REPEAT_1 at 120, 160 and 200 ms. Pass mark proposal: median 4 presses or fewer for 23.
5. **The layout does not fit or is not legible.** Three-digit HP, long names, six pools, and the 20 px floor on real glass. Test: render every state at 170 x 320 with worst-case data (HP 188 of 188, pending -123, name of 11 wide letters, 6 pools, 5 pips) and check no label is clipped; view screenshots at true size (22.6 x 42.6 mm) from 60 cm. Glass-only items the simulator cannot prove: rotation flags, real contrast when dimmed, colour of amber against red.

## 10. Self-score

| Criterion | Score | Why |
|---|---|---|
| Glanceability | 8 | HP at 104 px, AC, one more stat and up to six pools on one screen with no paging. Loses points for hiding HP during a pending entry and for high-level casters whose pools overflow. |
| Speed | 8 | Damage and heal need no navigation and no confirm; rest is 2 presses. Loses points for the 1.2 s commit wait and because 23 damage is not faster in seconds than 23 taps. |
| Learnability | 6 | Minus and plus are obvious. The both-button tap meaning undo at rest but "next target" while pending is one overloaded gesture, and rest is a hidden hold. The hint bar helps; a first-run card is needed. |
| Error recovery | 8 | Step back before commit, cancel hold, one-press undo of up to 8 entries that survives sleep, rest as a single undo entry. No redo. |
| Scope | 7 | One screen and one reducer, but the button filter is a rewrite and the simulator needs timed input before anything can be tuned. Conditions and concentration reminders are deliberately left out. |

## 11. Open questions for Trevor

1. Rest is a both-button hold and then minus for short or plus for long, not a long press on one button. Is that acceptable, given a single-button hold is needed for fast damage?
2. A death save success costs 2 presses because plus always means healing. Would you rather plus at 0 HP meant "success" and healing took the extra press?
3. Bluetooth is discoverable for 120 s after waking, with no menu item to reopen it. Is "sleep and wake it to pair" acceptable, or should the rest sheet carry a third entry?
4. Should the second stat cell beside AC be spell save DC, speed or initiative by default?
