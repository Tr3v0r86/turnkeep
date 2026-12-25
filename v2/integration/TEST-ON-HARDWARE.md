# Turnkeep v2: test on hardware

For a LilyGo T-Display-S3, **non-touch**. Nothing here has been run on a board. The screen words and numbers come from the simulator; feel, layout, colours, radio, battery and power are what you are testing.

Terms: **minus** is BOOT (left, USB at the bottom). **Plus** is KEY (right). **Tap** is under 0.4 s. **Both** means press within a tenth of a second of each other. **Tap both** lets go within half a second; **hold both** is 1.2 s. Keep holding both and the party screen comes at 2.4 s and **off** at 3 s, so let go when the screen you want appears.

Write down any result that differs, with the step number.

## A. Build and flash (machine with ESP-IDF 5.4)

Use **PowerShell**, not Git Bash (IDF refuses MSys). ESP-IDF does not support spaces in paths, so build from a copy at a short path.

| # | Do | Expect |
|---|---|---|
| A1 | `node v2/integration/run.mjs --all` from the repo root | Everything passes |
| A2 | In PowerShell at the repo root: `robocopy firmware C:\tk\firmware /E /XD build-host build-v2 managed_components /XF sdkconfig`. Then `. C:\Espressif\tools\Microsoft.v5.4.5.PowerShell_profile.ps1` and `cd C:\tk\firmware`. Delete `boards\tdisplay-s3-v2\sdkconfig` if present. After any source change, run the `robocopy` line again | Prompt ready, `idf.py --version` says 5.4 |
| A3 | `idf.py -C boards/tdisplay-s3-v2 -B build-v2 build` | Downloads LVGL 9.6.0 and `esp_lvgl_port` 2.9.0, then builds. Round 3 built on the development PC with no warnings; it has never been flashed. Report any error |
| A4 | `idf.py -C boards/tdisplay-s3-v2 -B build-v2 size` | The app fits the 4 MiB slot |
| A5 | If the board holds anything you want (v1 included): `python -m esptool -p COMx read_flash 0 0x1000000 C:\tk\board-backup.bin` | A 16 MB file. Keep it out of the repo |
| A6 | `idf.py -C boards/tdisplay-s3-v2 -B build-v2 -p COMx erase-flash`, then the same with `flash` | Both succeed. **The erase removes everything on the board.** If the port is not found, hold BOOT while plugging in |
| A7 | Press RST or replug | The firmware starts |

Logs and crash text go to UART0 (GPIO43 TX, GPIO44 RX), not to the USB port. `monitor` shows nothing without a USB to UART adapter.

## B. First boot

| # | Do | Expect |
|---|---|---|
| B1 | Look at the screen | Portrait, upright with USB at the bottom. `TURNKEEP`, `no character`, four characters (the box name), seconds counting down from 60. Write the four down |
| B2 | Check the picture | Black background, white text, nothing shifted or cut at any edge. The backlight does not flash a garbage frame at start |
| B3 | Wait a minute | `press to link`, and the screen dims |
| B4 | Press either button | The four characters and the countdown return |
| B5 | If it says `NO STORAGE` | See `firmware/README.md`, step 3. Stop here |

## C. Push Mara from Chrome on the computer

| # | Do | Expect |
|---|---|---|
| C1 | `cd v2/webapp/app`, `node tools/serve.mjs`, open `http://localhost:8080` in Chrome. Bluetooth on. Do **not** pair the box in Windows settings | The character list |
| C2 | "Add example (Mara Vale)", then "Send to box" | The send page. If Mara was edited in this browser before, delete her and add her again |
| C3 | Box window open (press a button if it says `press to link`). Tap "Bluetooth" | Chooser lists `Turnkeep-XXXX` with the box's four characters |
| C4 | Pick it | Progress, then "Done. The box should read: Mara Vale, HP 40 of 40, AC 18, revision 7." No prompt on the box (it was empty) |
| C5 | Look at the box | `Mara Vale`, large `40`, `of 40`, `AC 18`, `DC 13`, `Slot 1` three filled pips, `2nd Wind` three, `both: pools`, `hold both: rest` |
| C6 | "Box" page, open the window (step E1), "Bluetooth", read | Mara Vale, revision 7, the same numbers |

## D. Buttons and Ledger gestures

Start from C5. Wait for each number to settle (a line drains, about 1.2 s) unless told otherwise. If the screen has dimmed, the first press only wakes it (`AWAKE`); wait a second before holding both.

