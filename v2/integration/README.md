# Turnkeep v2 integration

Runs the web app and the firmware core against each other on a PC. No board, radio or ESP-IDF is involved.

## Run

From the repo root:

```sh
node v2/integration/run.mjs          # build the simulator, then the scenarios and parity checks
node v2/integration/run.mjs --all    # also every firmware host test and every web app test
```

Needs Node 20 or newer and the Python with `ziglang` that `firmware/tools/host-test.mjs` uses (`~/.venvs/turnkeep-fw`, or set `TK_PYTHON`). Several minutes, most of it the random parity sessions. Exit code 0 means everything passed.

## What is real and what is faked

| Piece | In this harness |
|---|---|
| Web app model, encoder, journeys (`flow.js`), client, `ble.js`, `serial.js`, preview drawing | The shipped modules |
| Firmware `core/` (decode, protocol, Ledger, button filter, storage rules, draw list) | The real C, in `firmware/build-host/turnkeep-sim` |
| COBS and CRC framing on USB | The real C, through `firmware/build-host/vec` |
| Bluetooth radio, GATT, MTU, USB port | Fakes in `lib/links.mjs` |
| `main.c`, `ble.c`, `usb.c`, `link.c`, LVGL, NVS, battery, backlight, sleep | **Not run** |
| Time | Virtual, shared by the app and the box (`lib/world.mjs`) |

`scenarios.mjs` holds stories that run in order, so an early failure can cause later ones: the original one on one box; SETUP, portrait, session log and play keys 13 and 14 on one box; and two player boxes with a DM box, each a simulator of its own, passing beacons (party screen, help flash, DM board, rest question).

`parity.mjs` compares the firmware with the reviewed prototype: the Ledger vectors (L40 and L41 up to the view the prototype lacks, L50 to L62 not at all), then 330 seeded random button sessions, each up to the link window or the Tools page. It fails if fewer than 392798 states are compared (90 percent of the count before round 3; add seeds, never lower it). It also compares the web preview's wording with the firmware draw list, and the Tools page with the spec. The simulator's radio is the harness copying bytes: nothing about ESP-NOW is tested.

The box steps to try on real hardware are in [TEST-ON-HARDWARE.md](TEST-ON-HARDWARE.md).

## Fixes made outside this folder

After these all three suites pass and `sw.js` is stamped.

| File | Defect the harness or a review exposed | Fix |
|---|---|---|
| `webapp/app/src/ui/push.js` | A dimmed box swallows the first press, so "hold both buttons until the rest sheet shows" never succeeds on the first hold | The instruction says to wake a dim screen first |
| `webapp/app/src/ui/preview.js`, `ui/box-panel.js`, `sim/box.js` | The simulated box and editor preview drew different words from the box on the rest, link, receiving, prompt and empty screens, showed max HP instead of the kept HP on the prompt, and squeezed a long name the box cuts | Aligned to `firmware/core/src/view.c` |
| `webapp/app/src/ui/preview.js` | With two hit die sizes the preview said `Dice d10` and totalled the dice on the rest sheet; the box says `Hit d10` and lists each size | Aligned to `view.c`; parity now has a two-die character |
| `firmware/core/src/box.c`, `view.c` | After a declined, failed or dropped push the link window stayed open but the box showed the main screen (protocol 4.1 says LINK) | The box returns to LINK, which also shows `PUSH FAILED`; single presses do nothing there until both are tapped or the window closes |

## Seen and not changed (owner decisions)

1. If the last reply of a successful Bluetooth push is lost, the window has already closed, so the app says "Check the box". The next push asks "the box has revision N, this browser last saw N-1" although the box holds this browser's own bytes, and sends revision N+1. Safe, but surprising.
2. While the HURT, LOW or DOWN word is on the screen the name is cut to fit (`Bram Thorn` shows as `Bram Tho`).
3. The long rest list on the box shows at most 4 lines; the prototype shows 5.
4. Battery percent is visible only at 15 percent or less (`BATT n%` in place of the name) and is not logged.

## Limits of this evidence

- `src/sim/box.js` is not used here; the box is the firmware core.
- A lost frame and a flipped bit are injected between the app and the box. A real Bluetooth link does its own retransmission, so these mostly test the protocol's defences.
- The fake radio calls `tk_box_connect` directly. The NimBLE callbacks, the event queue and `link.c` are not part of this run.
- Screen parity compares strings only, not positions, sizes or colours.
