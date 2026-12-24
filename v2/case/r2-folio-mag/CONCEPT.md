# Turnkeep v2 case concept, round 2: Folio-Mag (hinged book, magnets as closure and click)

Status: design round 2, 2026-12-24. Paper design only. Nothing is printed, glued, pulled or measured. Board, die and miniature sizes are the nominal values in `v2/BRIEF.md`. Marking used throughout: **[E]** my own estimate or model, **[R]** a figure taken from the round 2 magnet research (itself web-derived or modelled, so a lead), **[U]** unknown until measured. Example character for any screen content: Mara Vale, Elf Eldritch Knight 4, 40 HP, AC 18.

Drawing: `drawing.svg` in this folder (4 px per mm, views A to G).

Coordinates: X runs across from the spine face of the body (X = 0) to the fore-edge face (X = 92.8). Y runs from the front face, where the USB-C port is (Y = 0), to the back (Y = 127). Z runs up from the table (0 to 30). The hinge axis is at X = -3.55, Z = 15.0.

## 1. The idea

Folio-Mag is the round 1 hardback book with the latches deleted and magnets doing three jobs: closing, clicking and holding the open cover flat. It is two pans of equal height, 92.8 x 127 x 30 mm closed, joined along one long edge by a deliberately loose hinge. Twelve pairs of 10 x 5 x 2 mm block magnets sit in the rim on all four edges and meet bare nickel on bare nickel; the plastic rims never touch, so the twelve magnet contacts are the only height datum and the visible seam is a designed 0.4 mm shadow line. The cover is not one stiff pan. It is four stiff walled panels joined by two thin creases under the felt, with a slit in each wall, so each panel sits on its own three magnets and a warped cover is pulled down onto the base with about 1 to 3 N instead of the 69 N a rigid pan would need. Four more pairs on the outside of the spine meet when the book is opened to 180 degrees, so the tray clicks open and does not flap. The electronics are one 26.6 x 63 mm column, cell directly under the board, centred on the front edge.

### Closed

A plain book, 92.8 wide, 127 long, 30 thick, with a 6.5 mm hinge barrel and four small blocks on the spine that read as the raised bands of a bound book. Envelope with the barrel: 99.6 x 127 x 30.0 mm. Screen and buttons are inside. USB-C and a flush slide switch are on the front edge, usable closed. The seam is a 0.4 mm reveal at Z 14.8 to 15.2 on all four sides.

### Open

A thumb under the front fore-edge corner lifts the cover; the magnets let go one after another (a short zipper feel) and the cover swings over the spine. At 180 degrees the four spine pairs meet and click, and the cover lies on the table as a felt tray. Open size 192.7 x 127 mm, 15.0 mm to the rims, bezel at 19.2, two tall dividers at 27.2.

### In play

Tray on the left, base on the right (the build mirrors with no penalty). Screen centred at the front of the base, 4.4 mm proud of the rim, two buttons nearest the player with no wall in front of them. Three dice cells each side of the screen, the miniature bay, one die cell and a kit pocket across the back. The miniature goes to the map. The tray is held to the base by the hinge and the four spine pairs, so the open book can be slid or lifted as one piece.

## 2. Dimensions and Z stack-up

### Overall

| Item | Value (mm) |
|---|---|
| Body, closed | 92.8 x 127.0 x 30.0 |
| Envelope, closed, with hinge barrel (6.8) | 99.6 x 127.0 x 30.0 |
| Each half | 14.8 printed, plus magnets 0.2 proud; meeting plane Z 15.0 |
| Open, flat | 192.7 x 127.0 (92.8 + 7.1 hinge gap + 92.8) |
| Tray floor (felt) | 88.8 x 123.0 = 109.2 cm2; 102.0 cm2 is open to the sky, the rest is under the twelve rim blocks |
| Tray wall above felt | 12.2 |
| Largest printed part on the bed | 99.6 x 127 (fits 180) |
| Bounding volume | 99.6 x 127 x 30 = 379 cm3, 58 percent of v1 (657) |

### Plan chains

Across X: 2.0 wall + 30.0 spine column + 1.2 + 26.6 board bay + 1.0 + 30.0 fore column + 2.0 wall = 92.8.

Along Y, side columns: 2.0 + 30.0 cell + 1.0 + 25.0 cell + 1.0 + 25.0 cell + 1.0 cross wall + 40.0 back zone + 2.0 = 127.0.

Along Y, board bay: 2.0 + 63.0 bay (1.5 USB allowance + 60.8 PCB + 0.7) + 1.0 + 18.0 antenna-end pocket + 1.0 cross wall + 40.0 + 2.0 = 127.0.

Back zone across X: 45.8 miniature bay + 1.2 + 25.0 die cell + 1.0 + 15.8 kit pocket = 88.8.