| # | Do | Expect |
|---|---|---|
| D1 | Tap minus once, then at once tap both | `DAMAGE`, `39`, `-1`, `was 40`, `both: drop`. Then back to 40, nothing saved |
| D2 | Tap minus 7 times quickly | Each tap counts once, none lost or doubled. Ends `-7`, settles at 33, `both: undo -7` |
| D3 | Tap both within 5 s | 40 again, `UNDID -7` |
| D4 | Hold minus. When `-5` appears (about 0.9 s), keep holding and tap plus twice, then let go | `-1`, then `-5`, then `-6`, `-7`. Settles at 33. If it reached `-10` first, tap both and retry. Note whether this is easy |
| D5 | Tap plus 5 times | `HEAL +5`, settles at 38 |
| D6 | Tap plus once, tap both, tap both | `HEAL +1`, then `TEMP HP`, then dropped. HP stays 38 |
| D7 | Tap plus twice, let it settle, then tap plus 5 times | HP 40, then `TEMP HP +5`; after 2.5 s `+5 temp` and `TEMP 5` |
| D8 | Tap minus once; then tap minus 4 times | 40 with `+4 temp`; then 40 with no temporary HP |
| D9 | Wait 6 s, tap both | Pools page: `HP 40/40`, `Slot 1 3/3` highlighted, `2nd Wind 3/3`, `Surge 1/1`, `Hit dice 4/4`, `UNDO`. The bottom line alternates `both: next` and `hold +: tools` |
| D10 | Tap minus. Then tap both, tap minus, three times over | Slot `2/3`, 2nd Wind `2/3`, Surge `0/1`, Hit dice `3/4` |
| D11 | Tap plus on Hit dice, then tap minus again | `4/4`, then `3/4` |
| D12 | Tap both (to UNDO), tap minus | `- undo it`; Hit dice back to `4/4`, `UNDID HD -1` |
| D13 | Tap both | Main screen |
| D14 | Hold both and watch | A ring fills from about 0.5 s; the sheet opens at 1.2 s: `SHORT -` with `2nd Wind 2>3`, `Surge 0>1`; `LONG +`; `dice 4d10+12`; `let go first` and `or hold: party`, then `- short + long` and `hold both: link` |
| D15 | Let go, tap minus | `SHORT REST`. 2nd Wind 3/3, Surge 1/1, Slot 1 still 2/3 |
| D16 | Tap minus 3 times, settle, hold both, let go, tap plus | `LONG REST`. HP 40, Slot 1 3/3 |
| D17 | Hold both, let go, tap both | Sheet closes, nothing changed |
| D18 | Open the sheet and leave it | Closes by itself after 6 s |
| D19 | Hold minus until the number stops, let go | Stops at `-40`; then the death save screen: `DOWN`, `roll a d20`, three round `PASS` pips, three square `FAIL` pips, `- fail + pass` |
| D20 | Wait 3 s. Tap minus. Wait 2 s. Tap plus. Wait 2 s. Tap plus twice, and at once once more | One fail mark; one pass; then three passes and `STABLE`. The extra tap does nothing (1.5 s lockout); the hint reads `- fail + heals 1` |
| D21 | Wait 2 s, tap plus | `HEAL +1`; HP 1, `LOW`, save marks cleared |
| D22 | A second player tries D2, D9 and D15 cold | Note mis-presses: chords read as single taps, holds that fire too soon or too late |

## E. The link window

| # | Do | Expect |
|---|---|---|
| E1 | Hold both until the rest sheet shows. Let go. Wait until it says `hold both: link`. Hold both again | `LINK`, the four characters, `60 s left`, `both: close` |
| E2 | Tap minus, tap plus | Nothing happens |
| E3 | Tap both | Main screen, window closed |
| E4 | Open again and wait | Closes after 60 s |
| E5 | Open, then start a send, and time the connection | The app connects within a few seconds of picking the box |
| E6 | With the window closed, try to send | Chooser does not list the box, or the app reports it did not connect. Nothing changes |

### E7 to E8: by hand, from the browser console

On `http://localhost:8080` in desktop Chrome, open DevTools, "Console". Open the box window (E1), paste this, and pick the box. The replies were checked against the simulator only; this code has not been run against a radio.

