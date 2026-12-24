# Turnkeep v2 case concepts: adversarial review

Status: design round 1, 2026-12-24. Paper review of paper designs. Nothing here was printed, weighed or measured. Every number I "corrected" is my own re-addition from the concept text, the SVG source and `v2/BRIEF.md`; it is still an estimate until a slicer and calipers replace it.

Reviewed: `slim-vault/`, `slab-slide/`, `book-clamshell/` (Folio), and the two concepts in `astra-seal-and-podium/` (The Seal, The Podium). Five concepts in four folders.

Method: re-added every Z stack and footprint chain, compared text against SVG coordinates, checked dice (20 to 21 mm cavity, 24 mm longest), the mini (39 x 33.1 x 25), board (60.8 x 25.5, glass 49.9 x 26.0, 9.9 deep) and named cell against the drawn pockets, recomputed mass from wall area, then attacked closure, heat creep, tray, printability and part count. Where a claim is not shown, I counted it as not met.

## 1. Verdict in one paragraph

Slab-Slide wins. It is the only concept whose closure does not depend on the lid being flat or on a magnet, its arithmetic survives re-addition without a single correction, and its faults are fixable by moving features, not by changing the idea. Folio is second: honest numbers and the best electronics packing, but a printed hinge is the hardest way to get a flush seam, which is one of Trevor's three complaints. Slim Vault is the lightest and smallest but its tray is a 64 mm alley, it brings magnets back, and its dice lane and mini pocket collide with its own magnet bosses. The two Astra concepts have the best trays and no drawings; The Seal is larger in footprint than v1 and The Podium needs a custom formed aluminium pan and three spring parts.

No concept reaches 26 mm. All five are pinned at 29.0 to 30.0 mm by the 25 mm mini base on edge, with 0.6 to 1.0 mm of air over it. That is a property of the mini, not of any design.

## 2. Corrected headline numbers

| | Slab-Slide | Folio | Slim Vault | The Seal | The Podium |
|---|---|---|---|---|---|
| Closed size (mm) | 145 x 90 x 30.0 | 102.8 x 122 x 30.0 (with hinge and lips) | 153 x 66 x 29.0 | dia 160 x 29.4 | 128 x 134 x 29.2 |
| Z stack re-added | holds, all three zones | holds, all three zones | holds, all three zones | holds (one zone given) | holds (one zone given) |
| Air over mini (mm) | 0.8 | 0.8 | 0.6 | 1.0 | 0.8 (after 0.4 pad) |
| Footprint (cm2) | 130.5 | 125.4 | 101.0 | 201 disc, 256 as a box | 171.5 |
| Bounding volume vs v1 (657 cm3) | 391.5, 60 percent | 376, 57 percent | 293, 45 percent | 753 as a box, 115 percent (591 as a cylinder) | 501, 76 percent |
| Printed mass claimed (g) | 126 | 99 to 107 | 84 | 116 | 71 printed, 136 with pan |
| Printed mass corrected (g) | 126 (arithmetic holds); about 115 after the grafts in section 9 | 105 (holds); about 110 with a 6 mm hinge barrel | about 90 as drawn (module side webs missing, lid is 15.6 not 16.0); about 100 after the wall fixes | about 120 to 125 in ASA (floor at full diameter, lock features undercounted); about 145 in PETG | 71 ASA or 84 PETG, plus about 77 of aluminium, hems and catches: 148 to 161 total |
| Module thickness (mm) | 10.9 | 12.8 | 11.4 | 13.4 | 13.4 |
| Dead void in the electronics column (mm) | 14.6 under the board | 14.2 above the bezel | 13.7 under the module | about 12 above | about 11 above |
| Cell named | 602535, realistically 450 to 500 mAh | 602050, about 550 to 600 | 503040, about 550 to 600 | "30 x 45 x 5", not a stock code | same as Seal |
| Board and cell fit the stated module | yes (38 x 26.6 bay for 37 x 25) | yes (22 x 63 bay for 20 x 50) | yes, but 43 mm bay is tight for 40 mm cell plus protection board | yes on paper, about 0.5 mm clearances, no room shown for four M2 bosses | same as Seal |
| Tray floor (mm, cm2) | 133 x 86.4, 115 | 92 x 118, 109 | 150.6 x 63.6, 96 | dia 152, 181 | 116 x 132, 153 |
| Tray wall above liner (mm) | 12.0 on three sides, fourth side open unless docked | 12.0, four sides | 13.4 (text says 13.8; drawing gives 15.6 lid, not 16.0) | 13.4 | 17.4 |
| Closure | dovetail rails, positive in Z; slide held by a 5 to 10 N detent | hinge plus two snap latches, positive | four magnets on bare steel, about 16 N estimated, unmeasured | three-lug bayonet, positive | two spring catches, positive |
| Printed parts | 3 | 3 | 4 | 4 | 4 |
| Bought or made hardware | none | 1 steel pin | 4 magnets, 4 steel discs | 1 custom spring tongue | formed aluminium pan, 3 spring catches |
| Fasteners | 4 | 2 | 4 | 4 (spring fixing not stated) | 4 (catch fixing not stated) |
| Supports | one patch, 84 x 8 x 2.3 | none claimed; two 44 mm bridges over 1.2 mm slots | none claimed; module cannot be assembled as drawn | likely inside the bayonet tracks | trunnions, possibly |
| Largest print on a 180 bed | 145 x 90, fits | 101 x 122, fits | 153 x 66, fits | dia 160, fits with 10 mm margin and no room for an ASA brim or draft shield | 115 x 131, fits; pan is not printed |
| Reset reachable | lid off and one dice cell empty | pinhole, lid closed | pinhole, lid closed (one way round) | lid off and one die out | when pod is raised |
| USB-C usable closed | yes | yes | yes | yes, about 12 mm deep tunnel | yes, through a notch in the pan |
| Drawing supplied | yes, agrees with text | yes, one schematic error | yes, three mismatches | no | no |

