# Round 3 specification

Status: design and build plan, 2026-12-25, revised the same day after review. Nothing here is built and nothing has run on a board. It extends `CHARACTER-PACK-V2.md` ("pack document"), `TRANSFER-PROTOCOL.md` ("protocol"), `VECTORS.md` and `PARTY-LINK.md` ("party link"). Hex, CRCs and text widths below were computed on the PC (the beacon code first reproduced party link P1). Times, currents and anything about the radio or panel are estimates and say so.

Thesis: the box gets three small new screens (tools, dice, rest question) and one new reading of an old gesture. Everything else is drawn on screens that already exist, and every contract change is one an old app or old box can ignore.

"Must" is binding. All integers are little-endian. Minus is left, plus is right. "Tap" is under 400 ms, "hold" is 400 ms or more.

## 1. Decisions first

| # | Decision | Why |
|---|---|---|
| X1 | One both-hold ladder everywhere: 1200 ms rest sheet, 2400 ms party, 3000 ms off. Off comes only after a warning on the screen in that same hold | Keeps party link L6 and the owner's 3 s off, and nobody switches the box off without seeing it coming |
| X2 | A new Tools page, reached from pools by **hold plus** | The only spare gesture near the main screen. No new gesture on the main screen, where every press changes HP |
| X3 | Portrait is shown as the resting face when the screen dims | The working screens have no room; the next press only wakes the box, so it costs no gesture |
| X4 | Portrait is object 4: 128 x 128 RGB565, 32,784 bytes, kept in the unused `assets` partition | No partition change, no erase, no image decoder |
| X5 | One new frame pair, SETUP, tells the app what the box supports and sets the DM role | HELLO_ACK and `caps` stay as they are, so no golden transcript changes |
| X6 | Party extras use two spare flag bits and the reserved byte of beacon version 1 | Same 52 bytes, same version |
| X7 | Tonight's initiative is play state key 14 | It survives sleep, can be undone, and old readers skip it |
| X8 | Session log is object 5, read only, with no times | The box has no clock |
| X9 | A question that came by radio is answered like the transfer prompt: hold plus 1000 ms for yes, never a tap | Protocol T10. A scroll tap must not take a long rest |
| X10 | The two new lockouts (after waking, after a third death save) are settings of the core that default to off | The golden vectors and the prototype comparison keep their results |

### 1.1 What was cut down

| Feature | Cut | Reason |
|---|---|---|
| I | No help button. The row of a member who drops to 0 HP flashes by itself | It would reach only open party screens and a DM board, and the players sit at one table. The automatic flash needs no radio change at all |
| K | Only a **DM box** can ask. Players' boxes answer only while their party screen is open | See the note below |
| C | The box shows the save DC but does not ask "passed or failed?" | Every press on the main screen already means something. The player switches the flag off on Tools |
| D | One die at a time, no modifiers, no history | Two buttons |
| E | "On USB power", not "charging" or "full" | The board gives the chip no charge signal that I know of |
| K | Long rest only; no list of who accepted | HP on the DM board shows it |
| L | One class. Multiclass characters edit by hand | Slot tables combine differently |
| M | No times or dates per event | X8 |
| O | One size, one place, cannot be read back from the box | The app holds the original |
| Settings | No settings screen on the box | Role, party code, sheet and portrait are all set in the web app |

**Why K stays at all.** The review advised cutting it: a player's own long rest is one 1.2 s hold and one tap, while K needs the party screen open first. The owner asked for the whole list to be built, so K is kept in its smallest safe form and built last in its lane. Nothing else depends on it, so it can still be dropped without touching another feature. Making closed screens listen briefly after each of their own beacons would not widen its reach: boxes do not send at matching times, so a short window would rarely meet a message sent every 2 s.

### 1.2 What changes in PARTY-LINK.md

Features A and J force most of these. The rest fill gaps the party link left open.

1. Section 4.3 and test 15: a player box sleeps after **5 min**, not 30 (A).
2. Task 3 ("a hold of 5 s on every screen") and hardware test 4 ("hold both for 3 s"): 3000 ms is now off. The test becomes "hold until `PARTY` shows, then let go".
3. Section 3.1: flag bits 5 and 6 and body byte 1 get meanings (4.2 below). Bits 4 and 7 stay 0.
4. Section 4.3: a member whose last beacon had the leaving flag is **away**, not only stale. It is muted, carries the word `away`, and is removed 6 h after that beacon instead of 30 min. A member that merely fell silent keeps the 30 min rule and has no word. When the list is full, a newcomer replaces the longest-silent stale member that is not away, and only then the longest-away one.
5. Section 2: members with an initiative sort first (H). With none set, the order is exactly as written there. The name is cut shorter when a number or `away` shares its line.
6. Section 4.1: one more row, the DM box (J).
7. Section 8 task 5: the in-memory store needs 10 entries, not 8.

Scrolling, both hints and every other gesture of the party screen stay as the party link has them.

## 2. State and storage

| State | Where | Survives sleep | Written |
|---|---|---|---|
| Initiative | Play state key 14 `ini` | yes | As any play change |
| Concentration | Play state key 13 `conc`, already defined | yes | As any play change |
| Death saves | Play state key 10, already defined | yes | As today |
| DM role | `tkdata` key `rol`: u8 (0 player, 1 DM), then CRC32 | yes | By SETUP only |
| Session log | `tkdata` key `log`: object 5 bytes, then CRC32 | yes | When the screen dims, the link window opens, on GET, and before sleep; only if it changed |
| Portrait | `assets` partition, raw | yes | On a portrait push |
| Die, last roll, flash and rest timers, CON notice, lockouts | RAM | no | |
| Undo history, party list | RAM, as today | **no** | |

- A lost or bad `rol` means player. A lost or bad `log`, or one whose cid is not the active character, means an empty log. A failed log write is ignored and never shown.
- **Sleep ends undo.** The undo history (8 steps) is lost when the box sleeps, now after 5 idle minutes instead of 30. After waking, the `UNDO` row says `nothing`. Accepted: the player can still correct HP by hand, and the session log keeps the events. Keeping the history in the memory that survives sleep is possible later and changes no contract.
- **A woken box starts with an empty party list** and fills it from the boxes that are awake. A member who fell asleep before that is not shown until they wake.
- Power loss can lose the log entries since the last write. Play state is not affected.

## 3. Features

Each feature lists behaviour, screen, state and contract, where it lives, tests, and what only hardware can show. "Core" is `firmware/core`, "glue" is `boards/tdisplay-s3-v2/main`, "app" is the web app.

### A. Power

**Behaviour.** Hold both buttons. At 1200 ms the rest sheet opens, at 2400 ms it becomes the party screen, at 3000 ms the box turns off. Off is deep sleep with both radios stopped. Either button wakes it, and that press does nothing else.

**Off needs a warning in the same hold.** At 1200 ms every both-hold gets one result, and keeps it until a button is lifted:

| Result | When | 1200 to 2400 ms | At 2400 ms | At 3000 ms |
|---|---|---|---|---|
| SHEET | The hold opened the rest sheet (DM box: the DM sheet) | That sheet, hint `or hold: party` | Party screen (DM box: the board), with the red bar | Off |
| USED | The hold opened the link window or cancelled a transfer | | Nothing | Nothing |
| SPARE | The hold did nothing: it woke a dimmed screen, began inside the wake lock (F), began on a sheet not yet armed or in the link window, or the box is empty | **Off countdown** | Countdown goes on | Off |

- **Off countdown screen:** `keep holding: off` (B20, centred, y 120), a red bar at (8, 140), 154 x 6, shrinking to 0 at 3000 ms, and `let go: stay on` (R20 muted, centred, y 180). Letting go returns to the screen before, with nothing changed. So a player who picks up a dim box and holds both to rest sees at 1.2 s what is happening, lets go, holds again, and gets the rest sheet.
- **Red bar on the party screen**, 2400 to 3000 ms: the hints are `let go now` (B20) and `or hold: off` (R20), and a red bar at y 267, 6 high, shrinks from 154 px to 0. On the DM board the one hint is `or hold: off` and the bar is at y 282.
- At 3000 ms the screen shows `OFF` (B28, centred, y 150) and `let go` (R20, y 180). The box sleeps only after both buttons have been up for 100 ms. Sleeping with a button down would wake it at once.
- A prompt and the rest question (K) read the buttons themselves, so no hold there turns the box off. If a prompt, a question or a transfer appears during a hold, that hold can no longer turn the box off.
- A hold that began before the box finished waking from sleep never turns it off (the existing boot guard waits for both up).
- Before sleep, in this order: save a pending number (the 1200 ms step already did), close the link window, write the log, send the leaving beacon, stop the radios. If the link window was open, the leaving beacon went out when it opened, so none is sent and the party radio is not started again.
- Auto-sleep: `TK_SLEEP_MS` becomes 5 min for a player box. A second constant, `TK_SLEEP_PARTY_MS`, is used instead when a party code is set. It is also 5 min until the owner decides (section 10). All existing exceptions stay (linked, window open, pending number, prompt). DM box: see J.

**What 5 min does to the party view.** A player who presses nothing for 5 min stops sending. Boxes that heard the leaving beacon show the row muted with `away` and the last HP for 6 h. That HP is still right, because HP changes only on the box itself. A DM board hears every leaving beacon it is in range of; a player's party screen hears it only if it was open at that moment. `away` means "said goodbye": asleep, switched off or linking to a phone. It cannot tell a quiet player from one who went home.

