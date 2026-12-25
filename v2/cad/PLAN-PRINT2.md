# Turnkeep print 2: plan index and as built

## Plan files

| File | Area | Notes covered |
|---|---|---|
| `PLAN-PRINT2-A.md` | Electronics stack: cell, header pins, guard, supports, stepped walls | N2, N3 |
| `PLAN-PRINT2-B.md` | Bezel: toes, snap leg, lugs | N1 |
| `PLAN-PRINT2-C.md` | Closure pairs S6 and S7, side dock | N4, N5 |

The plans were written before the build and review. Their numbers are superseded where they differ from below; `README.md` and `params.py` are current.

## Print 2 as built

Model only. Nothing has been printed.

| Item | Final |
|---|---|
| Closed box | 115.8 x 66.7 x 28.8 mm (222 cm3 outside) |
| Printed material at solid density | base 25.98, lid 19.95, bezel 0.85, guard about 1.3; 48.0 cm3 in all |
| Magnets | 18 x 6 x 3: 7 closure pairs, 2 dock pairs |
| Polarity | base discs N outward, lid discs S outward |
| Closure stations (X, Y) | S1 4.0, 4.0; S2 20.05, 62.7; S3 111.8, 4.0; S4 111.8, 62.7; S5 4.0, 19.6; S6 57.9, 62.7; S7 57.9, 4.0 |
| Dock discs | X 12.0 and 103.8, Z 4.5, face gap 0.2 |
| PCB underside, bezel top | Z 16.0, 23.6 (felt 26.6) |
| Raised walls, raised dividers | Z 19.7, 21.9 |
| Toes | 1.7 wide, 1.6 at the tip, 5.5 at the plate |
| Guard | 21.7 wide plate, 0.8 thick, rails 0.65 x 4.8, 0.4 chamfer |
| Pin clearance | guard 0.26, supports 0.66, end stops 0.10, swollen cell 1.11 |
| Checks | `verify.py` 134 rows, 0 FAIL, 9 WARN; independent script 89 PASS, 0 FAIL |

## Changes after review

Dock boss raised to 8.7 and a crest check added; 0.4 air above the guard; guard chamfer; floor ribs 0.15 from the cell; toe width 1.7; guard, supports and ribs derived from the pin and cell inputs; rear left support made a corbel for the cell lead; raised dividers joined to the raised walls; mini fence notched at the reset slot; dock coupon added; plates rebuilt with full profiles and the guard.

## Deviations and open points

See `README.md`: "Deviations from the print 2 plans and costs", "Measure before trusting the model" and "Not verified". To confirm before printing: cell thickness (recorded as "0.9mm", modelled as 9.0), cell width and length, pin row spacing and tip length, tallest part under the board.
