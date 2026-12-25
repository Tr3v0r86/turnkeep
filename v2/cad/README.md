# Turnkeep v2 Strip-Box Compact: CAD, print 2

CadQuery model of `../case/r3-compact/CONCEPT.md`, built to `PLAN.md`, then revised after the first print to `PLAN-PRINT2.md`. Where this file and a plan differ, this file and `params.py` are current. Closed box **115.8 x 66.7 x 28.8 mm** (print 1: 107.1 x 66.7 x 28.8).

**Print 2 is unprinted. Every check is on the model only.** Dice, miniature, board, header pins, parts under the board, cell width and length and switch are not measured, and no switch is chosen.

**Confirm before printing: the battery thickness.** The recorded answer read "0.9mm"; this model takes it as 9.0 mm (`CELL_H`, third value on the `CELL_W, CELL_L, CELL_H` line).

## What print 2 changes

| Note | Change |
|---|---|
| Bezel toes broke | Toes are tapered blocks, 1.7 wide, 1.6 thick at the tip and 5.5 long at the plate (were 0.8 thick). Lugs 1.6 wide. Snap leg tapered 0.55 to 1.0 thick, 10 wide. |
| Header pins | Board sits on end supports between the two pin rows; ledges and FR4 shelf are gone. |
| Battery thicker | Bay for 9.0 plus 1.0 swell, printed cell guard with side rails over the pin tips, 0.4 of air above the guard, board 3.9 higher. Front and back walls are raised to 19.7 across the board bay only, with matching windows in the lid. Case height is unchanged. |
| Side dock | The lid, turned over its back edge as the tray, snaps to the base back wall with two more pairs of 6 x 3 discs. |
| More closure magnets | S6 and S7 on the back and front walls beside the board bay divider. Seven closure pairs. The box is 8.1 wider for S7 beside the mini and 0.6 for the dock boss. |

Two hanging parts are thinner than 1.6: the snap leg (0.55 to 1.0; a 1.6 leg could not flex) and the two 0.9 ribs that rest along the board dividers (0.7 tall, continuous).

## Heights (Z from the table)

Cell 1.3 to 10.3 (swell to 11.3), guard 11.3 to 12.1, parts under the board 12.5 to 16.0, PCB 16.0 to 17.2, bezel top 23.6, lid felt 26.6.

## Run

From this folder, in this order (several minutes in all):

    "C:/Users/trevo/.venvs/turnkeep-cad/Scripts/python.exe" -B build.py
    "C:/Users/trevo/.venvs/turnkeep-cad/Scripts/python.exe" -B verify.py
    "C:/Users/trevo/.venvs/turnkeep-cad/Scripts/python.exe" -B render.py
    "C:/Users/trevo/.venvs/turnkeep-cad/Scripts/python.exe" -B export_view.py
    powershell -ExecutionPolicy Bypass -File make_plates.ps1

`verify.py` reads the STLs that `build.py` wrote and exits 1 on any FAIL.

| File | Holds |
|---|---|
| `params.py` | measured, assumed and design numbers; the layout is derived |
| `parts.py` | base, lid, bezel, guard, dummies, magnets, docked tray |
| `coupons.py`, `build.py` | coupons and exports |
| `verify.py`, `assembly_checks.py`, `geom.py` | checks and measuring helpers |
| `render.py`, `export_view.py` | pictures and the comment viewer model |
| `make_plates.ps1` | Bambu Studio plates in `out/print/` |

Output in `out/`: STL in print orientation (base floor down, lid roof down, bezel outer face down, guard plate down), STEP in closed-box coordinates, `assembly.step`, `validation.md` and `.json`, `renders/`. `out/print1_stale/` holds the old print 1 plates and shelf drawing; do not print from it.

## Magnets

18 discs, 6 x 3 N42: 14 closure, 4 side dock.

| Disc pair | X | Y | Z (faces) |
|---|---|---|---|
| S1 | 4.0 | 4.0 | 16.0 |
| S2 | 20.05 | 62.7 | 16.0 |
| S3 | 111.8 | 4.0 | 16.0 |
| S4 | 111.8 | 62.7 | 16.0 |
| S5 | 4.0 | 19.6 | 16.0 |
| S6 | 57.9 | 62.7 | 16.0 |
| S7 | 57.9 | 4.0 | 16.0 |
| Dock left, right | 12.0, 103.8 | back face | 4.5 above the table |

