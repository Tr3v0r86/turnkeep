# Turnkeep v2 Strip-Box Compact: CAD

CadQuery model of `../case/r3-compact/CONCEPT.md`, built to `PLAN.md` and then fixed after review. Where this file and `PLAN.md` differ, this file and `params.py` are current. Closed box 107.1 x 66.7 x 28.8 mm.

**Nothing has been printed. Dice, miniature, board, cell and switch are not measured, and no switch is chosen.** Every check is on the model only.

## Run

From this folder, in this order (a few minutes in all):

    "C:/Users/trevo/.venvs/turnkeep-cad/Scripts/python.exe" -B build.py
    "C:/Users/trevo/.venvs/turnkeep-cad/Scripts/python.exe" -B verify.py
    "C:/Users/trevo/.venvs/turnkeep-cad/Scripts/python.exe" -B render.py

`verify.py` reads the STLs that `build.py` wrote and exits 1 on any FAIL.

| File | Holds |
|---|---|
| `params.py` | measured sizes and design numbers; the layout is derived |
| `parts.py` | base, lid, bezel, shelf, dummies, magnets |
| `coupons.py`, `build.py` | coupons and exports |
| `verify.py`, `assembly_checks.py`, `geom.py` | checks and measuring helpers |
| `render.py` | pictures |

Output in `out/`: STL in print orientation (base floor down, lid roof down, bezel outer face down), STEP in closed-box coordinates, `assembly.step`, `shelf.dxf` (0.8 FR4, cut not printed), `validation.md` and `.json`, `renders/`.

## Re-cutting dice cells from measurements

Lay each die on a face. Measure across it as below, and its height from table to top. Change only these lines in `params.py`, then run the three scripts.

| Die | Parameter | What to measure | Height |
|---|---|---|---|
| d4 | `D4_EDGE` | edge length | `D4_H` |
| d6 | `D6_SIDE` | side | `D6_H` |
| d8 | `D8_TIPS` | tip to opposite tip of the solid | `D8_H` |
| d10 | `D10_FLATS` | narrow width of the lying outline | `D10_H` |
| d12 | `D12_FLATS` | face to opposite face | `D12_H` |
| d20 | `D20_FLATS` | face to opposite face | `D20_H` |
| d% | `DPCT_FLATS` | as d10 | `DPCT_H` |

- Trace the lying d10 and compare with `D10_HALF` (three points, the other three are their negatives, at 14.5 flats). Its shape is an estimate; editing the flats only scales it.
- Cells are the outline plus `DIE_CLEAR` (0.5) per side, rounded up to 0.1.
- Strips A and B now widen by themselves (up to 6 mm) until every die is `POST_CLEAR` (0.5) from the magnet posts, so a larger die makes the box wider instead of hitting a post. The d20 and depth-limited strips make the box deeper.

Box size for some larger dice (arithmetic sweep):

| Change | Box W x D |
|---|---|
| d8 tips 25 / 27 | 107.9 / 109.5 x 66.7 |
| d10 flats 16 / 17 | 108.4 x 66.7 / 109.4 x 67.8 |
| d% flats 16 | 108.6 x 66.7 |
| d12 flats 20 | 108.3 x 66.7 |
| d20 flats 22 | 107.1 x 68.3 |

Once any measured input differs from CONCEPT, the CONCEPT size and bay comparisons report WARN, not FAIL.

## Other measurements

1. Miniature lying on its side: `MINI_W`, `MINI_L`, `MINI_H`.
2. PCB: `PCB_L`, `PCB_W`, `PCB_T`. Glass: `GLASS_*`. Active area position against the glass.
3. Buttons: `BTN_SPACING`, `BTN_FROM_USB`, `BTN_SIZE`, `BTN_H`, `BTN_TRAVEL`. Nibs, tongues and their strain follow.
4. USB-C: side of the PCB, height (`USB_H`), cable plug body. The notch is centred on the connector.
5. Rear components: `REAR_*`, and how close they come to the long edges and ends (ledges reach 0.9 under the PCB near both ends).
6. Cell size and lead exit; JST plug reach: `CELL_*`. The rear cell rib has a 12 mm gap for leads.
7. Switch: `SW_W`, `SW_D`, `SW_H`, then the slot (`SWITCH_*`).

Board stack limit: toes, nubs, hook, lugs, pocket heights, tongue position and ledges follow the board. The toe pocket is capped under the base rim, so the PCB top can rise 0.6 in total (`PCB_T` plus `REAR_DEPTH`). Beyond that the toes would reach the PCB and verify fails.

## Coupons, in print order