## 3. Slab-Slide

Checked and holding: all three Z chains (30.0); width chain 90 - 2 x (1.8 + 0.25 + 1.2 + 1.8) = 79.9; cell row 4 x 24.75 + 3 x 1.0 = 102.0; mini bay 42 x 34.95 x 25.8 for 39 x 33.1 x 25; wall section 51.6 mm2 (I get 16.6 + 11.5 + 21.1 + 2.5 = 51.7); every line of the mass table; SVG rail detail, E-E section and C-C section all match the text to 0.05 mm. The reset window at X 11.2 to 15.8 is the only place any concept used the measured reset position from the research notes (8 to 12.6 mm from the USB end).

| # | Sev | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| S1 | high | "Held on all four edges by bare plastic" | Holds in Z: hooks sit at the free tip of a 13 mm skirt, but spreading them 0.95 mm over 134.75 mm needs about 340 N per side in PETG-CF (about 170 N in plain PETG). The weak axis is the slide. A 5 to 10 N detent is all that stops the body (about 187 g loaded) leaving the lid when the box is held by the lid and swung end-on: 5 N is 2.7 g. | Replace the 0.55 mm barb with a positive catch: a leaf that is relaxed when latched and has a square face, released by a deliberate press (Folio's latch logic). |
| S2 | high | Rail fit at 0.25 mm side gap and 0.20 mm lift gap over 135 mm | Not shown, and the concept says so. A 0.3 mm lengthwise banana in a 143 mm channel binds a 0.2 mm lift gap. In its favour: the body walls are tied by dividers every 25 mm, so the body side of the rail will be straight. The lid side is not braced. | Coupon 1 as written, but print the full-length lid and a full-length body rail strip, not a 40 mm slice; a 40 mm slice cannot show banana. Add a draw-down ramp over the last 5 mm of travel so the running gap can be 0.3 and the closed gap zero. |
| S3 | high | Tray "docks on the USB end" | Puts the tray between the player and the buttons, blocks USB-C during play, and makes the in-play length 280 mm. Dice hitting the backstop push the body out of a gravity detent. The rebate also steps the floor under the first two dice cells and needs the only support patch. | Move the rebate to a long side, under a dice strip. The dice zone has 5.3 mm spare, the 83.9 mm tongue fits inside the 102 mm strip, the 30 mm side wall becomes the backstop, and the USB end and buttons stay clear. |
| S4 | medium | Buttons "fall under the thumbs" | Switch centres are at X 5.5, 3.5 mm from an end wall that rises 1.3 mm above the deck at the wall and 3.3 mm at the hood tip (X 4.0). Usable only because the paddles are 8 mm long in X. Not a clean press. | Hinge the paddles at the wall end and extend them 12 to 14 mm toward the screen so the thumb lands clear of the hood. |
| S5 | medium | "The USB shell locates the board endwise" | The opening is 13 x 7 and the shell is about 9 x 3.2, so it locates nothing. The PCB edge is at X 3.2 and the wall at X 2.0: the board can slide 1.2 mm toward the wall on every unplug and 0.2 mm the other way on every plug-in. Pips must stay within 0.5 mm of the switches. | Two PCB-edge stops on the wall at X 3.0, either side of the opening. |
| S6 | medium | Hood wedge 0.1 mm, snap and lid end wall all set X | Three stops on one axis across 143 mm of two different materials. Either the tip never reaches the hood or it jams before the catch seats. | Let the catch alone set X. Open the hood gap to 0.3 mm; the rails already hold the tip to within 8 mm. |
| S7 | medium | Four M2 bosses "at the divider junctions" | The deck is 28.6 mm wide and ends at the strip wall face. A 4.5 mm boss and a 3.8 mm screw head must sit in the corners of the dice cells, which are 24.75 mm for a 24 mm die. All eight cells lose a corner above about Z 20. Probably clear for round-ish dice; not shown. | Put the screws inside the strip at the cell bay (26.6 wide, cell 25 wide leaves nothing) or lengthen the strip 5 mm and screw at its far end and beside the buttons. |
| S8 | medium | Cell "602535, 500 to 600 mAh" | Same volume as the 503035 that the research table lists at 500 mAh. Expect 450 to 500. The bay takes an 8 mm 802535, which the concept notes. | Specify 802535 if the bench current says it is needed. |
| S9 | medium | Lid 47 g, total 126 g | Arithmetic holds. But 33 g is a solid 2.0 mm plate that is already supported from below by every divider top at 0.3 mm. | 1.6 mm plate saves 6.5 g and 0.4 mm of height. Upper body wall 1.2 instead of 1.8 saves about 3 g. Dividers to Z 17 instead of Z 26.7 save about 2 g and make dice easier to lift. |
| S10 | low | Reset "reachable" | Only with the lid off and a die removed, through a 4.6 x 4 mm window. A fingertip will not actuate it; a paperclip will. | Accept, or move the screen strip against a long wall and use a pinhole through skirt and wall (section 9). |
| S11 | low | PETG-CF lid on a PETG body | Differential expansion over 143 mm and 20 K is about 0.1 mm: harmless. Filled lid on unfilled flange will wear the flange. | Print both rail faces in the same plain PETG; keep CF for the plate only if a second material is wanted at all. |
| S12 | low | Flatness in 35 C heat | Holds better than any rival: no standing load anywhere when latched, the seam is the skirt on a shelf, and a bowed plate changes nothing visible. Upward bow mid-plate is unrestrained but harmless. | None beyond coupon 3. |