**Polarity: every base disc shows N outward, every lid disc shows S outward**, at the seam and at the dock. Glue all base discs first, each against one marked master disc. After cure, let each lid disc snap onto its base partner and glue it with the touching face showing. Do one at a time; neighbours pull.

The dock pockets open outward. The discs are held by glue in tension: roughen them and use epoxy. Calculated pull for the two dock pairs at the 0.2 face gap is about 17 N, and about 59 N for the seven closure pairs (ideal coaxial discs). Expect less in practice. Before gluing S6 and S7 try the lid with the other five; if seven is too stiff, raise `DIV_MAG_RECESS` before printing the lid.

The dock is for use on a table. Do not lift the case by the tray. It docks one way only: lid turned over its back edge, against the base back wall. The USB face stays free.

**Antenna:** the S6 discs sit about 3 mm from the corner of the board at its far end, where the antenna is taken to be (not confirmed). The cell also now ends 7.6 from that end (print 1: 11.6). Test Wi-Fi or Bluetooth range with the case closed and open.

## Assembly

1. Glue magnets (above).
2. **Switch first**: lower it about 7 mm behind the front wall, slide it forward into the slot under the front left support, fix with a drop of hot glue behind it.
3. Cell, straight down onto 0.3 double-sided foam tape (`CELL_PAD`), centred between the floor ribs, leads toward the back. Run the switch lead under the rear left support and forward along the left wall, past the short floor ribs.
4. Guard straight down, rails beside the cell, leads through its rear notch. Centre cell and guard by eye.
5. Plug in, then the board straight down, a pin row each side of the guard.
6. Bezel: raise the rear about 10 degrees, lower the toes 0.6 behind their pockets, slide them forward, swing down until the rear snaps. Do not pry the snap leg against the board.

## Print settings

Bambu A1 mini, 0.4 nozzle, PLA Matte, 0.20 layers, no supports. The plates carry 220 C, Arachne, supports off, and 4 walls on the bezel plate. **Check these after opening, because reselecting a preset in Bambu Studio puts walls back to Classic.** The plates say "Cool Plate": pick the plate that is on the printer. Check the preview shows the post rings (0.67 to 0.72), guard rails 0.65, button tongues 0.6 and the snap leg (0.55 in its lower part). Use less fan for the bezel. Paint the seam away from both back walls. Layers cross the toes and the snap leg.

If the bezel does not click, run a blade along the ceiling of the snap pocket in the back wall. If a dock disc will not enter, set `DOCK_POCKET_D = 6.3` and rebuild.

## Plates, in print order

| Plate | Test |
|---|---|
| `1_coupon_a_magnet_station` | S3 corner of base and lid, three pocket sizes (ticks 1, 2, 3 = base 6.10, 6.15, 6.20 and lid 6.20, 6.25, 6.30). |
| `2_coupon_b_electronics` | `coupon_b2` (full electronics column and whole bezel), `coupon_b` (first 30 mm), guard. With the real board, cell and switch: pins clear the guard and supports; board sits level; lead fits; both buttons click with no preload, also with the board pushed to each side; snap the bezel in and out at least 10 times and look for whitening at the leg root and toes. |
| `3_coupon_c_fit_tray` | Trial base cut at 15.8. Dice and mini fit, in plan. |
| `4_coupon_dock` | Right rear corner of base and lid: discs enter, the two pieces snap back to back. |
| `5_case_base_lid` | The case. |
| `6_case_bezel_x2_guard` | Two bezels (flex one first) and the guard. |

If the bezel snap fails, `BEZEL_SCREWS = True` (two M2 x 6; the screw boss moved clear of S6; the full checks and renders were not run with it on).

## Measure before trusting the model

| What | Parameter | Assumed |
|---|---|---|
| Cell thickness, width, length | `CELL_H`, `CELL_W`, `CELL_L` | 9.0, 20, 50 |
| Tallest part under the PCB, JST plug fitted | `REAR_DEPTH` | 3.5, plus 0.4 air (`GUARD_AIR`) |
| Pin row spacing | `PIN_ROW_SPACING` | 22.86. With a 20 wide cell the railed guard needs at least 22.84 (rail 0.2 from the cell, 0.25 from the pins). Below that, use a flat guard with no rails. |
| Pin tip below PCB, strip height | `PIN_TIP`, `PIN_STRIP_H` | 8.5, 2.5 |
| Pin position along the board | (none: full length kept clear underneath) | the viewer and renders draw 12 pins centred; the reset slot is clear of the strips only if so |
| Solder joints on the display side | `PIN_JOINT_H`, `PIN_JOINT_FROM_USB` | 1.5 high, none nearer than 5.0 to the USB end. A joint nearer than that may touch a toe. |
| PCB underside at each end | `SUP_X`, `SUP_UNDER_PCB` | bare for 1.5 from each end, 6.5 to 9.5 from the centre line |
| Glass start, buttons | `GLASS_FROM_USB`, `BTN_*` | as print 1. Glass nearer than 5.6 to the PCB end needs a shorter toe root. |
| Dice and mini | as before | |

