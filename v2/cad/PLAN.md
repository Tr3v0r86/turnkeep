# Strip-Box Compact CAD build plan

Source: `../case/r3-compact/`. mm. X from left face, Y from USB face, Z from table. `[x0:x1,y0:y1,z0:z1]` is a box; `*` means full extent. "Mirror" is about X=68.3. Dice, mini and board are unmeasured.

## 1. Files

- `params.py`: every number, in blocks PRINT, shell, DICE, mini, board, cell, magnets, bezel, OPTIONS. Layout is derived, not typed.
- `parts.py`: base, lid, bezel, shelf, dummies. No exports on import.
- `coupons.py`, `build.py` (exports), `verify.py`, `render.py`
- `README.md`: run order, measuring list, coupon order.

## 2. Params

**PRINT:** MAG_POCKET_BASE_D 6.15, MAG_POCKET_LID_D 6.25, MAG_POCKET_STEP 0.05, DIE_CLEAR 0.5/side, TAB_CLEAR 0.3, BOSS_CLEAR 0.4, STOP_CLEAR 0.1, REVEAL 0.4, MIN_WALL 0.65.

**Shell:** END_W 1.2, SIDE_W 1.6, DIV 0.9, FLOOR 1.0, ROOF 1.6, FELT 0.6, CORNER_R 2.0, BASE_RIM 15.8, CONTACT 16.0, LID_RIM 16.2, DIV_TOP 18.0, H 28.8.

**DICE:** cell = outline bbox + 2 x DIE_CLEAR, rounded up to 0.1.

| Die | Outline, centred on bbox | Height | Expected centre | Anchor |
|---|---|---|---|---|
| d4 | triangle, edge 20, vertex to -X | 16.33 | 10.36,12.10 | left front |
| d6 | square 17 | 17.0 | 10.40,32.50 | centre |
| d10 | (7.745,-6.485) (7.755,5.095) (-2.875,9.685) and negatives; scale flats/14.5 | 14.5 | 9.46,52.59 | left front |
| d20 | hexagon, R=0.6180 x flats 20.5, vertex +X | 20.5 | 33.70,53.60 | centre |
| d8 | hexagon, R=0.4082 x tips 24, vertex +X | 13.9 | 92.80,11.91 | left back |
| d12 | decagon, R=0.6180 x flats 19, vertex +Y | 19.0 | 94.20,34.05 | centre |
| d% | d10 with x,y swapped | 14.5 | 92.69,55.46 | left front |

Strips: A 18.4, L 33.6, board 26.6, B 23.4; depth 63.5. Spare depth: A all to d10; B half to d8 front, half to d%. Assert the CONCEPT bay table within 0.05 at nominal; downgrade to a warning when dice values change.

**Contents:**
- Mini `[20.8:53.8,1.9:40.9,1:26]`
- PCB `[55.55:81.05,2.8:63.6,12.1:13.3]`
- Glass `[55.3:81.3,9.46:59.36,13.3:18.5]` (GLASS_FROM_USB 6.66)
- Buttons 4 x 4 at (59.25,5.1) and mirror, Z 13.3:15.8
- USB shell `[63.8:72.8,2.8:9.3,13.3:16.5]`
- Rear parts `[57.5:79.1,9:55,8.6:12.1]`
- Cell `[61.1:81.1,2:52,1.3:7.3]`
- Shelf `[55.1:81.5,2.9:53,7.8:8.6]`, 2.0 x 6.1 notches in both front corners

**Magnets 6 x 3, post 7.6:** S1 (4,4), S2 (20.05,62.7), S3 (103.1,4), S4 (103.1,62.7), S5 (4,19.6). Base Z 13:16, lid Z 16:19.

**OPTIONS:** BEZEL_SCREWS False, RESET_SLOT True.

## 3. Base, in order

