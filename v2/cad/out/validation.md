# Turnkeep v2 compact CAD validation

| # | Status | Check | Measured |
|---|---|---|---|
| 1 | PASS | closed bbox | 107.10 x 66.70 x 28.80 |
| 1 | PASS | matches CONCEPT 107.1 x 66.7 x 28.8 | 107.10 x 66.70 x 28.80 |
| 1 | PASS | bezel top matches CONCEPT 19.7 | 19.70 |
| 1 | PASS | CONCEPT bay table | worst difference 0.000 |
| 2 | PASS | base one valid solid | valid=True solids=1 |
| 2 | PASS | lid one valid solid | valid=True solids=1 |
| 2 | PASS | bezel one valid solid | valid=True solids=1 |
| 2 | PASS | shelf one valid solid | valid=True solids=1 |
| 2 | PASS | base.stl watertight, 1 bodies | watertight=True bodies=1 |
| 2 | PASS | lid.stl watertight, 1 bodies | watertight=True bodies=1 |
| 2 | PASS | bezel.stl watertight, 1 bodies | watertight=True bodies=1 |
| 2 | PASS | coupon_a.stl watertight, 6 bodies | watertight=True bodies=6 |
| 2 | PASS | coupon_b.stl watertight, 2 bodies | watertight=True bodies=2 |
| 2 | PASS | coupon_b2.stl watertight, 2 bodies | watertight=True bodies=2 |
| 2 | PASS | coupon_c.stl watertight, 1 bodies | watertight=True bodies=1 |
| 2 | PASS | trial base coupon_c reaches the base rim | height 15.80 |
| 3 | PASS | base-lid intersection | 0.0000 mm3 |
| 3 | PASS | rims 15.8 and 16.2 | base 15.80, lid 16.20 |
| 4 | PASS | magnet faces at Z 16.0 | base tops [16.0], lid bottoms [16.0] |
| 4 | PASS | five pocket pairs coaxial | 5 base, 5 lid, identical=True |
| 4 | PASS | 0.2 proud of both rims | base 0.20, lid 0.20 |
| 4 | PASS | radial gap 0.075 base, 0.125 lid (pocket radii found) | base 0.075, lid 0.125 |
| 4 | PASS | pocket floors probed: base 13.0, lid 19.4 | base [13.0], lid [19.4] |
| 5 | PASS | all 465 pairs of parts, dummies and magnets | 0 overlaps |
| 5 | PASS | only magnet faces touch across the seam | nearest non-magnet gap 0.214 |
| 6 | PASS | die to any wall or post >= 0.45 | min 0.500 (d6) |
| 6 | PASS | die to post >= 0.5 | min 0.596 (S3-d8); S3-d8 0.596 |
| 6 | PASS | mini clearance >= 0.3 | min 0.300 |
| 7 | PASS | bezel-base intersection | 0.0000 mm3 |
| 7 | PASS | snap hook engagement >= 0.3 | 0.30 |
| 7 | PASS | toe nub engagement >= 0.5 | 0.60 |
| 7 | PASS | bezel toe end can go in and out (section search) | max tilt 0 deg, Y shift 0.0 to 0.6 |
| 7 | PASS | toes withdraw with the rear raised 10 deg (leg clear of the wall) | max tilt 10 deg, Y shift 0.0 to 0.6 |
| 7 | PASS | snap deflection window >= 0.2, nominal board | 0.40 at tilt 3.00 deg (tip 0.48 to 0.88) |
| 7 | PASS | snap deflection window >= 0.2, board fully back and long | 0.22 at tilt 3.00 deg (tip 0.48 to 0.70) |
| 7 | PASS | rear lift of 0.2 is stopped by the hook | overlap 0.0522 mm3 |
| 7 | PASS | front lift of 0.3 is stopped by the toe nubs | overlap 0.0190 mm3 |
| 10 | PASS | wall over toe pockets >= 0.4 | 0.60 |
| 7 | PASS | root gusset present behind the snap leg | 2.00 of 2.00 |
| 7 | PASS | snap leg while swinging in (strain <= 1.5 percent) | needs 0.50 tip deflection, strain 0.70 at root, 0.74 in the relief |
| 7 | PASS | bezel body swings down clear (snap leg excluded) | worst overlap 0.000 mm3 over tilts 1 to 10 deg |
| 9 | PASS | cell stopped at +Y 0.6, -Y 0.5, -X 3.0; shelf at +Y 0.2 | all stopped |
| 7 | PASS | switch envelope goes in after the cell (lower at back, slide forward) | 0.0000 mm3; no switch chosen |
| 7 | PASS | cell drops left of seat and slides in | 0.0000 mm3 |
| 8 | PASS | lid lifts straight off | worst 0.0000 mm3 over lifts [0.1, 0.5, 1, 2, 3, 5, 8, 12] |
| 8 | PASS | closed lid shifted 0.25 is free | +X -X +Y -Y: 0.0000 0.0000 0.0000 0.0000 |
| 8 | PASS | closed lid shifted 0.35 meets the base tabs before the bezel or contents (mini aside) | base/other +X -X +Y -Y: 0.064/0.000 0.128/0.000 0.192/0.000 0.192/0.000 |
| 8 | PASS | lid peels open about its left rim (scoop side rises) | worst 0.0000 mm3 over tilts [1, 3, 5, 10, 20, 30] deg |
| 9 | PASS | board lifts out with bezel off | worst 0.0000 mm3 |
| 9 | PASS | shelf lifts out with board off | worst 0.0000 mm3 |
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
| 11 | PASS | base volume vs concept 22.7 cm3 | 22.08 cm3 (-3 percent), PETG 28.0 g, ASA 23.6 g |
| 11 | PASS | lid volume vs concept 18.0 cm3 | 18.32 cm3 (+2 percent), PETG 23.3 g, ASA 19.6 g |
| 11 | WARN | bezel volume vs concept 1.5 cm3 | 0.78 cm3 (-48 percent), PETG 1.0 g, ASA 0.8 g |
| 11 | INFO | total at solid density | 41.18 cm3, PETG 52.3 g, ASA 44.1 g |
| 12 | PASS | base overhangs over 45 degrees | expected only: reset slot, snap pocket, switch slot, toe pocket 1, toe pocket 2 |
| 12 | PASS | lid overhangs over 45 degrees | expected only: none |
| 12 | PASS | bezel overhangs over 45 degrees | expected only: none |
| 13 | INFO | snap strain, straight press | t 0.7, d 0.30: 0.42 at root, 0.44 in relief, percent |
| 14 | PASS | layout follows edit PCB_T 1.6 | die to post 0.60, nib gap 0.20, toe lip 0.40, toe over PCB 0.20, box 107.1 x 66.7 |
| 14 | PASS | layout follows edit PCB_L 62 | die to post 0.60, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, box 107.1 x 67.9 |
| 14 | PASS | layout follows edit REAR_DEPTH 4.0 | die to post 0.60, nib gap 0.20, toe lip 0.40, toe over PCB 0.10, box 107.1 x 66.7 |
| 14 | PASS | layout follows edit BTN 3.3 in, 2.2 high | die to post 0.60, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, box 107.1 x 66.7 |
| 14 | PASS | layout follows edit D8 24.5 | die to post 0.51, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, box 107.4 x 66.7 |
| 14 | PASS | layout follows edit D10 15.5 | die to post 0.57, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, box 107.1 x 66.7 |
| 14 | PASS | layout follows edit DPCT 15.5 | die to post 0.55, nib gap 0.20, toe lip 0.60, toe over PCB 0.40, box 108.0 x 66.7 |
