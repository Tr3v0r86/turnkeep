# Astra UI: Clutch

**Hold to count in fives. Squeeze the other button to count in ones. Release to apply.**

Clutch borrows the idea of changing gears. The first thumb chooses damage or healing. The second thumb changes the counting speed without changing direction. A player can enter 23 damage with two physical presses, see exactly what will happen and undo the entire transaction.

The character stays visible throughout.

## 1. Interaction grammar

L is minus. R is plus. All timings are milliseconds, sampled every 20 ms.

| State | Tap L / R | Hold L / R | Hold-repeat | Both tap | Both hold |
|---|---|---|---|---|---|
| Main | Damage 1 / Heal 1 | Start signed preview | Advance in fives | Open Kit | Open Rest |
| HP preview | Release applies | Continue counting | +5 magnitude | Late second press engages fine counting | Continue fine counting |
| Fine counting | Either release applies | Maintain direction | +1 magnitude | Already engaged | Stop at fourth extra unit |
| Kit | Spend slot / Spend resource | Undo / Set temp HP | None | Cancel | Cancel |
| Temp HP | Clear / Set 1 | Cancel / Start amount preview | Same counting as HP | Cancel | Cancel |
| Rest | Confirm short / Confirm long | Cancel | None | Cancel | Cancel |
| Death saves | Failure / Success | Undo / Heal preview | Healing uses HP grammar | Kit | Rest |
| Low battery | Inherit underlying state | Inherit | Inherit | Inherit | Inherit |
| Bluetooth transfer | Ignore | Cancel transfer | None | Ignore | Ignore |
| Sleep | Wake only | Wake only | None | Wake only | Wake only |

**Timing rules**

- Single tap releases before 400 ms. Single hold begins at 400 ms, displaying 1. At 900 ms display 5, then advance by 5 every 500 ms.
- Pressing the opposite button during a preview immediately adds one, then another every 360 ms. Stop before the next multiple of five. Preserve the original direction.
- Simultaneous presses within 100 ms form a chord. Release before 900 ms opens Kit. Holding through 900 ms opens Rest on release. Chords never repeat.
- A second press between 100 and 400 ms cancels the gesture. Require both buttons released for 100 ms before accepting another gesture.
- All previews commit once on release. Other holds fire once at 400 ms. Kit and Rest cancel after 8,000 ms idle.

The distinction is physical. **Starting together means commands. Adding a thumb later means precision.** Rest never competes with single-button repeat.

## 2. Main screen

Each character cell represents 10 × 10 px. The frame is 17 columns by 32 rows.

```text
+---------------+
| AC 17    [##] |
|               |
|---------------|
|               |
|   #  #  ####  |
|   #  #     #  |
|   #  #     #  |
|   #  #     #  |
|   ####  ####  |
|      #  #     |
|      #  #     |
|      #  #     |
|      #  ####  |
|               |
| MAX 58 TEMP 3 |
|               |
|---------------|
|               |
| SLOTS     2/3 |
|               |
|---------------|
|               |
| KI        3/4 |
|               |
|---------------|
| BOTH TAP KIT  |
|      HOLD REST|
|               |
|  -         +  |
|               |
+---------------+
```

| Vertical band | Height | Typography |
|---|---:|---|
| AC and battery | 40 px | Plex Sans Bold 28 |
| Current HP | 110 px | New condensed numerals 100 |
| Maximum and temporary HP | 30 px | Plex Sans Bold 22 |
| Spell slots | 40 px | Plex Sans Bold 28 |
| Class resource | 40 px | Plex Sans Bold 28 |
| Gesture hints | 30 px | Plex Sans Bold 22, alternating hints |
| Minus and plus | 30 px | Plex Sans Bold 28 |

The diagram shows both alternating hints together for reference. Total height is 320 px.

Warm ivory on near-black, amber AC, cyan temporary HP. During adjustment, the hero becomes projected HP. The resource bands become a signed amount and a five-segment counting indicator. Each coarse step fills the first segment. Fine counting lights the remaining four.

Use explicit `DAMAGE` and `HEAL` labels alongside colour.

## 3. Other states

- **Kit** shows two large choices, slot and class resource, with hold labels for Undo and Temp.
- **Temp HP** replaces the existing temporary pool using the same counting gesture.
- **Rest** previews both recovery outcomes. L confirms short, R confirms long. Recovery rules come from the character pack. Exact rules are unknown.
- **Zero HP** replaces resources with three success and three failure markers. Healing restores the normal display.
- **Low battery** replaces the battery icon with amber `LOW`. Threshold unknown pending measurement.
- **Bluetooth** shows character name and transfer percentage. Retain the previous character until validation succeeds.
- **Sleep** follows 120,000 ms of inactivity outside transfers and previews. Save first, blank the display, consume the wake press.
- **Save failure** restores the complete previous state and displays `NOT SAVED`.

## 4. Press counts

Physical button depressions include both sides of a chord. Holding and releasing count once.

| Action | Sequence | Presses |
|---|---|---:|
| Take 7 | Hold L to 5, squeeze R to 7 | **2** |
| Take 23 | Hold L to 20, squeeze R to 23 | **2** |
| Heal 5 | Hold R to 5 | **1** |
| Spend slot | Both tap, L tap | **3** |
| Short rest | Both hold, L tap | **3** |
| Long rest | Both hold, R tap | **3** |
| Undo | Both tap, L hold | **3** |

Seven damage falls from nine presses to two. Twenty-three falls from 25 to two. The trade-off is approximately 3.5 seconds of attention for 23 damage.

## 5. Firmware changes and validation

| File | Required changes |
|---|---|
| `button_filter.c/h` | Rewrite `button_filter_sample()` and `reset_press()` for chord classification, late overlap, repeat and release events. Remove the sleep chord. |
| `bsp_buttons.c/h` | Extend `btn_task()` and event enums to forward the new gestures. |
| `main_character.c` | Change `app_main()` to portrait. Replace navigation mappings in `on_btn()`. Schedule idle `sleep_now()`. Physical button mapping needs verification. |
| `bsp_display.c/h` | Set 170 × 320 resolution and verify portrait offsets in `bsp_display_init()`. |
| `character_app.c` | Replace `render_home()`, `render_editor()`, `on_turn()`, `on_commit()` and `on_back()` with the gesture state machine. Extend `load()` and `persist()`. Make `mutate()` restore the entire undo snapshot on failure. |
| `character_core.c/h` | Extend `character_state_t`. Add `character_short_rest()` and `character_death_save()`. Parameterise `character_long_rest()`. Retain damage, healing and undo reducers. |
| `trevos_theme.h` | Declare a new 100 px condensed digit font. Existing maximum is 72 px. Add generated font to both builds. |

Battery sensing and Bluetooth require new services.

**Three simulator risks**

1. **Accidental gear changes.** Extend `sim_buttons.c` to replay timed raw samples through the actual filter. Sweep every timing boundary ±20 ms and verify exactly one mutation.
2. **Overshooting damage.** Run repeated 7, 23 and 47 damage trials with human testers. Measure error rate and completion time. Target 95% first-attempt accuracy.
3. **Distance legibility.** Use `SIM_SHOT` at 170 × 320, displayed at physical size in dim light. Test three-digit HP, temporary HP and adjustment recognition at 70 cm.

These are proposed tests. Clutch remains unbuilt and untested.