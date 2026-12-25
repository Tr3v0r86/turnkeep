# Turnkeep v2 compact CAD validation

| # | Status | Check | Measured |
|---|---|---|---|
| 1 | PASS | closed bbox | 107.70 x 66.70 x 28.80 |
| 1 | WARN | matches CONCEPT 107.1 x 66.7 x 28.8 | 107.70 x 66.70 x 28.80 |
| 1 | PASS | matches print 2 size 107.7 x 66.7 x 28.8 | 107.70 x 66.70 x 28.80 |
| 1 | WARN | CONCEPT bay table | worst difference 1.100 |
| 2 | PASS | base one valid solid | valid=True solids=1 |
| 2 | PASS | lid one valid solid | valid=True solids=1 |
| 2 | PASS | cap one valid solid | valid=True solids=1 |
| 2 | PASS | guard one valid solid | valid=True solids=1 |
| 2 | PASS | base.stl watertight, 1 bodies | watertight=True bodies=1 |
| 2 | PASS | lid.stl watertight, 1 bodies | watertight=True bodies=1 |
| 2 | PASS | cap.stl watertight, 1 bodies | watertight=True bodies=1 |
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
| 4 | PASS | 6 pocket pairs coaxial | 6 base, 6 lid, identical=True |
| 4 | PASS | 0.2 proud of both rims | base 0.20, lid 0.20 |
| 4 | PASS | radial gap 0.075 base, 0.125 lid (pocket radii found) | base 0.075, lid 0.125 |
| 4 | PASS | pocket floors probed: base 13.0, lid 19.4 | base [13.0], lid [19.4] |
| 5 | PASS | all 595 pairs of parts, dummies and magnets | 0 overlaps |
| 5 | PASS | only magnet faces touch across the seam | nearest non-magnet gap 0.214 |
| 6 | PASS | die to any wall or post >= 0.45 | min 0.500 (d6) |
| 6 | PASS | die to post >= 0.5 | min 0.566 (S3-d8); S3-d8 0.566 |
| 6 | PASS | mini clearance >= 0.3 | min 0.300 |
| 9 | PASS | cell stopped at Y 0.6 and X 0.4; guard at Y 0.5 | all stopped |
| 7 | PASS | switch goes in first (lower at the back, slide forward) | 0.0000 mm3; no switch chosen |
| 7 | PASS | cell lowers straight in, switch fitted | 0.0000 mm3 |
| 7 | PASS | guard lowers straight in over the cell | 0.0000 mm3 |
| 9 | PASS | board with pins lowers straight in and lifts out | worst 0.0000 mm3 over lifts 0 to 15 |
| 8 | PASS | lid lifts straight off | worst 0.0000 mm3 over lifts [0.1, 0.5, 1, 2, 3, 5, 8, 12] |
| 8 | PASS | closed lid shifted 0.25 is free | +X -X +Y -Y: 0.0000 0.0000 0.0000 0.0000 |
| 8 | PASS | closed lid shifted 0.35 meets the base tabs before the cap or contents (mini aside) | base/other +X -X +Y -Y: 0.064/0.000 0.128/0.000 0.128/0.000 0.128/0.000 |
| 8 | PASS | lid peels open about its left rim (scoop side rises), loose mini aside | worst 0.0000 mm3 over tilts [1, 3, 5, 10, 20, 30] deg |
| 8 | PASS | peeling lid misses the mini (full-block stand-in) | clear |
| 8 | PASS | lid peels about its back rim (front rises), loose mini aside | worst 0.0000 mm3 |
| 8 | WARN | back rim peel misses the mini (full-block stand-in) | lid front wall meets its top front edge: 1 deg 0.00 3 deg 4.77 6 deg 20.76 10 deg 0.00 mm3 |
| 10 | PASS | end wall (sampled) >= 1.2 | min 1.200 |
| 10 | PASS | side wall (sampled) >= 1.6 | min 1.600 |
| 10 | PASS | divider (sampled) >= 0.9 | min 0.900 |
| 10 | PASS | floor (sampled) >= 1.0 | min 1.000 |
| 10 | PASS | roof (sampled) >= 1.6 | min 1.600 |
| 10 | PASS | outside magnet (sampled) >= 0.85 | min 0.875 |
| 10 | PASS | post ring (sampled) >= 0.65 | min 0.675 |
| 10 | PASS | no sealed slivers in base sections | none |
| 10 | PASS | behind scoop and cap slot >= 0.8 | min 0.800 |
| 10 | PASS | front wall left at the JST relief (base and lid) >= 0.65 | min 0.650 |
| 10 | PASS | front wall left at the JST relief (lid) >= 0.65 | min 0.650 |
| 11 | PASS | base volume vs concept 22.7 cm3 | 23.73 cm3 (+5 percent), PETG 30.1 g, ASA 25.4 g |
| 11 | PASS | lid volume vs concept 18.0 cm3 | 18.44 cm3 (+2 percent), PETG 23.4 g, ASA 19.7 g |
| 11 | INFO | total at solid density | 43.65 cm3, PETG 55.4 g, ASA 46.7 g |
| 12 | PASS | base overhangs over 45 degrees | expected only: cap slot, dock pocket 1, dock pocket 2, reset slot, switch slot |
| 12 | PASS | lid overhangs over 45 degrees | expected only: dock pocket 1, dock pocket 2 |
| 12 | PASS | cap overhangs over 45 degrees | expected only: none |
| 12 | PASS | guard overhangs over 45 degrees | expected only: none |
| 14 | PASS | layout follows edit PCB_T 1.6 | die to post 0.57, stem gap 0.05, lip over cap slot 0.95, guard to pin 0.26, rail to cell 0.20, box 107.7 x 66.7 |
| 14 | PASS | layout follows edit PCB_L 62 | die to post 0.52, stem gap 0.05, lip over cap slot 0.55, guard to pin 0.26, rail to cell 0.20, box 107.3 x 67.9 |
| 14 | PASS | layout follows edit REAR_DEPTH 4.0 | die to post 0.57, stem gap 0.05, lip over cap slot 1.05, guard to pin 0.26, rail to cell 0.20, box 107.7 x 66.7 |
| 14 | PASS | layout follows edit BTN 3.3 in, 2.2 high | die to post 0.57, stem gap 0.05, lip over cap slot 0.55, guard to pin 0.26, rail to cell 0.20, box 107.7 x 66.7 |
| 14 | PASS | layout follows edit PIN_ROW_SPACING 23.2 | die to post 0.57, stem gap 0.05, lip over cap slot 0.55, guard to pin 0.28, rail to cell 0.35, box 107.7 x 66.7 |
| 14 | PASS | layout follows edit PIN_TIP 9.0 | die to post 0.57, stem gap 0.05, lip over cap slot 0.55, guard to pin 0.26, rail to cell 0.20, box 107.7 x 66.7 |
| 14 | PASS | layout follows edit CELL_W 19.5 | die to post 0.57, stem gap 0.05, lip over cap slot 0.55, guard to pin 0.26, rail to cell 0.45, box 107.7 x 66.7 |
| 14 | PASS | layout follows edit CELL_L 48 | die to post 0.57, stem gap 0.05, lip over cap slot 0.55, guard to pin 0.26, rail to cell 0.20, box 107.7 x 66.7 |
| 14 | PASS | layout follows edit D8 24.5 | die to post 0.57, stem gap 0.05, lip over cap slot 0.55, guard to pin 0.26, rail to cell 0.20, box 108.1 x 66.7 |
| 14 | PASS | layout follows edit D10 15.5 | die to post 0.57, stem gap 0.05, lip over cap slot 0.55, guard to pin 0.26, rail to cell 0.20, box 107.7 x 66.7 |
| 14 | PASS | layout follows edit DPCT 15.5 | die to post 0.55, stem gap 0.05, lip over cap slot 0.55, guard to pin 0.26, rail to cell 0.20, box 107.8 x 66.7 |
| 14 | INFO | limits of the railed guard | cell 20.0 wide needs pin rows >= 22.84 apart; rows 22.86 apart take a cell up to 20.00 wide |
| 14 | PASS | layout follows edit CELL_H 10 | box unchanged 107.7 x 66.7 x 28.8, felt over cap 0.70 |
| 15 | PASS | header pins (full-length rows) overlap nothing | base 0.000 guard 0.000 swollen cell 0.000 switch 0.000 cap 0.000 |
| 15 | PASS | pin clearance: guard >= 0.25 | 0.260 |
| 15 | PASS | pin clearance: base end stops and supports >= 0.1 | 0.100 |
| 15 | PASS | pin clearance: supports and ribs (end stops apart) >= 0.4 | 0.660 |
| 15 | PASS | pin clearance: cell >= 0.9 | 1.110 |
| 15 | PASS | guard to parts under the PCB >= 0.3 | 0.400 |
| 15 | PASS | guard rails to the cell >= 0.2 | 0.200 |
| 15 | PASS | pin tips >= 2.0 above floor ribs | 2.50 |
| 15 | PASS | guard rails reach >= 0.8 below the pin tips | 1.00 |
| 15 | PASS | cap top to lid felt >= 1.2 (rides up 0.9 when tipped) | 1.70 |
| 15 | PASS | guard clears the 9.0 mm cell plus 1.0 swell | cell top 10.30, swelled 11.30, guard underside 11.30 |
| 15 | PASS | PCB carried at the front end, both sides | 1.00 1.00 |
| 15 | PASS | PCB carried at the rear end, both sides | 1.00 1.00 |
| 15 | PASS | display-side solder joints (from 5.0 behind the USB end) clear cap and base | overlap 0.000, nearest 1.92 |
| 16 | PASS | cap misses the board set 0.3 off centre | worst overlap 0.0000 mm3 |
| 10 | PASS | raised dividers joined to the raised walls | min 0.80 of 0.80 |
| 15 | PASS | 1.8 mm cell lead route below the guard, rear pocket to the switch | 0.0000 mm3 |
| 7 | PASS | cap drops in 2.4 toward -X and slides home, board fitted | worst 0.0000 mm3 |
| 7 | PASS | cap lifted 1.0 is caught by the front wall lip | overlap 0.0765 mm3 |
| 7 | PASS | raised cap (base tipped) cannot slide back | overlap 0.0500 mm3 |
| 7 | PASS | cap +Y 0.4 is stopped by the glass edge (hook stays in) | overlap 1.1281 mm3 |
| 9 | PASS | cap stem sits on button_left (gap 0.05) and presses it | gap 0.050 |
| 9 | PASS | cap stem sits on button_right (gap 0.05) and presses it | gap 0.050 |
| 9 | PASS | cap pushed down 0.3 meets only the buttons | 0.0000 mm3 |
| 9 | PASS | strip strain <= 0.5 percent with one paddle pressed | t 0.6, free length 13.50, travel 0.45: 0.44 percent |
| 9 | PASS | cap ends ahead of the glass (screen uncovered) | cap to Y 9.25, glass from Y 9.46 |
| 16 | PASS | hook leg section (rigid, not flexed) >= 0.9 x 1.6 | 1.70 x 0.98 |
| 8 | PASS | closed lid to cap >= 0.35 | 0.400 |
| 19 | PASS | base stays out of the JST keep-out (ASSUMED) | 0.0000 mm3 |
| 19 | PASS | lid stays out of the JST keep-out (ASSUMED) | 0.0000 mm3 |
| 19 | PASS | guard stays out of the JST keep-out (ASSUMED) | 0.0000 mm3 |
| 19 | PASS | cap is out of the keep-out except above the left button | 0.0000 mm3 elsewhere |
| 19 | WARN | nothing printed in the assumed keep-out, left stem included | left stem 24.4 mm3 inside: the assumed box covers the left button itself |
| 19 | WARN | whole assumed box cleared at the front wall | box reaches Y 0.20; wall kept to Y 0.65, 0.45 not cleared |
| 19 | PASS | board drops straight down with the connector attached | worst 0.0000 mm3 over lifts 0 to 15 |
| 17 | PASS | S6: dice >= 0.5, mini >= 0.3, notch >= 2 | die 3.72, mini 18.00, notch 8.20 |
| 18 | PASS | docked tray against base, cap and discs: no overlap, stands on the table | overlap 0.0000, z -0.00, y from 66.70 |
| 18 | PASS | dock discs coaxial within 0.01, face gap 0.2 | axis error 0.0000, gaps 0.20 0.20 |
| 18 | PASS | dock discs symmetric about the middle of the box | X 12.0 and 95.7 of 107.7 |
| 18 | PASS | dock discs overlap nothing | 0 overlaps |
| 18 | PASS | dock boss to dice >= 0.5 | min 0.590 (dpct) |
| 18 | PASS | dock pocket to closure pocket >= 0.65 | min 1.840 |
| 18 | PASS | dock bosses to cap >= 0.5 | 54.45 |
| 18 | PASS | dock skin behind the disc >= 0.8 | min 0.80 |
| 18 | PASS | dock pocket crest >= 0.65 | min 0.80 |
| 18 | PASS | tray height holds the dock boss | tray 12.60, boss 8.70 |
| 18 | INFO | tray floor taken by posts and dock bosses | at most 4.9 percent |
| 18 | INFO | dock pull, calculated (ideal coaxial N42, not measured) | 17 N for two pairs at 0.2 gap; closure 50 N for 6 pairs |
