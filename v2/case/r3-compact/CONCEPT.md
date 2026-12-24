# Turnkeep v2 case concept, round 3: Strip-Box Compact (lift-off lid, five magnet pairs)

Round 3, 2026-12-24. Paper design; nothing built or measured. **[E]** estimate, **[U]** unknown. Drawing: `drawing.svg`. X from the left end face, Y from the front USB face, Z up from the table. All mm.

## 1. Idea

A 15.8 deep base and a lid that lifts straight off and becomes the dice tray. Every bay is a strip across one shared depth. Each die lies flat in a cell cut from its real projected outline. Five pairs of 6 x 3 discs sit in dead die-cell corners and are the only contact; the rims never touch. The screen (example character: Mara Vale) is hidden when closed; USB-C stays usable through a front notch.

## 2. Size and volume

| Item | Mini base on (headline) | Mini base detached |
|---|---|---|
| Closed | 107.1 x 66.7 x 28.8 | 107.1 x 66.7 x 24.2 |
| Volume | 205.7 cm3 | 172.9 cm3 |
| Percent of Folio-Mag (379) | 54.3 | 45.6 |
| Tray wall above felt | 10.4 | 5.8 |

Tray felt floor 104.7 x 63.5 = 66.5 cm2: fine for one to three dice, cramped for seven.

One third of 379 is 126.3 cm3 and is not reachable. The net bays alone are 6,206 mm2; at the 25.6 interior height the mini needs, that is 158.9 cm3 before any plastic, and 130.3 cm3 even with the base detached (21.0). Against v1 (166 x 110 x 36 = 657 cm3, about 300 g) this box is 31 percent, so the third is true against v1, not against Folio-Mag.

## 3. Plan

End walls 1.2, front and back walls 1.6 (1.0 of shell outside each magnet), dividers 0.9 tied both ends.

- X: 1.2 + 18.4 (strip A) + 0.9 + 33.6 (strip L) + 0.9 + 26.6 (board) + 0.9 + 23.4 (strip B) + 1.2 = 107.1.
- Y: 1.6 + 63.5 + 1.6 = 66.7.
- A in Y: 21.0 d4 + 0.9 + 18.0 d6 + 0.9 + 20.4 d10 + 2.3 relief = 63.5.
- L in Y: 39.6 mini + 0.9 + 23.0 back zone = 63.5. Back zone in X: 26.4 d20 + 0.9 + 6.3 nook = 33.6.
- B in Y: 1.3 relief + 18.0 d8 + 0.9 + 24.5 d12 + 0.9 + 16.6 d% + 1.3 relief = 63.5.

Outlines are each solid's projection lying on a face, at the brief's upper sizes; cells add 0.5 per side. Every cell is parametric and is re-cut from measured dice before CAD.

| Die | Solid | Outline | Height | Cell |
|---|---|---|---|---|
| d20 | icosahedron, 20.5 flats | hexagon 25.34x21.95 | 20.5 | 26.4x23.0 |
| d12 | dodecahedron, 19 flats | decagon 22.34x23.49 | 19.0 | 23.4x24.5 |
| d8 | octahedron, 24 tips | hexagon 19.60x16.97 | 13.9 | 20.6x18.0 |
| d6 | cube 17 | square 17.0 | 17.0 | 18.0x18.0 |
| d4 | tetrahedron, edge 20 | triangle 17.32x20.0 | 16.3 | 18.4x21.0 |
| d10, d% | trapezohedron, 14.5 flats, 23.6 tips [E] | skewed hexagon 15.51x19.37 | 14.5 | 16.6x20.4 |

