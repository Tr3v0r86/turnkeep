# Focus Ring: device interface spec (Turnkeep v2, round 1)

Status: design only, 2026-12-24. Nothing here is built, simulated or tried on glass. Every timing is a proposal to tune in the desktop simulator. Example character is the synthetic Mara Vale (Elf Eldritch Knight 4, 40 HP, AC 18). Screen frames are in `screens.svg` in this folder.

Thesis of this document: one screen, one rule ("minus and plus edit the highlighted number"), and a highlight that always goes home to HP, gives the most capable interface without bringing back the clicking.

## 1. Concept

The device has one main screen. HP is the hero number and is the home position of a focus highlight. Minus and plus always edit whatever is highlighted, and a single-button hold is always auto-repeat, in every state. Pressing both buttons together briefly moves the highlight to the next value (slots, class resources, temp HP) and the highlight returns to HP by itself 4 seconds after the last press, so every action starts from the same place and can be done by count without looking. Holding both buttons opens one small menu that holds everything rare: short rest, long rest, undo, sleep. At 0 HP the same screen flips into death-save mode. There are no pages, no lists and no back button.

Three things changed from the concept sketch in the research note, each to cut presses:

1. Hit dice are not a stop on the ring. They only change during a rest, so they live in the rest screen. This removes one stop from every lap.
2. The ring order is data in the character pack. The web app default is HP, then slots and resources, then temp HP last, because spending a slot or a resource happens many times a session and gaining temp HP is rare for most characters.
3. Rest is a chooser plus one confirm screen, not a wizard. Hit dice to spend is a stepper on the short rest screen itself.

## 2. Interaction grammar

Buttons: with USB at the bottom the two board buttons sit under the glass, left and right. Left is minus, right is plus. Which of BOOT (GPIO0) and KEY (GPIO14) is left in portrait is unknown until the board is held in hand; the BSP maps them.

A "press" in this document means one press and release of one button, or of both together, whether short or long.

### 2.1 Gestures and timings

| Gesture | Definition | Timing (ms) |
|---|---|---|
| Tap | One button down then up | Step fires on release, or at 100 if still held |
| Hold | One button kept down | Repeat starts at 450 after press-down |
| Hold, phase 1 | Steps of 1 | One step every 150, for 8 steps |
| Hold, phase 2 | Jumps to the next multiple of 5, then steps of 5 | One step every 350 |
| Chord tap | Both down within 100 of each other, both up before 400 | Fires on release |
| Chord hold | Both down within 100, kept down | Progress ring drawn from 400, fires at 1200 |
| Chord hold, abandoned | Released between 400 and 1200 | No action at all |
| Chord guard | After any chord, input is ignored until both buttons are up and stable | 100 (v1 value kept) |
| Late second button | Second button arrives more than 100 after the first | Repeat stops, no new events until both are up (v1 behaviour kept). Steps already shown stay pending. |
| Commit | Pending change is applied and saved after no input | 1500 |
| Focus home | Highlight returns to HP after no input | 4000 |
| Poll and debounce | Unchanged from v1 | 20 poll, 100 release-stable |

The hold conflict is resolved by a hard rule: a single-button hold is auto-repeat and never anything else. Rest, undo and sleep are reached only through the two-button chord hold. No gesture depends on a double-tap, so taps never wait on a double-tap window.

Hold timeline from zero, by the table above (arithmetic, not measured):

| Value shown | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 15 | 20 | 25 | 30 | 40 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ms after press-down | 100 | 450 | 600 | 750 | 900 | 1050 | 1200 | 1350 | 1500 | 1650 | 2000 | 2350 | 2700 | 3050 | 3750 |

Repeat stops by itself at three walls: when the pending change steps back to zero, when a heal reaches max HP, and when damage reaches HP plus temp HP. So "heal to full" and "cancel what I just entered" are each one hold with no need to release on time.

### 2.2 Gesture by state

