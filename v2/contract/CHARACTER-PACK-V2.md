# CharacterPack v2: the play card

Status: design round 1, 2026-12-24. Specification only. Nothing here is built or tested. Sizes marked "measured" were computed from the worked example with a scratch encoder; sizes marked "estimate" are arithmetic. This file and `TRANSFER-PROTOCOL.md` are the one contract shared by the firmware and web app teams.

Thesis: the device stores two small, separate objects. The PACK says what the character is and how rests work. The PLAY STATE says what has happened at the table. A re-push replaces the first and never silently touches the second.

## 1. Model and rules of the format

### 1.1 Two objects

| Object | Written by | Changes when | Size (Mara Vale, measured) | Hard cap |
|---|---|---|---|---|
| PACK | Web app only | The player edits the sheet | 392 bytes | 4096 bytes |
| PLAY STATE | Device at the table; web app only by explicit user choice | Every damage, heal, spend or rest | 22 bytes fresh, 41 bytes mid-session | 256 bytes |

The device never edits a PACK. It stores the bytes exactly as received and returns the same bytes on read-back, so the CRC32 of a read-back PACK equals the CRC32 of the push. This also means fields the firmware does not understand survive a round trip.

### 1.2 Wire encoding: CBOR with integer keys

Recommendation: CBOR (RFC 8949), deterministic encoding, integer map keys.

| Candidate | Mara Vale size (measured) | Verdict |
|---|---|---|
| CBOR, integer keys | 392 bytes | Recommended |
| MessagePack, integer keys | 384 bytes | Rejected |
| Trimmed JSON, numeric string keys | 629 bytes | Rejected as wire form |
| Trimmed JSON, named keys | 752 bytes | Kept as the human file form only |
| v1 fixture JSON as shipped (less content) | 1603 bytes | Reference |

Reasons for CBOR:

1. It is an IETF standard with a written deterministic profile (RFC 8949 section 4.2). Two independent encoders given the same character must produce the same bytes, which is what makes a byte-exact test vector and a stable CRC possible. MessagePack has no equivalent standard profile.
2. MessagePack is 8 bytes smaller here (2 percent). That does not pay for losing point 1.
3. JSON is 1.6 to 1.9 times larger, needs text number parsing and string key matching on the device, and has no byte string type for the character id. At the 20-byte minimum Bluetooth payload every extra 16 bytes is one more radio write.
4. CBOR decoders for small devices and for browsers exist. Lead, unverified: ESP-IDF offers a CBOR component (TinyCBOR based) through its component registry; the firmware team must confirm the component name, licence and flash cost with `idf.py size` before committing. The format is simple enough that a hand-written decoder restricted to this profile is a fallback.
5. Unknown keys can be skipped without understanding them, because every CBOR item carries its own length.

Deterministic profile, binding on both sides:

- Definite lengths only. No indefinite-length items.
- Integers in the shortest form. Map keys are unsigned integers in ascending order with no duplicates.
- Allowed types: unsigned integer, negative integer, byte string, text string, array, map. No floats, no tags, no null, no booleans, no simple values. (Flags are bit fields.)
- Maximum nesting depth 4 (top map, section, list, entry).
- The device rejects anything outside this profile with `E_DECODE` and keeps the last good character.

### 1.3 Human file form

For export, import, bug reports and test fixtures the web app also reads and writes "canonical JSON": the same structure with the names from the tables below in place of integer keys, and `cid` as 16 lowercase hex characters. Canonical JSON is never sent to the device. Converting canonical JSON to CBOR and back must be lossless for every known field. A binary file export is the raw PACK bytes with the extension `.tkpack`.

### 1.4 Text encoding policy