**State.** RAM only: the hold's result and start, `off`. **Contract.** None beyond 1.2.

**Core.** `button.c`: `TK_CHORD_OFF` at 3000 ms (`TK_CHORD_OFF_MS`), after the party link's `TK_CHORD_LONG`; then guard. `ledger.c`: a new effect bit `TK_FX_SHEET` says that the hold opened a sheet. `box.c`: from that bit, `TK_FX_LINK_OPEN` and a cancelled transfer it sets the result; the off state; `TK_W_SLEEP` held back until released and until a due leaving beacon is taken. `view.c`: countdown and off screens. **Glue.** `deep_sleep()` as now.

**Tests.** L50, L51, L56 to L59 (section 5). Off from every screen; none after USED, in a prompt or in a question; the countdown is on screen for every SPARE hold from 1200 ms and never in another; the store holds the pending number after off; `TK_W_SLEEP` appears only after release; one leaving beacon, not two, when the window was open. Replace the host test `dim after 20 s, sleep after 30 min`: it waits 30 min and would pass unnoticed at 5. The new one checks no sleep at 4:59 and sleep at 5:00, with and without a code, and none while linked.

**Hardware only.** Whether 600 ms is enough to let go on the party screen. If not, lower `TK_CHORD_LONG_MS`; Tools also has a Party row. Sleep current. Waking on each button.

### B. Death saves

**Behaviour.** Much of this exists: at 0 HP minus is a fail, plus is a pass, and any change that leaves HP above 0 clears both. This round makes it a full screen and stops one accident. To heal from 0 while dying: tap plus, tap both (PASS becomes HEAL), tap plus for more. A natural 20 is that heal at 1. A natural 1 is two taps on minus.

**Plus is not always "pass".** Once stable or dead it heals, as today, and healing clears every mark:

| State | Minus | Plus | Hint 2 |
|---|---|---|---|
| Dying | Fail | Pass | `- fail  + pass` |
| Stable, 3 passes | Fail, which starts the saves again at one fail | Heal 1 | `- fail  + heals 1` |
| Dead, 3 fails | Nothing | Heal 1: brings the character back | `+ heals 1` |

- **Lockout.** For 1500 ms after a third pass or third fail settles, single presses are ignored, as already happens after a drop to 0. So one plus tap too many cannot undo the result. Undo by tapping both still works and lifts the lockout.
- The heal then counts like any pending number: `HEAL` and `+1` show for 1.2 s before it settles and can be stepped back.
- The lockout is `mark_lock_ms` in `tk_cfg_t`: 1500 on the device, 0 by default. The prototype has no such lockout, so an unconditional one would break the random sessions in `parity.mjs` that start at 0 HP. L18, L27 and L31 press nothing after a third mark settles and pass either way.

**Screen.** The layout below is used only when the **committed** HP is 0 and nothing is pending except PASS or FAIL. In every other case, including pending damage that would reach 0 and a pending heal from 0, today's main screen stays, with the number being entered, `was 40` and the target name. Nothing swaps while the player is counting.

| Element | Position (baseline for text) | Style |
|---|---|---|
| Name and `DOWN`, or `PASS` / `FAIL` while counting | as today, y 21 | B20 |
| `roll a d20`, `STABLE` or `DEAD` | centred, y 60 | B28 for the words, B20 muted for the hint |
| `PASS` | x 8, y 100 | B20 muted |
| Three round pips, 34 wide | centres x 43, 85, 127, y 128 | Green, pending ones amber |
| `FAIL` | x 8, y 186 | B20 muted |
| Three square pips, 34 wide | same x, y 214 | Red, pending ones amber |
| Toast | y 246 | as today |
| Hints | y 295, 316 | `both: pools`, then the table above; while counting, as today |

The party screen already shows `DOWN`, `STABLE` and `DEAD`.

**State, contract.** None new. **Core.** `ledger.c` (lockout); `view.c`; the pip command uses `h` as diameter, 0 meaning today's 14. **Glue.** `ui_lvgl.c` honours it; `main.c` sets `mark_lock_ms`. **App.** `preview.js` draws the same screen and hints.

**Tests.** Ledger vectors L18, L24, L27, L28, L31 still pass unchanged; L62. All 16 pip states with no overflow. From 40 HP, count damage up to 40 and back to 39: every frame is the main screen with `DAMAGE` and the number; the new layout appears only when it settles. A pending heal from 0 shows the main screen. The three hints. Preview wording parity at 0 HP. **Hardware only.** Legibility across a table.

### C. Concentration

**Behaviour.** A flag, on or off. On Tools, row `Concentration`: plus is on, minus is off. While on, the main screen and the resting face show a cyan `C` tag (18 x 18 at 148, 26). When damage n settles while the flag is on and HP stays above 0, a notice shows the save DC = the higher of 10 and floor(n / 2), where n is the number the player entered, before temporary HP. Each settled number gives its own DC.

- Notice: `CON DC 12`, B28, centred in a 162 x 30 box at y 168, over the AC line. Amber and black swap every 400 ms. It lasts 5 s, or until a new number is started.
- Reaching 0 HP switches the flag off. So does a long rest, as today. Undo brings it back.
- Undo keeps its place: within 5 s of damage, tap both still means undo. To drop concentration after a failed save, wait for the bar to run out, then go to Tools.

**State.** `conc`: on writes 255 ("something not in the list"), off writes 0. A value of 1 to 250 already there counts as on. **Contract.** Pack document 3.1: `conc` is now editable. Section 4 gains "any change that leaves `hp` at 0 sets `conc` to 0". Old apps already read the key.

**Core.** `rules.c` (0 HP rule), `ledger.c` (toggle, DC), `view.c`. **App.** `rules.js` for the simulated box; the read-back table shows "Concentrating".

**Tests.** R30 to R32; L54; DC for 1, 19, 20, 21, 22 and 999 is 10, 10, 10, 10, 11 and 499; no notice for a heal, for damage to 0, or with the flag off. **Hardware only.** Whether the blink is noticed without being annoying.

### D. Dice

**Behaviour.** Tools, row `Dice`, either button opens it. It starts on d20.

- Tap minus: next die, in the order d20, d12, d10, d8, d6, d4, d100, and round again. It clears the result.
- Tap plus: roll one.
- Hold plus: roll two of the same die. The box does not say advantage or disadvantage; the higher is bright and the lower muted, and the player takes the one the rules call for.
- Tap both: main screen (DM box: the board). Nothing touched for 30 s: the same.
- A roll never changes HP or anything stored.

**Screen.**

| Element | Position | Style |
|---|---|---|
| `DICE` | x 6, y 21 | B20 |
| Die, for example `d20` | centred, y 60 | B28 amber |
| One result | centred, y 175 | H104, or H90 for three digits |
| Two results | centred, y 145 and 235 | H90; higher white, lower muted, equal both white |
| On a d20, 20 or 1 | | green or red instead of white |
| Hints | y 295, 316 | `- die  + roll`; `hold +: two rolls` and `both: close` in turn, 3 s each |

**Random.** Core asks the existing `rnd` callback for 16 bits and rejects values at or above the largest multiple of the die size, so every face is equally likely. Glue passes `esp_random()`. As I recall, that is true hardware noise only while a radio is on; the Bluetooth stack is loaded whenever the box is awake, which should satisfy it. Check the ESP-IDF 5.4.5 random number page when building.

**State.** RAM only. **Contract.** None. **Core.** New `dice.c`; `box.c` keeps the `rnd` pointer. **App.** None.

**Tests.** With a scripted `rnd`: rejection at the boundary for each die, 1 and maximum reachable, two rolls use two draws. Evenness is checked exactly, not by sampling: feed all 65,536 values of one draw and count. Every face must come up equally often, with these counts and rejected values: d4 16384 and 0, d6 10922 and 4, d8 8192 and 0, d10 6553 and 6, d12 5461 and 4, d20 3276 and 16, d100 655 and 36. Play bytes and store unchanged by 1,000 rolls. **Hardware only.** 200 d20 rolls look even; the third digit of 100 fits.

### E. Battery

**Behaviour.** A small gauge at the top right of every screen, resting face and off screen included.

- Body 22 x 5 at (142, 0), dark grey; fill 3 high inside it, up to 20 px; nub 2 x 3 at (164, 1). It sits above the header text, whose capitals start at y 7, so no header moves.
- Fill: green above 30 percent, amber 16 to 30, red at 15 and below. The existing `BATT n%` in place of the name at 15 or below stays.
- On USB power the fill is cyan, full width. Unknown battery and no USB: empty body.
- Tools shows the number, for example `64%` or `USB`, at the right of its header. It is uncalibrated (V2-PLAN D15).

**Core.** `tk_box_set_power(b, percent, on_usb)` replaces the battery argument of `tk_view_build`. **Glue.** `on_usb` is `usb_plugged()` or a battery reading above 4300 mV. The first misses wall chargers. The second is a guess about this board.

**Tests.** Gauge present in the draw list of every screen; colours at 100, 31, 30, 16, 15, 0, unknown and USB. **Hardware only.** Whether 5 px is readable; the voltage on a wall charger with and without a cell. If it cannot be told apart, cyan means "a computer is connected" and the README says so.

### F. Wake lock

**Behaviour.** After a wake, from dim or from sleep, a press that **begins** in the first 500 ms is ignored whole, however long it lasts. The waking press itself is ignored as today. A both-hold among these is a SPARE hold (A): from 1200 ms it shows the off countdown.