| Zone | X range | Y range | Clear size | Holds |
|---|---|---|---|---|
| Spine column, 3 cells | 2 to 32 | 2 to 84 | 25 x 25 minimum under the rim blocks | 3 dice |
| Fore column, 3 cells | 60.8 to 90.8 | 2 to 84 | 25 x 25 minimum | 3 dice |
| Board bay | 33.2 to 59.8 | 2 to 65 | 26.6 x 63 | board over cell |
| Antenna-end pocket | 33.2 to 59.8 | 66 to 84 | 26.6 x 18 | nothing metal; tokens |
| Miniature bay | 2 to 47.8 | 85 to 125 | 40.8 x 35 minimum | mini 39 x 33.1 x 25 |
| Back die cell | 49 to 74 | 85 to 125 | 25 x 35 minimum | 1 die |
| Kit pocket | 75 to 90.8 | 85 to 125 | 10.8 x 35 minimum | detached mini base on edge, tokens |

Every cell that touches an outer wall is 5 mm oversize toward that wall. The rim blocks overhang that 5 mm band at twelve places (Z 7.2 to 14.8 in the base), so a die always has 25 x 25 mm clear to drop through and cannot sit under a cover block: the base block below it keeps it out.

### Z stack-up, closed

Miniature zone. This sets the 30 mm.

| Layer | mm | Z from | Z to |
|---|---|---|---|
| Base floor, bare | 1.2 | 0 | 1.2 |
| Miniature on its side | 25.0 | 1.2 | 26.2 |
| Air | 1.2 | 26.2 | 27.4 |
| Tray felt | 1.0 | 27.4 | 28.4 |
| Cover skin | 1.6 | 28.4 | 30.0 |
| Total | 30.0 | | |

Dice zone.

| Layer | mm | Z from | Z to |
|---|---|---|---|
| Base floor | 1.2 | 0 | 1.2 |
| Pocket felt (optional) | 1.0 | 1.2 | 2.2 |
| d20 on a face | 20.5 | 2.2 | 22.7 |
| Air | 4.7 | 22.7 | 27.4 |
| Tray felt | 1.0 | 27.4 | 28.4 |
| Cover skin | 1.6 | 28.4 | 30.0 |
| Total | 30.0 | | |

Electronics zone.

| Layer | mm | Z from | Z to |
|---|---|---|---|
| Base floor | 1.2 | 0 | 1.2 |
| Insulating pad | 0.3 | 1.2 | 1.5 |
| Cell 602050 | 6.0 | 1.5 | 7.5 |
| Swell gap | 0.6 | 7.5 | 8.1 |
| Rear components | 3.5 | 8.1 | 11.6 |
| PCB on ledges | 1.2 | 11.6 | 12.8 |
| Display to glass face | 5.2 | 12.8 | 18.0 |
| Gap, glass to bezel | 0.2 | 18.0 | 18.2 |
| Bezel | 1.0 | 18.2 | 19.2 |
| Module subtotal | 19.2 | 0 | 19.2 |
| Tray cavity above the bezel | 8.2 | 19.2 | 27.4 |
| Tray felt | 1.0 | 27.4 | 28.4 |
| Cover skin | 1.6 | 28.4 | 30.0 |
| Total | 30.0 | | |

Seam zone (every rim station).

| Layer | mm | Z from | Z to |
|---|---|---|---|
| Base wall and block, to pocket floor | 13.0 | 0 | 13.0 |
| Base magnet (pocket 1.8 deep, 0.2 proud) | 2.0 | 13.0 | 15.0 |
| Cover magnet (0.2 proud of the cover rim at 15.2) | 2.0 | 15.0 | 17.0 |
| Epoxy bed | 0.4 | 17.0 | 17.4 |
| Cover block above the pocket | 1.0 | 17.4 | 18.4 |
| Cover wall | 10.0 | 18.4 | 28.4 |
| Cover skin | 1.6 | 28.4 | 30.0 |
| Total | 30.0 | | |

Checks: 3.5 + 1.2 + 5.2 = 9.9 (brief). Base rim 14.8, cover rim 15.2, reveal 0.4. Wall above felt 27.4 - 15.2 = 12.2.

### What sets the thickness

- The miniature on its 25 mm base sets 30.0: 1.2 + 25.0 + 1.2 + 1.0 + 1.6. The air over it is 1.2 mm, up from 0.8 in round 1, paid for by the thinner skin.
- With a detached base the d20 sets it: 1.2 + 1.0 + 20.5 + 0.5 + 1.0 + 1.6 = 25.8 mm. The kit pocket takes the loose base. That is Trevor's choice, not a claim.
- The module is 19.2 mm, over the brief's 14 mm line, on purpose. Round 1 had a 12.8 mm module with 14.2 mm of dead air over it and a second 22 x 63 mm bay beside it. Stacking the cell under the board uses air that existed anyway, removes the battery bay (module volume 26.6 x 63 x 19.2 = 32 cm3 against 49.8 x 63 x 12.8 = 40 cm3) and lifts the screen clear of the rim. The 8.2 mm left above the bezel is tray depth, which a book cannot give back. A 4 mm cell (402050, about 400 mAh [U]) would give 17.2.

### Walls and sections

| Feature | mm |
|---|---|
| Base floor | 1.2 |
| Cover skin | 1.6 (1.0 in the two 6 mm crease bands) |
| Outer walls, both halves | 2.0 |
| Rim block, 12 per half | 12.0 long, 7.0 deep from the outer face, 45 degree corbel under it |
| Dividers | 1.0, top at Z 17.0 |
| Board bay walls | 1.2 and 1.0, top at Z 18.2 |
| Tall dividers round the miniature bay | 1.2, top at Z 27.2 (0.2 under the felt) |
| Lip tabs | 1.2 thick, 2.5 tall (Z 14.8 to 17.3) |
| Thickest solid section | 7.0 x 2.6 at a rim block |