## 4. Folio (book clamshell)

Checked and holding: all three Z chains (30.0); 3.5 + 1.2 + 5.2 = 9.9; plan chains 89.0 and 115.0; open width 199.1; cover section I = 3098 mm4; leaf stiffness 5.9 N per mm and strain 0.67 percent; every line of the mass table (76.9 cm3). I traced the hinge kinematics: with the axis on the parting plane 2.8 mm outside the wall, no cover point sweeps through the mini (11.2 mm proud, next to the spine) or the dice (7.7 mm proud), and the fore-edge wall clears the lip by 0.27 mm and the latch towers by 0.2 mm.

| # | Sev | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| F1 | high | "Cover rim on base rim, 0: the flush datum" | Rim on rim all round, plus a hinge axis on the same plane, plus latches with 0.1 mm vertical play, is over-constrained. The spine edge has no lip; its seam is set by two barrels on two separate prints, each good to about 0.15 mm, against 0.125 mm of pin slack. A hinge 0.2 mm high holds the spine seam open. "Does not fit flush" is one of Trevor's three complaints and this is the architecture most likely to repeat it. | Slot the base knuckle bores 0.4 mm in Z so the hinge only locates sideways and the rim alone sets height. Make the seam a deliberate 0.3 mm reveal on all four sides. |
| F2 | high | Hinge: 5.0 mm barrel, 2.25 mm bore, pin pressed into 1.9 mm end bores | Knuckle wall is 1.375 mm, loaded across layer lines in a carbon-filled filament, which is the weak direction of a weak-bonding material. A 2.0 pin in a 1.9 bore is 5 percent hoop strain held for life: creep cracking in Bangkok heat is likely. A drop on the spine or a cover levered past flat breaks knuckles. | 6 mm barrel, plain PETG for the hinge half or for both halves, pin retained by a heat-staked or printed end cap, not by interference. |
| F3 | medium | Latch leaf "prints without support" | In print orientation each leaf is a 44 mm bridge, 1.2 mm wide, over a 1.2 mm slot, at the top of the wall. Bridge sag of 0.5 mm or more closes or fuses the slot. The nub's square underside is a 0.9 mm flat overhang that will print as a ramp, turning a positive latch into a detent (the concept admits this). | Open the slot to 2.0 mm, shorten the leaf to 30 mm, or print the leaf as a separate clip. Coupon 1 first. |
| F4 | medium | "Both thumbs lift the two finger lips outward and up" | Two latches, 5.3 N each (more with membrane stiffening at 0.9 mm deflection on a 1.2 mm leaf), released at the same moment by pulling 1.5 mm lips away from the spine, with nothing holding a 190 g base still. Two-handed and fiddly at a table. | One centred latch, or one latch plus a passive tongue. |
| F5 | medium | Fore-edge wall stiffens the cover | 88 of its 122 mm is cut by the two slots and thinned to 1.2 mm. The section is no longer symmetric, so the 3098 mm4 figure overstates one side and the cover gains a twist bias. | One short latch fixes this too. |
| F6 | medium | Buttons "nearest the player" | Switch posts are 3.8 mm behind a front lip that stands 4.7 mm above the bezel (SVG: lip Z 15 to 17.5, bezel top Z 12.8). The 12 mm paddles let a thumb press further back at about twice the force. | Delete the locating lip across the 50 mm in front of the bezel; the lip is not needed there to locate the cover. |
| F7 | medium | Tray "zero setup" | True, and it is the concept's best feature, but the tray is tied to the base: 199 x 122 mm fixed, cannot be turned or passed, and a die that hops the 12 mm spine wall lands on the bezel 6 mm away. 109 cm2 with 12 mm walls is small. | Accept, or take the 110 x 136 footprint the concept offers (about plus 25 g). |
| F8 | low | Mass 99 to 107 g | Holds. About 110 g with the bigger barrel. | None. |
| F9 | low | Drawing agrees with text | Section D draws the mini's base disc edge-on in a cut across the bay width, which would put the mini's 39 mm axis across the 38 mm bay. The plan view has it right (39 along the 41 mm direction). USB mouth is 3.8 mm inside the outer face in the SVG, 3.2 in the text. | Redraw section D. |
| F10 | low | Heat | Latch is relaxed when shut and the cover carries nothing: holds. The standing load is the pin press fit (F2). | See F2. |

