# Turnkeep v2 design brief

Status: design round 1, 2026-12-24. Nothing here is built or tested. Every board and die dimension is nominal until measured on the bench.

## Why v2

v1 works as a prototype and fails as an object. Trevor's verdict after living with it:

1. Heavy and thick. Bare shell 166 x 110 x 36 mm, about 300 g of printed plastic before battery.
2. The outside wrap stopped the magnets working.
3. The lid warped over time and no longer sits flush.
4. The interface needs too much clicking to be useful at the table.

## What the v1 review found (causes)

- Thickness comes from storage, not electronics: floor 2.4 + felt 2 + mini lying sideways 25 + clearance 1 + lid felt 2 + lid skin 3.6 = 36 mm.
- The body is a pocketed block, not a shell: 267 cm3 of plastic, 47 percent of its bounding box. Solid walls of 5 to 9 mm and up to 14 mm of solid floor under shallow pockets.
- The electronics corner stacks battery under board with about 17 mm of air and support structure between them. Module top stands at 37.2 mm. Battery beside the board would make a 13 to 14 mm module.
- Lid: L-shaped, flat 3.6 mm slab, no ribs, printed in PLA, wrap glued to one face only, no hold-down on the front long edge or the left end. Five small magnet pairs with a designed 0.4 mm gap. Any wrap, glue or felt on the seam opens that gap to 1.4 mm or more. The tray dock tolerates 1.2 mm; the wrap adds 2 mm.
- Electronics mount: 12 heat-set inserts, 12 screws, loose printed button plungers, jack-screw supports. Three repair rounds. Static CAD checks missed every real failure (tilt, bow, board moving under button presses).
- UI: landscape 320 x 170, menu tree. Taking 7 damage costs 9 presses; damage of N costs N + 2. No hold-to-repeat. Long rest is 8 presses with no confirm. Short rest does not exist.
- Firmware: no radio, no runtime character loading (character is compiled in), no battery gauge, no backlight dimming, no idle sleep. Good bones worth keeping: pure state reducer, host-tested button filter, desktop simulator, save-failure rollback.
- Character format v1: one spell-slot pool, one class resource, no ability scores, saves, hit dice, death saves, conditions or rest reset rules.
- No power number was ever measured. The 3000 mAh, 57 x 39 x 8 mm cell is far larger than needed.

## Trevor's decisions for v2 (2026-12-24)

| Topic | Decision |
|---|---|
| Board | Keep the non-touch LilyGo T-Display-S3 he owns. Portrait, 170 x 320, two buttons. |
| Contents | One standard 7-dice set and one miniature. The pen is removed. |
| Lid | The lid still becomes a rolling tray. |
| Covering | No outside covering is required. A design must never depend on magnets pulling through a covering. |
| Phones | Android, iPhone and friends' phones. Bluetooth plus at least one fallback route. |
| Interface | Portrait. Key stats at a glance. Minus and plus manage health. Long press for short or long rest. Far less clicking. |
| Web app | Sign in, enter D&D stats, connect over Bluetooth, push the character to the box. |
| Rival designs | Four case designs that rethink the box. Rival designs for the interface and the web app too. Designs come from both Claude and Codex Astra. |

## Round 2 steer (Trevor, 2026-12-24, after seeing round 1)

- **Magnets are the closure.** He wants the parts to click together, with more magnets than v1. Sliding rails are out: their tolerance may change as parts warp. This replaces the round 1 lean toward a magnet-free slide.
- Magnets must work by design this time: bare magnet-to-magnet or magnet-to-steel contact at zero gap, never through felt, glue or a covering; the lid located by a lip or pins so the magnets only hold, never align; enough pairs along every free edge that a slightly bowed lid is pulled flat.
- He likes the Folio (book) and the Slab. Round 2 develops magnet-first versions of both, and hybrids.
- **Compact electronics.** The battery plugs straight into the board. No wiring bay or void behind the board is needed. The cell may sit directly against the board or beside it, whichever makes the smaller module.
- Working defaults until he says otherwise: keep the mini's base (30 mm class) with a bay that also suits a detached base; rest gesture as in the Ledger interface; a box-hosted Wi-Fi page stays in scope for iPhone.

## Round 3 steer and print target (Trevor, 2026-12-24)

- Smallest possible box, thin walls, no hinge, magnets snap the lid on. Result: Strip-Box Compact, `v2/case/r3-compact/`, CAD in `v2/cad/`.
- Printer: Bambu Lab A1 mini, open frame, 180 mm bed. Filament: PLA Matte. ASA is out; PETG stays possible on the same files if heat becomes a problem.
- Dice are plastic.

## Fixed hardware facts (nominal, to be measured)

- T-Display-S3 PCB 60.8 x 25.5 x 1.2 mm. Glass 49.9 x 26.0 mm. Glass face to rear components 9.9 mm. No headers fitted.
- Active display area about 22.6 x 42.6 mm at 191 ppi.
- USB-C centred on one short end. Both buttons sit at that same end, 18.1 mm apart, 2.3 mm in from the edge, tops 2.7 mm below the glass. In portrait with USB at the bottom they fall naturally as left and right.
- Side reset switch near the USB end; unreachable in v1.
- Battery connector JST 1.25 mm two-pin; polarity to be verified. Battery voltage on GPIO4 (never read in v1). GPIO15 must be high to run on battery. Backlight GPIO38.
- 16 MB flash, 8 MB PSRAM, Bluetooth 5 LE. Only about 3.1 MB of flash is partitioned today.
- Trevor's miniature as printed: 27.4 x 29.3 x 39.0 mm. Lying on its side it needs about 39 x 33 x 25 mm; the 25 mm base on edge sets that depth.
- Standard 16 mm dice set lying flat needs a 20 to 21 mm deep cavity (d20 about 20 mm across flats, d12 18 to 19, others 14 to 17). Longest dimension of any die about 24 mm.

## Targets

- Thickness: 30 mm or less overall, with a stretch goal of 26 mm. State honestly what sets the limit.
- Printed mass: 150 g or less, stretch 110 g.
- Lid stays flat and flush after months in Bangkok heat. Material, geometry or reinforcement must explain why.
- Closure holds when shaken upside down, with bare plastic or metal contact at every holding point.
- Electronics module 14 mm or thinner, battery beside the board, thin cell of 500 to 700 mAh class.
- Board mounts without jack screws or loose plungers, in at most four fasteners, with reset reachable and USB-C usable while closed.
- Fits a 180 mm printer bed. Prints without support where possible.
- Common in-play actions: damage or heal of any size in a few presses; rest in one deliberate gesture with a confirm; nothing essential more than one step from the main screen.

## Ideas found outside (leads, not requirements)

- Lid registers on an interior lip, not a flat face.
- Sliding dovetail lid: no magnets, rails hold the lid flat.
- Lid lined on the inside only is the rolling tray.
- Dice in a single row in a 25 mm channel (slim vault form).
- Latches instead of magnets; or magnets flush in a bare rim with steel strike plates.
- Carbon rod or 0.2 mm steel shim embedded in the lid at a print pause.
- PETG, ASA or carbon-filled PETG instead of PLA for creep and heat.
- A miniature with a detachable base can lie in about 15 mm.
- No dice-and-mini case with a built-in character screen was found for sale or as a printable model.

## Outputs of this round

- `v2/case/<concept>/`: concept sheet, dimension stack-up, drawings.
- `v2/ui/<concept>/`: interaction spec and screen frames at 170 x 320.
- `v2/webapp/<concept>/`: architecture, screen flow, costs.
- `v2/contract/`: CharacterPack v2 and the device transfer protocol, shared by firmware and web app.