A both-hold begun 500 ms or later after waking works normally. Today `ledger.c` blocks the rest sheet for 1000 ms after a wake (`no_rest_before`), which would leave a gap between 500 and 1000 ms where the hold does nothing. That time becomes `wake_lock_ms` when it is set, and stays 1000 ms when it is 0.

**Core.** `tk_cfg_t` gains `wake_lock_ms`. The device sets 500. The default is 0, so the golden vectors and the prototype comparison are untouched. The lock counts from the wake press, or from `tk_box_init` after sleep.

**Tests.** With 500: second press at 480 ignored, at 520 counted; a single press begun at 480 and held 3 s does nothing; the same after boot. L56 to L59. L13 and L14 pass unchanged. **Hardware only.** Whether 500 ms feels right.

### G. Undo bar

**Behaviour.** This exists: after a change settles, `both: undo -7` shows for 5 s with a bar that shrinks. Change only its size: from 4 to 6 px, at y 267, amber. The white, red or green bar while a number is still pending keeps the same place. After a rest, an accepted party rest or an undo it shows too, because those already count as fresh.

The `UNDO` row on the pools page has no time limit and so no bar.

**Core.** `view.c`. **App.** None (the preview draws idle screens). **Tests.** Bar width 154 at 0 ms, 77 at 2500, 0 after 5000, and none when there is nothing to undo.

### H. Initiative

**Behaviour.** On Tools, row `Initiative`: tap is one step; hold changes in fives like the main screen (400, then 900, 1300, 1700, 2100 ms, then every 280). The first press from "none" sets 10 whichever button it is. Range -20 to 60. A short or long rest clears it, and undo restores it. The player rolls their own dice, or uses D first.

**Screen.** Main screen and resting face: `in 17`, R20 amber, 8 px after `of 40`. If it does not fit beside the temporary HP it is left out. Party rows: the number alone, R20 amber, right edge 164 on the name line, and the name is then cut at 116 px. A member who is away shows `away` (R20 muted) there instead, and the name is cut at 104 px. Party order: members with an initiative first, highest first; ties and members without one in the order first heard.

**State and contract.** Play state key 14:

| Key | Name | Type | Bounds | Default |
|---|---|---|---|---|
| 14 | `ini` | int | -20 to 60 | absent, meaning none |

- Out of bounds is `E_PACK_INVALID` detail 0x8E.
- `v`: an encoder that writes key 14 writes minor version 1 or higher. Without key 14 it writes the minor it was given, so every existing golden file keeps its bytes.
- Reconcile (KEEP): unchanged. Both rests: removed. Fresh state: none.
- An old app drops the key on reading and never pushes a play state, so nothing is lost. Old firmware skips it.

New reference state, `play/mid-ini`: `play/mid` with `conc` 255 and `ini` 17, `v` [2, 1], 46 bytes, CRC32 `b05020ab`:

```
ac0082020101484d41524156414c450207031704181b050506810208a20101020109a10a010b1902000d18ff0e11
```

**Core.** `pack.c`, `rules.c`, `ledger.c`, `party.c`, `view.c`. **App.** `pack.js`, `rules.js`, read-back table, preview. **Tests.** Codec C57 (`play/mid-ini`, ok), C58 (`ini` 61, detail 142), C59 (`ini` -21, detail 142); R33 and R34 (rests clear it); L53; roster sort with ties and none.

### I. Help flash

**Behaviour.** When a beacon takes a member from HP above 0 to 0, that member's row on every listening box alternates red and black every 500 ms for 10 s. It stops early if the member's HP rises above 0 or the member goes stale. If the row is scrolled off, the "more rows" mark is red for the same time. A member first heard at 0 HP does not flash.

The receiving box works this out from two beacons, so the player who drops does nothing and no flag is sent. Only committed HP is sent (party link 3.1), so counting damage up to 0 and back never flashes.

**Contract.** None. **Core.** `party.c` (a `down_at` time per member), `view.c`. **Tests.** P1 then P6 flashes for exactly 10 s; P6 alone does not; a heal stops it; a stale row does not flash. **Hardware only.** Delay between two boxes.

### J. DM role

**Behaviour.** The web app sets a box to DM (Box page, "This box is for: a player / the DM"). A DM box shows the party board as its home screen. It needs a party code but no character; a character it holds is kept and not shown.

**Screen.** Header: `DM` (B20, x 6, y 21) and `n near` (R20 muted, right 165). Four rows, row k at y = 28 + 62k:

| Element | Position | Style |
|---|---|---|
| Name | x 8, y + 20, cut at 116 | B20 |
| Initiative, or `away` | right 164, y + 20 | R20 amber; `away` muted, name cut at 104 |
| `27/40`, `DOWN`, `STABLE`, `DEAD` | x 8, y + 46 | B28 in the band colour |
| Temporary HP `+5` | right 164, y + 46, left out if it does not fit | R20 cyan |
| Bar | x 8, y + 51, 156 x 6 | As the party bar |
| One hint | centred, y 312 | R20 muted: `both: dice` and `hold +: ask rest` in turn; `rest asked` while the request runs |
| Hold bar | x 8, y 282, 154 x 6 | Amber, fills while plus is held (K); red while an off hold runs (A) |

No code: `no party code` / `set it in the app`, as party link section 2. Sorting, muted rows and flashing as 1.2, H and I.

- Tap minus, plus: scroll by one row. Hold plus 1000 ms: ask for a rest (K). Tap both: dice; tap both there returns. From dice, the 1200 ms hold opens the DM sheet, since a DM box has no rest sheet, and 2400 ms returns to the board.
- Hold both: 1200 ms opens a sheet that says only `hold both: link` and `both: close`; 2400 ms returns to the board; 3000 ms is off. Let go and hold both again on that sheet: link window, as on a player box.
- Radio: listens whenever it is awake with a code and the link window is closed. It sends only while it asks for a rest and the three closing beacons after that (K), and never a leaving beacon.
- It dims after 5 min and sleeps after 30 min without a press on battery. On USB power it does neither. Listening costs about 90 mA more (party link 4.5, estimate), so a DM box belongs on a cable.
- An empty DM box does not open the link window at boot.

**State.** `rol`. **Contract.** SETUP (4.1). **Core.** `box.c`, `party.c`, `store.c`, `xfer.c`, `view.c`. **App.** Box page, simulated box.

**Tests.** Set, ask, reboot, still DM; back to player shows the character with nothing changed; board with 0, 1, 4 and 8 members and the longest names; want bits; sleep and dim on battery and USB. **Hardware only.** Reading distance; battery life while listening.

### K. Party rest (DM box only)

**Asking.** On the DM board, hold plus. From 400 to 1000 ms the hold bar fills; at 1000 ms the request goes out. Letting go earlier, or pressing minus as well, sends nothing. A tap still scrolls. The box sends the rest flag for 20 s. When the request ends it sends **one beacon with the flag clear, repeated after 150 and 400 ms**, and then stops sending. The DM cannot ask again while a request runs.

**Answering.** Every player box with its party screen open shows a question. A box that opens its party screen during the 20 s shows it with the next beacon it hears. It is answered exactly like the transfer prompt (protocol 3.4), with the same `tk_answer_t`:

| Element | Position | Style |
|---|---|---|
| `LONG REST?` | centred, y 21 | B20 amber |
| `the DM asks` | centred, y 60 | R20 muted |
| What the rest changes | from y 100, at most 7 lines | The rest sheet's own list |
| Hints | y 295, 316 | `hold +: take it` (B20), `tap -: not now` (R20) |

- **Yes: hold plus 1000 ms.** The press must begin at least 500 ms after the question appeared, with both buttons up at some point since then. A tap on plus does nothing, so scrolling the party screen cannot accept.
- **No:** tap minus, or tap both. No answer in 20 s is also no. Then the party screen returns.
- Yes is exactly the long rest of the rest sheet, with the same save, toast and undo bar, then the main screen.
- One question per request. A box forgets the request when it hears a DM beacon without the flag, or no beacon with it for 10 s. So the DM can ask again a few seconds after the last request ended, and it shows again.
- Nobody can force a rest. A stranger without the code cannot ask. The flag counts only together with the DM flag.

**Contract.** Beacon flag bit 5, with bit 6. **Core.** `party.c` (request, closing beacons), `box.c` (runs `tk_answer_t`, as for a prompt), `ledger.c` (view `ask`; the long rest becomes one function used by both screens), `view.c`.

**Tests.** L55 and L60. A plus tap every 700 ms for 20 s never accepts. P8 gives the question on a player box with the party screen open and nothing on any other screen; P7, the flag without the DM flag, gives nothing anywhere; P9 ends the request. A hold of 980 ms on the board sends nothing. **Two simulators:** the DM asks, the player takes the rest and its HP rises; the DM asks again 30 s after the first request began, and the question shows again; the same with all three closing beacons lost, asking 35 s after. **Hardware only.** How often a question is missed.

### L. Level-up helper (web app)

**Behaviour.** Editor, button "Level up", offered when level is 1 to 19. A panel lists old and new values with a tick beside each: level + 1; proficiency 2 + floor((level - 1) / 4); one more hit die; maximum HP + (die / 2 + 1 + CON modifier), at least + 1; spell slots. "Apply" changes the draft only. The player then sends as usual, and the box keeps the damage taken (pack document 3.3).

