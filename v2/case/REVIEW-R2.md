# Turnkeep v2 case concepts, round 2: adversarial review

Status: design round 2, 2026-12-24. Paper review of paper designs. Nothing was printed, glued, pulled or measured. Every "corrected" number is my own re-addition from the concept text, the drawing source, `v2/BRIEF.md` and the magnet research table; all of it stays an estimate until a luggage scale, a slicer and calipers replace it.

Reviewed: `r2-folio-mag/`, `r2-slab-mag/`, `r2-spine-mag/` (text and drawing) and `r2-astra/` (Switchback, text only, no drawing). Depth of the drawing check: Slab-Mag magnet coordinates and poles were checked against the SVG source in every view and agree with the text; Folio-Mag and Spine-Mag drawings were checked at label and dimension-callout level only, and those agree with the text.

Force basis used throughout: research table, N42, ideal model times the 0.75 de-rate. 6x3 disc pair 8.75 N at contact, 7.1 N at 0.2 mm, 5.5 N at 0.5 mm. 6x2 disc pair 6.7 N, 5.2 N, 4.0 N. 10x5x2 block pair 6.6 N, 5.2 N, 4.1 N. Only the 6x3 has one sourced catalogue figure (0.9 kg to steel). The 6x2 catalogue figures conflict (270 to 740 g) and the 10x5x2 block has no sourced figure at all.

## 1. Verdict and recommended build

**Build Folio-Mag, with five grafts.** It is the only drawn concept that meets the binding steer in full on paper: magnets are the closure, faces are bare at zero gap, lips locate, and a 0.5 mm bowed cover is pulled flat with a force a thumb can still open. It is also the only concept whose lid cannot leave the box when a bag knock beats the magnets, because the hinge tethers it and the magnets re-close it. Slab-Mag and Spine-Mag both admit, correctly, that their stiff pan lids cannot be pulled flat (I get 0.23 mm and 0.35 mm of gap left from a 0.5 mm lengthwise bow), and Slab-Mag needs about 31 N at a corner to open. Switchback passes the bow test too, but costs 51 magnets, four loose pieces and the largest footprint of the four.

The recommended build, in one paragraph: the Folio-Mag book (92.8 x 127 x 30, hinged, four-panel creased cover, twelve rim stations, four hold-open pairs), changed as follows. (1) Give every rim station a printed land at the mating plane and set the magnets flush with it, lid magnets cured in place on their mates, so plastic and nickel land together and bag squeeze does not go through brittle magnets (from Slab-Mag and Spine-Mag). (2) Use one disc size, 6 mm, in pockets printed 3.1 deep: populate with 6x2 on a printed spacer first and swap to 6x3 where the coupon says the pull is weak (from Spine-Mag); this replaces the 10x5x2 block, whose force is unsourced. (3) Put a rigid insulating shelf between the cell and the rear of the board, and prove charge heat on the electronics coupon before committing to the cell-under-board column; fall back to a cell bay beside the board (about 22 mm more width) if it fails. (4) Adopt the Switchback acceptance test as the gate for the cover coupon: 0.5 mm shim, every pair seated, 20 N straight pull, 60 C soak assembled, inverted loaded shake. (5) Widen the dice cells from 25 to 27 or 28 mm once the real dice are measured (from Slab-Mag). If the creased cover fails its coupon, the fallback is Slab-Mag's argument (a rigid pan kept flat by stiffness) on the same hinged base, with 6x3 at the mid-edge stations.

## 2. Corrected numbers