- Allowed characters in every string: U+0020 to U+007E (printable ASCII) and U+00B7 (middle dot). This is the v1 font repertoire as recorded in the v1 schema; I did not re-inspect the font files.
- Strings are CBOR text strings, so they are UTF-8. A middle dot costs 2 bytes (C2 B7). All length limits in this document are in characters, not bytes.
- No control characters, no newlines, no leading or trailing space, no empty strings (omit the field instead).
- The web app owns normalisation before encoding: curly quotes to straight quotes, any dash to hyphen-minus, bullet characters to middle dot, accented Latin letters to their base letter, anything else to `?`. It must show the player the normalised text before the push, so "Zoë" visibly becoming "Zoe" is never a surprise.
- The device rejects malformed UTF-8 (`E_DECODE`) and strings over their limit (`E_PACK_INVALID`). A valid code point outside the repertoire is not a rejection: it is drawn as `?`. This lets a later firmware widen the font without a format change.

### 1.5 Missing values

A missing optional field means "unknown". The device shows `--`. Neither side may substitute zero. A non-caster simply has no `cast` section.

## 2. PACK field table

Top-level map. "Req" marks fields the device needs to accept the pack. The "Worst" column is the largest possible encoded size of that key and value in bytes with ASCII text, by arithmetic; the column total equals the 1242 bytes measured from a synthetic worst-case pack.

| Key | Name | Type | Bounds | Req | Worst | Notes |
|---|---|---|---|---|---|---|
| 0 | `v` | array [major, minor] | major = 2, minor 0 to 255 | yes | 5 | See section 5 |
| 1 | `cid` | byte string | exactly 8 bytes | yes | 10 | Random, made once by the web app when the character is created. Never reused. Binds play state to a character |
| 2 | `rev` | uint | 1 to 4294967295 | yes | 6 | Raised by the web app on every saved edit |
| 3 | `ident` | map | see 2.1 | yes | 71 | |
| 4 | `rules` | map | see 2.2 | no | 21 | If absent the device applies the 2014 preset values in 2.2 |
| 5 | `core` | map | see 2.3 | yes | 22 | |
| 6 | `abil` | array of 6 uint | each 1 to 30 | no | 14 | Order STR, DEX, CON, INT, WIS, CHA |
| 7 | `saves` | array of 6 int | each -30 to 30 | no | 14 | Final save modifier, already including proficiency and items. Same order |
| 8 | `save_prof` | uint bit field | 0 to 63 | no | 3 | Bit 0 STR to bit 5 CHA. Display marker only; the device does no maths with it |
| 9 | `cast` | map | see 2.4 | no | 33 | Absent for non-casters |
| 10 | `res` | array of entries | 0 to 12 entries, see 2.5 | no | 242 | |
| 11 | `hd` | array of [die, max] | 0 to 4 entries; die in {6, 8, 10, 12}, each die once; max 1 to 40 | no | 18 | Hit dice by die size |
| 12 | `quick` | array of entries | 0 to 12 entries, see 2.6 | no | 782 | Quick-reference lines |
| | top map head | | | | 1 | |
| | **Total worst case, ASCII** | | | | **1242** | Measured 2108 if every text character is a middle dot |

Keys 13 to 23 are reserved for future one-byte keys. The hard cap of 4096 bytes leaves about 2 KB above the true worst case for fields added by later minor versions.

### 2.1 `ident`

| Key | Name | Type | Bounds | Req |
|---|---|---|---|---|
| 0 | `name` | text | 1 to 20 chars | yes |
| 1 | `ancestry` | text | 1 to 16 chars | no |
| 2 | `cls` | text | 1 to 24 chars | no |
| 3 | `level` | uint | 1 to 20 (total character level) | no |

`cls` is display text. A multiclass character writes it as the player wants it shown, for example `Ftr 3 / Wiz 2`. The device does no class logic.

### 2.2 `rules`: ruleset flag and rest parameters

The firmware never branches on "2014" or "2024". It runs one rest procedure (section 4) driven only by these numbers. The web app owns the presets.

| Key | Name | Type | Bounds | Meaning |
|---|---|---|---|---|
| 0 | `set` | uint | 2014 or 2024; any other value is shown as `custom` | Label only |
| 1 | `flags` | uint bit field | 0 to 255 | See below |
| 2 | `lr_hp_pct` | uint | 0 to 100 | Percent of max HP that a long rest restores to. 100 means full |
| 3 | `lr_hd_pct` | uint | 0 to 100 | Percent of total hit dice regained on a long rest, rounded down |
| 4 | `lr_hd_min` | uint | 0 to 20 | Minimum hit dice regained on a long rest |
| 5 | `lr_exh` | uint | 0 to 6 | Exhaustion levels removed by a long rest |
| 6 | `exh_max` | uint | 1 to 10 | Highest exhaustion level the device lets the player set |

