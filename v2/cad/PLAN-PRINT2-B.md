# Print 2, plan area B: bezel (N1)

mm. Planning only; nothing printed.

## 1. Decision

Keep the plate, side fit, front wall hook and rear snap. Change the toe body, stiffen the leg, widen the lugs.

**This depends on plan A's stepped rim** (`BOARD_RIM = PCB_Z1 + 2.5`, board dividers 2.2 higher). It keeps every rim to bezel relation of print 1. Without it the toes would hang about 8.5, past the PCB edge.

### Toes: two tapered blocks

| | Print 1 | Print 2 |
|---|---|---|
| X width | 1.9 | 1.9 (the button limits it) |
| Y thickness, tip | 0.8 | 1.6 |
| Y thickness, root | 0.8 | 5.5 |
| Hang below plate | 5.0 | 5.0 |
| Stress per N of lift, per toe | 28 MPa | 1.4 MPa |

- Profile in (Y, Z), with y0 = IY0 + BEZEL_END_GAP (2.05): (y0, TOE_Z0), (y0 + 1.6, TOE_Z0), (y0 + 5.5, BEZEL_Z0), (y0, BEZEL_Z0). The sloping back is the gusset, about 38 degrees off vertical.
- Nub and wall pocket are unchanged: engagement 0.6, both faces 45 degrees, pocket 0.8 deep, 0.8 of wall left, 0.6 of wall above.
- At an assumed 25 MPa across layers, the old toe fails near 0.9 N of lift, the new one near 17 N. Trust the ratio more than the values.
- **Why not a continuous lip:** the USB notch removes 13 of the wall, and a 1.6 lip would reach over the buttons and USB shell.
- `PADDLE_TIP` goes from 1.5 to 2.5. Otherwise the button slot cuts through the toe root. Hinge to nib is unchanged, so button feel should be too.

### Rear snap leg

Print 1: 0.7 thick, 0.5 low down. It needs 0.50 tip deflection to go in.

| | Print 1 | Print 2 |
|---|---|---|
| Thickness, low / root | 0.5 / 0.7 | 0.55 / 1.0, tapered |
| Root gusset | 0.6 | 0.8 |
| Width | 8 | 10 |
| Peak strain at 0.50 | 0.54 percent | 0.66 percent |
| Peak strain if pushed to the board (0.85) | 0.91 percent | 1.12 percent |
| Side load at hook to reach 25 MPa | 1.9 N | 2.8 N |

- Verdict: strain was never near the 2 percent PLA limit. But that limit is for solid PLA; layers cross this leg, so treat 1 percent as the working limit (assumed). The weakness is knocks and handling, at under 2 N.
- **1.6 is not possible here:** about 1.6 percent strain, and it does not fit the 1.5 rear zone. The leg is an exception to the 1.6 rule.
- `SNAP_GAP` 0.25 to 0.20 and `SNAP_HOOK` 0.55 to 0.50: engagement stays 0.30, and the leg moves 0.05 off the PCB edge.
- 0.60 low down was tried: window 0.18 with the board fully back, below the 0.2 criterion. 0.55 gives 0.22.

### Lugs

`LUG_W` 1.2 to 1.6. They hang 2.2, so the 1.6 rule applies.

The long lips over the board dividers stay 0.9 wide: they are only 0.7 tall, continuous and rest on the divider. `HANG_MIN` skips them and the leg.

### Insertion (unchanged for the owner)

Rear up about 10 degrees, toes 0.6 behind their pockets, slide forward, swing down, snap. Front slack is 0.6 and the toe root stays 1.9 from the glass, so 1.3 remains at full slack.

### Printing

Outer face down, no supports. Toes grow up from the plate and narrow as they rise. Layers cross toes and leg, so the fix is section, not direction. Suggest 4 walls and less fan for the bezel, and Arachne for the leg.

## 2. params.py