| | Folio-Mag | Slab-Mag | Spine-Mag | Switchback (Astra) |
|---|---|---|---|---|
| Closed envelope (mm) | 99.6 x 127 x 30.0 | 128 x 93.6 x 30.0 (collars) | 105.6 x 128 x 30.0 (pips) | 116 x 140 x 30.0 |
| Footprint (cm2) | 126.5 | 119.8 | 135.2 | 162.4 |
| Bounding volume (cm3), share of v1 | 379, 58 percent | 359, 55 percent | 405, 62 percent | 487, 74 percent |
| Z stacks re-added | all four hold | all hold | all hold | all hold |
| Plan chains re-added | all hold | all hold | all hold | hold |
| Air over the miniature (mm) | 1.2 | 1.2 | 0.8 | 1.4 |
| Spare beside the miniature (mm, total) | 1.8 and 1.9 | 1.9 and 2.0 | 1.1 and 1.4 | 4.9 and 3.0 |
| Dice cell clear size (mm) | 25 x 25 | 28.1 x 28.0 | 31.3 x 27.0 | 30.7 x 26 |
| Printed mass claimed (g) | 102 to 110 | 103 | 117 to 126 | 128 |
| Printed mass re-added (g) | 102 to 110, arithmetic holds | 103 to 108, holds | 117 to 126, holds | 128 to 140 (4 mm pads and 17 towers look light) |
| Magnets, count and mass | 32, 24 g | 32, 20.4 g | 30 (32), 14.4 g | 51, 32.6 g |
| Printed plus magnets (g) | 126 to 134 | 123 to 128 | 131 to 140 | 161 to 173 |
| Closure pairs | 12 | 13 | 10 | 17 |
| Per pair at contact, claimed | 6.6 to 10.6 N | 8.8 N | 8.75 and 6.7 N | 3.4 N |
| Per pair at contact, research table | 6.6 N (table value is itself unsourced) | 8.75 N | 8.75 and 6.7 N | 8.75 N as N42, about 10 N as N48 |
| Total closure, straight pull | 79 N (127 at the high model) | 114 N | 75 N | 149 to 172 N, not 58 |
| Loaded lid at 3 g | 2.9 N | 2.8 N | 3.2 N | 2.6 N |
| Margin on 3 g | 27 | 41 | 23 | 56 or more |
| Shear and bag knock | 8 lip tabs, and the hinge keeps the cover | 10 lip segments, lid free once lifted 3 mm | lips, lid free | 2 tapered pegs, roof and collar free |
| Opening force claimed | 4.4 to 7.1 N at the corner | 10 to 25 N expected | 0.6 to 1.0 kgf | not stated |
| Opening force, my estimate | 9.5 to 15 N at the corner | about 31 N at a corner, 59 N at the far-end notch if lifted square | about 16 N (1.6 kgf) | 10 to 20 N, peeling a flat plate |
| 0.5 mm lengthwise bow | pulled flat: needs 1.2 N, has 14 N | 0.23 mm gap remains | 0.35 mm gap remains | pulled flat: needs 1.9 N, has about 16 N |
| 0.5 mm crosswise bow | pulled flat: needs 3.2 N, has 9.8 N | about 0.43 mm remains | not corrected | pulled flat |
| Bare magnet faces outside when closed | 8 (spine blocks) | 6 (3 sockets, 3 collars) | 10 (8 spine wall, 2 fore wall) | 0 |
| Nearest magnet to the far end of the PCB | 27 mm | 20 mm | 17.7 mm | about 5 mm (collar foot in storage, my layout estimate) |
| Nearest magnet to the USB shell | 17 mm | 11 mm | about 40 mm | about 3 mm (collar foot, estimate) |
| Module thickness (mm) | 19.2, cell under board | 12.8, cell beside | 12.8, cell beside | 12.8, cell beside |
| Fasteners | 2 | 2 | 2 | 2 |
| Reset reachable closed | yes, paperclip on a ramp, unproven | no, lid off and d6 out | yes, if the switch is on the fore edge | yes, pinhole |
| Tray floor (cm2), wall (mm) | 109.2 (102 clear), 12.2, tied to the base | 111.6, 12.4, docks on the side | 122.8, 12.0, book, other side or loose | about 113, about 16, loose |
| Printed parts, loose pieces in use | 3 plus a plug; 1 piece | 3; 2 pieces | 3; 2 pieces | 4; 3 pieces plus loose felt |
| Glue joints | 32 | 32 | 30 | 51 |
| Polarity set by | cure in place on the base, self-selecting | cure in place, self-selecting | paint dots by hand | by hand, one pole per part |
| Largest print on a 180 bed | 99.6 x 127, fits | 128 x 92.6, fits | 104 x 128, fits | 116 x 140, fits |
| Drawing | yes | yes | yes | no |