`flags` bits: bit 0 long rest restores spell slots; bit 1 long rest restores pact slots; bit 2 short rest restores pact slots; bit 3 short rest restores spell slots; bit 4 long rest clears temporary HP; bit 5 hit dice may be spent on a short rest. Bits 6 and 7 are reserved, written as 0 and ignored on read.

Presets the web app ships. These values are from my memory of the rulebooks and are NOT verified this session; check each against the SRD 5.1 and SRD 5.2.1 text before release. Because they live in the pack, a wrong preset is a web app fix with no firmware release.

| Parameter | 2014 preset | 2024 preset |
|---|---|---|
| `flags` | 0x37 (bits 0, 1, 2, 4, 5) | 0x37 |
| `lr_hp_pct` | 100 | 100 |
| `lr_hd_pct` | 50 | 100 |
| `lr_hd_min` | 1 | 1 |
| `lr_exh` | 1 | 1 |
| `exh_max` | 6 | 6 |

The only preset difference I am aware of at this level is hit dice recovery. Most 2014 to 2024 differences land in per-resource reset values (2.5), which is why those are explicit per resource.

### 2.3 `core`

| Key | Name | Type | Bounds | Req |
|---|---|---|---|---|
| 0 | `hp_max` | uint | 1 to 999 | yes |
| 1 | `ac` | uint | 0 to 99 | no |
| 2 | `speed` | uint | 0 to 995, feet | no |
| 3 | `init` | int | -20 to 20 | no |
| 4 | `prof` | uint | 0 to 20 | no |
| 5 | `pp` | uint | 0 to 99 (passive perception) | no |
| 6 | `hd_mod` | int | -20 to 20 | no |

`hd_mod` is the bonus added to each hit die roll (normally the Constitution modifier). It is display help only, for example `d10+3`. The dice are rolled on the table and the player enters the healing with plus.

### 2.4 `cast`

| Key | Name | Type | Bounds |
|---|---|---|---|
| 0 | `dc` | uint | 0 to 99 (spell save DC) |
| 1 | `atk` | int | -20 to 99 (spell attack bonus) |
| 2 | `slots` | array of uint | 1 to 9 elements, each 0 to 99. Element 0 is slot level 1. Trailing zero levels are omitted |
| 3 | `pact` | array [slot_level, max] | slot_level 1 to 9, max 1 to 99. A separate pool, never merged into `slots` |

A multiclass character with both pools carries both `slots` and `pact`.

### 2.5 `res`: resource entries

Each entry is an array `[id, label, max, sr, lr]`.

| Pos | Name | Type | Bounds | Meaning |
|---|---|---|---|---|
| 0 | `id` | uint | 1 to 250, unique within the pack | Stable across revisions of the same character. The web app must never renumber, because spent counts are keyed by it |
| 1 | `label` | text | 1 to 10 chars | Short label for the screen |
| 2 | `max` | uint | 1 to 250 | |
| 3 | `sr` | uint | 0 to 255 | Uses restored by a short rest. 0 none, 1 to 254 that many, 255 all |
| 4 | `lr` | uint | 0 to 255 | Uses restored by a long rest, same coding |

A long rest applies `lr` only; it does not also apply `sr`. A resource that resets on a short rest therefore carries `sr` 255 and `lr` 255. A resource that never resets by rest (a consumable, a daily item at dawn) carries 0 and 0 and is restored by hand. A reader must ignore array elements beyond position 4; later minor versions may append there.

### 2.6 `quick`: quick-reference lines

Each entry is an array `[id, kind, label, detail]` with an optional fifth element `flags`.

