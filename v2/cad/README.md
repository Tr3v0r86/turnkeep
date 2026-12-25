# Turnkeep v2 Strip-Box Compact: CAD, print 2

CadQuery model of `../case/r3-compact/CONCEPT.md`, built to `PLAN.md`, then revised after the first print to `PLAN-PRINT2.md`. Where this file and a plan differ, this file and `params.py` are current. Closed box **107.7 x 66.7 x 28.8 mm** (print 1: 107.1 x 66.7 x 28.8).

**Print 2 was printed: the board fits the bay snugly, so the bezel is gone and a small button cap replaces it (see "Button cap and JST relief"). The cap and the JST relief are unprinted; every check is on the model only.** Dice, miniature, board, header pins, parts under the board, cell width and length and switch are not measured, and no switch is chosen.

**Confirm before printing: the battery thickness.** The recorded answer read "0.9mm"; this model takes it as 9.0 mm (`CELL_H`, third value on the `CELL_W, CELL_L, CELL_H` line).

## What print 2 changes

| Note | Change |
|---|---|
| Header pins | Board sits on end supports between the two pin rows; ledges and FR4 shelf are gone. |
| Battery thicker | Bay for 9.0 plus 1.0 swell, printed cell guard with side rails over the pin tips, 0.4 of air above the guard, board 3.9 higher. Front and back walls are raised to 19.7 across the board bay only, with matching windows in the lid. Case height is unchanged. |
| Side dock | The lid, turned over its back edge as the tray, snaps to the base back wall with two more pairs of 6 x 3 discs. |
| More closure magnets | S6 on the back wall beside the board bay divider, six closure pairs. The planned front wall partner (S7) was dropped: it cost 8.1 of width beside the mini. The box is 0.6 wider than print 1, for the dock boss. |

## Button cap and JST relief (after the print)

The bezel (frame, toes, snap leg, lugs, hold-down) and its pockets are removed. Nothing now holds the board down; it sits by its fit, and the lid does not touch it (glass top 22.4, felt 26.6).

**Cap** (`cap.stl`, about 24.4 x 8.3 x 7.4 mm): two paddles, each on a 3.0 stem over a button, joined by a 0.6 strip that bends when one side is pressed (0.44 percent at 0.45 travel). Paddle tops are at Z 24.85, above the glass, and end 0.21 ahead of it. The right paddle has a hook leg (1.7 x 0.98, rigid) and a rear fin. **Fit:** with the board in, lower the cap 2.4 left of home so the hook goes down the slot in the front wall, then slide it right. The hook sits under a lip; tipped, it rises into a notch and cannot slide back. The fin against the glass edge keeps the hook in the slot. To remove: hold it down and slide left. It prints top face down, no supports. `PLUNGER_LEN` (3.55) is the stem length and follows the unmeasured button height (`BTN_H`).

**JST keep-out (ASSUMED, `JST_*` in `params.py`):** 9 x 7 mm centred on X 57.7, Y 3.7, from 2 below the PCB to 6 above it. Base and lid are relieved to it (front wall kept at 0.65, inner face of the left divider removed at the front), the left front end stop is gone and the left front support moved inboard (`SUP_X_FRONT_LEFT`). The assumed box covers the left button itself, so the left stem does enter it, directly above the button.

## Heights (Z from the table)

Cell 1.3 to 10.3 (swell to 11.3), guard 11.3 to 12.1, parts under the board 12.5 to 16.0, PCB 16.0 to 17.2, button cap 23.25 to 24.85, lid felt 26.6.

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
| `parts.py` | base, lid, button cap, guard, dummies, magnets, docked tray |
| `coupons.py`, `build.py` | coupons and exports |
| `verify.py`, `assembly_checks.py`, `geom.py` | checks and measuring helpers |
| `render.py`, `export_view.py` | pictures and the comment viewer model |
| `make_plates.ps1` | Bambu Studio plates in `out/print/` |

Output in `out/`: STL in print orientation (base floor down, lid roof down, cap top face down, guard plate down), STEP in closed-box coordinates, `assembly.step`, `validation.md` and `.json`, `renders/`.

## Magnets

16 discs, 6 x 3 N42: 12 closure, 4 side dock.