```js
const id = (n) => `7341000${n}-7f06-4b82-8176-12364f21eb6f`;
const dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [id(1)] }] });
const svc = await (await dev.gatt.connect()).getPrimaryService(id(1));
const rx = await svc.getCharacteristic(id(2)), tx = await svc.getCharacteristic(id(3));
let got = [];
tx.addEventListener('characteristicvaluechanged', (e) => { const b = new Uint8Array(e.target.value.buffer); got.push(b); console.log('box:', b.join(' ')); });
await tx.startNotifications();
const send = async (bytes) => { got = []; await rx.writeValueWithResponse(new Uint8Array(bytes)); await new Promise((r) => setTimeout(r, 500)); return got[0]; };
const hello = await send([1, 0, 2, 0]);
console.log('frame size', hello[3] + 256 * hello[4]);
await rx.writeValueWithResponse(new Uint8Array(300)).then(() => console.log('LONG WRITE ACCEPTED'), (e) => console.log('long write refused:', e.message));
```

| # | Do | Expect |
|---|---|---|
| E7 | Read the console | `frame size` is 244 on a modern computer (20 is the floor). **Write the figure down**, and again from a phone if you can. The 300 byte write prints `long write refused`; `LONG WRITE ACCEPTED` is a failure |
| E8 | With a character on the box, paste the two lines below, then at once hold both | `RECEIVING`, `0%`; holding both for 1.2 s prints `box: 127 1 ...` ending in `1`, and the box shows `LINK` with the old character kept. You have 5 s before the box gives up by itself (`PUSH FAILED`) |

```js
const stat = await send([6, 0]);
await send([2, 1, 1, 0, 100, 0, 0, 0, 0, 0, ...stat.slice(11, 15), 0, 0, 0, 0]);
```

Afterwards run `dev.gatt.disconnect()` and tap both on the box.

## F. Edit, prompt and conflict

Open the link window (E1) before every send, read or bring back in F to H. If the box already shows `LINK`, it is open.

A send that is declined, times out or drops leaves the window open: the box goes back to `LINK` (at least 20 s left), and single presses do nothing until you tap both or it closes.

| # | Do | Expect |
|---|---|---|
| F0 | Long rest on the box (hold both, let go, tap plus) | HP 40 of 40, everything unspent. F1 counts from here |
| F1 | On the box take 7 damage and spend one slot (D2, D9, D10). In the app edit Mara: max HP 48. Open the window, send | No prompt. Box shows `41` of `48`, slot still `2/3`. App says revision 8 |
| F2 | On the box spend a second slot. In the app set level 1 slots to 1. Send | Box: `NEW SHEET?`, `Mara Vale`, `play will not fit`, `hold +: accept`, `tap -: keep`. App: "Look at the box" with a countdown from 20 |
| F3 | Tap minus | App "Declined on the box". Box unchanged, no message, back on `LINK` |
| F4 | Send again. Do nothing for 20 s | App "Nobody answered on the box". Box unchanged, back on `LINK` with `PUSH FAILED` for a few seconds |
| F5 | Send again. Tap plus | Nothing: a tap never accepts |
| F6 | Hold plus for a second or more | Accepted. Slot shows `0/1`. Releasing plus does not count as a heal |
| F7 | Second browser (Edge): "Box" page, read, "Add this character". Edit max HP to 42, send | Accepted with no question |
| F8 | First browser (not re-read): change AC to 19, send | Asks first: the box has a newer revision than the sheet here. Press "No": "Cancelled", box unchanged |
| F9 | Send again and press "Yes, send" | Box shows AC 19 and the first browser's max HP, revision one higher. Damage and slots carried over |
| F10 | Create a character `Bram Thorn` (max HP 24, AC 18) and send | App says the box holds a different character; after Yes the box asks: `other character`. Hold plus |
| F11 | "Box" page, "Bring back the previous character" | Box asks `go back`. Hold plus. Mara returns with her own HP and slots |
| F12 | Edit Mara: max HP 120, send, then long rest on the box. Then take 21 damage | `120` in slightly smaller digits, nothing cut or overlapping (`of 120` below); at `99` the large digits return |

## G. Chrome on Android

Web Bluetooth needs `localhost` or HTTPS. Simplest without publishing anything: enable USB debugging on the phone, plug it into the computer, open `chrome://inspect/#devices` in desktop Chrome, "Port forwarding", add `8080` to `localhost:8080`, keep that tab open.