| State | Tap minus or plus | Hold minus or plus | Chord tap | Chord hold 1200 ms | No input |
|---|---|---|---|---|---|
| Main, focus HP, nothing pending | Start pending HP change of 1 (minus is damage, plus is heal) | Auto-repeat the pending change | Focus to next ring stop | Open hold menu | Dim at 20 s, sleep at 10 min |
| Main, HP change pending | Step the pending change; the opposite button steps it back | Auto-repeat; stops at zero and at the walls | Commit now, then focus to next stop | Commit now, then open hold menu | Commit at 1500 ms |
| Main, focus on slot, resource or temp HP | Step that value by 1, shown at once, pending | Auto-repeat within 0 to max (temp HP 0 to 99) | Commit, focus to next stop; after the last stop, back to HP | Commit, open hold menu | Commit at 1500 ms, focus home at 4000 ms |
| Hold menu | Minus opens short rest, plus opens long rest | Same as tap (fires at 100 ms) | Undo the last commit, return to main | Save and sleep | Close at 4000 ms, nothing changed |
| Short rest | Step hit dice to spend, 0 to available | Auto-repeat | Back to main, nothing changed | Confirm the rest | Back to main at 10 s, nothing changed |
| Long rest | Ignored | Ignored | Back to main, nothing changed | Confirm the rest | Back to main at 10 s, nothing changed |
| 0 HP, focus on saves | Minus adds one failure, plus adds one success, applied at once | No repeat (one mark per press) | Focus to HP so plus can heal; chord tap again returns to saves | Open hold menu | Stays; focus home is the saves |
| 0 HP, focus on HP | Plus starts a pending heal; minus ignored | Auto-repeat on plus | Focus to saves | Open hold menu | Commit at 1500 ms; if HP is above 0 death mode ends |
| Transfer request | Minus refuses, plus accepts | Same as tap | Ignored | Ignored | Refuse at 30 s |
| Transfer running | Minus cancels (old character kept); plus ignored | Same as tap | Ignored | Ignored | Fails at the protocol timeout set by the contract |
| Dimmed | Brightens and counts as a normal press | Normal | Normal | Normal | Sleep at 10 min |
| Deep sleep | Either button wakes; the wake press is consumed (v1 behaviour, full reboot) | n/a | n/a | n/a | n/a |
| Error banner showing | Normal; the banner clears on the next press | Normal | Normal | Normal | Banner clears at 5 s |

Chord tap means "next" everywhere on the main screen, and "leave without doing it" on the rest screens. Chord hold is the only gesture that confirms anything that resets values. To do a rest the chord must be held, released and held again; one continuous hold cannot both open the menu and confirm.

## 3. Main screen layout