| Disc pair | X | Y | Z (faces) |
|---|---|---|---|
| S1 | 4.0 | 4.0 | 16.0 |
| S2 | 20.05 | 62.7 | 16.0 |
| S3 | 103.7 | 4.0 | 16.0 |
| S4 | 103.7 | 62.7 | 16.0 |
| S5 | 4.0 | 19.6 | 16.0 |
| S6 | 49.8 | 62.7 | 16.0 |
| Dock left, right | 12.0, 95.7 | back face | 4.5 above the table |

**Polarity: every base disc shows N outward, every lid disc shows S outward**, at the seam and at the dock. Glue all base discs first, each against one marked master disc. After cure, let each lid disc snap onto its base partner and glue it with the touching face showing. Do one at a time; neighbours pull.

The dock pockets open outward. The discs are held by glue in tension: roughen them and use epoxy. Calculated pull for the two dock pairs at the 0.2 face gap is about 17 N, and about 50 N for the six closure pairs (ideal coaxial discs). Expect less in practice. Before gluing S6 try the lid with the other five; if six is too stiff, raise `DIV_MAG_RECESS` before printing the lid.

The dock is for use on a table. Do not lift the case by the tray. It docks one way only: lid turned over its back edge, against the base back wall. The USB face stays free.

**Reset:** the slot opens into the mini bay, so lift the mini out to reach it.

**Antenna:** the S6 discs sit about 3 mm from the corner of the board at its far end, where the antenna is taken to be (not confirmed). The cell also now ends 7.6 from that end (print 1: 11.6). Test Wi-Fi or Bluetooth range with the case closed and open.

## Assembly

1. Glue magnets (above).
2. **Switch first**: lower it about 7 mm behind the front wall, slide it forward into the slot under the front left support, fix with a drop of hot glue behind it.
3. Cell, straight down onto 0.3 double-sided foam tape (`CELL_PAD`), centred between the floor ribs, leads toward the back. Run the switch lead under the rear left support and forward along the left wall, past the short floor ribs.
4. Guard straight down, rails beside the cell, leads through its rear notch. Centre cell and guard by eye.
5. Plug in, then the board straight down, a pin row each side of the guard.
6. Button cap: drop in 2.4 left of home, slide right until the right paddle is at the right wall.

## Print settings

Bambu A1 mini, 0.4 nozzle, PLA Matte, 0.20 layers, no supports. The plates carry 220 C, Arachne, supports off, and 4 walls on the cap plate. **Check these after opening, because reselecting a preset in Bambu Studio puts walls back to Classic.** The plates say "Cool Plate": pick the plate that is on the printer. Check the preview shows the post rings (0.67 to 0.72), guard rails 0.65, the cap strip 0.6 and its hook leg. Paint the seam away from both back walls. Layers cross the cap stems and hook leg.

If the cap will not slide, clear the slot in the front wall with a blade. If a dock disc will not enter, set `DOCK_POCKET_D = 6.3` and rebuild.

## Plates, in print order

| Plate | Test |
|---|---|
| `1_coupon_a_magnet_station` | S3 corner of base and lid, three pocket sizes (ticks 1, 2, 3 = base 6.10, 6.15, 6.20 and lid 6.20, 6.25, 6.30). |
| `2_coupon_b_electronics` | `coupon_b2` (full electronics column and cap), `coupon_b` (first 30 mm and cap), guard. With the real board, cell and switch: board drops in with the JST untouched; pins clear; lead fits; cap slides in, stays when tipped, both buttons click and neither is held down. |
| `3_coupon_c_fit_tray` | Trial base cut at 15.8. Dice and mini fit, in plan. |
| `4_coupon_dock` | Right rear corner of base and lid: discs enter, the two pieces snap back to back. |
| `5_case_base_lid` | The case. |
| `6_case_cap_x2_guard` | Two button caps and the guard. |

## Measure before trusting the model