How the opening figures were made: a pan lid cannot fold along a line through two seated magnets, because the far side would have to sink into the base. Its softest real mode is twist, where lift falls off linearly along both edges from the lifted corner. Summing pair force times relative lift gives 3.49 pair-forces for Slab-Mag, 2.2 six-by-two plus 0.13 six-by-three pair-forces for Spine-Mag, and 1.43 pair-forces for one Folio-Mag panel. How the bow figures were made: spring force 48 E I d / L cubed against the magnets' centre-equivalent pull, solved for the gap where they balance, using the 0.2 mm table point for the slope.

## 3. Findings per concept

### 3.1 Folio-Mag

Checked and holding: plan chains 92.8 and 127.0; all four Z stacks; 3.5 + 1.2 + 5.2 = 9.9; mass table (80.25 cm3); alternating pole loop closes on twelve stations; keep-out distances 27, 17 and 8.75 mm; bow table arithmetic; hold-open torque 185 N mm against 30 N mm of cover weight; no rim block enters the 25 mm clear cell or the miniature envelope; felt is 10 mm from the nearest magnet face.

| # | Sev | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| FM1 | high | Twelve proud magnets are the only height datum; plastic rims never touch | Every squeeze, stack and closing impact goes through sintered magnets standing 0.2 proud. They are brittle, nickel chips, chipped nickel rusts. No other concept loads its magnets this way. | A printed land at each station, magnets flush with it, cover magnets cured in place. Keep the 0.4 reveal between stations. |
| FM2 | high | Cell directly under the board, 0.6 mm swell gap | Rear components and solder joints sit 0.6 mm above a pouch that swells toward them; the board also charges that cell and no heat check exists. The brief asked for the cell beside the board; the steer allows either, whichever is smaller, but not at this risk unexamined. | Rigid insulating shelf (0.5 mm FR4 or 0.8 mm print) between them; module becomes about 20 mm, which the 8.2 mm tray cavity absorbs. Charge-heat test on coupon 2. Fallback: cell bay beside the board. |
| FM3 | high | Force per pair 6.6 to 10.6 N | The 10x5x2 block has no sourced figure anywhere: the table value is an estimate and the gap curve is borrowed from a disc. A 60 percent spread on the one number the design is named for. | Use 6 mm discs (one sourced figure, priced, round pockets print truer, self-centre in the transfer step). Coupon 1 before anything else. |
| FM4 | medium | Four-panel cover, 1.0 mm creases, 6 mm effective length | Holds on paper with margins of 11 and 3.1, and my check of the opening sequence puts the lengthwise crease at 4 to 6 degrees and under 1 percent strain, which is tolerable. But PETG is a poor living-hinge material, the crosswise margin of 3.1 disappears if the crease is three times stiffer than guessed, and a centre press of about 8 N lifts the panel corners 0.2 mm until the walls land. The cover will feel soft. | Coupon 3 as written, plus 1,000 open cycles on the creases. Fallback is a rigid cover. |
| FM5 | medium | Opening at the corner, 4.4 to 7.1 N | The pivot line F2 to E2 is not available to a walled panel; in twist the panel needs 1.43 pair-forces, 9.5 to 15 N. Still acceptable and inside the research target. | Use 9.5 to 15 N. Size the thumb scoop for it. |
| FM6 | medium | Hold-open blocks on the outside of the spine | Eight bare, proud magnet faces on the outside of the closed case collect grit and keys and sit against whatever shares the bag. They also add 6.8 mm to the envelope with the barrel. | Keep (the 180 degree click is the point), but set them flush in lands as FM1, and accept or cut to two pairs after coupon 3. |
| FM7 | medium | Dice cells 25 x 25 clear | Round 1 finding X5 unchanged: "about 24 mm" dice in a 25 mm cell with blocks at the rim. | Measure the dice; go to 27 or 28 mm (about 4 mm more body width). |
| FM8 | medium | Tray | Round 1 finding F7 stands: 109 cm2, tied to the base, and now with two creases under the felt, four wall slits and twelve blocks at the rim. Smallest and least free tray of the four. | Accept as the price of a captive lid, or see question 1. |
| FM9 | low | Reset closed, paperclip riding a 45 degree ramp to a tab | Plausible, unproven, and built on both bay walls because the edge is unknown. | Coupon 2. |
| FM10 | low | Polarity | Because the cover magnets are transferred from the base, any base pattern is self-consistent and the hinge allows one orientation. No wrong-way assembly exists. Neighbours of opposite pole are 8 mm apart edge to edge at the creases: a few percent loss, harmless. | None. |
| FM11 | low | Printability | Three support-free prints inside 100 x 127. Spine pockets are 10 mm bridges, knuckles on 45 degree gussets, floating brass pin with a bonded plug. Holds. | None. |