- Values the player typed over "auto" are shown but not ticked.
- Slots need a caster type: none, full, half, third or pact. The app guesses it when the current slots match one table at the current level; otherwise the player picks. With "none" or no pick, slots are left alone.
- Full, by class level: 2 / 3 / 4,2 / 4,3 / 4,3,2 / 4,3,3 / 4,3,3,1 / 4,3,3,2 / 4,3,3,3,1 / 4,3,3,3,2 / 4,3,3,3,2,1 (11 and 12) / 4,3,3,3,2,1,1 (13, 14) / 4,3,3,3,2,1,1,1 (15, 16) / 4,3,3,3,2,1,1,1,1 / 4,3,3,3,3,1,1,1,1 / 4,3,3,3,3,2,1,1,1 / 4,3,3,3,3,2,2,1,1.
- Half: the full row for ceil(level / 2), none at level 1. Third: the full row for ceil(level / 3), none below level 3. Pact, as slots at level: 1 at 1st (level 1); 2 at 1st (2), 2nd (3, 4), 3rd (5, 6), 4th (7, 8), 5th (9, 10); 3 at 5th (11 to 16); 4 at 5th (17 to 20).
- These tables are from memory. Check them against SRD 5.1 before release. They are numbers, not rules text. Under the 2024 rules a half caster has slots at level 1; the panel says "check with your table".
- More than one hit die size: the player picks the die, and slots start unticked.
- A closing line says: check class features and resource uses by hand.

**State.** `app.caster` on the character record. **Contract.** None. **App.** New `model/levelup.js`, `ui/editor.js`, `model/character.js`, `model/files.js`.

**Tests.** Mara 4 to 5 as a third caster: proficiency 3, 5d10, HP 40 to 49, slots stay 3. Bram 3 to 4 as a full caster: 4d8, HP 24 to 31, slots 4,3. Levels 1 to 20 for every type. Overrides left alone. The result builds a valid pack.

### M. Session log

**Behaviour.** The box remembers its last 128 HP and rest events. Whenever the app has the link window open for a send or a read, it also reads the log, adds the new entries up and shows "Last session" on the character: damage taken, healing, lowest HP, times down, short and long rests, HP at the end. The app keeps the last 20 summaries. A "session" is what happened between two links.

**Contract.** Object 5, LOG, device to host only, at most 1040 bytes:

| Offset | Field | Size | Notes |
|---|---|---|---|
| 0 | version | u8 | 1 |
| 1 | count | u8 | Entries that follow, 0 to 128 |
| 2 | entry size | u8 | 8. A reader steps by this value |
| 3 | reserved | u8 | 0 |
| 4 | next | u32 | Number the next event will get. The first event ever is 0 |
| 8 | cid | 8 | Active character |
| 16 | entries | 8 each | Oldest first |

Entry: kind u8, arg u8, amount u16, hp u16, temp u16 (the last two after the event).

| Kind | Meaning | amount | arg |
|---|---|---|---|
| 1 | Damage | HP plus temporary HP lost | 0 |
| 2 | Heal | HP gained | 0 |
| 3 | Temporary HP | New value | 0 |
| 4 | Death saves | 0 | passes x 16 + fails |
| 5, 6 | Short rest, long rest | 0 | 0 |
| 7 | Undo | 0 | How many entries it cancels, 1 or more. See "Undo" below |
| 8 | New sheet for the same character | 0 | 0 |

- Entries are only added, never removed or changed. When a second number joins the first within 3 s (the existing merging), the log has two entries, and one undo cancels both, so `arg` is 2. The undo history remembers how many.
- Undoing something that is not logged (a pool, concentration, initiative) adds nothing. Unknown kinds are skipped by the reader.
- If a merge leaves nothing changed, so that the undo step itself disappears, the log adds a kind 7 for the entries that step had, and no entry for the second number.
- **Undo.** The reader keeps a stack of entries that still stand. Kinds 1 to 6 are pushed. Kind 7 is never pushed or counted: it removes the top `arg` entries of the stack. So for damage A, damage B, undo, undo, the first undo removes B and the second removes A. Kind 8 empties the stack without cancelling anything, because a new sheet clears the undo history. If the stack runs out (the target was overwritten in the ring of 128, or was read last time), the rest of that undo is ignored.
- **Summary.** Damage, healing, times down and rests count only entries that still stand. HP at the end is the `hp` of the last entry of any kind, so it is right even when an undo target is gone. Lowest HP is the lowest `hp` among standing entries and HP at the end. Times down counts standing damage entries with `hp` 0 whose HP before was above 0.
- A different character empties the log; `next` keeps counting. The app therefore reads the log before it sends.
- The app remembers `next` beside (`epoch`, `cid`). New entries are those numbered from there. If `next` is lower than remembered, all are new. If more than `count` are missing, the summary says "some earlier events were lost".

Example, 72 bytes, CRC32 `ae6fda09`: damage 7, damage 2, undo of both, damage 40, one pass, heal 4, long rest. Summary: 40 damage, 4 healed, lowest 0, down once, one long rest, ends at 40.

```
01070800070000004d41524156414c450100070021000000010002001f00000007020000280000000100280000000000041000000000000002000400040000000600000028000000
```

Second example, `log/undo-twice`, 56 bytes, CRC32 `61d4bf56`: damage 5, damage 3 (more than 3 s later), undo, undo, damage 4. Summary: 4 damage, 0 healed, lowest 36, ends at 36.

```
01050800050000004d41524156414c4501000500230000000100030020000000070100002300000007010000280000000100040024000000
```

**Core.** New `log.c`; `ledger.c` (each undo step remembers how many log entries it covers); `box.c`, `store.c`, `xfer.c`. **App.** `client.js`, `flow.js`, new `model/session.js`, `ui/editor.js`, `ui/push.js`.

**Tests.** Both examples, both ways; the same undo sequence with the first damage pushed out of the ring; ring wrap at 129; reboot; power cut during the write leaves old, new or empty and never harms play; summary cases for undo, gaps, lower `next`; a failed log read never fails a send. **Hardware only.** None beyond storage bench check 1.

### N. Print card (web app)

**Behaviour.** "Print card" on the editor opens `#/print/<cid>`: one sheet in black on white, with a Print button that calls the browser's print. Content, from the same pack the box gets: portrait, name, ancestry, class, level; the six abilities with modifiers and saves (proficient ones marked); AC, HP with an empty box, speed, initiative, proficiency, passive perception, spell DC and attack; slots, pact, resources and hit dice as empty squares (a number and a line above 12); death save circles; quick lines. Portrait at 30 mm.

Fits one page of A4 and of US Letter, margins 12 mm, for every pack the box accepts. The layout is two columns, 10 pt text, quick lines on one line each.

**Contract, firmware.** None. **App.** New `ui/print.js`, a print block in `app.css`, a route in `main.js`.

**Tests.** The view builds for Mara, Bram, `worst-ascii` and a pack with required fields only; missing values are `--`. One page: print Mara and `worst-ascii` to PDF in Chrome, both paper sizes, and count pages.

### O. Portraits

**Behaviour.** Editor, "Portrait": choose a picture, drag and zoom it in a square frame, save. The app shows it on the character list, the editor, the preview and the print card. It goes to the box with the next send, only if the box does not already have it.

**Removing.** "Remove portrait" in the editor deletes it in the app and marks the character ("remove from the box"). Only that mark makes the app send a remove, and only if SETUP reports a portrait there. The mark goes away once the box has none, or when a new picture is chosen. An app that never had a portrait leaves the box's alone: it may have come from another phone.

**On the box.** When the main screen dims (20 s) and the character is above 0 HP, the screen becomes the resting face. The next press only wakes, as today.

| Element | Position | Style |
|---|---|---|
| Portrait, 128 x 128 | x 21, y 24 | |
| Name | centred, y 182 | B20 |
| `27/40` | centred, y 218 | B28 in the band colour |
| Bar | x 8, y 230, 154 x 10 | As the main bar |
| `in 17`, `+5 temp` | y 264, left 8 and right 162 | R20 |
| `C` tag, battery gauge | as on the main screen | |

No portrait: the main screen dims as it does now. At 0 HP the death save screen stays.

**Format.** Object 4, PORTRAIT, host to device only:

| Offset | Field | Size | Notes |
|---|---|---|---|
| 0 | version | u8 | 1 |
| 1 | format | u8 | 1: RGB565, u16 little-endian, red in the top 5 bits |
| 2, 3 | width, height | u8 each | 128 and 128, or 0 and 0 for "remove the portrait" |
| 4 | cid | 8 | Must be the active character |
| 12 | reserved | 4 | 0 |
| 16 | pixels | 32,768 | Rows from the top, left to right. None when removing |

- Exact length 32,784, or 16 to remove. Transfer rules: 4.3.
- Test image: pixel (x, y) = `((x >> 2) << 11) | ((y >> 1) << 5) | ((x ^ y) >> 2)`, with Mara's cid: CRC32 `e3ce0c50`, starting `010180804d41524156414c4500000000`. The remove object `010100004d41524156414c4500000000` has CRC32 `af96a98e`.
- Why raw pixels: LVGL draws them as they are. A palette would halve the size but needs a colour reducer in the app.