| Name | Value |
|---|---|
| `TOE_T` | 1.6 (was 0.8), tip thickness |
| `TOE_ROOT_L` | 5.5, new |
| `PADDLE_TIP` | 2.5 (was 1.5) |
| `SNAP_W`, `SNAP_POCKET_W` | 10.0, 10.4 (were 8.0, 8.4) |
| `SNAP_T` | replaced by `SNAP_ROOT_T` 1.0 |
| `SNAP_LOW_T` | 0.55, new; replaces `SNAP_RELIEF` |
| `SNAP_GUSSET` | 0.8 (was 0.6) |
| `SNAP_GAP`, `SNAP_HOOK` | 0.20, 0.50 |
| `LUG_W` | 1.6 (was 1.2) |
| `HANG_MIN` | 1.6, new, for the check |

Keep `SNAP_RELIEF_TOP` (rename `SNAP_TAPER_Z0`), `SNAP_LEN`, `NUB_*`, `TOE_W`. `TOE_Z0` uses `BOARD_RIM` (plan A).

## 3. parts.py

- `bezel()`: replace the toe `box` with a `prism_x` of the four points above; nub code stays. Lug and gusset root = `snap_faces()[1] - SNAP_ROOT_T`.
- `_snap_leg()`: outer side as now, with `j0 = BOARD_RIM + 0.1`. Inner side: `lo - SNAP_LOW_T` from the tip up to `SNAP_TAPER_Z0`, then straight to `hi - SNAP_ROOT_T` at `BEZEL_Z0 - SNAP_GUSSET`, then the 45 degree gusset. Put the gusset in this profile and delete the separate prism.
- `base()`: no new code; toe and snap pockets follow the parameters.

## 4. Checks

| Check | Pass |
|---|---|
| Toe section at 5 heights, X and Y | both >= `HANG_MIN` |
| Lug section | both >= `HANG_MIN` |
| Toe to glass, seated | >= 0.8 (0.6 slide + 0.2) |
| Toe to PCB, to button | >= 0.4, >= 0.2 |
| Existing toe insertion, tilt 0 and 10 | path found |
| Existing snap window, both board cases | >= 0.2 |
| Existing swing, body swing | clears; <= 0.05 mm3 |
| Hook, nub engagement | >= 0.30, >= 0.50 |
| Snap strain by integrating the taper | <= 1.0 at the needed deflection, WARN above |
| Bezel to S6, S7 lid bosses | >= 0.45 |

Rewrite `snap_strain` and the root gusset probe. Move the fixed Z 14.5 and 9.5 wall probes onto the pocket heights.

**Run now** (`b_final.py`, `b_strain.py` in `C:/Users/trevo/AppData/Local/Temp/claude/s/197813866569/scratchpad/print2`): the full geometry above, at print 1 heights, whose relations plan A keeps. One valid solid, 0.86 cm3; overlap with base and board 0; both insertion searches pass; window 0.40 and 0.22; swing needs 0.50; body swing 0; front lift stopped. **Not run:** plan A's raised geometry, pins, overhangs.

## 5. Reconcile

- **Plan A:** its toe zone (17.2:22.2) matches. Its supports clear the wider snap pocket. If the step is dropped, this plan fails and needs a new front hook.
- **Header joints, new conflict:** the toe now extends over the PCB directly above the pin rows. Clearance is 0.4 at the front, rising behind. If the rows reach the USB end, solder joints on the display side could touch it. Add a joint dummy (1.5 tall, assumed) to plan A's pins and check it.
- **Plan C:** S7 centre at LX1 - 4.3 keeps its boss 0.5 from the bezel, so no bezel notch. X values here follow its 8.1 shift.
- **Battery:** the recorded reply reads "0.9mm"; plans use 9.0. Confirm before printing.

## 6. Risks

- Glass start (6.66 from the PCB edge), buttons and top solder joints are unmeasured. Below 5.6 the toe root must shorten.
- Snap window is 0.22 with the board fully back; print tolerance could use that up.
- Stresses are smooth beam estimates.
- Print `coupon_b2` and the bezel first; snap 10 times. Ask the owner whether the old leg survived. `BEZEL_SCREWS` remains the fallback.