| Bay | X | Y | Size |
|---|---|---|---|
| d4 | 1.2-19.6 | 1.6-22.6 | 18.4x21.0 |
| d6 | 1.2-19.6 | 23.5-41.5 | 18.4x18.0 |
| d10 | 1.2-19.6 | 42.4-65.1 | 18.4x22.7 |
| Mini | 20.5-54.1 | 1.6-41.2 | 33.6x39.6 |
| d20 | 20.5-46.9 | 42.1-65.1 | 26.4x23.0 |
| Nook (free) | 47.8-54.1 | 42.1-65.1 | 6.3x23.0 |
| Board | 55.0-81.6 | 1.6-65.1 | 26.6x63.5 |
| d8 | 82.5-105.9 | 1.6-20.9 | 23.4x19.3 |
| d12 | 82.5-105.9 | 21.8-46.3 | 23.4x24.5 |
| d% | 82.5-105.9 | 47.2-65.1 | 23.4x17.9 |

```
Y=66.7 +------S2-----------+----+--------+---------S4
       | d10  |    d20     |nook|        |    d%    |
       |------+------------+----| board  |----------|
       | d6   |                 | over   |          |
      S5------|      mini       | cell   |   d12    |
       | d4   |   33.6 x 39.6   |        |----------|
       |      |                 |        |    d8    |
Y=0    S1-----+-----------------+--USB---+--scoop--S3
       X=0   19.6             54.1     81.6      107.1
```

## 4. Z stacks (28.8)

- Mini: 1.0 floor + 25.0 mini + 0.6 air + 0.6 felt + 1.6 roof = 28.8.
- Dice: 1.0 floor + 20.5 d20 + 5.1 air + 0.6 felt + 1.6 roof = 28.8.
- Module: 1.0 floor + 0.3 pad + 6.0 cell + 0.5 swell gap + 0.8 shelf + 3.5 rear parts + 1.2 PCB + 5.2 display + 0.2 gap + 1.0 bezel = 19.7.
- Electronics: 19.7 module + 6.9 air + 0.6 felt + 1.6 roof = 28.8.
- Magnet station: 13.0 post + 3.0 magnet + 3.0 magnet + 0.4 epoxy + 7.8 boss + 1.6 roof = 28.8.
- Base detached: 1.0 + 20.5 + 0.5 + 0.6 + 1.6 = 24.2; electronics 19.7 + 2.3 + 0.6 + 1.6 = 24.2.

Contact plane Z 16.0. Base rim 15.8, lid rim 16.2, reveal 0.4. Dividers rise to Z 18.0, leaving 8.6 under the felt, less than the thinnest lying die (d8, 13.9), so no die changes cell.

## 5. Magnets and closure

Ten 6 x 3 N42 discs, five pairs, bare, each in a 7.6 post or boss merged with a wall, centre 4.0 from the outer face, 0.2 proud of its rim.

| Station | Centre X, Y | Where | Post to die outline |
|---|---|---|---|
| S1 | 4.0, 4.0 | front-left corner, d4 dead corner | 2.06 |
| S2 | 20.05, 62.7 | back wall, on the A to L divider | 1.60 (d20) |
| S3 | 103.1, 4.0 | front-right corner, d8 dead corner | 0.59 |
| S4 | 103.1, 62.7 | back-right corner, d% dead corner | 0.88 |
| S5 | 4.0, 19.6 | left wall, d4 rear dead corner | 0.60 (d6) |

- Corners: S1, S3, S4 are 5.7 from their lid corners; S2 is 20.4 from the back-left. Dice strip A moved to the left end so the mini bay is at no corner; that fixes the unsupported front-left corner.
- Cost: none. The 2.3 and 1.3 reliefs use spare strip length; depth is set by strip L.
- No post is nearer than 12.7 to the mini bay or 17.7 to the board bay. Nearest magnet edge to the antenna end (PCB edge, Y 63.6) [U]: S4 at 19.1.
- Polarity: base magnets all north up. Lid magnets are dropped onto them over 0.03 polythene and cured into the lid on 0.4 rim shims.
- Hold [E]: 30 N at 6 N per pair (low), 50 N at 10 (high). Shake: 250 g at 5 g is 12.3 N, factor 2.4 low, 4.1 high.
- Opening: thumb scoop 14 wide, 2.4 tall, 0.8 deep in the base front wall at X 84 to 98. Rigid-lid bound, tipping about the S2 to S5 line: 12.3 N low, 20.5 N high [E]. In practice S3 peels first at 6 to 10 N [E]. Tuning: 6 x 2 discs at S5.
- Location: divider ends, Z 16.2 to 18.0, set 0.3 back from the lid wall.
- Flush: the lid touches at five magnet faces only, so a bow up to 0.4 cannot prop a rim. Faces are cured coplanar on this base. The lid is a 107 x 67 ASA pan with 11.0 walls as ribs, felt inside, nothing glued outside. v1 was a flat PLA plate with a wrap.