## 5. Slim Vault

Checked and holding: all three Z chains (29.0); width chain 66.0; length chain 153.0; lid section I = 2227 mm4; USB centre Z 22.4 and the 1.4 mm plug recess; button nub chain (23.3); body mass lines. Bounding volume 293 cm3 is correct and is the smallest by a wide margin.

| # | Sev | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| V1 | high | "Lid becomes rolling tray" | 150.6 x 63.6 mm, 96 cm2, with walls of 13.4 mm (not 13.8: the SVG lid is 1.2 + 14.4 = 15.6 tall, the text says 16.0). The concept itself calls it an alley and scores it 4. Trevor's decision was a rolling tray. | None inside this form. This is the price of the bar shape. |
| V2 | high | Mini pocket 41.5 x 35 "fits" the 38.95 x 33.1 envelope | In the SVG the far corner magnet boss (8 x 8 mm) overlaps the mini envelope by 6.75 x 7.1 mm in plan. The concept assumes the head end is narrow. Not shown; the envelope's 33.1 mm comes from arms and weapon, which can be anywhere. Side clearance is 0.9 to 1.0 mm, so the 1 mm EVA on the walls does not fit either. | Lengthen the case 8 mm (161 still fits the bed) or move the far-end magnets to the end wall centre and the lane divider. |
| V3 | high | Seven dice "in a single row", 141 mm in a 148.2 mm lane | The drawn row is 139 mm only with every die turned to its short axis (16, 17, 18, 18, 21, 23, 20) and the d6 and d4 tucked beside the two bosses that take 8 of the lane's 25 mm at each end. Dice dropped in at random with their long axes along the lane need up to 148 mm, in a lane with 132 mm between bosses and no dividers. The lid has 1.6 mm of headroom, so one cocked die stops it seating on its magnets. | Add six low dividers (which also brace the lip, see V5) and lengthen the lane, or take the bosses out of the dice lane. |
| V4 | high | Magnets again | Bare nickel on bare steel answers the covering failure, and four contacts as the only Z datum is a good idea. But holding force (4 to 5 N each on 1 mm steel) is an assumption; four rigid contacts mean three touch and one gaps; the magnets are press-fit in PETG and pulled out on every opening, with creep relaxing the press fit in heat. Trevor has already been failed once by magnets. | Side-loaded captive pockets (the concept's own fallback) and a measured pull before anything else is printed. |
| V5 | medium | Lid slides on a 0.2 mm gap over 13 mm on all four sides | The lip is 1.0 mm thick, 13.3 mm tall and unbraced for 132 mm along the dice lane; the skirt is 1.2 mm and unbraced for 150 mm. Either leaning 0.2 mm, which is ordinary for a long thin PETG wall, turns the fit into a jam or a rattle. Pinching the lid to open it presses the skirt onto the lip and adds friction to a 16 to 20 N pull. | Lip 1.6 mm, gap 0.3 mm with three crush ribs per side, dividers in the dice lane as braces. Adds about 4 g. |
| V6 | medium | Module "drops in" | SVG section A-A shows the USB shell entering a closed window in the lip (lip material from Z 24.2 to 26.3 above it) while the far end of the deck hooks under a lug on the cross divider. A rigid 105.5 mm module in a 105.5 mm bay cannot do both. | Open the lip window to the top as a slot, or replace the lug with a third screw. |
| V7 | medium | Mass 84 g | Body lines hold. The lid uses a 14.8 mm skirt where the drawing has 14.4. The module (6.6 cm3) has a deck and back plate but no side webs to join them across 10.4 mm; add about 2 cm3. About 90 g as drawn, about 100 g with V5 and a 1.6 mm lid skin. Still the lightest. | Use 100 g in comparisons. |
| V8 | medium | 1.2 mm lid skin, 0.6 mm over the mini | A 10 N press in a bag deflects a 63.6 mm wide, 1.2 mm skin by 1.5 to 2 mm. The mini takes the load. The glass is safe (deck stands 0.3 mm proud). | 1.6 mm skin, which makes the case 29.4 mm. |
| V9 | medium | Cell bay 43 mm; "603040 also fits" | A 503040 with its protection board is 42 to 43 mm long before the lead bends. A 603040 is the same length, so it fits only if the 503040 does. The lead then has to run 60 mm back to the USB end along the screw strip, because there is 0.4 mm under the rear components. | Bay 46 mm, or accept V2's 8 mm stretch and spend 3 of it here. |
| V10 | low | Reset through skirt and lip | Position (12.9 mm from the end) matches the research range. Works only with the lid the right way round. | Fine. |
| V11 | low | Heat | Lid carries no load and the reveal hides small bows: holds as argued. The stated limit (magnets cannot flatten a bowed lid) is correct. | Coupon 3 as written. |

## 6. The Seal (Astra A)

No drawing was supplied, so nothing in this concept is "shown". I tested the packing myself: a 62 x 68 module at the bottom of a 148 mm circle, three 25 mm cells above it, the 41 x 35 cradle above those and a pair of cells each side. It closes, with the side pairs about 3 mm short until the middle row is pushed up. Feasible, not comfortable.

| # | Sev | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| A1 | high | "8/10 thinness" | 29.4 mm thick but 160 mm across: 201 cm2 as a disc against v1's 183 cm2, and 115 percent of v1's bounding box. v1's complaint was bulk. This is thinner and larger. | None; it is the form. |
| A2 | high | Three-lug bayonet at 0.2 to 0.4 mm on a 160 mm ASA print | ASA shrinks 0.5 to 0.7 percent, about 1 mm on this diameter, and ovalises as it warps. On a 180 mm bed there is 10 mm of margin and no room for a brim or draft shield. Tracks are undercuts inside the skirt that the concept admits may need support. Whether Trevor has an enclosed printer is unknown. | Sector coupon as written, but it must be a full ring to show ovality. Needs an enclosure answer first. |
| A3 | high | Screen "facing the player" | The glass is at about Z 12 in a tub 26 mm deep, with the buttons roughly 9 mm from a wall 13 mm taller. Sight line to the first row of glass needs more than about 34 degrees of elevation, and thumbs work at the bottom of a well. Not addressed. | Raise the module to the rim (the stack has about 12 mm of air above it) or cut the wall down in front of the screen. |
| A4 | medium | Mass 116 g | Skins and walls re-add (53.3, 18.8, 11.1). A continuous 160 mm silhouette needs the lower body and floor at full diameter (plus about 3 cm3) and the 25 cm3 allowance is light for dividers, module walls, bezel, three thickened track zones and a shoulder (I get about 29). About 120 to 125 g in ASA, about 145 g if it has to be PETG. | Use 125 g. |
| A5 | medium | Draw-down ramps hold the cap on a shoulder | Positive against a shake, and a shoulder is a good flush datum: holds. The ramp preload is a standing load on three printed lugs and will relax in heat, leaving a captive but loose cap. The "stainless spring tongue" is a custom part with no drawing, size or fixing. | Design the catch as a printed, relaxed-when-latched leaf. |
| A6 | medium | 1.4 mm cap and floor over a 157 mm span | A 10 N press at the centre deflects the cap 2 to 6 mm, straight onto a mini with 1.0 mm of air. The exterior ring helps little. | 2.0 mm skin or a central post from a divider junction. |
| A7 | low | Tray | 181 cm2 and 13.4 mm walls: the largest floor of the five, and round trays roll well. Holds. | Graft the idea of a loose, lip-retained liner. |
| A8 | low | Skirt overlap 14 mm | With a 25 mm body wall on a 1.4 floor and a 14 mm skirt under a 1.4 skin and 0.6 liner, the overlap is 12.4 mm. | Trivial. |

## 7. The Podium (Astra B)

No drawing. The footprint chains close (62 + 42 plus dividers inside 112; 70 + 25 + 25 plus dividers inside 128) and the Z stack re-adds to 29.2.

| # | Sev | Claim | Why it fails or holds | Fix |
|---|---|---|---|---|
| P1 | high | "Formed 1 mm aluminium pan ... closed corner seams ... hemmed long edges" | A bespoke sheet-metal part with welded or drawn corners, to a fit that must slide over a print. Supplier, cost and tolerance are all unknown, and the concept says so. The project is a 3D printed case. | Design the organiser around a stock tin or stock aluminium lid, or keep only a flat cut sheet (see section 9). |
| P2 | high | "136 g plus hardware" against a 150 g target | Printed 71 g is ASA; 84 g in PETG. Pan 65.4 g re-adds; hems add about 4 g and three spring parts about 6 to 8 g. 148 g in ASA, about 161 g in PETG. It is the heaviest concept and the only one that can miss the target. | Thinner pan (0.8 mm) saves 13 g. |
| P3 | high | Three stainless spring catches (two on the cap, one on the pod) | None is drawn, sized, sourced or given a fixing. v1 failed on loose small parts in the electronics mount; this adds a moving electronics module on printed trunnions. Self-scored 5 for build ease; I would say 3. | A fixed, tilted screen deck gets most of the benefit with no pivot. |
| P4 | medium | USB-C "while closed" | Holds closed, through a notch in the pan wall. Raised to 65 degrees the port points down into the organiser: no charging in play, which the concept lists as a risk. | Pivot at the far end, not the USB end, or accept. |
| P5 | medium | Buttons on a raised pod | Good detail: the switches are next to the pivot, so a press puts almost no moment on the catch. Holds on paper. Rocking is still the first thing its own coupon is written to reject. | Keep as an idea. |
| P6 | low | Lid flatness 9/10 | Earned. Folded aluminium does not creep at 35 C and nothing is bonded to one face. The only concept where the claim needs no heat soak. | None. |
| P7 | low | Tray 9/10 | 153 cm2 with 17.4 mm walls, the tallest of the five. Bare aluminium under a 0.6 mm liner will be loud. | 1.0 mm liner. |

## 8. Findings that apply to every concept

| # | Sev | Finding | Fix |
|---|---|---|---|
| X1 | high | Thickness is 29.0 to 30.0 everywhere, set by the mini's 25 mm base on edge, with 0.6 to 1.0 mm of air against a felt tolerance of about 0.3 mm and a mini measured once. No concept beats 30 by more than 1 mm and none reaches 26 without cutting the base off the mini. | Trevor decides on the detachable base. If yes, every concept drops to about 25 to 26 mm and the dice set the limit. |
| X2 | medium | Glass position on the PCB is assumed three different ways: 10.9 mm of bare PCB at the USB end (Slim Vault, Folio), 9.0 mm (Slab-Slide), not stated (Astra). Window, paddles and fences all hang on it. | Measure the board before any CAD. |
| X3 | medium | The research notes put two unlabelled rear bodies (2.8 and 3.5 mm tall) at the USB end; the JST socket is probably one of them. Slim Vault and Slab-Slide place the cell beyond the far end of the board, a 60 to 70 mm lead run. Only Folio has the cell alongside. Stock cells mostly ship with JST-PH 2.0, not 1.25. | Find the socket, then place the cell. Plan to re-terminate. |
| X4 | medium | No concept has a hard power switch. The power review lists "design in a hard off" as a v2 lesson; only Slim Vault mentions the gap. | A slide switch in the cell lead, reachable through the dice area. |
| X5 | medium | Every dice pocket is sized 24.75 to 25 mm against "about 24 mm" from a table of typical dice. Trevor's actual set is unmeasured. | Measure the seven dice in three axes. |
| X6 | low | Screen is hidden when closed in all three Claude concepts and effectively in both Astra ones. Nobody offers a glanceable closed state. | Trevor confirms this is acceptable. |

## 9. Ranking

| Rank | Concept | Why |
|---|---|---|
| 1 | Slab-Slide | Answers all three v1 failures by construction: no magnets, a seam that stays flush when the plate bows, no standing load to creep. Arithmetic and drawing fully consistent. 126 g, about 115 g after trimming. Faults (dock position, slide detent, hood over the buttons, endwise board stop) move features without touching the concept. The one unproven thing, rail fit over 135 mm, is cheap to test. |
| 2 | Folio | Honest numbers, 105 g, no magnets, best electronics packing (12.8 mm module on the floor, cell alongside, reset and USB reachable closed, two screws), and the only tray with zero setup. Loses on the printed hinge: it is the likeliest to repeat "does not fit flush" and the knuckles are fragile. Small tied tray. |
| 3 | Slim Vault | Smallest and lightest by far and the most complete electronics module. Fails Trevor's tray decision in spirit, relies on magnets, and three of its pockets (dice lane, mini, deck) fight its own corner bosses. Would rank first if the brief were a dice vault with a screen. |
| 4 | The Seal | All printed, positive closure, the biggest tray. But larger in plan than v1, needs an enclosed ASA printer for a 160 mm precision ring, puts the screen in a 13 mm well, and has no drawing. |
| 5 | The Podium | Best lid, best tray walls, the only angled screen. As proposed it is not buildable at home: a bespoke formed pan and three undefined springs, the heaviest total, and a moving electronics module. Strong ideas, wrong package. |

## 10. Best ideas to graft into Slab-Slide

1. **Side dock, from Slim Vault's "body wall is the backstop".** Move the tongue rebate from the USB end to a long side under a dice strip. Costs no height (5.3 mm spare there), frees USB and buttons in play, and puts the tray beside the player, not in front of the screen.
2. **Relaxed positive latch, from Folio.** A leaf with a square face that carries no load when shut, in place of the 0.55 mm barb. Makes the slide axis as positive as the rails make Z.
3. **Draw-down ramp onto a shoulder, from The Seal.** Ramp the last 5 mm of rail so the lid slides at 0.3 mm and sits at zero. Removes rattle without a tight running fit.
4. **Shadow-gap reveal as the visible seam, from Slim Vault.** Design a 0.3 to 0.4 mm reveal at the skirt and shelf so print error reads as a line width, never as a step.
5. **Bench-built drop-in module, from Slim Vault.** Make the deck, strip walls and battery floor one cartridge that is assembled and button-tested outside the case. v1 took three repair rounds in exactly this area.
6. **Cell alongside the board and pinhole reset, from Folio.** Move the screen strip against one long wall, dice in a 2 x 4 block beside it (79.9 - 28.6 = 51.3, still two 25.65 cells). Reset becomes a paperclip hole through skirt and wall, reachable closed, and the cell lead shortens.
7. **Low dividers, from Folio.** Dividers to Z 17: dice stand proud and lift out, about 2 g saved. The 10 mm left under the liner is still less than the smallest die.
8. **Flat cut sheet for the lid plate, from The Podium.** Not a formed pan: a plain 1.0 mm aluminium rectangle captured in the printed channel frame. Same mass as the 2.0 mm printed plate, 1 mm thinner (29.0 overall), cannot creep. Optional, and only if Trevor is willing to buy one cut part.
9. **Tilted screen, from The Podium.** No pivot. A 10 to 15 degree printed foot under the far end, or a wedge-shaped deck, since the electronics column has 14.6 mm of void under it.
10. **Loose liner in a retaining lip, from The Seal.** The rail hooks already form a 1.2 mm lip at the tray rim; add two end tabs and leave the liner unglued, removing the last one-sided bonded layer.
11. **Carbon strip contingency, from Folio.** Two 3 x 0.5 mm pultruded strips in the skirts if coupon 3 shows a lengthwise bow that binds the rails.
12. **Coupon discipline, from The Seal.** 200 cycles, heat soak assembled, then shake inverted with a real payload, as the pass test for the rail and latch.

## 11. Questions only Trevor can answer

1. Will you cut the base off the mini and refit it with a magnet? It is the only route below about 29 mm for any design.
2. Is your printer enclosed, and does it have a hardened nozzle? ASA and carbon-filled PETG both depend on it. What is the exact bed size?
3. How do you roll: one to three dice dropped in, or a handful thrown? This decides whether 12 mm walls and a 115 cm2 floor are enough.
4. Is it acceptable that the screen cannot be seen with the case closed?
5. Are magnets off the table after v1, or acceptable if they touch bare metal and the pull is measured first?
6. Would you buy one flat cut aluminium plate for the lid, or must every structural part come off the printer?