Guard width and rails, support seats, rear notch and floor ribs follow the cell and pin numbers. Rerun `verify.py` after any change: a cell and pin spacing that cannot work together shows as a FAIL.

Dice: change `D4_EDGE`, `D6_SIDE`, `D8_TIPS`, `D10_FLATS`, `D12_FLATS`, `D20_FLATS`, `DPCT_FLATS` and the matching `_H`, then rerun. Strips widen by themselves until each die is 0.5 from the posts. The dock boss to dice distance is checked, not solved.

## Warnings from verify.py

- Three CONCEPT comparisons (box, bezel top 23.6, bay table): print 2 departs from the concept on purpose.
- Peeling the lid about its left rim, post S7 brushes the top front corner of the miniature stand-in (1.21 mm3). Peeling about the back rim, the lid front wall meets its top front edge (up to 21 mm3 at 6 degrees). The stand-in is a full block and the mini lies loose, so a real one should move or miss. Lifting the lid straight off is clear.
- Base 26.0, lid 20.0, bezel 0.85 cm3 against concept estimates 22.7, 18.0, 1.5. Geometry is not tuned to match.
- Snap leg pried against the board: 1.02 percent strain against a 1.0 working limit (0.75 free gap). The swing window allows 0.88, which is 1.2 percent.

## Deviations from the print 2 plans and costs

| Item | Plan | Now | Why |
|---|---|---|---|
| Toe width | 1.9 | 1.7 | 1.9 hit a button when the board sat 0.3 off centre. |
| Air above the guard | none | 0.4 | The guard must not be lifted by the board's parts. |
| Guard | square edges | 0.4 chamfer on the top side edges | First-layer spread and pin lead-in. |
| Floor ribs by the cell | 0.3 from the cell | 0.15 | Cell and board off centre in opposite directions could jam pins on the guard. |
| Rear left support | column | 45 degree corbel, left ribs 1.8 short of the divider | The cell lead had no way to the switch. The cell is now stopped toward the back on the right side only. |
| Mini fence | solid | notched at the reset slot | It blocked the reset tool. |
| Dock boss top | 8.4 | 8.7 | Only 0.5 of plastic over the pocket. |
| Raised dividers | 0.3 slot at the raised walls | joined | A 0.3 slot strings or half welds. |
| Snap leg dogleg | starts 0.1 above the raised wall | 0.1 below it (`SNAP_JOG_Z`) | Was 0.35 from the lid; now 0.45. |
| `MINI_CORNER_FREE` | optional narrower box | not built | The mini is modelled as a full block. About 8 mm of width could come back if the real one leaves the front right corner of its bay empty. |
| `D8_GIVE` | fixed 1.1 | 1.1, limited by the spare depth | Larger dice would otherwise overfill the d8 cell. |
| Viewer group id | | the guard keeps the id `shelf` | The viewer uses it. |

Rim depth of the docked tray over its felt: 10.4, **6.5** across the two 29.4 lid windows, **4.3** across the 13 mm USB notch on the far side. A rolling die can escape there.

## Not verified

- No print, fit, warp, heat, shake, magnet pull or thumb force test of print 2.
- Whether the print 1 rear snap leg survived is unknown. Modelled peak strain is 0.68 percent at the 0.50 deflection needed; smooth beam estimate, layers cross the leg.
- The front hook strength is limited by the thin plate strip beside each button slot (about 2.5 N per toe at an assumed 30 MPa), not by the toe itself. It is still well above the print 1 toe (about 0.9 N).
- The snap window is a 2D model: 0.40 nominal, 0.22 with the board fully back. Print tolerance could use up the latter.
- **The switch is not chosen.** Its body is a placeholder with no actuator, pins or wires.
- The guard is located by the cell, the pins and the end supports only. JST plug, cell leads and USB cable body are not modelled; the lead route is checked as a 1.8 square path.
- Guard rails (0.65) and the 2D toe insertion search are untested on a real printer.
- The plates are arranged and preset, not sliced.
- Window shows glass border lengthwise; the active area position is unknown.