1. Box 107.1 x 66.7 x 15.8, vertical fillets CORNER_R, bottom chamfer 0.4. Cut `[1.2:105.9,1.6:65.1,1:*]`.
2. Dividers to DIV_TOP, overlapping walls. Long, starting X 19.6, 54.1, 81.6. Cross, starting Y: A 22.6, 41.5; L 41.2; B 20.9, 46.3. Nook wall X 46.9, behind the L cross wall.
3. Posts at S1-S5 to BASE_RIM, clipped to the outer outline.
4. Tabs: above BASE_RIM keep only `[1.5:105.6,1.9:64.8]`, then cut diameter 7.6 + 2 x BOSS_CLEAR at every station. This trims dividers at S2 and S5. Chamfer tab tops 0.4 if robust; otherwise report.
5. Shelf seats `[55:55.8,10:53,1:7.8]` and `[81.2:81.6,3:53,1:7.8]`.
6. Four PCB ledges on the board dividers, Y 3.5:8.5 and 56:61: project 1.5, top Z 12.1, 0.6 lip, 45 degree underside.
7. Four PCB end stops, X 55:58 and mirror: front to Y 2.7, rear from Y 63.7, top Z 13.3, 1.2 lip, 45 degree underside.
8. USB notch `[61.8:74.8,0:1.6,11.4:15.8]`, open top.
9. Switch slot `[55.6:60.6,0:1.6,2:5]`.
10. Toe pockets `[55:59.25,0.8:1.6,13.9:15.1]` and mirror.
11. Snap pocket `[64.1:72.5,65.1:65.7,8.5:10.4]`.
12. Thumb scoop `[84:98,0:0.8,13.4:15.8]`.
13. Reset slot (option) `[54.1:55,10.7:17.4,9:12.5]`.
14. Magnet pockets last, from Z 13.
15. Screw option: 4.4 bosses to Z 18 at (52.2,60) and (84.4,3.5), 1.7 x 6 pilots, trimmed as step 4; matching bezel ears, 2.2 holes.

## 4. Lid, in order

1. Same outline Z 16.2:28.8, top chamfer 0.6. Cut interior to Z 27.2.
2. Bosses 7.6 at S1-S5, clipped to the outline.
3. USB notch `[61.8:74.8,0:1.6,16.2:18.4]`.
4. Pockets Z 16.2:19.4 (includes 0.4 epoxy).

## 5. Bezel, in order

1. Plate `[54.1:82.5,1.9:64.8,18.7:19.7]`, plus lips down to Z 18.0 over both dividers.
2. Window `[56.7:79.9,10.46:58.36,*]`, top chamfer 0.4.
3. Paddles: tongues hinged on centre strip X 66.3:70.3, ending X 56.5 and 80.1, Y 3.8:8.4, 0.5 slots on free sides, thinned to 0.8 from below. Nibs diameter 2.4 above the buttons, down to Z 16.1.
4. Toes `[55.1:59.1,1.9:2.7,13.9:18.7]` and mirror; nubs to Y 1.0, Z 14.1:14.9, lower face 45 degrees.
5. Snap leg `[64.3:72.3,64:64.8,8.7:18.7]`; hook to Y 65.5, Z 8.7:10.2, ramped both ways.
6. Lugs bracing the dividers `[55.1:56.3,62.4:64,16.5:18.7]` and mirror.

Assembly: cell (drop at X 58.3, slide right), shelf, board, bezel toes first, snap.

## 6. Coupons, in print order

- **a, magnet stations:** S3 corner `[98.1:107.1,0:12,*]` of base and lid. Three pairs, pockets base 6.10/6.15/6.20, lid 6.20/6.25/6.30, marked with 1/2/3 outside ticks. One plate, six solids.
- **b, electronics column:** base `[54.1:82.5,0:30,*]` and bezel cropped at Y 30. Also `b2`, the full-length column, for the uncropped bezel.
- **c, fit tray:** base cut at Z 8. Checks dice, mini, cell and board in plan only; ledges and stops are above the cut.

## 7. verify.py

Report PASS, FAIL, WARN or INFO with measured values; exit nonzero on FAIL. Write `out/validation.json` and `out/validation.md`. Tolerance 0.01 mm, 0.001 mm3.

