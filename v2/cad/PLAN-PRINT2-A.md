# Print 2, plan area A: electronics stack (N2, N3)

mm. |x| is distance from MID (68.3).

**Confirm first:** the owner's recorded answer was "0.9mm"; the task reads it as 9.0 mm (0.9 cm). Confirm before printing.

## 1. Decision

This area leaves the box at 107.1 x 66.7 x 28.8. The board rises 3.5.

| Z | Print 1 | Print 2 |
|---|---|---|
| Cell | 1.3:7.3 | 1.3:10.3, swell to 11.3 |
| Shelf, now guard | 7.8:8.6 | 11.3:12.1 |
| PCB | 12.1:13.3 | 15.6:16.8 |
| Bezel | 18.7:19.7 | 22.2:23.2 |
| USB notch | 11.4:18.4 | 14.9:21.9 |
| Reset slot | 9.0:12.5 | 12.5:16.0 |

Felt underside is 26.6, so 3.4 remains over the bezel. H need only grow if the cell exceeds 11.9 (keeping 0.5).

**Stepped rim.** PCB top (16.8) is now above the base rim (15.8). Unchanged, toes would hang about 8.5, past the PCB edge, making N1 worse. So raise the base front and back walls only across the board bay, X 54.1:82.5, to **19.3**, with the two board dividers to **21.5**. The lid walls get matching windows, X 53.6:83.0, up to 19.7. Every rim-to-bezel relation of print 1 is kept. Seam, closure magnets and dice bays do not move. Cost: tray rim depth over felt is 6.9 instead of 10.4 across that 29.4 window.

**Pins (ASSUMED).** Row spacing 22.86: strip |x| 10.16:12.70, Z 13.1:15.6; pins 0.64 square, |x| 11.11:11.75, tips Z 7.1. Row position along the board is unknown, so keep both rows clear over the full board length: from Z 6.6 up, only the guard goes past |x| 10.16, ending at 10.85. Print 1's ledges, shelf, seats and cell all break this.

**Cell.** Centred, X 58.3:78.3, Y 6:56. 1.11 to pins each side. Moved back from Y 2 to sit behind the switch (back at Y 5.6).

**Supports, all on the end walls, |x| 6.5:9.5:**
- Rear, both sides, floor columns: Y 62.1:65.1 to Z 15.6 (1.5 under the PCB); Y 56.5:62.1 to Z 11.3 (guard seat, cell stop). 13 lead gap between.
- Front right, floor column: Y 1.6:4.3 to Z 15.6; Y 4.3:5.5 to Z 11.3.
- Front left, same top profile as a corbel: 0.6 lip, 45 degree underside from (Y 5.5, Z 10.7) to (Y 1.6, Z 6.8). Clears switch top 5.5 by 1.3.
- Cell side ribs on the floor: |x| 10.3 to the dividers, Y 18:21 and 46:49, top Z 5.0 (2.1 under pin tips).
- Keep the four PCB end stops; they stay below the raised rim.

**Guard (printed, replaces FR4 shelf).** Plate |x| 10.85, Y 4.6:61.8, 0.8 thick, rear lead notch |x| 5.3 from Y 57. Two side rails |x| 10.20:10.85, Y 6:56, hanging 5.2 to Z 6.1. Rails cover pin tips by 1.0 and stiffen the plate from 0.99 to 0.015 mm/N (beam estimate, E 3000). Rail to pin 0.26, to cell 0.20. Print plate down, rails up, no supports. Round the rail lower edges.

**Loading.** (1) Switch: lower 7.4 back, slide forward, glue. Now *before* the cell. (2) Cell straight down on foam tape, leads to the rear notch. (3) Guard straight down. (4) Plug in, board with pins straight down. (5) Bezel as before.

## 2. params.py

Change: `CELL_H` 9.0 (thickness, one line); `CELL_SWELL` 1.0; `CELL_FROM_FRONT` 6.0; `REAR_X_INSET` 2.7 (rear parts must sit between strips; assumed); `SHELF_*` renamed `GUARD_*`; `CELL_X0 = MID - CELL_W/2`; `RESET_Z = (PCB_Z0 - 3.1, PCB_Z0 + 0.4)`.