| Pos | Name | Type | Bounds | Meaning |
|---|---|---|---|---|
| 0 | `id` | uint | 1 to 250, unique within the pack | Stable across revisions |
| 1 | `kind` | uint | 0 attack, 1 spell, 2 feature, 3 note | Unknown values are treated as 3 |
| 2 | `label` | text | 1 to 16 chars | |
| 3 | `detail` | text | 1 to 40 chars | The interface teams decide wrapping. Estimate, unverified: about two lines at the small font on a 170 pixel wide screen |
| 4 | `flags` | uint, optional | 0 to 255 | Bit 0: this line needs concentration. Other bits reserved |

List order is display order. The middle dot is the recommended separator inside `detail`.

### 2.7 Validation the device performs at commit

Structure and bounds as in the tables; required fields present; `res` ids unique; `quick` ids unique; each die size at most once in `hd`; no string outside its limit; total size at most 4096 bytes. Any failure is `E_PACK_INVALID` with the failing top-level key as the detail byte, and the last good character stays active. The web app runs the same checks before it offers the push button, so a device rejection is always a bug in one of the two.

## 3. PLAY STATE

### 3.1 Field table

Same encoding profile. A field that is absent has its default.

| Key | Name | Type | Bounds | Default | Notes |
|---|---|---|---|---|---|
| 0 | `v` | array [major, minor] | major 2 | required | |
| 1 | `cid` | byte string, 8 bytes | | required | Must equal the active pack's `cid` |
| 2 | `pack_rev` | uint | | required | The pack revision this state was last reconciled against |
| 3 | `seq` | uint | 0 to 4294967295 | required | Sequence number, see 3.2 |
| 4 | `hp` | uint | 0 to `hp_max` | required | Current HP |
| 5 | `temp` | uint | 0 to 999 | 0 | Temporary HP |
| 6 | `slots_spent` | array of uint | up to 9 elements, each at most the matching max | all 0 | Element 0 is slot level 1 |
| 7 | `pact_spent` | uint | 0 to pact max | 0 | |
| 8 | `res_spent` | map of id to uint | only non-zero entries; value at most that resource's max | empty | Keyed by resource `id`, not by list position |
| 9 | `hd_spent` | map of die to uint | only non-zero entries | empty | Keyed by die size |
| 10 | `death` | array [successes, failures] | each 0 to 3 | [0, 0] | |
| 11 | `cond` | uint bit field | 32 bits | 0 | See below |
| 12 | `exh` | uint | 0 to `exh_max` | 0 | Exhaustion level |
| 13 | `conc` | uint | 0 none; 1 to 250 the `quick` id being concentrated on; 255 concentrating on something not in the list | 0 | |

Keys 14 to 23 are reserved (candidates noted for later: inspiration, a temporary max HP adjustment). Worst-case encoded size measured at 138 bytes; cap 256.

Condition bits, in the alphabetical order shared by both rulesets: 0 blinded, 1 charmed, 2 deafened, 3 frightened, 4 grappled, 5 incapacitated, 6 invisible, 7 paralyzed, 8 petrified, 9 poisoned, 10 prone, 11 restrained, 12 stunned, 13 unconscious. Bits 14 to 31 are reserved, preserved on read-modify-write and not drawn. Exhaustion is the separate `exh` level, not a bit.

### 3.2 Sequence number

- `seq` starts at 0 when a play state is created.
- The device adds 1 each time it persists a changed play state. Several button presses that are saved together count once.
- The device also adds 1 when it accepts a play state pushed by the web app or reconciles after a pack push.
- `seq` never goes down for a given `cid`. The web app remembers the last `seq` it read for each character and uses it to tell "nothing happened since last sync" from "there is a new session to pull".

### 3.3 What a re-push does to play state

The pusher states a policy with every pack push. There is no implicit overwrite.

| Policy | Wire form (see transfer protocol) | Effect |
|---|---|---|
| KEEP (default) | PACK object, flag bit 0 clear | Same `cid`: play state is kept and reconciled by the rules below. Different `cid`: a fresh play state is created for the new character; the old character and its play state remain in the previous storage slot for rollback |
| RESET | PACK object, flag bit 0 set | Play state is replaced by a fresh one. The web app must ask the player first |
| REPLACE | BUNDLE object: array [PACK, PLAY STATE] | The supplied play state is installed with the pack in one atomic step. The web app must ask the player first |
| State only | PLAY object | Play state replaced without touching the pack. Refused unless `cid` matches and the pusher's base sequence equals the device's current `seq`, or the pusher sets the force flag after asking the player |