### 3.2 Slab-Mag

Checked and holding: X and Y chains (128.0, 92.6, 66.3); Z stacks; lid section I = 2544 mm4 and both stiffness figures (116 and 324 N per mm); centre-equivalent factor 4.64; mass tables (40.73 and 33.13 cm3); polarity map (7 N, 6 S) in text and in every SVG view including the tray after the page turn; reversed lid repels at four corners; back-to-front tray finds no partner within 11.6 mm; keep-outs 20 mm and 11 mm; no station enters the miniature or board bay.

| # | Sev | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| SM1 | high | "A corner peels and pairs release in turn", 10 to 25 N | In twist the edges stay straight, so F4, F3, R1 and R2 lift with the corner. Breakaway is about 3.49 x 8.8 = 31 N at a corner, and 59 N at the far-end notch if lifted square. The loaded body weighs under 2 N, so it comes up with the lid: this is a two-handed pry, and the release will jump the dice. Total closure of 114 N is 8 to 14 times the research target for opening pull. | Populate with 6x2 on spacers and drop to 9 stations: about 60 N total, about 15 N at a corner. That weakens SM2 further. |
| SM2 | high | "Pulled flat up to 0.35 mm" lengthwise | Correct for the limit, but a 0.5 mm bow settles at 0.23 mm of gap, not 0.15, and a crosswise bow is hardly touched. The steer asks for a bowed lid to be pulled flat. The concept says plainly that it is not; I agree, and no hand-openable magnet set fixes a 13 mm deep pan. | Only a compliant lid meets the steer: a crease (Folio-Mag) or a flat roof (Switchback). Otherwise flatness rests on print quality and PETG. |
| SM3 | medium | Dock magnets D1 to D3 at the same X as F2 to F4 | Each dock magnet sits directly under a rim magnet with 2 mm of plastic between them, magnetised at right angles. I estimate about 1 N of mutual force and 3 N mm of torque per pair. The procedure glues both in one session, so they pull each other in wet epoxy. The same holds in the lid. | Offset the dock magnets 12 mm along X from the rim stations, and glue in two sessions. |
| SM4 | medium | Three cone collars 1.0 proud on the front face | A 0.5 mm plastic ring round a magnet, standing proud on the outside of the case, is the first thing a bag knock chips. Six bare faces outside. | Put the cones on the body as sockets and bosses reversed, or recess both magnets and locate with two printed pins. |
| SM5 | medium | Slide switch "in a cradle under the bezel over the cell" | A through-hole switch with its legs 4 mm above a pouch cell. | Move it to the bay end beyond the cell, as Spine-Mag does. |
| SM6 | medium | Lid free once lifted 3 mm | Lips carry shear, magnets carry Z, margin on 3 g is 41. But nothing tethers the lid: a drop that beats the magnets empties the box. True of every lift-off lid. | None inside this form. |
| SM7 | low | Board "goes in nose first, tilted" | Needs 0.24 mm of end float at 5 degrees; 0.3 mm is available between the stops and the fence. Works, just. | Chamfer the fence top. |
| SM8 | low | Liner 124.4 x 89.0 "with chamfered corners" | The lid columns carry a 1.2 mm pilaster down the wall; the liner needs nine notches or the pilasters must stop above it. | State which. |
| SM9 | low | Datum | Rim plastic sets Z and the lid magnets are cured in place on their mates. This is the soundest seam logic in the round and the reason the zero gap is believable. | Graft it everywhere. |