Add: `PIN_ROW_SPACING` 22.86, `PIN_COUNT` 12, `PIN_PITCH` 2.54, `PIN_STRIP_W` 2.54, `PIN_STRIP_H` 2.5, `PIN_SQ` 0.64, `PIN_TIP` 8.5, `PIN_CLEAR` 0.25, `SUP_X` (6.5, 9.5), `SUP_UNDER_PCB` 1.5, `SUP_SEAT_Y` 5.5, `REAR_SEAT_Y` 56.5, `GUARD_HALF_W` 10.85, `GUARD_Y` (4.6, 61.8), `GUARD_RAIL_T` 0.65, `GUARD_RAIL_H` 5.2, `CELL_SIDE_RIB_TOP` 5.0, `BOARD_RIM = PCB_Z1 + 2.5`, `BOARD_DIV_TOP = BOARD_RIM + 2.2`, `STEP_X = (LX1, CX0)`, `STEP_GAP_X` 0.5.

Replace `BASE_RIM` by `BOARD_RIM` in `TOE_Z0`; `DIV_TOP` by `BOARD_DIV_TOP` in bezel lips and screw bosses.

Remove: `LEDGE_*`, `SEAT_*`, `CELL_RIB_*`, `SHELF_STOP_*`, `CELL_NUB_Y`, `CELL_DROP_SHIFT`, shelf corner notches.

## 3. parts.py

- `base()`: add front and back wall blocks over `STEP_X` to `BOARD_RIM`; `_keep_region` and the tab trim use the local rim; notch cut to `BOARD_RIM`.
- `_dividers()`: LX1 and BX1 to `BOARD_DIV_TOP`, others `DIV_TOP`.
- `_board_supports()`: end stops plus new supports. Delete `_shelf_seats`; `_stops` keeps the switch rail and side ribs.
- `lid()`: cut the step windows in both walls to `BOARD_RIM + REVEAL`.
- `_snap_leg()`: `j0 = BOARD_RIM + 0.1`.
- `shelf()` becomes `guard()`; export STL in `build.py`, drop `shelf.dxf`.
- New `pin_dummies()` (12 pin rows) and `pin_corridor()` (full length, for clearance); `cell_dummy(swollen=False)`.

## 4. Checks

| Check | Pass |
|---|---|
| Corridor against base, guard, swollen cell, switch, bezel | overlap 0; guard at least 0.25, supports at least 0.4 (end stops 0.1), cell at least 0.9 |
| Pin tip to floor and side ribs | at least 2.0 |
| Rails below pin tips | at least 0.8 |
| Board with pins lifted 0.5 to 15; guard; cell; switch path before cell | overlap 0 |
| Bezel top to felt | at least 0.5 |
| Lid lift, 0.25 and 0.35 shifts, peel, with the step | existing criteria |
| Step seam gap | 0.4 vertical, 0.5 in X |
| Support 1.5 under PCB, both ends | probe |
| `EDITS`: `CELL_H` 10 | same relations, box unchanged |

Update fixed values: rim probes, bezel top 19.7, toe and snap wall probe heights (+3.5), `nominal_inputs`, shelf stops, `cell_path`. In `assembly_checks.py`, `toe_insertion` uses `BOARD_RIM`.

**Run now, scratch mock only** (`C:/Users/trevo/AppData/Local/Temp/claude/s/197813866569/scratchpad/print2/mock.py`; full-length pin rows, print 1 bezel): base and lid each one valid solid; static overlaps 0; board, guard, cell, switch, lid lift and peel paths 0; a 0.35 lid shift meets base before bezel; toe path found; snap window 0.40 nominal, 0.22 with board back; base 23.2 cm3, guard 1.3.

## 5. Reconcile with other areas

- **N1:** heights come from `BOARD_RIM`, not `BASE_RIM`. Toe zone is Z 17.2:22.2, above the PCB, beside the buttons. A 1.6 thick toe must stay above it.
- **N5:** compatible with PLAN-PRINT2-C (post centre LX1 - 4.3): its lid boss clears the step by 0.5. If C widens the mini strip 8.1, every X here moves +8.1.
- **N4:** compatible: dock bosses near the corners miss the lid windows.

## 6. Risks

- Pin spacing, length and position are assumed. At 22.5 spacing rail clearance falls to 0.08. Measure spacing, tip length, cell width and length.
- A cell wider than 20.4 is pinched by the rails. Fallback: no rails, 1.2 plate (bezel top 23.6), pin tips covered.
- A header strip may block the side reset slot.
- PCB underside must be bare 1.5 in from both ends at |x| 6.5:9.5. JST plug and leads are not modelled.
- Rails (0.65) need Arachne slicing. Nothing here is printed.