## 6. Electronics

- PCB at Y 2.8 to 63.6. USB-C in a 13 x 7 notch shared by both rims [E], mouth 2.8 behind the outer face.
- Cell 602050 under the board at the USB end: X 61.2 to 81.2, Y 2.0 to 52.0, under a rigid 0.8 FR4 shelf on printed ledges. It stops 11.6 short of the antenna end. Fallback 602040: 21.6.
- Slide switch: in the 6.2 lead channel left of the cell, through a slot low in the front wall at X 55.6 to 60.6. No cost.
- Bezel: 1.0 frame on the two divider tops (it ties them), two front toes in blind pockets, one rear snap leg 10 long (strain 0.9 percent [E]). Zero screws. Fallback: two M2 x 6 into bosses in the nook and the d8 relief corner.

## 7. Mass and parts

Printed [E]: base 22.7 cm3, lid 18.0, bezel 1.5 = 42.2 cm3. ASA 45 to 50 g; PETG fallback 54 to 58 g. Folio-Mag was 102 to 110 g, v1 about 300 g. Magnets 6.4 g.

Parts: base, lid, bezel (ASA, no supports), 10 magnets, FR4 shelf, felt, switch, cell. Fasteners: none.

## 8. What sets the size

- Y: strip L, the mini plus the d20 across its flats. The board alone needs 63.0.
- X: four strips. A is set by the d4 (18.4), B by the d12 (23.4).
- Z: the 25 mini base. Detaching it drops 4.6 and 32.8 cm3; the d20 then sets it.
- Real die outlines cost 4.0 cm3 over the merged claim of 201.7: 1.3 in X, 0.5 in Y.

## 9. Rival contributions and attacks

| Item | Source | Ruling |
|---|---|---|
| Strips, flush board, flat dice, lift-off tray, 0.4 reveal, tabs, cure in place | Strip-Box | kept |
| Thin gauges, 0.6 felt, ASA, clip-in bezel, corner magnets, 250 g shake test | Pocket Vault | kept |
| Cells smaller than real projections | on Strip-Box | accepted |
| Unsupported front-left corner; magnet tangent to d12 | on Strip-Box | accepted |
| Zero mini tolerance; no switch; cell near antenna | on Strip-Box | accepted |
| 0.1 rim relief, buried USB, 1.2 roof, point-up d10 | on Pocket Vault | accepted |
| Pocket Vault R3.1 plan as winner | its author | rejected |

## 10. Top five risks

1. Dice unmeasured; d10 shape guessed. S3 has 0.09 slack; a d20 over 20.5 grows Y.
2. Pull per pair unverified. Steel dice would cling to S3, S4, S5.
3. Five contacts are over-constrained: a twisted lid lifts one pair. ASA wants an enclosure.
4. Clip-in bezel and 0.9 dividers are unproven.
5. Antenna end, USB height, lead reach are [U]; d20 and d% cells sit near the antenna.

## 11. First test print

Measure the dice and re-cut the cells. Print the full base (about 24 g) with dividers, posts, USB notch, switch slot and ledges; fit every item and the real cable. Then print the lid, cure the magnets in place, and test pull per pair, a 250 g shake, thumb force, then 4 h at 60 C and check the reveal.