1. Closed bbox 107.1 x 66.7 x 28.8; bezel top 19.7.
2. Each part is one valid solid; each STL watertight, one body (coupon a: six).
3. Base-lid intersection 0; rims 15.8 and 16.2.
4. Magnet faces at Z 16.0, pairs coaxial, 0.2 proud of both rims; radial gap 0.075 base, 0.125 lid.
5. Every dummy against every part and other dummy: 0. List all pairs.
6. Plan clearances: die-wall 0.45, die-post 0.5 (S3-d8 expect 0.59), mini 0.3 minimum.
7. Bezel-base 0; hook engagement at least 0.3, nub 0.5.
8. Lid with magnets raised 0.1, 0.5, 1, 2, 3, 5, 8, 12: no collision with anything. Closed lid shifted 0.25 in +/-X, +/-Y: 0. Shifted 0.45: must collide.
9. Board, and separately shelf, raised 1, 2, 4, 8 with bezel off: 0. Nib lowered 0.3 meets the button.
10. Walls at least: end 1.2, side 1.6, divider 0.9, floor 1.0, roof 1.6, outside magnet 0.85, post ring 0.65, behind scoop and toe pockets 0.8, behind snap pocket 1.0.
11. Volume, and mass at 1.27 and 1.07, against concept 22.7/18.0/1.5 cm3: WARN beyond 10 percent; never tune geometry to match.
12. Overhangs beyond 45 degrees, print orientation. Expected: switch slot, reset slot, toe and snap pockets, bezel nubs. Others WARN.
13. Snap strain 1.5td/L^2, INFO, expect 0.5 percent.

## 8. Outputs

`out/`: STEP and STL for base, lid, bezel; coloured `assembly.step`; `coupon_a/b/b2/c.stl`; `shelf.dxf`. Print orientation: base floor down, lid roof down, bezel outer face down.

`out/renders/` (`cq.exporters.export` SVG, `projectionDir`, `showHidden` False; cut solids first for sections): plan with contents, sections at Y 39, Y 4 and X 68.3, exploded, lid as tray. Open and inspect each; redraw unreadable ones as shaded PNG with pillow.

## 9. Acceptance

- [ ] d12 flats +0.5 rebuilds and widens the box; then restored.
- [ ] build, verify, render run clean; no FAIL; README explains every WARN.
- [ ] Plan and Y 39 section match the drawing except Decisions 2-4.
- [ ] Only magnet faces touch across the seam.
- [ ] Bezel can go in, snap and come out.
- [ ] README lists unmeasured items and says nothing is printed.
- [ ] LF, no long dashes, nothing outside `v2/cad/`.

## 10. Decisions

1. Dice cells are rectangles sized from real outlines, as drawn; corners stay unfilled to save mass.
2. Buttons are 2.3 behind the PCB edge (BRIEF, v1 CAD), not the drawn 4.5.
3. Glass starts 6.66 behind the PCB edge (v1 faceplate), not the drawn 9.4. Measure before printing the bezel.
4. Window is 23.2 wide; the drawn 21.2 crops the 22.6 active area. It shows glass border lengthwise because the active area's position is unknown.
5. USB-C is taken as on the display side, centre Z 14.9 (Folio-Mag concept), so the notch spans Z 11.4 to 18.4.
6. Pockets are 6.15 base, 6.25 lid (looser for curing in place), leaving about 0.9 outside each magnet, not 1.0.
7. The board sits on four corbel ledges; the FR4 shelf is notched to pass the front two. CONCEPT gives no board support.
8. The cell moves 0.1 left to clear its seat.
9. Bezel toes lock into the front wall. The snap is 0.8 thick with 0.4 deflection: strain about 0.5 percent, not 0.9.
10. Paddles hinge from the centre strip; the glass leaves no room for a lengthwise hinge.
11. Switch slot is 5 x 3 at Z 2 to 5; no switch is chosen.
12. A reset slot opens into the mini bay, placed from v1. It needs lid and mini out and a bent clip. Optional.
13. M2 bezel screws are optional, off by default.
14. No finger scallops: d4, d8, d10 and d% sit below the divider tops and tip out into the lid. Trevor may prefer otherwise.
15. Die dummies are full-height prisms, so collision checks are conservative.
16. Coupon b2 is added because b cannot test the snap.