Fresh play state: `hp` = `hp_max`, everything else default, `seq` 0.

Reconciliation under KEEP with the same `cid`, applied in this order:

1. HP: if the new `hp_max` is higher than the old, `hp` rises by the difference (a level-up should not look like damage). If it is lower, `hp` = min(`hp`, new `hp_max`).
2. Slots, pact, resources, hit dice: spent = min(spent, new max). Spent counts for ids or dice that no longer exist are dropped. New ids start unspent.
3. `conc`: reset to 0 if it names a `quick` id that no longer exists.
4. `exh` = min(`exh`, new `exh_max`). `temp`, `death`, `cond` unchanged.
5. `pack_rev` = new `rev`; `seq` + 1.

## 4. Rest procedure (fixed, driven by `rules`)

This is the whole of the device's rules knowledge. Everything else is a number the player changes by hand.

Short rest: for each resource, spent decreases by its `sr` amount (255 means to zero), not below zero. If flag bit 2, pact spent = 0. If flag bit 3, all slots spent = 0. HP, temp HP, hit dice, conditions, death saves and concentration are not changed by the rest itself. If flag bit 5, the interface may offer "spend a hit die", which adds 1 to `hd_spent` for the chosen die; the healing is entered by the player.

Long rest: `hp` = max(`hp`, floor(`hp_max` x `lr_hp_pct` / 100)). If flag bit 4, `temp` = 0. If flag bit 0, all slots spent = 0. If flag bit 1, pact spent = 0. Each resource's spent decreases by its `lr` amount. Hit dice regained = max(`lr_hd_min`, floor(total hit dice x `lr_hd_pct` / 100)), limited to the number spent, returned to the largest die size first. `exh` decreases by `lr_exh`, not below 0. `death` = [0, 0]. `conc` = 0. Conditions are not changed.

Fixed behaviour, not parameterised (the same in both rulesets as far as I know; unverified): `death` resets to [0, 0] whenever `hp` goes from 0 to above 0. Returning hit dice largest-first is a device simplification; the rules let the player choose, and the player can correct it by hand.

## 5. Versioning and unknown fields

- `v` is [major, minor]. This document defines 2.0. v1 packs (compiled-in headers) are not accepted over the air; the web app converts v1 JSON to v2.
- Major differs from what the device supports: reject with `E_PACK_VERSION`, keep the last good character. The web app reads the device's supported major in the handshake and should refuse earlier with a clear message.
- Minor higher than the device knows: accept. Unknown map keys are skipped, extra trailing array elements are ignored, unknown flag bits are ignored, unknown `kind` values are shown as notes. Because the device stores the pack bytes unmodified, unknown content survives read-back.
- A minor version may only add optional keys, append optional array elements, or assign reserved bits. Changing the meaning, type or bounds of anything existing requires a new major.
- Play state: the device must preserve unknown keys and reserved bits when it rewrites a play state it was given, as far as it can. A device that cannot (fixed struct storage) must set them to default and that limitation must be stated in the firmware notes. This is a known soft spot; the firmware team should say which way they go.

## 6. Worked example: Mara Vale

Synthetic character. Elf Eldritch Knight 4, 40 HP, AC 18, 2024 preset. Ability scores were chosen to agree with the v1 fixture's modifiers (longsword +6, saves STR +6, CON +5, WIS +1, Arcana +5, Stealth +2, passive perception 13). The Second Wind counts (3 uses, one back on a short rest) are my recollection of the 2024 fighter and are unverified; they are here because they exercise the "amount restored" field.

Canonical JSON form (752 bytes minified, measured):