| # | Do | Expect |
|---|---|---|
| G1 | With `serve.mjs` running, open `http://localhost:8080` in Chrome on the phone | The app, usable at phone width |
| G2 | Turn on Bluetooth; allow "Nearby devices" (or location on older Android) when asked | No permission error |
| G3 | Open the box window, "Box" page, read, "Add this character" | Chooser shows `Turnkeep-XXXX`; Mara appears on the phone |
| G4 | Edit something on the phone and send | Arrives; play state kept |
| G5 | During the chooser, check the screen instructions | Readable while you work the box |

## H. Dropped links and USB

| # | Do | Expect |
|---|---|---|
| H1 | Disconnect and send again five times in a row | Every send works; the box never needs a restart |
| H2 | Start a send and at once turn the computer's Bluetooth off, then on | Either the send completes after a retry, or the app reports a lost link. The box keeps a whole character. A Mara push is very short, so this may be hard to hit; 20 sends with three interruptions is the target |
| H3 | When a send asks on the box, walk out of range or turn Bluetooth off | Prompt disappears, box back on `LINK`, old character stays, app says to check |
| H4 | Close any monitor. With the data cable in, "USB cable", pick the port | The box does **not** reset when the port opens. The app says to open the link window; do E1 and the transfer runs |
| H5 | Unplug during a USB send | Old or new character, never a mix |

## I. Power, persistence, battery

| # | Do | Expect |
|---|---|---|
| I1 | Note HP, slots and revision. Press RST | Same values. Window closed |
| I2 | Remove all power (USB and battery), restore | Same values |
| I3 | Change HP, wait 3 s, pull power | The new HP is there |
| I4 | Pull power during a send, several times | Always a complete old or new character, never `no character` |
| I5 | Leave it idle 20 s | Dims to about 15 percent. The first press only wakes (`AWAKE`), and takes no damage |
| I6 | Leave it idle 5 minutes with the window closed | Screen off (deep sleep), at 5 and not before 4:59. Either button wakes it; that press changes nothing. `UNDO` now says `nothing` |
| I7 | On battery, repeat I6 and check it stays on after wake | The board holds its own power (GPIO15) |
| I8 | On USB with no battery | The name shows, no `BATT` line; the gauge at the top right is cyan |
| I9 | On a charged battery | The name shows and the gauge is green. The number is on the Tools page (tap both, hold plus), top right. It is uncalibrated |
| I10 | Run the battery down, measuring with a meter | `BATT n%` replaces the name at about 3.43 V or below. Note the voltage where it first shows and where the board dies. The curve (3.30 to 4.15 V) is a guess to calibrate |
| I11 | Measure current: screen on, dim, advertising, deep sleep | Record the four figures. No target is set |

## J. Finish

| # | Do | Expect |
|---|---|---|
| J1 | Put the board in the case | BOOT is minus and KEY plus under your thumbs; both can be pressed together reliably; USB plugs in |
| J2 | Repeat D2, D4, D14 and E1 in the case | Same as bare |

The longer bench checks (50 power cuts during a push, stack high-water marks, core dump read) are in `firmware/README.md` and `v2/contract/TRANSFER-PROTOCOL.md` section 6.

## K. Round 3: two boards on USB

Not done: nothing below has been run on a board. It assumes sections A to I pass on one board. Both boards stay on USB data cables. Identify each port by plugging in one at a time, and check that no other session is using either. Flash **without** erasing (`idf.py -C boards/tdisplay-s3-v2 -B build-v2 -p COMx flash`, once per port), so characters stay. Call the boxes A (Mara Vale) and B (Bram Thorn). A on USB stays a player box and still sleeps after 5 minutes; only a DM box on external power stays awake.

**Try these three first,** because the rest hangs on them: K14 (Bluetooth survives the flash erase), K15 (the portrait at dim light) and K25 (the battery reading on USB).

Gestures used below. **Pools:** tap both. **Tools:** tap both, then hold plus. **Party:** hold both 2.4 s and let go when `PARTY` shows. **Link window:** hold both to the rest sheet, let go, hold both again.

### Power, death saves, wake lock

| # | Do | Expect |
|---|---|---|
| K1 | On A, hold both and keep holding | Rest sheet at 1.2 s, `PARTY` at 2.4 s with a shrinking red bar and `let go now` / `or hold: off`, then `OFF` / `let go` at 3 s. Let go: dark. Either button wakes it, HP unchanged |
| K2 | Ten times: hold until `PARTY`, then let go | Stays on the party screen at least 9 of 10 times |
| K3 | Let A dim (20 s), pick it up, hold both | At 1.2 s `keep holding: off` with a red bar and `let go: stay on`. Let go: stays on, nothing changed. Hold both again: rest sheet |
| K4 | Ten times: pick a dim box up clumsily, pressing both ways | HP never changes |
| K5 | Take A to 0 HP, then one fail, one pass, tap plus, tap both, wait | Marks appear; `HEAL +1`, then HP 1 and the marks are gone |