## 3. Magnets: schedule, forces, click, retention

One magnet type in the whole product: block 10 x 5 x 2 mm, magnetised through the 2 mm, Ni-Cu-Ni plated. Grade N42SH or N35H if they can be bought in this size [U]; otherwise N42. 32 magnets, 16 pairs. v1 had 16 small discs.

### Force per pair, with two estimates that disagree

| Gap | Research table [R], x 0.75 de-rate | My block model (Akoun-Yonnet, Br 1.30 T), x 0.75 [E] |
|---|---|---|
| 0, bare contact | 900 g x 0.75 = 675 g = 6.6 N | 14.1 N x 0.75 = 10.6 N |
| 0.2 mm | 79 percent: 5.2 N | 10.7 x 0.75 = 8.0 N |
| 0.5 mm | 62 percent: 4.1 N | 8.2 x 0.75 = 6.2 N |
| 1.0 mm | 44 percent: 2.9 N | 5.8 x 0.75 = 4.3 N |
| 2.0 mm | 26 percent: 1.7 N | 3.3 x 0.75 = 2.5 N |

I use the low column for everything that must hold and the high column for everything that must not be too strong. The true figure is unknown until coupon 1 puts a luggage scale on a pair. My model also says a 0.3 mm sideways offset costs about 13 percent.

### Schedule

All rim magnets lie flat in the rim, long side along the wall, centre 3.5 mm in from the outer face, top face at Z 15.0. "Polarity" is the pole on the exposed mating face. Force is per pair at contact, low to high estimate.

| Id | Size, grade | Count (base + cover) | Position (centre) | Base face | Cover face | Mate | Purpose | Force per pair |
|---|---|---|---|---|---|---|---|---|
| S1 | 10x5x2 N42SH | 1 + 1 | spine wall, X 3.5, Y 11 | N | S | S1 | close, corner | 6.6 to 10.6 N |
| S2 | same | 1 + 1 | spine wall, Y 54.5 | S | N | S2 | close, beside crease | same |
| S3 | same | 1 + 1 | spine wall, Y 72.5 | N | S | S3 | close, beside crease | same |
| S4 | same | 1 + 1 | spine wall, Y 116 | S | N | S4 | close, corner | same |
| F1 | same | 1 + 1 | front wall, X 20, Y 3.5 | S | N | F1 | close, front | same |
| F2 | same | 1 + 1 | front wall, X 72.8, Y 3.5 | N | S | F2 | close, front | same |
| E1 | same | 1 + 1 | fore wall, X 89.3, Y 11 | S | N | E1 | close, corner, first to open | same |
| E2 | same | 1 + 1 | fore wall, Y 54.5 | N | S | E2 | close, beside crease | same |
| E3 | same | 1 + 1 | fore wall, Y 72.5 | S | N | E3 | close, beside crease | same |
| E4 | same | 1 + 1 | fore wall, Y 116 | N | S | E4 | close, corner | same |
| B1 | same | 1 + 1 | back wall, X 35.4, Y 123.5 | N | S | B1 | close, beside crease | same |
| B2 | same | 1 + 1 | back wall, X 57.4, Y 123.5 | S | N | B2 | close, beside crease | same |
| H1 | same | 1 + 1 | spine outside, Y 40, 7.0 below the axis | N | S | H1 | hold open at 180, click | same |
| H2 | same | 1 + 1 | spine outside, Y 54 | S | N | H2 | hold open | same |
| H3 | same | 1 + 1 | spine outside, Y 73 | N | S | H3 | hold open | same |
| H4 | same | 1 + 1 | spine outside, Y 87 | S | N | H4 | hold open | same |
| Total | | 32 | | | | | | |

Totals:

- Closure, twelve rim pairs, straight pull: 12 x 6.6 = 79 N low, 12 x 10.6 = 127 N high [E].
- Hold-open, four spine pairs, 7.0 mm lever below the hinge axis: 4 x 6.6 x 7.0 = 185 N mm low, 297 high [E].
- Magnet mass: 32 x 0.1 cm3 x 7.5 = 24 g.
- Cost class: one pack of 50 to 100 blocks, about 10 to 15 USD [E, no price was retrieved for this size]. SH grade may cost more or be unobtainable in small packs [U].

### Polarity plan and why wrong assembly cannot happen

- Poles alternate N, S, N, S going round the rim (S1, F1, F2, E1, E2, E3, E4, B2, B1, S4, S3, S2: twelve stations, so the loop closes) and along the four spine blocks. Neighbours of opposite pole short each other's stray field, which keeps the field at the board, the cell and anything in the bag lower than an all-N rim would [E].
- The pattern is antisymmetric end for end: S1 is N and S4 is S, E1 is S and E4 is N, H1 is N and H4 is S. A cover offered up reversed meets like poles on both long walls and is pushed off. In practice the hinge already allows only one way.
- The same magnets cannot serve both the closed and the tray position in a hinged book: the rim faces point 180 degrees apart when open. That is why the four spine pairs exist. This requirement is met only "where possible", and here it is not possible. The single magnet type is the consolation.
- The cover magnets are never placed by eye. They are transferred from the base (below), so each one picks its own polarity.