Portrait 170 x 320. True black background (#000000). The panel is an LCD, so black does not save power; it is there for dim rooms. Text is warm off-white. Type is IBM Plex, already in the repo. The smallest text anywhere is 20 px.

### 3.1 Pixel bands

| Band | y range (px) | Height | Content | Type |
|---|---|---|---|---|
| Status strip | 0 to 28 | 28 | Short name (up to 10 characters) left; battery icon 24 x 13 right; banners replace the name | Sans bold 22, muted |
| HP hero | 28 to 136 | 108 | Current HP, or the pending change with its sign | Mono bold 104 for one or two glyphs, 90 for three |
| HP sub line | 136 to 162 | 26 | "/ 40" left; "TEMP 5" right when temp HP is above 0 or focused; during a pending change the whole line reads "33 → 26" | Sans bold 22 |
| HP bar | 162 to 176 | 14 | Bar 154 x 8 at y 166, rounded; length is HP over max | none |
| Glance row | 176 to 210 | 34 | Two pack-chosen stats, for Mara "AC 18" and "DC 13" | Label sans bold 22 muted, value sans bold 28 |
| Ring rows | 210 to 288 | 78 | Three rows of 26 px: label left (up to 8 characters), pips right (12 px dots on a 16 px pitch) for max of 4 or less, "3/5" text for more | Sans bold 22 |
| Rule and commit line | 288 to 292 | 4 | 1 px rule; a 2 px amber line drains across it during the 1500 ms commit wait | none |
| Hint bar | 292 to 320 | 28 | Minus glyph at x 17, plus glyph at x 153, name of the focused value in the centre | Glyphs 26, label sans bold 22 |

Width arithmetic: Plex Mono advances 0.6 em per glyph. Three glyphs at 90 px are 3 x 54 = 162 px, inside 170. Two glyphs at 104 px are 2 x 62.4 = 125 px. Three glyphs at 104 would be 187 px and do not fit, which is why three-glyph values ("100", "-23") drop to 90. Four glyphs do not fit at a hero size, so max HP is limited to 999 and one pending change to 99. Both limits are scope decisions, not rules.

Button alignment: the buttons are nominally 18.1 mm apart and the active area is 22.6 mm wide at 170 px, so 18.1 mm is 136 px. Centred, that puts the buttons under x 17 and x 153, where the minus and plus glyphs are drawn. This rests on nominal board data and assumes the active area is centred on the button pair; measure before relying on it.

New fonts needed: Plex Mono bold at 104 and 90, digits plus minus and plus signs only. Estimated flash cost about 28 KB and 21 KB at 4 bpp uncompressed (12 glyphs x 62 x 76 px x 0.5 byte, and 12 x 54 x 66 x 0.5); estimate only. Sans bold 22 and 28 already exist; a sans bold 20 would be a third new font and is avoided by using 22 as the working minimum.

### 3.2 Colour and HP bands

| Role | Colour | Note |
|---|---|---|
| Background | #000000 | |
| Text | #EDE7DA | v1 carbon text token |
| Muted text | #8A8378 | v1 carbon muted token; about 5.5:1 on black (my calculation, unverified) |
| Healthy, HP above 50 percent | Hero off-white, bar green #7FB069 | Green is a proposal; the v1 green token is too dark on black |
| Bloodied, HP above 25 and up to 50 percent | Hero and bar amber #E0A24E | v1 amber token |
| Critical, HP above 0 and up to 25 percent | Hero and bar red #E94F35 | v1 coral token |
| Down, HP 0 | Death-save layout | Section 4.2 |
| Temp HP | #8FB4D9 | Proposal |
| Focus ring | 2 px off-white rounded outline | Drawn only when focus is not on HP |
| Spent pip | 1.5 px outline #5A554C | Filled pips are amber |

Colour is never the only signal: bar length carries the band, and the band thresholds are exact (Mara: 21 to 40 healthy, 11 to 20 bloodied, 1 to 10 critical). No ring is drawn while focus is on HP, so a visible ring always means "you are away from home", and the hint bar always names what the buttons will change.

### 3.3 Dim-room behaviour

Active backlight is a proposal of 60 percent, dim level 15 percent; both need choosing on glass in a dark room. The layout does not change when dimmed, so the box stays glanceable without touching it.

## 4. Other states

### 4.1 Damage or heal in progress

The hero shows the signed pending change in the colour of its direction (red for damage, green for heal). The sub line shows before and after, for example "33 → 26". The bar shows the after length with the lost part outlined. The commit line drains over 1500 ms. Damage is taken from temp HP first, then HP (v1 reducer behaviour kept). On commit the change is saved; if the save fails the change is rolled back and a "NOT SAVED" banner shows (v1 behaviour kept).

### 4.2 0 HP and death saves

When a commit leaves HP at 0 the screen flips: hero "0" in red, the glance row is replaced by the heading "DEATH SAVES", and the ring rows are replaced by a Pass row and a Fail row of three 20 px pips each. Minus marks a failure, plus marks a success, one per press, applied and saved at once. Damage taken while down is entered as a failure tap (two taps for a critical hit); the device does not ask which. Three successes show "STABLE" and clear the marks. Three failures show "DEAD". From either, chord tap moves focus to HP so plus can heal, and the hold menu still offers undo. Any commit that leaves HP above 0 ends death mode and clears the marks. A natural 20 is entered as chord tap, plus (heal 1). The counts of 3 and 3 come from the pack; a pack with no death-save block never enters this mode and simply shows 0.

Honest limit: in death mode minus and plus mean different counters, so "opposite button steps back" does not apply. A wrong mark is fixed with undo (2 presses).

### 4.3 Temp HP

Temp HP is a ring stop. When focused, the sub line shows "TEMP 0" with the ring around it and the hint bar reads "Temp". Minus and plus set the value directly; plus from 0 with a hold reaches 5 at 900 ms. The value replaces the old one (5e temp HP does not stack, and the player decides which to keep). When temp HP is 0 and not focused, nothing is drawn.

### 4.4 Spell slots and class resources

Each ring row is one pool: a slot level, a pact pool or a named resource. Minus spends one, plus restores one. The pip changes at once and commits after 1500 ms. Three rows are visible. If the pack has more than three pools the row window scrolls to keep the focused row visible, and a small "2/6" position marker replaces the centre of the rule line. Honest limit: a level 9 wizard has five slot levels plus at least one resource, so only half the pools are visible at a time and the fifth-level slot is 5 chord taps from HP. The web app orders the ring (most used first) and may leave pools off the ring.

### 4.5 Rest

Chord hold opens the hold menu (frame 6): minus is short rest, plus is long rest, chord tap is undo (the line names what will be undone, for example "Undo -7 HP"), chord hold is sleep. The menu closes itself after 4000 ms with a visible drain bar.

Short rest (frame 7) is one screen: a hit-dice stepper starting at 0 ("2 of 4 d10"), a line that tells the player what to roll ("Roll 2d10+6", built from the pack's die size and per-die bonus), and the list of pools that will reset. Chord hold confirms: the listed pools reset by the pack's short-rest amounts, the hit dice are deducted, and the device returns to main with focus on HP. The player rolls the real dice from the box and enters the total with plus, the same gesture as any heal. The device never rolls dice and never computes the healing.

Long rest (frame 8) is one summary screen built from pack data: HP after, slots, pools that reset, hit dice regained, temp HP cleared. Chord hold confirms. If the pack sets a minimum HP to start a long rest and HP is below it, the hold menu shows the long rest line greyed with "needs 1 HP".

2014 and 2024 differences are carried entirely by the pack. Examples the firmware must be able to express without knowing the edition: long rest regains all hit dice (2024) or half the total, minimum 1 (2014); a pool regains all uses or a fixed number of uses on a short rest; a long rest needs at least 1 HP (2024). These rule statements come from the research note, parts of which are marked unverified there; the web app team owns their correctness.

Every rest is one undo entry.

### 4.6 Concentration and conditions

Concentration: included as an optional ring row, only if the pack asks for it. It is a single on or off pip. While it is on, each committed damage shows a 4 second banner in the status strip, "CON SAVE DC 11", computed from pack numbers (floor, divisor, optional cap). This is the first thing to cut if scope is tight.

Conditions: not included. A condition list needs a picker, and a picker is the menu tree this design exists to remove.

### 4.7 Low battery

The battery icon is always in the status strip. At or below 15 percent it turns amber and the strip shows "BATTERY 15" for 3 seconds after each wake. At or below 5 percent the device shows a full-screen "CHARGE" card for 2 seconds, saves and sleeps. Percent comes from the GPIO4 voltage through a lookup that does not exist yet; the divider ratio, the curve and whether the reading is valid on USB power are all unknown. Until calibrated, show three coarse levels rather than a number.

### 4.8 Bluetooth transfer

The device never initiates. When a phone connects and asks to send, and no change is pending, the screen shows "Load new sheet?" with the sender's character name, minus to refuse and plus to accept. A physical accept is the pairing confirmation. While receiving (frame 10) the screen shows the name, a progress bar, a percent and "Old sheet stays until verified"; minus cancels. On success it shows "Loaded" for 2 seconds and goes to main. If the incoming pack has the same character id, play state is kept and clamped to the new maxima; otherwise play state starts full. On any failure the last good character stays active and the error banner says so. With no character stored, the screen shows the device's Bluetooth name and "Send a sheet from the web app". The fallback route (file or USB) is the contract team's decision; this spec only needs the same accept and progress screens to apply to it.

### 4.9 Sleep and wake

Dim after 20 s without input. Deep sleep after 10 minutes without input (the web app may set 5 to 30), never while a change is pending or a transfer is running. Manual sleep is chord hold, then chord hold again in the hold menu. State is saved on every commit, so sleep loses nothing. Either button wakes; wake is a full reboot to the main screen and the wake press is consumed, as in v1. Boot time to a usable screen is unknown.

### 4.10 Errors

| Error | What the player sees | What happens |
|---|---|---|
| Save failed | Red "NOT SAVED" in the status strip for 5 s | Change rolled back (v1 behaviour) |
| Pack fails its check at boot | "Sheet damaged, using last good" | Last good pack activated; if none, the no-character screen |
| Transfer failed or cancelled | "Transfer failed, kept Mara Vale" | Nothing changed |
| Pack format newer than firmware | "Update the box" | Pack refused |
| Crash or watchdog reset | Normal boot | State is whatever was last committed |

## 5. Press counts

Starting from the main screen, awake, focus on HP. Add one press if the device is in deep sleep. "Wait" is the 1500 ms auto-commit and costs no press. v1 figures are from the brief.

| Action | v1 | Focus Ring, best | Focus Ring, typical | Focus Ring, worst sensible | How (typical) |
|---|---|---|---|---|---|
| Take 7 damage | 9 | 1 | 3 | 7 | Hold minus to 5 (0.9 s), tap, tap, wait. Best is one hold released on 7; the release window is 150 ms, so expect to miss by one and fix it with one tap. Worst is seven taps. |
| Take 23 damage | 25 | 3 | 3 | 5 | Hold minus to 25 (2.7 s), plus, plus, wait. Or hold to 20 and tap minus three times (4). |
| Heal 5 | 8 | 1 | 2 | 5 | Hold plus, release on 5 (0.9 s), one tap if it overshot. |
| Add 5 temp HP | n/a | 2 | 5 | 9 | Default ring for Mara (temp last): chord tap x 4, hold plus to 5. With temp placed second in the ring: chord tap, hold plus (2). The brief lists v1 as n/a; the v1 firmware review shows a temp HP editor that I count at about 9 presses, unverified. |
| Spend a spell slot | 6 | 2 | 2 | 3 | Chord tap, minus, wait. 3 if the pack puts temp HP second. More for higher slot levels: one extra chord tap per level. |
| Short rest | not possible | 3 | 5 | 7 | Chord hold, minus, chord hold with no hit dice (3). With 2 hit dice: chord hold, minus, plus, plus, chord hold (5), then enter the rolled total as a normal heal (1 to 3 more). |
| Long rest | 8, no confirm | 3 | 3 | 3 | Chord hold, plus, chord hold. Two of the three are deliberate 1.2 s holds. |
| Undo a mistake | 4+ | 1 | 2 | 2 | Before commit: hold the opposite button, it stops at zero (1). After commit: chord hold, chord tap (2). |
| Check AC | 0 to 2 | 0 | 0 | 0 | Always on the main screen. |

Does this bring the clicking back? An illustrative session, with a mix I have assumed (12 hits averaging 9 damage, 4 heals averaging 6, 6 slot or resource uses, 1 short rest, 1 long rest, 1 undo):

- v1: 12 x 11 + 4 x 9 + 6 x 6 + 8 + 4 = 216 presses, and the short rest cannot be done.
- Focus Ring, typical column: 12 x 3 + 4 x 2 + 6 x 2 + 5 + 3 + 2 = 66 presses.

The mix is an assumption, not data. The honest weak spots are temp HP on the default ring and high slot levels for full casters. A simpler rival with no ring will match these numbers on HP and rests; this design's claim is that it also covers slots, resources, temp HP and death saves without a second page.

## 6. What the device needs in the character data

Static pack (pushed by the web app, never changed by the device):

| Field | Use | Limits the UI imposes |
|---|---|---|
| Character id, content hash, format version | Keep or reset play state on a new push | |
| Short name | Status strip | 10 characters |
| Max HP | Hero, bar, bands | 1 to 999 |
| Glance stats | Glance row | Up to 2, label up to 3 characters, value up to 3 characters |
| Pools | Ring rows: id, label, max, pip or number style | Label 8 characters, max 99 |
| Ring order | List of stop ids, starting with HP; may include temp HP and concentration | Recommended at most 7 stops |
| Hit dice | Rest screen: die size, count, per-die bonus | One die type in round 1; multiclass with mixed dice is not handled |
| Short rest rule | Per pool: reset to full, or regain N | |
| Long rest rule | HP to full or not, clear temp HP, per-pool reset, hit dice regain (all, or a fraction with a minimum), minimum HP to start, clear death saves | |
| Death saves | Counts for success and failure, or absent | |
| Concentration | Absent, or floor, divisor, cap | |
| Settings | Sleep minutes, brightness levels | |

Play state (owned by the device, saved on every commit, never overwritten by a push of the same character): HP, temp HP, remaining count per pool, hit dice remaining, death-save marks, stable or dead flag, concentration flag, undo log of the last 8 commits, sequence number.

The firmware holds no rules: no class names, no edition switch, no slot tables. It applies the reset lists it is given.

## 7. Power behaviour

No current has ever been measured on this board, so no runtime is claimed. The budget arithmetic: a 600 mAh cell at 80 percent usable gives 480 mAh, so a 6 hour session needs an average draw of 80 mA or less (480 / 6). Whether a dimmed backlight, an idle CPU and Bluetooth advertising fit under 80 mA is unknown and is the first bench measurement to take.

| Behaviour | Proposal |
|---|---|
| Backlight | PWM on GPIO38: 60 percent active, 15 percent after 20 s idle, off in sleep |
| CPU | Lower clock and automatic light sleep between frames; no animation while idle, so the screen is static and no redraw runs |
| Bluetooth | Advertise slowly whenever awake so a push needs no device gesture. If measured cost is too high, fall back to advertising only for 2 minutes after wake and after the hold menu is opened |
| Idle sleep | Deep sleep at 10 minutes idle, configurable 5 to 30 |
| Saves | One flash write per commit, not per press |
| On USB power | Never deep sleep; stay dimmed |

## 8. Firmware changes by file

Paths are under `firmware/`. This is a design list, not a task plan.

| File | Change |
|---|---|
| `boards/tdisplay-s3/main/button_filter.c`, `.h` | New event set: step (with repeat count and phase), chord tap, chord hold progress, chord hold. Add time-based repeat at 450, 150 and 350 ms. Keep the 100 ms chord window, the release guard and the late-second-button suppression. Remove the single-button long event and the 2000 ms sleep chord. Stays pure and host-tested. |
| `boards/tdisplay-s3/main/bsp_buttons.c`, `.h` | Expose left and right instead of BOOT and KEY; mapping set for portrait. |
| `boards/tdisplay-s3/main/bsp_display.c`, `.h` | Portrait 170 x 320, gap moved to X, mirror flags found on glass. Backlight moves from on or off to PWM. |
| `boards/tdisplay-s3/main/main_character.c` | Idle timers (dim, sleep), battery read on GPIO4, wake handling kept, hand-off points for the transfer task. |
| `apps/character/core/character_core.c`, `.h` | State grows from five fields to: pools array, hit dice, death saves, flags. New pure operations: begin, step and commit a pending change on any field; apply a rest from a rule table; mark a death save; undo from an 8-entry log. Existing damage, heal and temp rules kept. |
| `apps/character/core/test_character_core.c` | Tests for each new operation, the three repeat walls, both rest rule shapes, death mode entry and exit, undo of a rest. |
| `apps/character/character_app.c` | Rewritten: one screen and the four overlays (hold menu, short rest, long rest, transfer). The 11 views and the list cursor go. Rendering reads a runtime pack struct. |
| `apps/character/include/character_pack_generated.h` | Retired as the source of truth. Replaced by a runtime pack struct and loader (new files); a generated Mara Vale pack remains only as the simulator and test fixture. |
| `os/trevos/include/trevos_theme.h` and font sources | Add Plex Mono bold 104 and 90 (digits and signs); dark palette tokens for this face. Whether the TrevOS launcher still wraps the app is unknown to me; the box should boot straight to the main screen. |
| `sim/stubs/sim_buttons.c`, `sim/sim_main.c` | Two keys with real hold timing and a both-keys chord; scripted input playback with millisecond timestamps; frame dump to image for the screen checks in section 9. |
| `tools/character/dev.py`, `schemas/character/` | Produce and validate the v2 pack for the fixture. The format itself belongs to `v2/contract/`. |
| `boards/tdisplay-s3/sdkconfig.defaults`, `partitions.csv` | Bluetooth and pack storage. Owned by the contract and firmware plan; listed because this UI depends on them. |

## 9. Top five risks and simulator tests

| # | Risk | Test in the desktop simulator | Pass mark (proposal) |
|---|---|---|---|
| 1 | Hold overshoot: people cannot release on the right number at 150 ms per step, so the hold saves nothing | Timed trial: 20 random amounts from 1 to 40 entered by a person on the keyboard; log presses, time and committed value. Repeat with 120, 150 and 200 ms steps and 300, 350 and 450 ms jumps | Median 4 presses or fewer; wrong committed value under 5 percent |
| 2 | Mode slip: the player presses minus meaning damage while focus is still on a slot row | Scripted and human trial of interleaved tasks (spend slot, then damage after a random gap of 1 to 6 s); count edits that landed on the wrong field. Compare focus-home at 3000, 4000 and 6000 ms | Wrong-field edits under 2 percent, each one fixable by undo |
| 3 | Commit timing: 1500 ms commits before a slow counter finishes, or feels laggy | Log gaps between taps inside one entry during trial 1; replay scripts with gaps up to 1400 ms and assert one commit, and with 1600 ms and assert two | 99 percent of human gaps under 1500 ms; replay assertions pass |
| 4 | Chord detection: thumbs land more than 100 ms apart and a chord turns into a stray step, or a fast alternate tap is read as a chord | Scripted sweeps of the offset between the two keys from 0 to 250 ms in 10 ms steps, asserting the event produced; property test that a failed chord never changes state | No state change from any failed chord. The 100 ms window itself can only be judged on the real buttons; the simulator cannot test thumb reach across 18 mm |
| 5 | Ring length and the three-row window for full casters | Load a synthetic level 9 wizard pack (five slot levels, one resource, temp HP); count presses to spend each level; dump frames and check no label is clipped and the focused row is always visible | Any pool reachable in 6 chord taps or fewer; no clipping in the frame dumps |

Not testable in the simulator at all: legibility at 40 to 70 cm, the chosen brightness levels, button feel through the case, wake time, and every power number.

## 10. Self-score

| Criterion | Score out of 10 | Why |
|---|---|---|
| Glanceability | 8 | HP at 104 px, band by colour and bar length, AC always shown, three pools visible. Loses points because more than three pools scroll and the pending view hides current HP behind the change (it is still on the sub line). |
| Speed | 8 | Any HP change in about 3 presses, rests in 3, slot in 2. Loses points on temp HP (5 on the default ring) and on high slot levels. |
| Learnability | 6 | One rule for minus and plus and one for holding. But the chord is invisible until taught, chord tap means "next" on main and "back" in rest screens, and death mode changes what the buttons mean. A simpler rival will score higher here. |
| Error recovery | 8 | Opposite button before commit, a named undo 2 presses away after it, 8 entries deep and saved, rests undoable, failed saves roll back. Loses points because death-save marks cannot be stepped back directly. |
| Scope | 5 | This is the largest of the interface concepts: new button filter events, a wider reducer, a rest rule interpreter, death mode and a scrolling row window, all on top of the runtime pack and Bluetooth work that every concept needs. Concentration should be cut first, the row window second. |

## Open questions for Trevor

1. Temp HP position: last in the ring (slot spend is 2 presses, temp HP is 5) or second (slot spend 3, temp HP 2)? It is a per-character setting either way; this picks the default.
2. Is it acceptable that the device never computes short-rest healing and asks you to roll the real dice and enter the total?
3. Can both buttons be pressed together comfortably through the v2 case? The whole design rests on the chord, and only the case team's button caps can answer it.
