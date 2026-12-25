# Turnkeep v2 compact CAD validation

| # | Status | Check | Measured |
|---|---|---|---|
| 1 | PASS | closed bbox | 115.80 x 66.70 x 28.80 |
| 1 | WARN | matches CONCEPT 107.1 x 66.7 x 28.8 | 115.80 x 66.70 x 28.80 |
| 1 | PASS | matches print 2 size 115.8 x 66.7 x 28.8 | 115.80 x 66.70 x 28.80 |
| 1 | WARN | bezel top matches CONCEPT 19.7 | 23.60 |
| 1 | WARN | CONCEPT bay table | worst difference 8.700 |
| 2 | PASS | base one valid solid | valid=True solids=1 |
| 2 | PASS | lid one valid solid | valid=True solids=1 |
| 2 | PASS | bezel one valid solid | valid=True solids=1 |
| 2 | PASS | guard one valid solid | valid=True solids=1 |
| 2 | PASS | base.stl watertight, 1 bodies | watertight=True bodies=1 |
| 2 | PASS | lid.stl watertight, 1 bodies | watertight=True bodies=1 |
| 2 | PASS | bezel.stl watertight, 1 bodies | watertight=True bodies=1 |
| 2 | PASS | guard.stl watertight, 1 bodies | watertight=True bodies=1 |
| 2 | PASS | coupon_a.stl watertight, 6 bodies | watertight=True bodies=6 |
| 2 | PASS | coupon_b.stl watertight, 2 bodies | watertight=True bodies=2 |
| 2 | PASS | coupon_b2.stl watertight, 2 bodies | watertight=True bodies=2 |
| 2 | PASS | coupon_c.stl watertight, 1 bodies | watertight=True bodies=1 |
| 2 | PASS | coupon_dock.stl watertight, 2 bodies | watertight=True bodies=2 |
| 2 | PASS | trial base coupon_c reaches the base rim | height 15.80 |
| 3 | PASS | base-lid intersection | 0.0000 mm3 |
| 3 | PASS | rims 15.8 and 16.2 | base 15.80, lid 16.20 |
| 3 | PASS | stepped front wall: base to BOARD_RIM, 0.4 under the lid window | base 19.70, lid 20.10 |
| 3 | PASS | stepped back wall: base to BOARD_RIM, 0.4 under the lid window | base 19.70, lid 20.10 |
| 3 | PASS | step seam gap 0.5 in X | 0.50 |
| 4 | PASS | magnet faces at Z 16.0 | base tops [16.0], lid bottoms [16.0] |
| 4 | PASS | 7 pocket pairs coaxial | 7 base, 7 lid, identical=True |
| 4 | PASS | 0.2 proud of both rims | base 0.20, lid 0.20 |
| 4 | PASS | radial gap 0.075 base, 0.125 lid (pocket radii found) | base 0.075, lid 0.125 |
| 4 | PASS | pocket floors probed: base 13.0, lid 19.4 | base [13.0], lid [19.4] |
| 5 | PASS | all 666 pairs of parts, dummies and magnets | 0 overlaps |
| 5 | PASS | only magnet faces touch across the seam | nearest non-magnet gap 0.214 |
| 6 | PASS | die to any wall or post >= 0.45 | min 0.500 (d6) |
| 6 | PASS | die to post >= 0.5 | min 0.566 (S3-d8); S3-d8 0.566 |
| 6 | PASS | mini clearance >= 0.3 | min 0.300 |
| 7 | PASS | bezel-base intersection | 0.0000 mm3 |
| 7 | PASS | snap hook engagement >= 0.3 | 0.30 |
| 7 | PASS | toe nub engagement >= 0.5 | 0.60 |
| 7 | PASS | bezel toe end can go in and out (section search) | max tilt 0 deg, Y shift 0.0 to 0.6 |
| 7 | PASS | toes withdraw with the rear raised 10 deg (leg clear of the wall) | max tilt 10 deg, Y shift 0.0 to 0.6 |
| 7 | PASS | snap deflection window >= 0.2, nominal board | 0.40 at tilt 3.00 deg (tip 0.48 to 0.88) |
| 7 | PASS | snap deflection window >= 0.2, board fully back and long | 0.22 at tilt 3.00 deg (tip 0.48 to 0.70) |
| 7 | PASS | rear lift of 0.2 is stopped by the hook | overlap 0.0651 mm3 |
| 7 | PASS | front lift of 0.3 is stopped by the toe nubs | overlap 0.0170 mm3 |
| 10 | PASS | wall over toe pockets >= 0.4 | 0.60 |
| 7 | PASS | root gusset present behind the snap leg | 2.00 of 2.00 |
| 7 | PASS | snap leg while swinging in (strain <= 1.0 percent) | needs 0.50 tip deflection, peak strain 0.68 percent |
| 7 | PASS | bezel body swings down clear (snap leg excluded) | worst overlap 0.000 mm3 over tilts 1 to 10 deg |
| 9 | PASS | cell stopped at Y 0.6 and X 0.4; guard at Y 0.5 | all stopped |
| 7 | PASS | switch goes in first (lower at the back, slide forward) | 0.0000 mm3; no switch chosen |
| 7 | PASS | cell lowers straight in, switch fitted | 0.0000 mm3 |
| 7 | PASS | guard lowers straight in over the cell | 0.0000 mm3 |
| 9 | PASS | board with pins lowers straight in and lifts out | worst 0.0000 mm3 over lifts 0 to 15 |
| 8 | PASS | lid lifts straight off | worst 0.0000 mm3 over lifts [0.1, 0.5, 1, 2, 3, 5, 8, 12] |
| 8 | PASS | closed lid shifted 0.25 is free | +X -X +Y -Y: 0.0000 0.0000 0.0000 0.0000 |
| 8 | PASS | closed lid shifted 0.35 meets the base tabs before the bezel or contents (mini aside) | base/other +X -X +Y -Y: 0.064/0.000 0.128/0.000 0.192/0.000 0.192/0.000 |
| 8 | PASS | lid peels open about its left rim (scoop side rises), loose mini aside | worst 0.0000 mm3 over tilts [1, 3, 5, 10, 20, 30] deg |
| 8 | WARN | peeling lid misses the mini (full-block stand-in) | post S7 brushes its top front corner, worst 1.21 mm3; mini is loose |
| 8 | PASS | lid peels about its back rim (front rises), loose mini aside | worst 0.0000 mm3 |
| 8 | WARN | back rim peel misses the mini (full-block stand-in) | lid front wall meets its top front edge: 1 deg 0.00 3 deg 4.86 6 deg 21.15 10 deg 0.00 mm3 |
| 9 | PASS | nib meets button_left after 0.2 free travel | gap 0.200 |
| 9 | PASS | nib meets button_right after 0.2 free travel | gap 0.200 |
| 9 | PASS | left button tongue strain <= 0.8 percent per press | t 0.6, travel 0.45, arm 8.05: 0.62 percent |
| 9 | PASS | right button tongue strain <= 0.8 percent per press | t 0.6, travel 0.45, arm 8.05: 0.62 percent |
| 10 | PASS | end wall (sampled) >= 1.2 | min 1.200 |
| 10 | PASS | side wall (sampled) >= 1.6 | min 1.600 |
| 10 | PASS | divider (sampled) >= 0.9 | min 0.900 |
| 10 | PASS | floor (sampled) >= 1.0 | min 1.000 |
| 10 | PASS | roof (sampled) >= 1.6 | min 1.600 |
| 10 | PASS | outside magnet (sampled) >= 0.85 | min 0.875 |
| 10 | PASS | post ring (sampled) >= 0.65 | min 0.675 |
| 10 | PASS | no sealed slivers in base sections | none |
| 10 | PASS | behind scoop and toe pockets >= 0.8 | min 0.800 |
| 10 | PASS | behind snap pocket >= 1.0 | min 1.000 |
| 11 | WARN | base volume vs concept 22.7 cm3 | 25.98 cm3 (+14 percent), PETG 33.0 g, ASA 27.8 g |
| 11 | WARN | lid volume vs concept 18.0 cm3 | 19.95 cm3 (+11 percent), PETG 25.3 g, ASA 21.3 g |
| 11 | WARN | bezel volume vs concept 1.5 cm3 | 0.85 cm3 (-43 percent), PETG 1.1 g, ASA 0.9 g |
| 11 | INFO | total at solid density | 46.78 cm3, PETG 59.4 g, ASA 50.1 g |
| 12 | PASS | base overhangs over 45 degrees | expected only: dock pocket 1, dock pocket 2, reset slot, snap pocket, switch slot, toe pocket 1, toe pocket 2 |
| 12 | PASS | lid overhangs over 45 degrees | expected only: dock pocket 1, dock pocket 2 |
| 12 | PASS | bezel overhangs over 45 degrees | expected only: none |
| 12 | PASS | guard overhangs over 45 degrees | expected only: none |
| 13 | INFO | snap strain, straight press | t 0.55 to 1.0, d 0.30: peak 0.41 percent |
| 13 | WARN | snap leg pried against the board (strain <= 1.0 percent) | free gap 0.75 to the PCB: peak 1.02 percent; do not pry the leg |
| 14 | PASS | layout follows edit PCB_T 1.6 | die to post 0.57, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, guard to pin 0.26, rail to cell 0.20, box 115.8 x 66.7 |
| 14 | PASS | layout follows edit PCB_L 62 | die to post 0.52, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, guard to pin 0.26, rail to cell 0.20, box 115.4 x 67.9 |
| 14 | PASS | layout follows edit REAR_DEPTH 4.0 | die to post 0.57, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, guard to pin 0.26, rail to cell 0.20, box 115.8 x 66.7 |
| 14 | PASS | layout follows edit BTN 3.3 in, 2.2 high | die to post 0.57, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, guard to pin 0.26, rail to cell 0.20, box 115.8 x 66.7 |
| 14 | PASS | layout follows edit PIN_ROW_SPACING 23.2 | die to post 0.57, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, guard to pin 0.28, rail to cell 0.35, box 115.8 x 66.7 |
| 14 | PASS | layout follows edit PIN_TIP 9.0 | die to post 0.57, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, guard to pin 0.26, rail to cell 0.20, box 115.8 x 66.7 |
| 14 | PASS | layout follows edit CELL_W 19.5 | die to post 0.57, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, guard to pin 0.26, rail to cell 0.45, box 115.8 x 66.7 |
| 14 | PASS | layout follows edit CELL_L 48 | die to post 0.57, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, guard to pin 0.26, rail to cell 0.20, box 115.8 x 66.7 |
| 14 | PASS | layout follows edit D8 24.5 | die to post 0.57, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, guard to pin 0.26, rail to cell 0.20, box 116.2 x 66.7 |
| 14 | PASS | layout follows edit D10 15.5 | die to post 0.57, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, guard to pin 0.26, rail to cell 0.20, box 115.8 x 66.7 |
| 14 | PASS | layout follows edit DPCT 15.5 | die to post 0.55, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, guard to pin 0.26, rail to cell 0.20, box 115.9 x 66.7 |
| 14 | INFO | limits of the railed guard | cell 20.0 wide needs pin rows >= 22.84 apart; rows 22.86 apart take a cell up to 20.00 wide |
| 14 | PASS | layout follows edit CELL_H 10 | box unchanged 115.8 x 66.7 x 28.8, felt over bezel 2.00 |
| 15 | PASS | header pins (full-length rows) overlap nothing | base 0.000 guard 0.000 swollen cell 0.000 switch 0.000 bezel 0.000 |
| 15 | PASS | pin clearance: guard >= 0.25 | 0.260 |
| 15 | PASS | pin clearance: base end stops and supports >= 0.1 | 0.100 |
| 15 | PASS | pin clearance: supports and ribs (end stops apart) >= 0.4 | 0.660 |
| 15 | PASS | pin clearance: cell >= 0.9 | 1.110 |
| 15 | PASS | guard to parts under the PCB >= 0.3 | 0.400 |
| 15 | PASS | guard rails to the cell >= 0.2 | 0.200 |
| 15 | PASS | pin tips >= 2.0 above floor ribs | 2.50 |
| 15 | PASS | guard rails reach >= 0.8 below the pin tips | 1.00 |
| 15 | PASS | bezel top to lid felt >= 0.5 | 3.00 |
| 15 | PASS | guard clears the 9.0 mm cell plus 1.0 swell | cell top 10.30, swelled 11.30, guard underside 11.30 |
| 15 | PASS | PCB carried at the front end, both sides | 1.00 1.00 |
| 15 | PASS | PCB carried at the rear end, both sides | 1.00 1.00 |
| 15 | PASS | display-side solder joints (from 5.0 behind the USB end) clear bezel and base | overlap 0.000, nearest 1.70 |
| 16 | PASS | toes miss the buttons with the board 0.3 off centre | worst overlap 0.0000 mm3 |
| 10 | PASS | raised dividers joined to the raised walls | min 0.80 of 0.80 |
| 15 | PASS | 1.8 mm cell lead route below the guard, rear pocket to the switch | 0.0000 mm3 |
| 16 | PASS | toe section at 5 heights >= 1.6 | X min 1.70, Y 1.68 to 5.11 |
| 16 | PASS | lug section >= 1.6 | 1.60 x 1.61 |
| 16 | PASS | seated toe to glass >= 0.8 | 1.95 |
| 16 | PASS | seated toe to pcb >= 0.4 | 0.40 |
| 16 | PASS | seated toe to button_left >= 0.2 | 0.45 |
| 16 | PASS | seated toe to button_right >= 0.2 | 0.45 |
| 17 | PASS | S6: dice >= 0.5, mini >= 0.3, lid boss to bezel >= 0.45, notch >= 2 | die 10.74, mini 18.38, bezel 0.50, notch 8.20 |
| 17 | PASS | S7: dice >= 0.5, mini >= 0.3, lid boss to bezel >= 0.45, notch >= 2 | die 30.09, mini 0.30, bezel 0.50, notch 8.20 |
| 17 | PASS | lid to bezel >= 0.45 | 0.450 |
| 18 | PASS | docked tray against base, bezel and discs: no overlap, stands on the table | overlap 0.0000, z -0.00, y from 66.70 |
| 18 | PASS | dock discs coaxial within 0.01, face gap 0.2 | axis error 0.0000, gaps 0.20 0.20 |
| 18 | PASS | dock discs symmetric about the middle of the box | X 12.0 and 103.8 of 115.8 |
| 18 | PASS | dock discs overlap nothing | 0 overlaps |
| 18 | PASS | dock boss to dice >= 0.5 | min 0.590 (dpct) |
| 18 | PASS | dock pocket to closure pocket >= 0.65 | min 1.840 |
| 18 | PASS | dock bosses to bezel >= 0.5 | 9.20 |
| 18 | PASS | dock skin behind the disc >= 0.8 | min 0.80 |
| 18 | PASS | dock pocket crest >= 0.65 | min 0.80 |
| 18 | PASS | tray height holds the dock boss | tray 12.60, boss 8.70 |
| 18 | INFO | tray floor taken by posts and dock bosses | at most 5.2 percent |
| 18 | INFO | dock pull, calculated (ideal coaxial N42, not measured) | 17 N for two pairs at 0.2 gap; closure 59 N for 7 pairs |