### Marking and assembly procedure

1. Find north on one magnet with a phone compass. Stack all 32 on it and paint every upward face red. Red is N.
2. Base rim: scuff the back and sides of twelve magnets, put a small bead of slow epoxy in each base pocket, press each magnet onto the three seat pips in the pocket floor with red up or down as the map on the drawing shows. A straightedge across each magnet must show 0.15 to 0.25 mm proud of the rim. Cure.
3. Proof: pull every base magnet with a hooked steel bar and a luggage scale to 20 N (twice to three times the pair force). Any that moves is re-bedded.
4. Cover rim: lay a strip of 0.03 mm polythene over each base magnet. Drop a loose magnet on each; it flips to the attracting pole by itself. Butter the twelve cover pockets, set 0.4 mm shims on the base rim beside the lip tabs, close the pinned cover onto the shims and weight it with 500 g. Cure 24 h. Open: every cover magnet is now bedded in the cover, coplanar with its mate and centred on it, because the pocket is 0.2 mm oversize all round and 0.4 mm overdeep.
5. Spine blocks: same two steps with the book open flat on a board. Base four first, then transfer to the cover.
6. Proof the sixteen cover magnets to 20 N. Wipe the faces. Nothing stays between the faces: the polythene comes out.

### Retention for years, stated honestly

A bare, proud face rules out a printed web over the magnet, so retention is adhesive plus a mechanical key: each pocket has two 0.6 mm undercut grooves in its side walls and the magnet is scuffed, so cured epoxy is locked into the plastic and bonded to the nickel. Load per magnet on every opening is the pair force, 6.6 to 10.6 N. Bond area is about 104 mm2 (back 50 plus sides 54); at a pessimistic 1 MPa that is about 100 N, ten times the load [E]. What I cannot show on paper: epoxy to nickel after hundreds of clicks and a Bangkok rainy season, and whether plating lifts. Coupon 1 cycles and heat-soaks this before anything else is printed. If it fails, the fallback is a countersunk block magnet on an M2 screw at each station, which breaks the fastener limit, or one 0.2 mm printed skin, which breaks the bare-face rule and costs about a third of the force [R].

### Click

Bare nickel meets bare nickel at a hard stop, and the force rises from about 3 N at 1 mm to 7 to 11 N at contact per pair. Because the cover is four panels, the twelve pairs do not land together: closing gives a fast run of clicks from spine to fore-edge. Opening to 180 degrees gives one more from the spine blocks. Cost of the bare faces: plating can chip (see risks).

### Opening force and shake load

- Opening by the front fore-edge corner: E1 breaks first, then the panel pivots about the line F2 to E2. Thumb force = E1 force x 13.4 / 20.1 (distances of E1 and of the thumb from that line) = 4.4 N low, 7.1 N high [E]. The other pairs then go one or two at a time at similar or lower thumb force.
- Lifting the fore-edge at its middle instead breaks E2 and E3 together: 13 to 21 N. A rigid lid would need about 41 to 66 N at the fore-edge (sum of moments about the hinge, 3968 N mm at 6.6 N per pair, over 96.35 mm). The creases are what make twelve pairs openable.
- Shake load, 3 g on the hanging mass, estimated masses from section 6:

| Case | Hanging mass | 3 g load | Hold, low estimate | Factor |
|---|---|---|---|---|
| Held by the base, upside down, plastic dice | cover 62 g + dice 32 + mini 5 = 99 g | 2.9 N | 79 N | 27 |
| Held by the cover, base hanging, plastic dice | base 102 g + 37 = 139 g | 4.1 N | 79 N | 19 |
| Held by the cover, metal dice (about 130 g [E]) | 102 + 135 = 237 g | 7.0 N | 79 N | 11 |

If the real pair force were half my low figure the worst factor is still above 5. Side loads go into the lip tabs, never into magnet shear.

### Keep-out distances

| From | To | Distance (mm) | Note |
|---|---|---|---|
| Nearest magnet (S2, S3, E2, E3) | far end of the PCB (Y 64.3), where I believe the antenna is [U] | 27 | rule of thumb is 15 [R] |
| Antenna-end pocket | anything metal | 18 x 26.6 kept empty of hardware | steel or zinc dice must not live there |
| F1, F2 | USB-C shell | 17 | rule of thumb is 8 [R] |
| F1, F2 | nearest PCB corner at the USB end | 8.75 | under 15; matters only if the antenna is at the USB end, which I doubt [U] |
| F1, F2 | cell (X 36.5 to 56.5, Y 9 to 59, Z 1.5 to 7.5) | 12.7 or more (11.5 across, 5.5 down) | static fields do not affect the chemistry [R]; debris at the tabs is the risk, and the tabs are under the board |
| Spine blocks | board and cell | 33 or more | |
| Cell far end (Y 59) | PCB far end (Y 64.3) | 5.3 in plan, 4.1 below | the cell foil is metal near the antenna; coupon 2 compares signal with a 602040 that leaves 15.3 |