**Storage.** The `assets` partition (4 MiB, reserved and unformatted), used raw. Two slots of 64 KiB at offsets 0 and 0x10000. In a slot, a 24-byte header sits at 0 (magic `TKPT`, object length u32, object CRC32, cid, CRC32 of the first 20 bytes) and the object starts at 0x100. That is 33,040 bytes, so **9 sectors of 4 KiB** are erased, never the whole slot. The glue erases one sector at a time and lets other tasks run in between, because the flash erase is the step most likely to disturb Bluetooth. Order: erase the 9 sectors, write the object, read it back, write the header last. A power cut leaves a slot without a good header, which counts as no portrait, and the app sends it again. Removing erases the first sector only.

Slot choice: the one with this cid, else an empty one, else the one whose cid is not the active character's. So the rollback character normally keeps its picture. A loaded portrait is used only if its CRC matches.

**Cost.**

| Item | Cost |
|---|---|
| Flash, data | 128 KiB of the unused 4 MiB. No partition change, no erase of characters |
| Flash, code | A few KB (estimate) |
| PSRAM | One buffer of 32,784 bytes, for receiving and for drawing |
| Internal RAM | About 1.2 KB for the log and small state (estimate). Nothing for the portrait |
| Radio | 137 DATA frames at `frame_max` 244, about 8 s at 60 ms a write. 2049 at 20, about 2 minutes (both estimates) |

**App storage.** Only the 32,768 pixel bytes are kept, base64 in the character record and in backup files (about 44 KB each). One stored form means the picture on the phone is the one on the box, and the CRC never drifts between browsers. The file is read with `createImageBitmap`, which needs no change to the content policy. A picture never leaves the browser except to the box, in a backup, or on paper. `.tkpack` files and hand-off links do not carry it.

- The import size limit rises from 2,000,000 to 8,000,000 bytes. A portrait of the wrong length in a file is dropped with a note. An old app ignores the field.
- Merging: the winning record keeps its portrait; if it has none, and no "remove" mark, it takes the other's.

**Core.** New `art.c`, `xfer.c`, `box.c`, with these declarations:

```c
/* tk_art.h: portrait slots over raw flash. No heap, no partition API. */
#define TK_ART_LEN 32784u        /* object 4 with pixels */
#define TK_ART_REMOVE 16u        /* object 4 that removes */
#define TK_ART_SLOT 0x10000u     /* slot 0 at 0, slot 1 here */
#define TK_ART_AT 0x100u         /* object inside a slot */
#define TK_ART_ERASE 0x9000u     /* 9 sectors */

typedef struct {
  void *ctx;
  bool (*read)(void *ctx, uint32_t at, uint8_t *out, size_t n);
  bool (*erase)(void *ctx, uint32_t at, size_t n);  /* whole 4096-byte sectors */
  bool (*write)(void *ctx, uint32_t at, const uint8_t *p, size_t n);
} tk_flash_t;

typedef struct {
  tk_flash_t io;
  uint8_t *buf;      /* TK_ART_LEN bytes lent by the caller, NULL: feature off */
  uint32_t crc;      /* stored portrait of the active character, 0 none */
  uint8_t serial;    /* rises with each new picture in buf */
  bool filling;      /* buf holds a transfer, not the stored picture */
} tk_art_t;

bool tk_art_init(tk_art_t *a, const tk_flash_t *io, uint8_t *buf, size_t cap); /* false: off */
void tk_art_load(tk_art_t *a, const uint8_t cid[8]);     /* stored picture into buf; sets crc */
/* buf holds n received bytes whose CRC32 is crc. *unchanged: nothing was written. */
tk_err_t tk_art_commit(tk_art_t *a, const uint8_t cid[8], size_t n, uint32_t crc, bool *unchanged);

/* tk_box.h addition, after tk_box_init. Not called: feature bit 0 clear, object 4 unsupported. */
void tk_box_art_init(tk_box_t *b, const tk_flash_t *io, uint8_t *buf, size_t cap);

/* tk_xfer.h additions to tk_xfer_ops_t. NULL: that object or op is E_UNSUPPORTED. */
uint8_t *(*art_buffer)(void *ctx, size_t *cap);          /* at BEGIN of object 4; sets filling */
tk_err_t (*art_commit)(void *ctx, size_t n, uint32_t crc, bool *unchanged);
size_t (*log_read)(void *ctx, uint8_t *out, size_t cap); /* object 5 into the read buffer */
void (*setup_get)(void *ctx, uint8_t *features, uint8_t *role, uint32_t *art_crc, uint32_t *log_next);
bool (*set_role)(void *ctx, uint8_t role);               /* false: E_STORAGE */

/* tk_xfer_txn_t additions */
uint8_t *dest;     /* staging for objects 1 to 3, art_buffer for 4 */
uint16_t cap;      /* bytes that fit at dest */
```

**Receive path rules.** Today `on_data()` always writes to `staging`, which is 4608 bytes, so raising only the length limit would write about 28 KB past its end.

- BEGIN sets `dest` and `cap` for this transfer and refuses a length above `cap` (`E_TOO_LARGE`). `on_data()` writes only to `dest`, and only if offset plus length is within both the announced length and `cap`. `TK_OBJ_MAX` and `staging` keep their size.
- `CAP[]` and `FLAGS[]`, now 4 entries indexed by object, become a lookup that answers "unsupported" for anything it does not list.
- `conflict()` compares `base_seq` for objects 2 and 3 only, not "every object except 1". The pending number is settled before that check for objects 2 and 3 only.
- `commit()` branches to `art_commit` for object 4 before any character decoding; its last `else` is the BUNDLE.
- `dest` and `cap` are kept while suspended, so a resumed transfer goes on in the same buffer. A PACK pushed meanwhile uses `staging` and drops the suspended portrait, as any other BEGIN does.
- In `tk_box_poll`: if `filling` is set and neither the open nor the suspended transfer is object 4, call `tk_art_load`. One place covers every way a transfer can end. It is also called at start and after each activation.

`view.c` (`TK_D_IMAGE`: x, y, w, h, and `n` rising with each new image so the draw list differs). **Glue.** New `art_flash.c` (`tk_flash_t` over the `assets` partition); the buffer from `heap_caps_malloc(TK_ART_LEN, MALLOC_CAP_SPIRAM)`; `ui_lvgl.c` draws an RGB565 image. No PSRAM or no partition: the feature is off and features bit 0 is clear.

**Simulator.** New `hosttest/flash_mem.c`: 128 KiB that behaves like flash (writing can only clear bits; anything else fails) and can lose power after n operations.

**Tests.** Section 5 transcripts; slot choice; a cut at each step; wrong cid, size, version; the same image again writes nothing. **Buffer:** object 4 with length 32,785 and object 1 with 4,097 are refused at BEGIN; a DATA frame past the announced length is refused; guard bytes after `staging` and after the portrait buffer are unchanged after every test. **Mixed:** portrait half sent, link drops, resumed to the end; portrait half sent, link drops, then a PACK: the sheet is right and the stored picture is back. Removing a stored portrait gives result 0, removing again gives "unchanged"; undo history and `seq` unchanged by a portrait. App: crop arithmetic, pixel packing of the test image, backup round trip, a failed portrait after a good sheet; an app without a portrait does not remove the box's. **Hardware only.** Colours (byte order), how it looks at 15 percent light (if too dark, the face uses 30), banding, transfer time, whether Bluetooth survives the flash erase.

## 4. Contract changes

### 4.1 SETUP, frames 0x0C and 0x8C

| Type | Name | Direction | Body | Total |
|---|---|---|---|---|
| 0x0C | SETUP | H to D | 2 op u8 (0 ask, 1 set role); 3 role u8 (0 player, 1 DM; 0 for ask). `txn` 0 | 4 |
| 0x8C | SETUP_ACK | D to H | 2 features u8 (bit 0 portrait, bit 1 log, bit 2 DM role); 3 role u8; 4 portrait crc32 u32, the CRC32 of the whole object 4 held for the active character, 0 if none; 8 log next u32. `txn` 0 | 12 |

Checks, first failure answers: 4 bytes (`E_BAD_FRAME`); HELLO seen (`E_BAD_STATE`); link window open, ask included (`E_NOT_AUTHORISED`); no transfer or prompt open (`E_BUSY`); op 0 or 1 and role 0 or 1 (`E_UNSUPPORTED`, detail the op or the role); stored (`E_STORAGE`, old role kept). No prompt. A successful set counts as a success in protocol 4.1; ask does not. Setting the role already stored writes nothing. The box shows `DM BOX` or `PLAYER BOX` for 2.5 s.

SETUP does not replace PARTY, which stays exactly as party link 5.1 has it.

### 4.2 Beacon, still version 1 and 52 bytes

| Place | Meaning |
|---|---|
| flags bit 4 | Sent 0, ignored |
| flags bit 5 | Asking for a long rest. Counts only together with bit 6 |
| flags bit 6 | This is a DM box: not listed, not counted in `n near`; name `DM`, HP 1 of 1 |
| flags bit 7 | Sent 0, ignored |
| body byte 1 | Initiative + 100 (80 to 160), 0 for none. Any other value is read as none |

A DM box keeps one of the 8 roster places on the boxes that heard it, so the replay rule covers it. New vectors, key MARA42:

| ID | id, epoch, boot, count | Content |
|---|---|---|
| P6 | c31a2b, 0x5EED, 1, 3 | Mara Vale 0/40, down, initiative 17 |
| P7 | c31a2b, 0x5EED, 1, 4 | Mara Vale 27/40, temp 5, initiative 17, rest flag without the DM flag: the member is read, the flag is ignored |
| P8 | c37a8b, 0x7777, 2, 1 | DM box asks for a rest |
| P9 | c37a8b, 0x7777, 2, 2 | DM box, request over |