### 3.3 Spine-Mag

Checked and holding: x and y chains (104.0, 128.0); Z stacks; rolling geometry (equal 2 mm rounds, cover centre ends at (-2, 13), wall face on x = 0, skin on Z 0); the mirror-set polarity logic (128 minus the S set equals the F set, so a cover turned end for end meets like poles at all ten stations); attraction through the swing (my dipole check at 90 degrees gives roughly 0.2 to 0.4 kgf from the spine rim pairs, inside the concept's guess); closure 75 N; mass table (91.83 cm3); section I = 3770 mm4.

| # | Sev | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| SP1 | high | Lid flatness | The concept's own table fails the steer: I get 0.35 mm of gap left from a 0.5 mm lengthwise bow (its 0.15 mm limit is conservative; about 0.24 mm using all ten pairs). The stiffest lid of the four, with one pair on each end. | As SM2. |
| SP2 | high | Magnetic hinge | Hold at mid-swing is a few hundred grams on a 70 g cover, located by three 1.2 mm teeth on a 2 mm radius. Everything about it is unmeasured, and when it fails the design degrades to a lift-off lid with a side dock, which is Slab-Mag with fewer pairs. | Coupon 2 first. Do not build the case until it passes. |
| SP3 | high | Magnets set flush "on a taped steel plate", cover magnets placed by paint dot | No cure in place. Ten pads on a stiff rim cannot all touch, as the concept says, so some pairs run at a gap. Polarity is hand-marked across 30 magnets in four sessions, and here the pattern matters (reversal repel, swing attraction), so one wrong dot is a real fault. | Cure the cover magnets on the base as Slab-Mag does. |
| SP4 | medium | Wall magnets at the same y as rim magnets | Spine: W and S pockets are 1.4 mm apart corner to corner. Fore wall: R3 and R4 are 1.0 mm below F3 and F4 and overlap them in x, in a 2.0 mm wall with no web behind a 2 mm magnet. The concept splits the glue sessions for the spine but not the fore wall. | Offset wall magnets 10 mm in y from rim stations. |
| SP5 | medium | Tray docked on the spine side | Turned end for end it still attracts: wall magnets land 4 and 8 mm off their partners, opposite poles, while the pips land 4 mm from their dimples. A half-grab, crooked, on a coin-flip of how the loose tray is offered up. | Make the wall set and the pips symmetric about y = 64 so either end docks on either side. |
| SP6 | medium | Miniature bay | 1.1 mm total spare across x where the S1 and S2 buttresses stand, for nearly the full height once the cover buttresses close over it, and 0.8 mm of air above, unchanged from round 1 where it was already flagged. A miniature measured once. | Move S1 and S2 clear of the bay or widen column A by 2 mm; take 0.4 mm from the 2.0 skin. |
| SP7 | medium | Opening 0.6 to 1.0 kgf | The fold-line method is not available to a pan. Twist mode gives about 1.6 kgf. Usable, the best of the three pan lids, but the base must be held down. | Use 1.6 kgf. |
| SP8 | medium | Mass 117 to 126 g in PETG | Arithmetic holds. Heaviest printed total of the Claude three and misses the 110 g stretch; the 2.0 mm skin is 8 g of it. | 1.6 mm skin. |
| SP9 | low | R1, R2 unpopulated 7.2 mm from the PCB edge | Correctly held back until the board check. | None. |
| SP10 | low | Ten exposed magnet faces on the two long outside walls | Most of any concept. | Accept or recess. |

### 3.4 Switchback (Astra)

No drawing, so nothing is shown. I rebuilt the layout from the coordinate table. Holding: both plan chains (118 and 94); all three Z stacks; the mirror logic (flipping the roof maps every tower position onto a collar foot, on all four edges); a collar seated 180 degrees out lands foot on tower, like poles, and is pushed off; the bow arithmetic (I = 47.8 mm4, 1.87 N).

| # | Sev | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| SW1 | high | 3.4 N per pair, 58 N total | Unsourced: a pressure formula with an assumed 0.55 T. The research table gives 8.75 N for an N42 6x3 pair and about 10 N at N48, so total closure is 149 to 172 N. Harmless for holding; it means the roof must peel, which a flat 1.6 mm plate does. | Restate. Drop to 6x2 or to about 10 stations. |
| SW2 | high | 51 magnets, four printed parts, loose felt | 161 to 173 g of plastic and magnets before electronics, over the 150 g target once the liner and bezel hardware are added; 51 glue joints; roof, collar and felt are three loose pieces to handle at every session. Self-scored 4 for build ease, which is fair. | None inside this form. |
| SW3 | high | Footprint 116 x 140 | 162 cm2 and 487 cm3: 37 percent larger in plan than Slab-Mag because every side spends 11 mm on towers. v1's complaint was bulk. | None inside this form. |
| SW4 | medium | "All magnetic hardware stays outside" the contents | True in plan, but in storage the collar feet sit at mid-height: by my layout the foot at x 111.5, y 70 is about 5 mm from the far end of the PCB and the foot at x 88, y 4.5 about 3 mm from the USB shell. The research rules are 15 and 8 mm. Not shown either way without a drawing. | Draw it; move the module off the right wall or delete those two feet. |
| SW5 | medium | Seventeen free-standing hollow towers, 12 mm above the lower wall | Slender crenellations round an open organiser, each carrying a magnet that is pulled on at every opening, plus about 34 vertical seams on the outside where collar segments meet towers. | Tie tower pairs with a low rail. |
| SW6 | medium | Collar in tray position | It stands on pads 2.4 mm above the roof skin. Whether the collar wall reaches the floor between pads is not stated; if not there is a 1.6 mm slot under the wall all round, above the felt. In storage the collar is held by nothing but the roof, with 0.3 mm of rattle. | State the wall bottom; add a detent. |
| SW7 | medium | Flat 1.6 mm roof over a 94 x 118 span | A 10 N press at the centre deflects it about 2 mm onto the miniature (1.4 mm air, 0.8 felt). It is also v1's lid form, thinner; here that is survivable because the magnets do hold it down and the collar stiffens it as a tray. | 2 mm skin or one centre post from a divider junction. |
| SW8 | low | Loose felt | Bounded by the pads (1.6 mm lower than their faces) and the collar, so it cannot easily reach a face, but it is placed by hand each time and can drape a pad. | One tape dot. |
| SW9 | low | Bow | Best in the round: a flat roof needs under 2 N and has about 16 N at 0.5 mm. No magnet faces outside the closed case. Both are worth taking. | Graft the idea, not the package. |

### 3.5 Findings that apply to all four

| # | Sev | Finding | Fix |
|---|---|---|---|
| Y1 | high | Every magnet is bare-faced, pulled outward on each opening and held by epoxy alone. No concept has a mechanical capture, and the research note's answer (a printed web at the face) is ruled out by the zero-gap rule. | Coupon before CAD: epoxy plus undercut, 500 cycles, 60 C soak, re-proof. Variant to test alongside: an 8x2 disc loaded from the back behind a 0.4 mm lip with a 6.4 mm aperture, meeting a 6 mm disc that stands 0.4 proud, which captures one side of each pair mechanically and keeps the faces bare. |
| Y2 | high | The dice, the miniature and the board are still unmeasured, and the antenna end, reset edge, JST socket and rear component map are still unknown. Round 1 said the same. | Measure before any CAD. |
| Y3 | medium | Thickness is 30.0 everywhere, set by the 25 mm base on edge. Each concept reaches 25 to 26 mm with a detached base, as in round 1. | Trevor's working default stands. |
| Y4 | medium | Steel dice or a steel-cored miniature will cling to every bare rim face, and thin N42 can lose strength near 60 C. | N42SH or N35H if obtainable; question 2. |
| Y5 | low | Screen hidden when closed in all four. | Accepted in round 1 by default. |

## 4. Ranking and grafts

| Rank | Concept | Why |
|---|---|---|
| 1 | Folio-Mag | Meets the whole steer on paper, including the bow test, at an openable force. Captive lid. Self-selecting polarity. Smallest plan area with a drawing, 102 to 110 g. Its faults (magnets as the datum, block magnet, cell under board) are fixed by grafts that do not touch the idea. The creased cover is new and soft and must pass a coupon. |
| 2 | Slab-Mag | Cleanest geometry, soundest seam datum, best electronics module, honest about its limits. Fails the bow test and is far too strong to open as populated; fixing one worsens the other. The right fallback if Trevor wants a tray that leaves the base. |
| 3 | Spine-Mag | Largest tray and three play positions, best opening force of the pan lids. Rests on a magnetic hinge nobody has measured, fails the bow test worst, sets polarity and flushness by hand, heaviest of the drawn three. |
| 4 | Switchback | The best single idea in the round (flexible roof, separate tray wall, one magnet set serving both positions by a flip) inside the largest, heaviest, most laborious package, with no drawing and a force figure off by a factor of 2.6 to 3. |

Grafts into the recommended build:

1. **Lands at every station, magnets flush, lid magnets cured in place (Slab-Mag, Spine-Mag).** Plastic and nickel land together; squeeze loads go into plastic; the 0.4 reveal stays between stations.
2. **One 6 mm disc size in 3.1 mm pockets with printed spacers (Spine-Mag).** Start with 6x2, swap single stations to 6x3 or leave them empty after the pull test, with no reprint.
3. **Insulating shelf and a charge-heat test for the cell under the board; cell bay beside the board as the fallback (Slab-Mag layout).**
4. **Switchback's acceptance gate** for the cover coupon: shim 0.5 mm, all pairs seated, 20 N straight pull, 200 cycles, 60 C soak assembled, inverted loaded shake.
5. **28 mm dice cells (Slab-Mag)** once the dice are measured.
6. **Wall or dock magnets never share a station with a rim magnet (lesson from SM3 and SP4):** keep the four hold-open pairs at least 10 mm in Y from S2 and S3, and glue them in a separate session.
7. **Hard power switch beyond the end of the cell, never over it (Spine-Mag).**
8. **Corner thumb scallop sized for 15 N (Spine-Mag)** and a population ladder printed on the drawing (Slab-Mag).
9. **Mechanical capture variant on coupon 1 (finding Y1).**
10. **Rigid-cover fallback (Slab-Mag's stiffness argument)** on the same hinged base if the creases fail.

## 5. Questions only Trevor can answer

1. **Is a tray that stays attached to the box acceptable?** Folio-Mag's tray is the opened cover, held by the hinge: zero setup and the lid can never be lost or knocked off, but it cannot be passed across the table and it is the smallest tray (109 cm2). If the tray must come away, the pick changes to Slab-Mag, which gives up the bowed-lid pull-down. Recommendation: accept the attached tray.
2. **Are any of your dice metal, or is the miniature metal?** Steel dice will cling to every bare rim magnet in all four designs. Recommendation: tell me the set; nothing changes for plastic or zinc.
3. **Do you want the click when the book opens flat?** It costs eight bare magnet faces on the outside of the spine and about 7 mm of envelope width. Without it the open cover still lies flat on the table by its own weight. Recommendation: keep it for the first build and judge it in the hand.
4. **Is your printer enclosed?** ASA for the cover is the better answer to Bangkok heat and to crease creep; PETG is the default if not.
5. **Can you measure the seven dice, the miniature and the board (and photograph the back of the board) before CAD starts?** Every pocket, the cell position and the magnet keep-outs wait on it.