Unknown and not argued away: which end carries the antenna; whether any inductor or the tact-switch domes on the board care about a 10 x 5 x 2 block 9 to 12 mm away; whether Trevor's dice are steel (they will cling to the rim). Coupon 2 measures Bluetooth signal with and without F1 and F2 fitted.

## 4. Location, hinge, flatness

### Location: lips locate, magnets hold, hinge only tethers

| Fit | Clearance (mm) |
|---|---|
| Cover wall inner face to lip tab, front and back (sets Y) | 0.3 per side |
| Cover wall inner face to lip tab, spine and fore-edge (sets X) | 0.3 per side |
| Hinge pin in every bore, on diameter | 0.5 (so the hinge can move 0.5 any way before it touches) |
| Knuckle to knuckle, axial | 0.5 |
| Plastic rim to plastic rim | 0.4 reveal, never in contact |
| Magnet face to magnet face | 0 |
| Cover magnet pocket to magnet | 0.2 all round, 0.4 deep (epoxy) |
| Cover spine block to hinge sleeve, closed and through the swing | 0.25 |
| Tall dividers to felt | 0.2 |
| Thumb scoop in the base fore-edge wall at the front corner | Y 0 to 14, 4 tall below the seam, 1.2 deep (the E1 block backs it) |

Eight lip tabs stand on the base rim inside the cover wall line, two per edge (front X 3.5 to 13 and 79.8 to 89.3; back X 8 to 26 and 66.8 to 84.8; spine and fore-edge Y 22 to 44 and 83 to 105). None sits under a cover block and none stands in front of the bezel. The cover's spine wall moves up and away from the spine tabs as it starts to open (the point at radius 5.55 on the parting plane moves straight up), and the fore-edge wall closes on its tabs by 0.035 mm while it clears their 2.5 mm height, against 0.3 mm of clearance.

### Hinge (round 1 findings F1 and F2)

- Five knuckles on one 2.0 x 109 mm brass pin: base at Y 8 to 18, 29 to 98 and 109 to 119, cover at Y 18.5 to 28.5 and 98.5 to 108.5. The long middle base knuckle is a 69 mm sleeve that hides the pin and stiffens the base spine.
- Barrel 6.5 outside, bore 2.5, so the knuckle wall is 2.0 mm (round 1: 1.375). Plain PETG, not carbon-filled. Bores are teardrops, knuckles sit on 45 degree gussets.
- The pin floats in every bore. Nothing is pressed, so there is no standing hoop strain to crack in heat. One end of the bore is blind (Y 8); the other is closed by a printed plug bonded with cyanoacrylate.
- Brass, not steel: a steel pin 3.5 mm from the spine blocks would shunt their flux and stick to them.
- Over-constraint is removed by making the hinge too loose to locate anything. Closed, height comes from the magnets and position from the lips; the hinge has 0.5 mm of float and touches nothing. The cost is a cover that wobbles about half a millimetre in mid-swing. Both ends of the swing are defined by magnets.
- Rejected: a hinge made of free-turning diametric magnets (no positive retention, pulls through two plastic walls); a fabric or tape spine (glue line in shear in heat, the v1 lesson); slotting the bores in Z only (still locates sideways and fights the lips).

### Hold-open blocks

Four blocks on each half stand 3.35 mm out from the spine wall, 3.5 to 10.5 mm below the hinge axis on the base (Z 4.5 to 11.5), mirrored on the cover. Magnets stand 0.2 proud, so the faces meet on the axis plane at exactly 180 degrees and the hinge float takes up print error. Flap check: holding torque 185 N mm low against the cover's own weight moment 0.062 kg x 9.81 x 50 mm = 30 N mm, factor 6; with a full set of plastic dice lying in the tray, 46 N mm, factor 4 [E]. Past 180 degrees the blocks are a hard stop, which also protects the knuckles from a cover levered backwards: a 5 N push on the fore-edge puts about 70 N on the stop and the pin (lever 96 / 7), within what 2.0 mm PETG knuckles carry [E, not tested].

### Why the cover fits flush

In order of how much I trust each point.

1. **Flush is conformity, not flatness.** The seam is set by twelve magnet pairs that were bedded while the two halves were closed on each other. The cover does not have to be flat; it has to match this base.
2. **The cover can follow the base.** Two 6 mm wide bands in the skin are 1.0 mm thick (a 0.6 mm groove on the inside, under the felt): one across at Y 63.5, one lengthwise at X 46.4. Each wall has a 1.2 mm slit at the end of a band, ending in a 6 mm teardrop keyhole. That makes four walled panels of about 46 x 63 mm, each held by three magnets (front spine: S1, S2, F1; front fore: F2, E1, E2; back fore: E3, E4, B2; back spine: S3, S4, B1). Three points always seat.
3. **Force needed to pull a 0.5 mm bow flat, against force available** (E = 2000 MPa for printed PETG [E]; the crease is treated as a 6 mm long strip, which is a guess the coupon must replace):