```
P6 body  01750000280000004d6172612056616c650000000000000000000000
P6 frame 544b01c31a2bed5e0100000003000000f3586060f03a2ed72d207ddc89e7b60b974c62decc09e041bdd59fbaa50441d6e4e4b5d1
P7 body  20751b00280005004d6172612056616c650000000000000000000000
P7 frame 544b01c31a2bed5e01000000040000009a55a21cbfe4e36961621b215bdb262677756ff5012cda3bc05c9f494bb4280f12b84e0e
P8 body  6000010001000000444d000000000000000000000000000000000000
P8 frame 544b01c37a8b777702000000010000009cd99d41f4d54dc7e9738ab76b465c9bf33347d04036473d9125a86c2963d74e1f76642c
P9 body  4000010001000000444d000000000000000000000000000000000000
P9 frame 544b01c37a8b77770200000002000000c8d161f97469bf56f6aa9a0ccce6aef43ef51b74163cb07ab98c9a022b4f1f869912c783
```

### 4.3 Objects 4 and 5

| Object | Direction | Cap | BEGIN | GET |
|---|---|---|---|---|
| 4 PORTRAIT | to the box | 32,784 | flags 0, `expect_rev` the active revision, `base_seq` 0 and ignored | `E_UNSUPPORTED` detail 4 |
| 5 LOG | from the box | 1040 | `E_UNSUPPORTED` detail 5 | As protocol 3.6 |

PORTRAIT: the BEGIN checks of protocol 3.3 apply, and check 7 (a character is active, else `E_NO_OBJECT` detail 4) applies too. Check 9 does not. COMMIT steps, first failure answers:

1. Length, then CRC32, as for other objects.
2. Version, format, sizes and exact length: else `E_DECODE` detail 0. Then cid: else `E_CID_MISMATCH`.
3. `expect_rev` again. No prompt, because no play can be lost.
4. Nothing to do: COMMIT_ACK with result bit 0 set, nothing written. That is an image whose CRC32 equals the stored portrait of this character, **or a remove when this character has none stored**.
5. Store or remove: else `E_STORAGE`. Then COMMIT_ACK with the current `rev` and `seq`, result 0.

The portrait itself changes no `seq`, play state or undo history. While the buffer holds a partial or refused image the box shows no face; it reloads the stored one when the transfer is dropped. The transfer total timer is 300 s for object 4 and stays 120 s for the rest; the 10 minute limit of the link window still ends everything. HELLO_ACK `obj_max` stays 4608; it describes objects 1 to 3.

### 4.4 Old and new together

| Pair | Result |
|---|---|
| New app, old box | SETUP gets `E_BAD_FRAME` detail 0x0C and the session goes on. The app treats all features as absent: the sheet is sent, no portrait, no log. If the character has a portrait or the user picks DM, the app says "This box needs a firmware update for that" |
| Old app, new box | Never sends SETUP or objects 4 and 5. Reads a play state with key 14 and drops it. No loss |
| Round 2 party code, if any is built | Ignores the new flags and byte 1. Shows an asking DM box as `DM 1/1` until it goes stale |
| New firmware, old stored data | All old keys read as before. Missing `rol` and `log` have defaults |
| Older firmware flashed back | Skips key 14, `rol`, `log` and `assets` |

The app must ask SETUP after every HELLO and STAT with the window open. The order in one send is: HELLO, STAT, SETUP ask, GET log, PACK, GET play state, SETUP ask, portrait if the app has one and its CRC differs, or a remove if the player removed it here and the box still has one (3.O), BYE. The second ask is needed because the active character may have changed. Log and portrait failures are reported but never turn a good send into a failed one.

## 5. New vectors

| File | Content |
|---|---|
| `play/mid-ini.*` | 3.H |
| `codec-cases.json` | C57 to C59 added |
| `rules-cases.json` | R30 damage 99 from `mid` with `conc` 4: `conc` 0. R31 damage 7 with `conc` 255: kept. R32 heal from 0 leaves `conc` 0. R33, R34 short and long rest from `mid-ini`: `ini` gone; `conc` kept by the short rest, 0 after the long |
| `party.json` | P6 to P9 beside the party link's P1 to P5 |
| `log/example.hex`, `.json`, `log/undo-twice.hex`, `.json` | 3.M, with the expected summaries |
| `portrait/test.json` | Pattern rule, lengths and the two CRCs in 3.O. The 32 KB file itself is not stored |
| `frames/15-setup.frames` | Ask, set DM, ask, set player, bad op, bad role |
| `frames/16-log.frames` | From `start mid`, at 244: GET 5 gives 16 bytes, count 0. Push rev 8. GET 5 gives one entry of kind 8, `next` 1. BEGIN 5 refused; GET 4 refused |
| `frames/17-portrait-remove.frames` | From `start mid`, where no portrait is stored. SETUP reports CRC 0. The 16-byte remove: accepted with result bit 0 ("unchanged"), and the same again. A remove with Bram's cid: `E_CID_MISMATCH`. Removing a stored portrait (result 0) is a host test |
| `ledger/L50` to `L62` | Below. Written by hand, like L40 |

The full portrait transfer is a host test, not a golden file, because of its size.

| ID | Start | Edges | Checkpoints |
|---|---|---|---|
| L50 | spent | LR 0-3100 | 1200: rest. 2400: party. 2980: party. 3000: off, character unchanged, undo 0. `off_warn` false throughout |
| L51 | spent | LR 0-1300, LR 2000-5100 | 3200: link. 5100: link, not off |
| L52 | fresh | LR 0-100, R 1000-1500 | 100: pools row 0. 1400: tools row 0. 1500: tools row 0, unchanged, undo 0 |
| L53 | fresh | L52's edges, LR 2000-2100, LR 2500-2600, R 3000-3100, R 3300-3400 | 2600: tools row 2. 3100: `ini` 10. 3400: `ini` 11, undo 1 |
| L54 | fresh | L52's edges, LR 2000-2100, R 2500-2600, LR 3000-3100, LR 3500-3600, LR 4000-4100, L 5000-5100 | 2600: `conc` 255. 4100: hp view. 6320: hp 39, `conc` 255, undo 2 |
| L55 | spent, question open at 0 | R 100-200, R 700-1800 | 200: `ask`, unchanged. 1680: `ask`. 1700: hp view, hp 40, undo 1 |
| L56 | spent, dim, wake lock 500 | LR 0-3100 | 1180: hp view, `off_warn` false. 1200 and 2980: hp view, `off_warn` true, unchanged. 3000: off |
| L57 | spent, dim, wake lock 500 | LR 0-2000 | 1980: `off_warn` true. 2000: hp view, `off_warn` false. 6000: unchanged, undo 0 |
| L58 | spent, dim, wake lock 500 | L 0-100, LR 600-1900 | 1780: hp view. 1800: rest, `off_warn` false, unchanged |
| L59 | spent, dim, wake lock 500 | L 0-100, LR 480-3600 | 1660: `off_warn` false. 1680: hp view, `off_warn` true. 3480: off |
| L60 | spent, question open at 0 | L 700-800 | 780: `ask`. 800: party, unchanged, undo 0 |
| L61 | fresh | L52's edges, LR 2000-2100, R 2500-2600, LR 3000-3100, LR 3500-3600, LR 4000-4100, LR 4500-4600 | 4100: hp view. 4600: pools row 0, `conc` still 255, undo 1 |
| L62 | hp 0, mark lock 1500 | R taps of 100 at 0, 300, 600, 2500, 3500 | 2000: death [3, 0], undo 1. 2600: pending null. 3600: HEAL 1, death [3, 0] |

L55 and L60 start with the question already open: `start` carries `"view": "ask"`, and time 0 is when it appeared.

View names added to the vectors: `party` (party link), `tools`, `dice`, `ask`, `off`, `dm`. `config` may carry `wake_lock_ms` and `mark_lock_ms`; missing means 0. `ini` and `conc` appear in `after` only in L52 to L54 and L61, `off_warn` (the countdown is on screen) only in L50 and L56 to L59. A reader compares only the fields a file has, so existing files keep their bytes.

## 6. Gesture map

A blank means nothing happens. L is minus, R is plus. "Warn" is the off countdown (A): the screen counts down from 1.2 s and letting go cancels it. "Off" at 3 s always follows either that countdown or the party screen (DM box: the board) with its red bar, in the same hold.