1. `coupon_a`: S3 corner of base and lid, three of each. Ticks on the end face: 1, 2, 3 = base pocket 6.10, 6.15, 6.20 and lid 6.20, 6.25, 6.30. Measure: magnet fit, and that the thin post rings (0.68 to 0.73) printed closed. Set `MAG_POCKET_BASE_D`, `MAG_POCKET_LID_D`.
2. `coupon_b2`: the full electronics column and whole bezel. With the real board, measure or check:
   - the board sits on the four ledges; end play; USB against the notch;
   - both buttons click, with no preload (`NIB_GAP` is 0.2 free travel);
   - snap the bezel in and out **at least 10 times**, then look for whitening or cracks at the leg root. The leg must not press the PCB edge;
   - lift at rear (should stop by about 0.1) and front (by about 0.2).
   Its dividers lack the cross walls of the real base, so it flexes more. `coupon_b` (first 30 mm only) is a shorter test of seat, buttons and toes; it has no rear hold.
3. Choose the switch and fit it to the coupon before the next step.
4. `coupon_c`: trial base, cut at the rim (15.8), so every die, the mini and the cell meet their cells at full width. CONCEPT's first test print is the full base; this is nearly all of it.

If the snap leg breaks, set `BEZEL_SCREWS = True` (two M2 x 6).

## Print settings

Features under 0.8: post rings 0.68 (lid) and 0.73 (base), snap leg 0.7 thinned to 0.5 in its lower part, button tongues 0.6 (three 0.2 layers). With a 0.4 nozzle turn on thin-wall or variable-line-width (Arachne) slicing and check the preview shows all of them.

## Assembly

1. Put 0.3 double-sided foam tape under the cell (`CELL_PAD`). Lower the cell 2.8 left of its seat and slide it right. Tape holds it in X; ribs stop it in Y.
2. **Switch after the cell**: lower it about 7 mm behind the front wall, slide it forward into the slot, fix with a drop of hot glue behind it. It cannot be lowered straight into place (ledges above), and fitted first it would block the cell.
3. Shelf, then board.
4. Bezel: raise the rear about 10 degrees, lower the toes 0.6 behind their pockets, slide them forward, swing down until the rear snaps.

## Warnings from verify.py

- Bezel volume 0.78 cm3 against the concept's 1.5 (-48 percent). The concept figure was an estimate; the window removes most of the plate. Geometry was not tuned to match.

## Deviations from CONCEPT

None changes the overall size.

| Item | CONCEPT or PLAN | Now | Why |
|---|---|---|---|
| `TOE_W` | 4.0 | 1.9 | A 4.0 toe sits beside a button and the bezel could not go in. |
| Toe and nub | Z 13.9, one 45 degree face | Z 13.7, both faces 45 degrees | The flat holding face printed unsupported. |
| Snap leg | straight, 0.8 | 0.7, lower part 0.5, root gusset 0.6, offset 0.2 inward above the rim | Room to pass the PCB edge; lid wall clearance; root strength. |
| `SNAP_HOOK`, `SNAP_GAP` | 0.7, 0.3 | 0.55, 0.25 | Same. Engagement is 0.3, the minimum. |
| Snap pocket roof | 10.4 | 10.05 | Rear of the bezel could lift 0.45. |
| Bezel end gaps | 0.3 | 0.45 | The divider tabs (0.3) locate the lid, not the bezel. |
| Button tongues | 0.8 thick, 4.0 centre strip, 0.3 gap | 0.6, 2.0, 0.2 | Strain per press 1.3 percent down to 0.62. |
| Cell and shelf | not held in Y | rear ribs, shelf stops, a left nub, foam tape | Cell could slide 13 mm. |
| Switch | slot only | rail, envelope, assembly step | See not verified. |
| S5 corner | | small void filled | Sealed cavity. |
| Screw option | boss 1.9 off the walls | strip B boss 1.5 off | Left a sealed sliver. |
| Divider at S5 | boss hole only | also cut to the end wall above the rim | Thin spike. |
| Board, window | `drawing.svg` | see `PLAN.md` decisions | Buttons 2.3 in, glass 6.66 in, window 23.2 wide, cell moved 0.1, ledges and end stops, pockets 6.15 and 6.25, reset slot, no finger scallops. |

## Not verified

- No print, fit, warp, heat, shake, magnet pull or thumb-force test.
- **The switch is not chosen.** `SW_*` is a placeholder body 5.0 x 4.0 x 4.5 with no actuator or pins. Check the real part fits it, that its actuator reaches through the 1.6 wall, and that its wires clear the shelf.
- The snap window is a 2D model: a smooth cantilever, rigid board, no print tolerance. It is 0.22 with the board 0.2 back. Coupon b2 with the real board decides it.
- Strain figures are smooth-beam values; printed outer face down, layer lines cross the snap leg.
- The toe search is in cross section.
- Cell leads, JST plug and USB cable body are not modelled.
- Window shows glass border lengthwise; the active area position is unknown.
- `BEZEL_SCREWS = True` passes the checks but its renders have not been looked at.
- Peeling the lid about the back rim may brush the miniature; open it from the scoop.
- Reset slot needs the lid and mini out and a bent clip; its position comes from v1.