| Case | Stiffness arithmetic | Force needed | Force available at 0.5 mm gap, low estimate | Margin |
|---|---|---|---|---|
| Rigid pan, no creases (for comparison) | section I = 2931 mm4; 48 x 2000 x 2931 x 0.5 / 127 cubed | 69 N at mid-length | 16 N | fails |
| Bow along the length, crease at Y 63.5 | I = 88.8 x 1.0 cubed / 12 = 7.4 mm4; kink 4 x 0.5 / 127 = 0.0157 rad; M = 2000 x 7.4 x 0.0157 / 6 = 39 N mm; F = 4 M / 127 | 1.2 N at the crease | S2, S3, E2, E3: 4 x 4.1 x 0.86 lever = 14 N | 11 |
| Bow across the width, crease at X 46.4 | I = 123 / 12 = 10.25; kink 4 x 0.5 / 92.8 = 0.0216; M = 2000 x 10.25 x 0.0216 / 6 = 74 N mm; F = 4 M / 92.8 | 3.2 N at the crease | F1, F2: 2 x 4.1 x 0.43; B1, B2: 2 x 4.1 x 0.76; total 9.8 N | 3.1 |
| Twist, one corner 0.5 mm high | two half-creases, about 19 N mm each over a 46 mm arm | about 0.8 N at the corner | corner pair 4.1 N | 5 |

Crease strain at 0.5 mm of bow: 0.5 x 0.0216 / 6 = 0.18 percent, and it relaxes toward the closed shape, because the box is stored closed and the magnets are the standing load.
4. **Longest rim run between magnets:** 52.8 mm along the front (the USB keep-out), 46 mm round each back corner, 43.5 mm on the long walls. Inside one panel the edge is a 13.2 mm deep wall on a skin flange; a 0.5 mm bow of the whole cover scales to about 0.06 mm over 43.5 mm.
5. **The base is the stiff half:** a 1.2 mm floor with dividers both ways up to Z 17 or more, a 69 mm hinge sleeve on the spine and twelve corbelled blocks on the rim.
6. **Material:** plain PETG throughout, never PLA. ASA if the printer is enclosed [U]. Nothing is glued to an outside face. Felt on the tray floor only.

What I will not claim: PETG softens from about 70 C and thin N42 can start to lose strength near 60 C [R]; neither should live on a dashboard. The 0.4 mm reveal hides about 0.2 mm of error; a 0.5 mm error is pulled down by the magnets only if the crease behaves as estimated.

## 5. Electronics module

- **Layout.** One column on the front edge centreline. From the floor up: pad, cell, 0.6 mm swell gap, board on ledges, bezel. Nothing beside it, nothing behind it except an 18 mm pocket kept free of metal at what I believe is the antenna end. No wiring bay.
- **Board.** T-Display-S3, portrait, glass up. PCB at X 33.75 to 59.25, Y 3.5 to 64.3, Z 11.6 to 12.8. Glass face at Z 18.0, 3.2 above the base rim. Assumed glass position: starts 10.9 mm from the USB edge of the PCB [U, review X2]; the window is not cut until the board is measured.
- **Seat.** Ledges 0.75 mm under each long PCB edge (needs a component-free margin [U]) with pads next to both buttons. Endwise: two stops on the front wall either side of the USB notch at 0.2 mm from the PCB edge, and a rib on the bay end wall at 0.2 mm, so plugging and unplugging moves the board at most 0.2 mm (fix for review S5). The USB shell locates nothing.
- **Cell.** 602050 (6.0 x 20 x 50, about 550 to 600 mAh, about 12 g [U]) at X 36.5 to 56.5, Y 9 to 59, tabs and protection board at the USB end. It drops in before the board: 24.0 mm clear between ledges against 20. Fallback 602040 (about 400 to 450 mAh [U]) if coupon 2 shows the long cell hurts the radio. The lead is about 15 mm, entirely at the USB end. Stock cells mostly carry JST-PH 2.0, so plan to re-terminate to JST 1.25 and verify polarity first.
- **Hard power switch.** A small slide switch (SS12D00 class, 8.5 x 3.7 x 3.5, 2 mm lever [U]) in the cell's positive lead, bedded on the floor at X 33.4 to 41.9, Y 2 to 5.5 under the PCB overhang. Its lever sits flush in a 7 x 2.6 mm slot in the front wall (Z 2.6 to 5.2), worked with a fingernail, case closed or open.
- **Bezel.** One print, 28.8 x 63.5 x 1.0 mm, with the screen window, two posts that hold the PCB down at the USB-end corners, a foam strip at the far glass edge and a tongue under a hook on the bay end wall. It never bears on the glass (0.2 mm gap).
- **Buttons.** Two flexure paddles in the bezel, 11 x 7 x 0.8 mm, posts ending 0.3 mm above the switches. No plungers. The screen stands 4.4 mm above the rim with no lip tab across X 27.5 to 65.5, so thumbs reach straight in (fix for F6).
- **Fasteners.** Two M2 x 6 thread-forming screws, A2 stainless, through bezel ears into bosses at X 27.5 to 32 and 60.8 to 65.3, Y 2.5 to 7, in the dead front band of the two front dice cells. Whole product: two screws. No inserts.
- **USB-C.** Port at Z 12.8 to 16.0, which straddles the seam. The base front wall has an open-topped notch 13 wide (X 40 to 53, Z 11.0 to 14.8) and the cover a matching notch (Z 15.2 to 18.0): together 13 x 7 mm. The board drops straight in, there is no bridge to print, and the port works closed or open. The mouth is 2.3 mm inside the outer face.
- **Reset.** The side switch is 8 to 12.6 mm from the USB end on one long edge; which edge is unknown, so both bay walls get the same feature: a 5 x 12 mm tab cut into the wall, part of the print, with a nub 0.3 mm from the switch. Open, with the first die lifted out, a fingertip presses the tab. Closed, a paperclip through a 2 mm hole in the front wall (X 32.6 or 60.3, Z 10.7) runs 8 mm and rides a 45 degree ramp on the tab. The closed route is the part most likely to need a second try.
- **Module size.** 26.6 x 63 in plan, 19.2 mm floor to bezel top.
- **Heat.** A cell directly under a board that also charges it has not been checked thermally [U]; the open bench items in the power review still stand.

