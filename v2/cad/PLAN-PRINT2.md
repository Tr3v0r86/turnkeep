# Turnkeep print 2: plan index and as built

## Plan files

| File | Area | Notes covered |
|---|---|---|
| `PLAN-PRINT2-A.md` | Electronics stack: cell, header pins, guard, supports, stepped walls | N2, N3 |
| `PLAN-PRINT2-B.md` | Bezel: toes, snap leg, lugs | N1 |
| `PLAN-PRINT2-C.md` | Closure pairs S6 and S7 (S7 since dropped), side dock | N4, N5 |

The plans were written before the build and review. Their numbers are superseded where they differ from below; `README.md` and `params.py` are current.

## Print 2 as built

Printed once. The board fits the bay snugly, so the owner dropped the bezel (`PLAN-PRINT2-B.md` no longer applies). A button cap replaces it and the JST corner is relieved; both are model only. Details: `README.md`.

| Item | Final |
|---|---|
| Closed box | 107.7 x 66.7 x 28.8 mm (207 cm3 outside) |
| Printed material at solid density | base 23.81, lid 18.47, cap and guard extra; 43.65 cm3 in all |
| Magnets | 16 x 6 x 3: 6 closure pairs, 2 dock pairs |
| Polarity | base discs N outward, lid discs S outward |
| Closure stations (X, Y) | S1 4.0, 4.0; S2 20.05, 62.7; S3 103.7, 4.0; S4 103.7, 62.7; S5 4.0, 19.6; S6 49.8, 62.7 |
| Dock discs | X 12.0 and 95.7, Z 4.5, face gap 0.2 |
| PCB underside, button cap top | Z 16.0, 24.85 (felt 26.6) |
| Raised walls, raised dividers | Z 19.7, 21.9 |
| Button cap | stems 3.0 x 3.55, strip 0.6, hook slides 2.4 into the front wall |
| JST keep-out (ASSUMED) | 9 x 7 at X 57.7, Y 3.7; Z 14.0 to 23.2 |
| Guard | 21.7 wide plate, 0.8 thick, rails 0.65 x 4.8, 0.4 chamfer |
| Pin clearance | guard 0.26, supports 0.66, end stops 0.10, swollen cell 1.11 |
| Checks | `verify.py` 124 rows, 0 FAIL, 5 WARN; the earlier independent script checks the bezel and no longer applies |

## Changes after review

Dock boss raised to 8.7 and a crest check added; 0.4 air above the guard; guard chamfer; floor ribs 0.15 from the cell; toe width 1.7; guard, supports and ribs derived from the pin and cell inputs; rear left support made a corbel for the cell lead; raised dividers joined to the raised walls; dock coupon added; plates rebuilt with full profiles and the guard. Then, on the owner's decision, S7 and the mini fence that went with it were dropped (`PLAN-PRINT2-B.md` and `PLAN-PRINT2-C.md` still describe them; the X values in B that follow the S7 shift are 8.1 too high).

## Deviations and open points

See `README.md`: "Deviations from the print 2 plans and costs", "Measure before trusting the model" and "Not verified". To confirm before printing: cell thickness (recorded as "0.9mm", modelled as 9.0), cell width and length, pin row spacing and tip length, tallest part under the board.
