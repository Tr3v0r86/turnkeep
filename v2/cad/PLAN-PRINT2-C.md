# Print 2, area C: closure magnets S6, S7 and side dock (N4, N5)

mm. X from left, Y from USB face, Z from table. Planning only: 2D calculations plus one trial 3D dock on the current shells. Nothing printed.

## 1. Result

- W 107.1 to **115.8**: +8.1 for S7, +0.6 for the right dock boss. This area leaves D 66.7 and H unchanged.
- 18 discs: 14 closure, 4 dock.
- **Owner check that can save 8.1:** in the printed base with the mini in, is the front-right corner of the mini bay (8.4 in X, 6.2 in Y, full height) empty? If yes, set `MINI_CORNER_FREE = True`; W becomes about 107.7. Default False: the mini is only known as a 33 x 39 x 25 block.

## 2. S6 and S7

A post centred on the divider would hit the PCB (0.55 from the divider) and the bezel. Both posts sit on the mini side, against the divider.

- Centre X = LX1 - 0.5 - 3.8 = **57.9**. S6 Y 62.7, S7 Y 4.0. Post 7.6, X 54.1:61.7.
- The 0.5 keeps the lid boss clear of the bezel (X 62.2) through the 0.35 lid shift test. Do not notch the bezel to save 0.9: the plate beside the button slot would drop from 1.9 to 1.0.
- Base only, below BASE_RIM: fill post to divider, X 57.9:62.25, Y 62.7:65.2 and 1.5:4.0. Otherwise a sealed sliver remains.
- S6 uses the nook beside the d20 (10.7 clear); no widening.
- S7 needs strip L 41.7, not 33.6. Mini to post 0.3 (MINI_CLEAR).
- Fence 0.9 thick, X 54.1:55.0, Y 4.0:41.3, to DIV_TOP, stops the mini rattling. Behind it is a free 7.2 x 33 slot; the reset slot opens there.
- Notch 8.2, snap pocket 10.5 from the posts; switch and toes are behind the divider. Board parts only shift +8.1.

## 3. Side dock

**Flip:** turn the lid over its back edge, like a book. X is preserved and the lid **back wall** meets the base back wall. Trial: axes coincide in X and Z, overlap 0.

- Magnet centre **4.5 above the table** on both: base Z = 4.5, closed-lid Z = H - 4.5. Independent of case height.
- X = **12.0** and **W - 12.0 = 103.8**, symmetric.
- Pocket opens **outward**, diameter 6.2, depth 3.2 (0.1 recess, 3.0 disc, 0.1 glue), inner skin 0.8. The boss projects 2.4 inside the 1.6 wall. Face gap 0.2.
- Base boss Y 62.7:65.2, Z 0.9:8.4. Lid boss same Y, closed Z from H - 8.4 to roof. X 8.0 to S2 centre, and W - 16 to S4 centre; joining the posts avoids 0.25 slots.
- Dice: d10 to left boss 0.96, d% to right boss 0.59 (limit 0.5, outline estimated). The second needs both strip B cross walls 1.1 forward; the solver then widens strip B 23.4 to 24.0. Lid bosses sit above the d10 and d% tops (15.5).
- Tray floor lost to all bosses: 2.6 to 4.4 percent, along walls.
- Printing: 6.2 horizontal hole, no support. Crest relief: 45 degree teardrop truncated 0.3 above the circle. Both parts print the same way up, so sag shifts both alike.

**Either long wall? No.** Back only. The front has the USB notch and would need two more discs. A tray turned 180 degrees finds no magnets.

## 4. Polarity

**Every base disc shows N, every lid disc shows S**, at the seam and at the dock. Glue the base first, against one marked master disc. After cure, let each lid disc snap to its base partner and glue it with the touching face showing. One at a time; neighbours pull.

## 5. Pull (calculated, Br 1.29 T, ideal coaxial)

| Face gap | Pair | Seven closure | Two dock |
|---|---|---|---|
| 0 | 11.7 N | 82 N | 23 N |
| 0.2 | 9.3 N | 65 N | **19 N** |

Expect 50 to 70 percent in practice (judgement). Peeling at the right edge rises from about 26 to 37 N ideal, 45 percent stiffer. If too stiff, recess the S6 and S7 lid discs (`DIV_MAG_RECESS`).

## 6. params.py

Add: `DIV_POST_GAP 0.5`, `DIV_MAG_RECESS 0.0`, `MINI_CORNER_FREE False`, `DOCK_Z 4.5`, `DOCK_X_IN 12.0`, `DOCK_POCKET_D 6.2`, `DOCK_RECESS 0.1`, `DOCK_GLUE 0.1`, `DOCK_SKIN 0.8`, `DOCK_BOSS_W 8.0`, `DOCK_CREST 0.3`, `D8_GIVE 1.1`. Derived: `DOCK_TOP` 8.4 (centre + radius + skin), `DOCK_X`, `TRAY_H = H - LID_RIM`.

Change:
- `STRIP_L`: add max term `up01(2*MINI_CLEAR + MINI_W + POST_D + DIV_POST_GAP)` = 41.7 unless MINI_CORNER_FREE.
- `BAYS["mini"]` right edge = `LX0 + MINI_BAY_W`.
- Subtract `D8_GIVE` from `d8_y1` in `_strip_b_ok` and from `_d8_y1`.
- `STATIONS`: add S6, S7.

## 7. parts.py

- `base()`: fills, dock bosses, dock pockets last.
- `_dividers()`: fence; the mini cross wall still runs to LX1.
- `lid()`: dock bosses and pockets, DIV_MAG_RECESS.
- New `dock_bosses(which)`, `dock_pocket(x, z)`, `docked_tray(lid)`: rotate 180 about the X-direction line through Y = D, Z = H/2.
- `magnets()`: four dock discs. `felt_dummy()`: cut around dock bosses.

## 8. Checks

1. Seven coaxial pairs; replace literal counts and heights (five, 15.8, 16.2, 16.0, 13.0, 19.4) with parameters.
2. S6, S7: dice >= 0.5, mini >= 0.3, lid boss to bezel >= 0.45, notch >= 2.
3. `docked_tray` against base plus bezel: overlap 0, tray bottom Z 0, disc axes within 0.01, face gap 0.2.
4. Dock boss to dice >= 0.5; lid dock boss to tabs and bezel >= 0.5.
5. Dock skin >= 0.8; dock to closure pocket >= 0.65; `TRAY_H >= DOCK_TOP + 0.3`.
6. No sealed slivers, sampling Z 4.5 and just below BASE_RIM too.
7. Opposite poles face in all nine pairs.
8. Expected overhangs: add dock pockets. Ring samples for S6, S7 point away from the divider.
9. Print 2 is non-nominal: CONCEPT size and bay checks become WARN.

## 9. Reconcile

- **Seam or case height:** the dock needs `TRAY_H >= 8.7`; now 12.6. At H 28.8 the seam may rise at most 3.9; beyond that raise H.
- **Wider board bay:** W and the right dock X follow. No pin support may cross the divider.
- **Bezel:** left edge stays at BX0 - DIV; any continuous front lip stays inside the board bay.
- Coupon a follows W. Add a dock coupon: right rear corner of base and lid.

## 10. Risks

- Outward discs hold by glue in tension: roughen, use epoxy.
- Elephant foot opens the dock gap.
- The dock is for the table; lifting by the tray may break it.
- The recorded battery reply reads "0.9mm", the brief 9.0. Confirm before printing (area B).