## 6. Mass, printing, parts

### Printed mass (estimate)

Method: volume of each feature as drawn, all treated as solid (nothing is thicker than 7 mm), times 1.27 g per cm3 for PETG.

| Part | Feature | cm3 |
|---|---|---|
| Base | Floor 92.8 x 127 x 1.2 | 14.14 |
| Base | Walls 431.6 run x 13.6 x 2.0, less USB notch | 11.64 |
| Base | 12 rim blocks (25.5 mm2 x 12 less pocket) | 2.53 |
| Base | 8 lip tabs | 0.29 |
| Base | Dividers and bay walls (1673 + 1394 + 452 + 1896 + 1473 + 789 + 1061 + 98 + 632 mm3) | 9.47 |
| Base | Ledges, 2 screw bosses, switch cradle, stops, reset tabs (allowance) | 1.50 |
| Base | Knuckles 89 mm of barrel, with gussets | 3.23 |
| Base | 4 spine blocks | 1.12 |
| Base | Subtotal | 43.92 |
| Cover | Skin 92.8 x 127 x 1.6, less crease grooves | 18.12 |
| Cover | Walls 431.6 x 13.2 x 2.0, less notch and slits | 11.12 |
| Cover | Floor cove, 3 mm radius | 0.82 |
| Cover | 12 rim blocks | 2.62 |
| Cover | 2 knuckles with gussets | 0.73 |
| Cover | 4 spine blocks | 1.12 |
| Cover | Subtotal | 34.53 |
| Bezel | Plate less window, posts, ears | 1.80 |
| All | Total | 80.25 |

80.25 x 1.27 = 102 g nominal; with 8 percent for fillets, seams and unmodelled detail, 110 g. Quote: **102 to 110 g printed**, inside the 150 g target and at the edge of the 110 g stretch. Split: base 56 to 60 g, cover 44 to 47 g, bezel 2 to 3 g.

Not printed: magnets 24 g, pin 2.9 g, felt about 3 g, epoxy about 1 g, screws and switch about 1 g, cell about 12 g, board about 10 g [U]. Carried mass without dice or miniature: about 164 g, of which the magnets are 24. That is the honest cost of sixteen pairs.

### Printing

| Part | Orientation | Supports | Notes |
|---|---|---|---|
| Base | Floor on the bed | None | Rim blocks and knuckles on 45 degree corbels; USB notch open at the top; spine pockets are 10.2 mm bridges; switch slot is a 7 mm bridge; tall dividers are 1.2 x 26 walls braced at both ends |
| Cover | Skin on the bed | None | Rim pockets open upward; slits open at the top with teardrop keyholes; crease grooves are open channels |
| Bezel | Outer face on the bed | None | Paddles print flat |

Three printed parts plus a 3 mm hinge plug. 0.2 mm layers (pocket depths 1.8 and 2.2 are whole layers), 0.4 mm nozzle, plain PETG, no hardened nozzle needed.

### Bill of materials

| Item | Qty | Note |
|---|---|---|
| Printed base, cover, bezel, hinge plug | 1 each | PETG, about 102 to 110 g |
| Block magnet 10 x 5 x 2, N42SH preferred | 32 | 24 g |
| Brass rod 2.0 x 109 mm | 1 | Hinge pin, not steel |
| M2 x 6 thread-forming screw, A2 | 2 | Bezel |
| Slow epoxy, cyanoacrylate, 0.03 mm polythene, 0.4 mm shims | small | Magnet setting |
| Felt 1 mm with transfer tape | 88.8 x 123 plus pocket pieces | Tray; crosses the creases, never the rim |
| Slide switch, SS12D00 class | 1 | Cell lead |
| LiPo 602050 with protection | 1 | Re-terminate to JST 1.25, check polarity |
| Foam strip 0.5 mm, pad 0.3 mm | small | Glass edge, under the cell |
| T-Display-S3 (owned) | 1 | |

## 7. Changes, risks, coupons, scores

### What changed from round 1, and which findings it answers