### Tools: dice, concentration, initiative, undo

| # | Do | Expect |
|---|---|---|
| K6 | Tools, row `Dice`, press either button. Tap minus through the dice, tap plus, hold plus | `d20` `d12` `d10` `d8` `d6` `d4` `d100`; one result; two results, higher bright. Nothing on the main screen changes |
| K7 | Roll d20 about 200 times | Looks even; `100` on d100 fits the panel |
| K8 | Tools, tap both to `Concentration`, tap plus, wait 10 s. Take 24 damage | Cyan `C` on the main screen; `CON DC 12` blinks for 5 s. Tap both within 5 s still undoes |
| K9 | Tools, `Initiative`: set A to 17, B to 12 (tap one step, hold in fives) | `in 17` beside `of 40` (left out if temporary HP leaves no room). Still there after off and on. A long rest clears it |
| K10 | Change HP and watch the bottom | Amber undo bar, clearly visible, gone after 5 s |

### Portrait, log, level up, print (web app)

| # | Do | Expect |
|---|---|---|
| K11 | Editor, "Portrait", "Choose a picture", drag, zoom, "Save portrait" | It shows on the list, editor, preview face tab and print card |
| K12 | Note A's free state, open the link window, send Mara over Bluetooth | Sheet, then "Sending the portrait" with a moving bar. Time it (estimate about 8 s) |
| K13 | Let A dim | Portrait, name, HP, bar, `in 17`, `C`. First press only wakes |
| K14 | Change the picture and send over Bluetooth, five times | Every time: no reboot, no lost link during the flash erase. Write down any failure |
| K15 | Judge the face at dim light, and the colours | Right way up, red is red and blue is blue, recognisable at 15 percent. If too dark, say so |
| K16 | Turn Bluetooth off halfway through the portrait bar, then send again | The sheet stays; the app says the portrait step did not finish; the second send completes it |
| K17 | Send Bram to A (accept), then "Bring back the previous character" (accept) | Bram has no face; Mara's picture returns |
| K18 | "Remove portrait", send | The dimmed screen is the main screen again |
| K19 | Play ten minutes on A, noting damage, healing and rests on paper. Open the window, "Box" page, read | "Last session" matches the notes. A second read adds nothing. A rest that changed nothing is not counted |
| K20 | "Level up" Mara 4 to 5 and send; print the card (A4 and Letter) | Damage taken is kept; one page each |

### Party, DM box, rest question

| # | Do | Expect |
|---|---|---|
| K21 | Box page, "Party": `MARA42`, set on A over USB and B over Bluetooth. Open the party screen on both | Both show tag `AE1C`. Within 4 s A lists Bram and B lists Mara. Higher initiative first |
| K22 | Run section 9 of `v2/contract/PARTY-LINK.md`, steps 6 to 17, with these changes: a sleeping box shows `away`; sleep is 5 min | As written there |
| K23 | A's party screen open. Take B to 0 HP | B's row flashes red for about 10 s, within about a second. Healing stops it |
| K24 | Leave B alone for 5 min | It sleeps; A shows it muted with `away` and its last HP |
| K25 | With and without a cell, on the computer cable and on a wall charger, read the Tools number | Cyan and `USB` on the computer. Write down what the wall charger shows (the 4300 mV limit is a guess) |
| K26 | Box page, "This box is for": set B to the DM. Keep the code | B shows `DM`, `n near`, Mara's row. It neither dims nor sleeps for an hour on USB |
| K27 | A on the party screen. On B hold plus until the bar fills (1 s) | B says `rest asked`; A shows `LONG REST?`, `the DM asks`, what changes |
| K28 | On A tap plus, repeatedly | Never accepts |
| K29 | Hold plus 1 s on A | Long rest: HP full, then the main screen with the undo bar |
| K30 | Half a minute after K27, damage A, open its party screen, ask again from B; answer with tap minus | The question shows again; "not now" changes nothing |
| K31 | Ask 20 times from across the room | Count how often A never shows the question |
| K32 | Set B back to "a player" | Bram returns, unchanged |