| Screen | Tap L | Tap R | Hold L | Hold R | Tap both | Hold both 1.2 s | 2.4 s | 3 s |
|---|---|---|---|---|---|---|---|---|
| Main | Damage 1 | Heal 1, or temp HP at full | Damage in fives | Heal in fives | Undo while the bar shows, else pools | Rest sheet | Party | Off |
| Main, number pending | One more or less | One more or less | Fives | Fives | Heal to temp; else drop it | Settle it, rest sheet | Party | Off |
| Main at 0 HP, dying | Fail | Pass | Fail | Pass | As main; pending pass to heal | Rest sheet | Party | Off |
| Main at 0 HP, stable | Fail, saves start again | Heal 1, marks cleared | Same | Same | As main | Rest sheet | Party | Off |
| Main at 0 HP, dead | | Heal 1, marks cleared | | Same | As main | Rest sheet | Party | Off |
| 1.5 s after a drop to 0, a third pass or a third fail | | | | | As main | Rest sheet | Party | Off |
| Resting face or dim | Wake | Wake | Wake | Wake | Wake | Warn | Warn | Off |
| Begun in the first 500 ms after waking | | | | | | Warn | Warn | Off |
| Pools | Spend | Give back | Spend | **Tools** | Next row, then main | Rest sheet | Party | Off |
| Pools, UNDO row | Undo | | Undo | **Tools** | Main | Rest sheet | Party | Off |
| Tools: Dice | Open | Open | Open | Open | Next row | Rest sheet | Party | Off |
| Tools: Concentration | Off | On | Off | On | Next row | Rest sheet | Party | Off |
| Tools: Initiative | -1 | +1 | Down in fives | Up in fives | Next row | Rest sheet | Party | Off |
| Tools: Party | Open | Open | Open | Open | Main | Rest sheet | Party | Off |
| Dice | Next die | Roll | | Roll two | Main; DM box: board | Rest sheet; DM box: DM sheet | Party; DM box: board | Off |
| Party | Up | Down | Up | Down | Main | Rest sheet | Party | Off |
| Rest question (K) | No | | No | Take the rest, at 1 s | No | No, on letting go | | not off |
| Rest sheet, not armed | | | | | Main | Same hold: stays. New hold: warn | Same hold: party. New hold: warn | Off |
| Rest sheet, armed | Short rest | Long rest | Short rest | Long rest | Main | Link window | | not off |
| Link window | | | | | Close | Warn, new hold only | Warn | Off, new hold only |
| Receiving | | | | | | Cancel | | not off |
| Prompt | No | | No | Yes, at 1 s | No | No, on letting go | | not off |
| Empty box, window closed | Open window | Open window | Open | Open | Open | | | |
| Empty box, window open | | | | | Close | Warn | Warn | Off |
| DM board | Up | Down | | Ask for a rest, at 1 s | Dice | DM sheet | Board | Off |
| DM sheet | | | | | Board | Armed new hold: link window. Unarmed new hold: warn | Same hold: board | Off, unless it opened the link |

Sequences:

| Sequence | Where | Does |
|---|---|---|
| Hold one, press the other | Main only | Adds ones. Ignored on every other screen |
| Second button 100 to 400 ms after the first | All but the two questions | Nothing (cancelled), as today |
| Both, let go, both again on the armed rest sheet | Rest sheet, DM sheet | Link window |
| Both held, one lifted between 1.2 s and 3 s | All | The hold ends there; the next step does not happen, off included |
| Tap plus again and again | Party screen, when the rest question appears | Nothing. Yes needs a 1 s hold |

Why nothing collides:

- Pools hold plus was "give back one", the same as a tap. It is the only gesture whose meaning changes. A slow press that meant "give back" now opens Tools and changes nothing. No golden vector holds a button on the pools page.
- Hold minus on pools still spends one. The held press that opened Tools does nothing more there: repeats count only if the press began on that screen.
- Every hold on the party screen starts from released buttons, because the filter waits for both up after the ladder.
- The rest question, the link window and the prompt each need a fresh press begun after they appeared.
- Leaving Tools, Dice, the party screen or the DM sheet clears the fresh-undo flag, as leaving pools does. Otherwise a tap on both within 5 s of leaving would undo the concentration change instead of opening pools (L61).

## 7. Screen map

```
                         dim 20 s: RESTING FACE (any press: back to main)
                                     |
   tap both           hold plus      |                         tap both
 MAIN ------> POOLS ------------> TOOLS --- Dice row ---> DICE ------> MAIN
  |  ^         | rows, UNDO        | Concentration (toggle)
  |  |         +-- after last      | Initiative (set)
  |  +-------------- row --------- | Party row -----------> PARTY ----> MAIN
  |                                                           |  tap both
  |  hold both 1.2 s      keep holding 2.4 s                  | the DM asks
  +----------------> REST ------------------> PARTY           v
  |                   | let go, hold both again          REST QUESTION
  |                   +----------------> LINK WINDOW ---> web app: sheet, portrait,
  |  keep holding 3 s                                     party code, DM role (all settings)
  +----------------> OFF (any press wakes)
  |  from dim, or just woken: OFF COUNTDOWN from 1.2 s, let go to stay on
  |
  +-- HP reaches 0 --> DEATH SAVES (main at 0 HP) -- any healing --> MAIN
```

| To reach | Do | Presses from main |
|---|---|---|
| Pools | Tap both (after the undo bar has gone) | 1 |
| Tools | Tap both, hold plus | 2 |
| Dice | Tap both, hold plus, tap plus | 3 |
| Concentration | Tap both, hold plus, tap both, plus or minus | 4 |
| Initiative | Tap both, hold plus, tap both twice, plus or minus | 5 |
| Rest | Hold both 1.2 s | 1 |
| Party | Hold both 2.4 s; or the last Tools row | 1 |
| Death saves | Comes by itself at 0 HP | 0 |
| Settings | Link window, then the web app | 2 |
| Off | Hold both 3 s | 1 |

**Tools page.** Same frame as pools: rows 48 px high from y 32, selected row marked. Header `TOOLS` (B20, x 6, y 23) and the battery number (R20 muted, right 165). Rows: `Dice` with the last die, `Concentration` with `on` or `off`, `Initiative` with the number or `--`, `Party` with `n near` or `--` when there is no code. Hint 1 by row: `+: open`, `- off  + on`, `- less  + more`, `+: open`. Hint 2 `both: next`. Ten seconds without a press: main screen. Undo entries read `CONC` and `INIT`.

**Pools hint 2** shows `both: next` for the first 2 s after any press, then alternates with `hold +: tools` every 2 s.

## 8. Build plan

Three lanes. Lane 1 finishes its steps 1 to 4 first; lanes 2 and 3 then run side by side; lane 1 ends with step 5. No file belongs to two lanes. The party link is not built yet, so its tasks (its section 8) are folded in, marked "PL". If they were done before this starts, skip them.

**Red on purpose.** Both consumers read the vector folders by listing them, so they fail as soon as lane 1 adds files, and stay red until their own lane is done. **Nobody may "fix" this by changing or removing a vector.** `check-vectors.mjs` must be green the whole time.

| Suite | Goes red because | Turned green by |
|---|---|---|
| `npm test`: `golden-client.test.js` | It asserts that the files in `frames/` equal its `STORIES` keys | Lane 3: stories for 14 to 17 |
| `npm test`: `golden-box.test.js` | It replays every file in `frames/` on `sim/box.js` | Lane 3: PARTY, SETUP, objects 4 and 5 in `sim/box.js` |
| `npm test`: `pack`, `codec-cases`, `rules-cases` | They read every file in `play/` and every case | Lane 3: key 14 and the `conc` rule |
| `host-test.mjs`: groups `transcripts`, `ledger`, `files`, `codec`, `rules` | They loop over the same folders and cases | Lane 2 |
| `v2/integration/run.mjs` | It uses both of the above | Lane 1, step 5 |

### Lane 1: contract, vectors, integration

Files, nothing else:

- `v2/contract/TRANSFER-PROTOCOL.md`, `CHARACTER-PACK-V2.md`, `PARTY-LINK.md`, `VECTORS.md`, and this file.
- `v2/contract/tools/`: `pack.mjs`, `rules.mjs`, `frames.mjs`, `device.mjs`, `host.mjs`, `cases.mjs`, `transcripts.mjs`, `fixtures.mjs`, `ledger.mjs`, `build.mjs`, `check-vectors.mjs`, `test-session.mjs`, `README.md`; new `party.mjs`, `log.mjs`, `portrait.mjs`.
- `v2/contract/vectors/**`, written only by the generator.
- `v2/integration/`: `parity.mjs`, `scenarios.mjs`, `run.mjs`, `lib/world.mjs`, `lib/links.mjs`, `README.md`, `TEST-ON-HARDWARE.md`.

1. PL 1 and 2: `tools/party.mjs`, PARTY frames, `vectors/party.json`, `14-party.frames`, L41, contract text.
2. `TRANSFER-PROTOCOL.md`: SETUP rows, objects 4 and 5, the 300 s timer, keys `rol` and `log`, use of `assets`, 5 min sleep, decision rows. `CHARACTER-PACK-V2.md`: key 14, minor version 1, the `conc` rules. `PARTY-LINK.md`: the seven points in 1.2. `VECTORS.md`: section 5 above.
3. The tools and the files of section 5. `device.mjs` takes an option that leaves out PARTY, SETUP and objects 4 and 5, so tests have an old box. *Check:* every file that existed before is byte-identical except `manifest.json`, `codec-cases.json` and `rules-cases.json`, whose old entries are unchanged; the generator reproduces every hex and CRC here.
4. Run the two consumer suites once and write down which tests are red. It must be exactly the table above.
5. **After lanes 2 and 3:**
   - `parity.mjs` stops comparing a random session when the firmware enters `tools`, as it does for `link`, and skips L50 to L62. It reports sessions stopped at the link window and at Tools as **separate numbers**, and **fails if fewer states are compared than a floor**: 90 percent of the count printed by the last run before this round, written into the file as a constant. If the new Tools stops push it below, run more seeds; do not lower the floor.
   - It also checks the wording of the death save screen (all three hints), tools and the resting face.
   - `scenarios.mjs`: PL 7; one session with SETUP, log and portrait; one with a DM box; the three two-box rest cases of K.
   - `TEST-ON-HARDWARE.md`: PL section 9 and section 9 below, and row **I6**, which says 30 minutes.
   - Then `node v2/integration/run.mjs --all`.