| Round 1 | Round 2 | Finding |
|---|---|---|
| Two snap latches on the fore-edge | Twelve magnet pairs on four edges, bare faces, zero gap | Trevor's steer; F3, F4, F5 (latches gone) |
| Rim on rim plus hinge plus latch, all setting height | Magnets alone set height; lips alone set position; hinge floats 0.5 | F1 |
| 5 mm barrel, 1.375 mm wall, carbon-filled, pressed steel pin | 6.5 mm barrel, 2.0 mm wall, plain PETG, floating brass pin, bonded plug | F2, F10 |
| Rigid pan cover, "must print flat" | Four-panel cover that conforms; force shown against stiffness | Brief: bowed lid pulled flat |
| Cover free at 180 degrees | Four spine pairs hold it and stop it | Tray flap; F2 (lever past flat) |
| Battery in its own bay beside the board; 14.2 mm of air over a 12.8 mm module | Cell under the board, one column, body 3.2 mm narrower and 5 mm longer | Trevor's steer; review "dead void" row |
| Front lip 4.7 mm above the bezel, in front of the buttons | No lip there; screen 4.4 mm above the rim | F6 |
| Board located endwise by nothing | Two front stops and an end rib at 0.2 mm | S5 (applies to all) |
| No power switch | Slide switch in the cell lead on the front edge | X4 |
| Reset pinhole on an assumed edge | Same tab on both bay walls | X2-style unknown handled |
| Cell 50 mm lead run not considered | Tabs at the USB end, about 15 mm | X3 |
| 0.8 mm of air over the miniature | 1.2 mm | X1 |
| Body 96 x 122, tray 92 x 118, 12.0 wall | Body 92.8 x 127, tray 88.8 x 123, 12.2 wall | F7 not fixed: same 109 cm2, still tied to the base |
| Section D drew the mini across the bay | Sections redrawn, mini along X | F9 |

Grafts taken from the review list: shadow-gap reveal as the seam; low dividers; coupon discipline (cycles, heat soak assembled, shake with payload).

### Top five risks

1. **Bare magnets held by epoxy.** Retention and plating life rest on a bond and on nickel that takes a small impact at every close. If plating chips, the magnet rusts in Bangkok humidity. Nothing but a cycled, heat-soaked coupon settles this.
2. **The four-panel cover is new and its numbers are soft.** The 6 mm effective crease length is a guess; real stiffness could be two or three times mine. The cover will feel less solid in the hand than a rigid pan, the 1.0 mm bands are the thinnest structure in the case, and each wall has a slit and a 6 mm keyhole that dust can enter.
3. **Force uncertainty of 60 percent.** Two estimates give 6.6 and 10.6 N per pair. At the high end the box is secure but stiff to open anywhere except the corner; at the low end the click is softer. Tuning lever: leave pockets empty or swap pairs for N35.
4. **Board unknowns now matter more.** Cell under the board depends on the rear component map; the reset tab depends on the switch edge and height; antenna end, JST position, tact-switch sensitivity to magnets and charge heat under a cell are all unmeasured.
5. **Heat.** PETG creep at the creases, thin N42 near 60 C, epoxy softening. The design stores closed with every pair mated, which is the kindest state for all three, but a parked car is outside anything argued here.

Smaller points: the hinge wobbles in mid-swing by design; steel dice will stick to the rim; the module is 19.2 mm against a 14 mm brief line; the tray is no larger than round 1; the open book is still one 193 mm wide object; the screen is hidden when closed; a miniature limb leaning over the rim band can stop a cover block seating until it is nudged (the 45 degree corbels push it back).

### First three coupons

1. **Magnet station coupon.** Two 45 mm rim strips (base and cover section, one station each plus a lip tab), three pocket-fit variants at 0.05 mm steps. Do the full transfer procedure. Measure: proud height, pull at contact and with 0.2 and 0.5 mm shims (this replaces both force columns), click, 20 N proof, 500 open and close cycles, 4 h at 60 C, then proof again and inspect the plating under a loupe.
2. **Electronics column.** The front 40 mm of the board bay with notch, ledges, stops, switch cradle, both reset tabs, screw bosses and the bezel, with F1 and F2 stations either side. Real board and cell. Checks: cell clears the rear components, board seats flat, both buttons click with no board movement, USB seats, reset by tab and by paperclip, switch works, Bluetooth signal with and without the two magnets and with the cell slid 10 mm toward the far end.
3. **Cover and spine frame.** The full cover (it is its own flatness test) and a base frame: perimeter wall 8 mm tall with all twelve stations, tabs, the hinge sleeve and spine blocks, no floor. Checks: feeler gauge at all twelve pairs closed; shim one corner 0.5 mm, then one mid-edge 0.5 mm, and confirm every other pair still seats; corner opening force on a scale; hold-open torque; 200 cycles; 4 h at 60 C closed; then shake inverted with 240 g taped inside.

Before any of these: measure the seven dice, the miniature and the board.

### Self-score

| Criterion | Score | Why |
|---|---|---|
| Thinness | 7 | 30.0 mm with 1.2 mm over the miniature; 25.8 only with a detached base |
| Lightness | 7 | 102 to 110 g printed, but 24 g of magnets ride along |
| Lid reliability | 8 | Twelve bare pairs on four edges, three per panel, hold factor 11 or more, cover conforms to the base; all still estimates |
| Tray quality | 6 | Zero setup, held flat by magnets, 12.2 mm walls with inward-leaning blocks; only 109 cm2 and tied to the base |
| Build ease | 5 | Three support-free prints and two screws, but 32 magnets, two epoxy cures and a transfer step |
| Click satisfaction | 9 | Bare metal, hard stop, a run of clicks shut and one more at 180 degrees |
| Looks | 8 | Clean book, shadow-line seam, banded spine, centred screen; four small slits in the cover walls |