| What | Parameter | Assumed |
|---|---|---|
| Cell thickness, width, length | `CELL_H`, `CELL_W`, `CELL_L` | 9.0, 20, 50 |
| Tallest part under the PCB, JST plug fitted | `REAR_DEPTH` | 3.5, plus 0.4 air (`GUARD_AIR`) |
| Pin row spacing | `PIN_ROW_SPACING` | 22.86. With a 20 wide cell the railed guard needs at least 22.84 (rail 0.2 from the cell, 0.25 from the pins). Below that, use a flat guard with no rails. |
| Pin tip below PCB, strip height | `PIN_TIP`, `PIN_STRIP_H` | 8.5, 2.5 |
| Pin position along the board | (none: full length kept clear underneath) | the viewer and renders draw 12 pins centred; the reset slot is clear of the strips only if so |
| Solder joints on the display side | `PIN_JOINT_H`, `PIN_JOINT_FROM_USB` | 1.5 high, none nearer than 5.0 to the USB end.  |
| PCB underside at each end | `SUP_X`, `SUP_UNDER_PCB` | bare for 1.5 from each end, 6.5 to 9.5 from the centre line |
| Glass start, buttons | `GLASS_FROM_USB`, `BTN_*` | as print 1. The cap is retained against the glass edge: if the glass starts further in, move `CAP_Y1` with it. |
| JST connector: position, size, side of the board | `JST_X`, `JST_Y`, `JST_W`, `JST_L`, `JST_ABOVE`, `JST_BELOW` | 57.7, 3.7, 9, 7, 6, 2 |
| Button height and position, travel | `BTN_H`, `BTN_FROM_USB`, `BTN_SPACING`, `BTN_TRAVEL`, `PLUNGER_LEN` | 2.5, 2.3, 18.1, 0.25, 3.55 |
| Dice and mini | as before | |

Guard width and rails, support seats, rear notch and floor ribs follow the cell and pin numbers. Rerun `verify.py` after any change: a cell and pin spacing that cannot work together shows as a FAIL.

Dice: change `D4_EDGE`, `D6_SIDE`, `D8_TIPS`, `D10_FLATS`, `D12_FLATS`, `D20_FLATS`, `DPCT_FLATS` and the matching `_H`, then rerun. Strips widen by themselves until each die is 0.5 from the posts. The mini strip is set by the mini alone (33.6); S6 forces no width (3.7 from the d20). The dock boss to dice distance is checked, not solved.

## Warnings from verify.py

- Two CONCEPT comparisons (box, bay table): print 2 departs from the concept on purpose.
- Peeling the lid about the back rim, the lid front wall meets the mini stand-in's top front edge (up to 21 mm3). Lifting the lid straight off is clear.
- The left stem is inside the assumed JST box (above the left button).
- The front wall keeps 0.65, so 0.45 of the assumed box is not cleared.

## Deviations from the print 2 plans and costs

| Item | Plan | Now | Why |
|---|---|---|---|
| Air above the guard | none | 0.4 | The guard must not be lifted by the board's parts. |
| Guard | square edges | 0.4 chamfer on the top side edges | First-layer spread and pin lead-in. |
| Floor ribs by the cell | 0.3 from the cell | 0.15 | Cell and board off centre in opposite directions could jam pins on the guard. |
| Rear left support | column | 45 degree corbel, left ribs 1.8 short of the divider | The cell lead had no way to the switch. The cell is now stopped toward the back on the right side only. |
| S7 and its mini fence | front wall pair | dropped | Gets 8.1 of width back. |
| Dock boss top | 8.4 | 8.7 | Only 0.5 of plastic over the pocket. |
| Raised dividers | 0.3 slot at the raised walls | joined | A 0.3 slot strings or half welds. |
| `D8_GIVE` | fixed 1.1 | 1.1, limited by the spare depth | Larger dice would otherwise overfill the d8 cell. |
| Viewer group id | | the guard keeps the id `shelf` | The viewer uses it. |

Rim depth of the docked tray over its felt: 10.4, **6.5** across the two 29.4 lid windows, **4.3** across the 13 mm USB notch on the far side. A rolling die can escape there.

## Not verified

- The button cap and the JST relief are not printed: no fit, drop-out, press feel or strength test.
- The cap's drop-in and retention are checked as straight moves only; tilting about the single hook was not modelled. The hook leg (1.7 x 0.98, 6 long) is the weakest part.
- Nothing holds the board down with the bezel gone.
- **The switch is not chosen.** Its body is a placeholder with no actuator, pins or wires.
- The guard is located by the cell, the pins and the end supports only. JST plug, cell leads and USB cable body are not modelled; the lead route is checked as a 1.8 square path.
- The plates are arranged and preset, not sliced.