```json
{
  "v": [2, 0],
  "cid": "4d41524156414c45",
  "rev": 7,
  "ident": {"name": "Mara Vale", "ancestry": "Elf", "cls": "Eldritch Knight", "level": 4},
  "rules": {"set": 2024, "flags": 55, "lr_hp_pct": 100, "lr_hd_pct": 100, "lr_hd_min": 1, "lr_exh": 1, "exh_max": 6},
  "core": {"hp_max": 40, "ac": 18, "speed": 30, "init": 2, "prof": 2, "pp": 13, "hd_mod": 3},
  "abil": [18, 14, 16, 16, 12, 8],
  "saves": [6, 2, 5, 3, 1, -1],
  "save_prof": 5,
  "cast": {"dc": 13, "atk": 5, "slots": [3]},
  "res": [[1, "2nd Wind", 3, 1, 255], [2, "Surge", 1, 255, 255]],
  "hd": [[10, 4]],
  "quick": [
    [1, 0, "Longsword", "+6 · 1d8+4 slash · 5 ft"],
    [2, 0, "Handaxe", "+6 · 1d6+4 slash · 20/60"],
    [3, 2, "Second Wind", "Bonus · heal 1d10+4"],
    [4, 1, "Shield", "React · +5 AC to next turn"],
    [5, 1, "Magic Missile", "120 ft · 3 darts 1d4+1"],
    [6, 1, "Fire Bolt", "120 ft · +5 · 1d10 fire"]
  ]
}
```

Encoded PACK: 392 bytes, CRC32 `0x079CC3CE` (measured with a scratch encoder written to this profile; an independent encoder must reproduce it before the vector is trusted).

```
ad0082020001484d41524156414c45020703a400694d6172612056616c650163
456c66026f456c647269746368204b6e69676874030404a7001907e801183702
186403186404010501060605a7001828011202181e03020402050d0603068612
0e10100c080786060205030120080509a3000d01050281030a82850168326e64
2057696e64030118ff85026553757267650118ff18ff0b81820a040c86840100
694c6f6e6773776f726478192b3620c2b7203164382b3420736c61736820c2b7
20352066748402006748616e64617865781a2b3620c2b7203164362b3420736c
61736820c2b72032302f36308403026b5365636f6e642057696e6474426f6e75
7320c2b7206865616c20316431302b3484040166536869656c64781b52656163
7420c2b7202b3520414320746f206e657874207475726e8405016d4d61676963
204d697373696c657731323020667420c2b72033206461727473203164342b31
840601694669726520426f6c74781931323020667420c2b7202b3520c2b72031
6431302066697265
```

Where the 392 bytes go (measured, key byte included):

| Section | Bytes |
|---|---|
| map head | 1 |
| `v` | 4 |
| `cid` | 10 |
| `rev` | 2 |
| `ident` | 37 |
| `rules` | 21 |
| `core` | 18 |
| `abil` | 8 |
| `saves` | 8 |
| `save_prof` | 2 |
| `cast` | 9 |
| `res` | 30 |
| `hd` | 5 |
| `quick` (6 lines) | 237 |
| **Total** | **392** |

Sum check: 1 + 4 + 10 + 2 + 37 + 21 + 18 + 8 + 8 + 2 + 9 + 30 + 5 + 237 = 392. Quick-reference text is 60 percent of the pack. All the numbers a play screen needs fit in 155 bytes.

Play states for Mara Vale:

| State | Content | Bytes | CRC32 | Hex |
|---|---|---|---|---|
| Fresh | `seq` 0, `hp` 40 | 22 | `0xC6F4E585` | `a50082020001484d41524156414c4502070300041828` |
| Mid-session | `seq` 23, `hp` 27, `temp` 5, 2 first-level slots spent, 2nd Wind 1 spent, Surge 1 spent, one d10 spent, poisoned | 41 | `0x1F75FE17` | `aa0082020001484d41524156414c450207031704181b050506810208a20101020109a10a010b190200` |

Canonical play state rule, so that two encoders agree byte for byte: an encoder omits every optional key whose value equals its default, omits zero entries from `res_spent` and `hd_spent`, and trims trailing zeros from `slots_spent` (omitting the key if nothing is left). A decoder must still accept explicit defaults.