### Lane 2: firmware

Files, nothing else:

- `firmware/core/CMakeLists.txt`; `core/include/`: `tk_button.h`, `tk_ledger.h`, `tk_pack.h`, `tk_rules.h`, `tk_store.h`, `tk_xfer.h`, `tk_box.h`, `tk_view.h`; new `tk_party.h`, `tk_dice.h`, `tk_log.h`, `tk_art.h`.
- `firmware/core/src/`: `button.c`, `ledger.c`, `pack.c`, `rules.c`, `store.c`, `xfer.c`, `box.c`, `view.c`; new `party.c`, `dice.c`, `log.c`, `art.c`.
- `firmware/hosttest/`: `sim.c`, `vec.c`, `unit.c`, `kv_mem.c`, `kv_mem.h`, `raster.c`, `raster.h`; new `ccm_host.c`, `ccm_host.h`, `flash_mem.c`, `flash_mem.h`.
- `firmware/tools/host-test.mjs`.
- `firmware/boards/tdisplay-s3-v2/`: `sdkconfig.defaults`; `main/`: `CMakeLists.txt`, `main.c`, `ui_lvgl.c`, `ui_lvgl.h`, `bsp_power.c`, `bsp_power.h`; new `party_radio.c`, `party_radio.h`, `party_aead.c`, `party_aead.h`, `art_flash.c`, `art_flash.h`. `partitions.csv` does not change.
- `firmware/README.md`, `firmware/V2-PLAN.md`.

1. PL 3: button and ledger. With it A (hold results, 3000 ms), F and the lockout of B. Teach the `ledger` group the optional fields of section 5. L41, L50, L51, L56 to L59, L62. Replace the sleep test in `host-test.mjs` as A says.
2. `pack.c`, `rules.c`: key 14, `conc` at 0 HP. Codec and rules vectors pass.
3. `ledger.c`: Tools view, concentration, initiative. L52 to L54, L61.
4. PL 4 and 5: party, store, harness, and PARTY in `xfer.c`. With them the new flags, sorting, `away` and the flash (1.2, H, I).
5. `dice.c`, `log.c`, `art.c`, each with its own tests before anything uses it.
6. `xfer.c`, `store.c`, `box.c`: first the `dest` and `cap` change of 3.O with its buffer tests, then SETUP, objects 4 and 5, role, off state, power input, 5 min sleep. All transcripts pass.
7. `view.c`: every screen in sections 3 and 7. Then `--shots` and look at each picture.
8. `sim.c`: `@ config wake_lock=<ms> mark_lock=<ms>`, `@ rnd <hex,...>`, `@ power <percent> <0|1>` (`@ batt` stays as an alias), `@ art on|off` (on by default, so transcripts 15 and 17 match), `@ flash cut <n>`; new state fields appear only when they are not at their default. `raster.c`: image and pip size. Add each as the step that needs it arrives.
9. **K, last of the core work:** request, closing beacons, question. L55, L60 and the two-simulator tests.
10. Glue. PL 8, then `art_flash.c`, `ui_lvgl.c` (image, pip size), `bsp_power.c` (voltage for `on_usb`), `main.c` (`wake_lock_ms` 500, `mark_lock_ms` 1500). *Check:* builds; image size; free internal RAM before and after Wi-Fi starts.
11. `README.md`: line 86 ("Deep sleep after 30 minutes idle"), the new sim commands, the party section. `V2-PLAN.md`: D14 (sleep time) and D15 (gauge). Mark board steps not done.

### Lane 3: web app

Files, all under `v2/webapp/app/`, nothing else:

- `src/core/`: `frames.js`, `pack.js`, `rules.js`; new `party.js`, `log.js`, `portrait.js`.
- `src/link/`: `client.js`, `flow.js`, `errors.js`.
- `src/sim/box.js`.
- `src/model/`: `character.js`, `files.js`, `store.js`; new `levelup.js`, `session.js`.
- `src/ui/`: `editor.js`, `list.js`, `push.js`, `preview.js`, `main.js`, `box-panel.js`; new `crop.js`, `print.js`.
- `app.css`, `sw.js` (list, then `node tools/stamp.mjs`), `README.md`.
- `test/`: `golden-client.test.js`, `golden-box.test.js`, `scripted.js`, `codec-cases.test.js`, `rules-cases.test.js`, `pack.test.js`, `flow.test.js`, `box-behaviour.test.js`, `client-faults.test.js`, `backup.test.js`, `model.test.js`, `static.test.js`; new `party.test.js`, `log.test.js`, `portrait.test.js`, `levelup.test.js`, `print.test.js`.

1. PL 6: party frames, key and Box page section.
2. `core/`: SETUP in `frames.js`, key 14 in `pack.js`, `rules.js`; `log.js` (with the stack of 3.M), `portrait.js` (object 4 bytes, RGB565 packing).
3. `link/client.js` (`setup(op, role)`, object 5 cap), `link/flow.js` (the order in 4.4, `setRole`, the rule for removing), `link/errors.js` (old box message), `sim/box.js` (SETUP, objects 4 and 5, `conc` and `ini` rules).
4. `test/golden-client.test.js`: a story for each of 14 to 17. `golden-box.test.js` needs no new item; it goes green with `sim/box.js`.
5. `model/`: `levelup.js`, `session.js`; `character.js` (`portrait`, `portraitRemoved`, `caster`, `sessions`), `files.js`. IndexedDB needs no new version: these are fields of the record. The remembered `next` goes in the `boxes` record.
6. `ui/`: `editor.js` (portrait, level up, last session), `crop.js`, `print.js`, `list.js`, `push.js` (role, portrait progress, log), `preview.js` (0 HP screen with its three hints, `C`, `in 17`, face tab), `main.js`, `box-panel.js`, `app.css`.
7. `sw.js`, `README.md`, tests for each feature. `npm test` is green.

## 9. Acceptance

"Host" is proven on the PC. "Board" cannot be proven without two boxes in hand.

| Feature | Host | Board |
|---|---|---|
| A | L50, L51, L56 to L59; off saves a pending number; awake at 4:59, asleep at 5:00 | Hold 3 s: `OFF`, let go, dark. Either button wakes it, HP unchanged. Letting go on `PARTY` works in 9 of 10 tries. Pick up a dim box and hold both: the countdown shows, let go, it stays on; hold again: rest sheet |
| B | Screens for all pip states; pending damage counted to 0 and back; L62; old vectors pass | At 0 HP: one fail, one pass, heal 1; marks gone. Three passes and at once one plus too many: still `STABLE`. The other box says `DOWN` |
| C | R30 to R32, L54, L61, the DC list | Flag on, take 24: `CON DC 12` blinks. Undo still works |
| D | All 65,536 values give equal faces; nothing stored | 200 rolls of d20 look even; hold plus gives two numbers |
| E | Gauge on every screen, right colours | Readable; cyan on a computer cable; note what a wall charger does |
| F | 480 ignored, 520 counted | Pick up a dim box clumsily 10 times: HP never changes |
| G | Bar widths | The bar is easy to see |
| H | C57 to C59, R33, R34, L53, sort order | Set on both boxes; the order is right; kept across off and on |
| I | P1 then P6 flashes for 10 s | Drop B to 0 with A's party screen open: the row flashes within about a second |
| J | Role survives reboot; board with 8 members; `away` for 6 h, silent members gone after 30 min | DM box without a character, on USB, shows both boxes and stays awake for an hour. Leave B alone for 5 min: `away`, HP still shown |
| K | L55, L60; asks, rests, asks again | Ask from the DM box: scrolling B's party screen never accepts; holding plus rests; a tap on minus does not; undo works. Ask again after half a minute: B is asked again |
| L | Mara 4 to 5, Bram 3 to 4, all tables | Send after levelling: damage taken is kept |
| M | Both examples; undo, wrap, gaps | Play ten minutes, link: the summary matches notes made by hand |
| N | Builds for all packs; one page in both sizes | Print one |
| O | Transfer, resume, slots, power cuts, buffer guards; test image CRC | Send a photo: right way up, right colours. Back to the old character: its picture returns. Characters survive |
| Old and new | New app against `device.mjs` in old-box mode; new box against the 13 old transcripts | The published app sends a sheet to a new box |

**Try first on a board,** because the rest of a feature hangs on the answer: whether Bluetooth survives erasing 9 flash sectors in the middle of a session (O); how the portrait looks at 15 percent light (O); the battery reading on USB with and without a cell, against the guessed 4300 mV (E).

## 10. Open points for the owner

None of these stops the build. Each has a default above.

1. **Should a box with a party code sleep after 5 min or 15?** At 5, a player who is not being hit goes `away` during a long talk, and undo is lost with it. At 15 that is rare, and the box uses about 10 more minutes of screen-dimmed battery each time it is left lying. Recommended: 15 with a code, 5 without. Default until answered: 5 for both. It is one constant, `TK_SLEEP_PARTY_MS`.
2. **Keep the DM's rest question (K)?** It works only for players whose party screen is open, and saying "long rest" aloud is quicker. Default: build it, last. Dropping it removes one build step and nothing else.
3. **Help button.** Cut; a player at 0 HP flashes by itself. Bringing it back costs a flag bit and a 1 s hold on minus on the party screen.
4. Off at 3 s leaves 0.6 s to let go for the party screen. Default: keep it, and change the party time if it feels tight.
