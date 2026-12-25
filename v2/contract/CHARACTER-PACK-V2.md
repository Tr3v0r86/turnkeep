# CharacterPack v2: the play card

Status: contract round 2, 2026-12-24. This file is the implementation contract; it applies the web app review (C1 to C14) and the interface review (A3, A7). Round 3 (2026-12-25, `ROUND3-SPEC.md`) adds play state key 14, minor version 1 and the concentration rules. Nothing here has run on a device or a radio. Hex, sizes and CRCs were computed with a scratch encoder; the 392-byte PACK was also reproduced by an independent reviewer. `TRANSFER-PROTOCOL.md` moves these objects; `VECTORS.md` lists the golden files. Where the older concept documents (`ui/ledger/SPEC.md`, `webapp/*/ARCHITECTURE.md`) differ, the three contract files win.

Thesis: the device stores two small, separate objects. The PACK says what the character is and how rests work. The PLAY STATE says what has happened at the table. A re-push replaces the first and never silently touches the second.

## 1. Model and rules of the format

### 1.1 Two objects

| Object | Written by | Changes when | Size (Mara Vale, measured) | Hard cap |
|---|---|---|---|---|
| PACK | Web app only | The player edits the sheet | 392 bytes | 4096 bytes |
| PLAY STATE | Device at the table; web app only by explicit user choice | Every damage, heal, spend or rest | 22 bytes fresh, 41 bytes mid-session | 256 bytes |

The PACK is the play card. The web app's full sheet (skills, notes, spell lists, overrides) is a separate, app-private record that never reaches the device.

The device never edits a PACK. It stores the bytes exactly as received and returns the same bytes on read-back, so the CRC32 of a read-back PACK equals the CRC32 of the push. This also means fields the firmware does not understand survive a round trip.

### 1.2 Wire encoding: CBOR with integer keys

Decided: CBOR (RFC 8949), deterministic encoding, integer map keys.

| Candidate | Mara Vale size (measured) | Verdict |
|---|---|---|
| CBOR, integer keys | 392 bytes | Chosen |
| MessagePack, integer keys | 384 bytes | Rejected |
| Trimmed JSON, numeric string keys | 629 bytes | Rejected as wire form |
| Trimmed JSON, named keys | 752 bytes | Kept as the human file form only |
| v1 fixture JSON as shipped (less content) | 1603 bytes | Reference |

Reasons for CBOR:

1. It is an IETF standard with a written deterministic profile (RFC 8949 section 4.2). Two independent encoders given the same character must produce the same bytes, which is what makes a byte-exact test vector and a stable CRC possible. MessagePack has no equivalent standard profile.
2. MessagePack is 8 bytes smaller here (2 percent). That does not pay for losing point 1.
3. JSON is 1.6 to 1.9 times larger, needs text number parsing and string key matching on the device, and has no byte string type for the character id. At the 20-byte minimum Bluetooth payload every extra 16 bytes is one more radio write.
4. The format is simple enough for a hand-written encoder in the web app and a hand-written decoder in the firmware, both restricted to the profile below. No CBOR library is required.
5. Unknown keys can be skipped without understanding them, because every CBOR item carries its own length.

Deterministic profile, binding on both sides:

- Definite lengths only. No indefinite-length items.
- Integers and all lengths in the shortest form. Map keys are unsigned integers in ascending order with no duplicates.
- Allowed types: unsigned integer 0 to 4294967295, negative integer down to -2147483648, byte string, text string, array, map. No floats, tags, null, booleans or simple values. Flags are bit fields.
- Nesting depth at most 4, counted from the object's own top map as 1. In a BUNDLE the outer array is not counted.
- The object is exactly one CBOR item. Trailing bytes are an error.
- Text strings are well-formed UTF-8 (no overlong forms, no surrogates).
- The profile applies to the whole object, unknown keys and their values included. Any breach is `E_DECODE` and the last good character stays.

Encoder choices, so that two encoders agree byte for byte:

- Omit an optional field whose value is unknown. Omit `res`, `hd` and `quick` when they have no entries, and `cast` when it would be empty.
- `rules` is always written by the web app, with all seven keys.
- `cast.slots` drops trailing zero levels; if nothing is left the key is omitted. `cast.pact` is omitted when there is no pact pool.
- `hd` is ordered by die size, largest first. `res` and `quick` keep the player's order.
- `quick` element 4 (`flags`) is omitted when it is 0.
- The decoder does not check these choices; it accepts any order of `hd` and any explicit default.

### 1.3 Human file form

For export, import, bug reports and test fixtures the web app also reads and writes "canonical JSON": the same structure with the names from the tables below in place of integer keys, and `cid` as 16 lowercase hex characters. Canonical JSON is never sent to the device. Converting canonical JSON to CBOR and back must be lossless for every known field. A binary file export is the raw PACK bytes with the extension `.tkpack`.

### 1.4 Text encoding policy

- Allowed characters in every string: U+0020 to U+007E (printable ASCII) and U+00B7 (middle dot). This is the v1 font repertoire as recorded in the v1 schema; I did not re-inspect the font files.
- Strings are CBOR text strings, so they are UTF-8. A middle dot costs 2 bytes (C2 B7). All length limits in this document are in characters, not bytes.
- No control characters, no newlines, no empty strings (omit the field instead). The web app also removes leading and trailing spaces; the device does not check that.
- The web app owns normalisation before encoding: curly quotes to straight quotes, any dash to hyphen-minus, bullet characters to middle dot, accented Latin letters to their base letter, anything else to `?`. It never truncates silently: a string over its limit blocks the push with a message naming the field. It must show the player the normalised text before the push, so "Zoë" visibly becoming "Zoe" is never a surprise.
- The device rejects malformed UTF-8 (`E_DECODE`) and strings that are empty, over their limit or contain U+0000 to U+001F or U+007F (`E_PACK_INVALID`). A valid code point outside the repertoire is not a rejection: it is drawn as `?`. This lets a later firmware widen the font without a format change.

### 1.5 Missing values

A missing optional field means "unknown". The device shows `--`. Neither side may substitute zero. A non-caster simply has no `cast` section.

## 2. PACK field table

Top-level map. "Req" marks fields the device needs to accept the pack. The "Worst" column is the largest possible encoded size of that key and value in bytes with ASCII text, by arithmetic; the column total equals the 1242 bytes measured from a synthetic worst-case pack.

| Key | Name | Type | Bounds | Req | Worst | Notes |
|---|---|---|---|---|---|---|
| 0 | `v` | array [major, minor] | major = 2, minor 0 to 255 | yes | 5 | See section 5 |
| 1 | `cid` | byte string | exactly 8 bytes | yes | 10 | Random (Web Crypto), made once by the web app when the character is created. Never reused. Binds play state to a character |
| 2 | `rev` | uint | 1 to 4294967295 | yes | 6 | Raised when a pack with different bytes is first pushed or exported, not on every edit. New value = 1 + the highest `rev` this app knows for the `cid`, including the one read from the box |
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

`set` is bounded 0 to 65535. If `rules` is present but a key is missing, that key alone takes its 2014 preset value.

`flags` bits: bit 0 long rest restores spell slots; bit 1 long rest restores pact slots; bit 2 short rest restores pact slots; bit 3 short rest restores spell slots; bit 4 long rest clears temporary HP; bit 5 hit dice may be spent on a short rest. Bits 6 and 7 are reserved, written as 0 and ignored on read.

Presets the web app ships; a new character starts on 2014. They are numbers the player can edit, not rules text, and the app bundles no text beyond SRD 5.1 (CC-BY-4.0). The values are from memory of the rulebooks and are NOT verified this session; check the 2014 column against SRD 5.1 before release, and label the 2024 column "check with your table" until someone has checked it. Because they live in the pack, a wrong preset is a web app fix with no firmware release.

| Parameter | 2014 preset | 2024 preset |
|---|---|---|
| `flags` | 0x37 (bits 0, 1, 2, 4, 5) | 0x37 |
| `lr_hp_pct` | 100 | 100 |
| `lr_hd_pct` | 50 | 100 |
| `lr_hd_min` | 1 | 1 |
| `lr_exh` | 1 | 1 |
| `exh_max` | 6 | 6 |

The only known preset difference at this level is hit dice recovery. Most 2014 to 2024 differences land in per-resource reset values (2.5), which is why those are explicit per resource.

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
| 3 | `detail` | text | 1 to 40 chars | The Ledger interface does not draw quick lines in version 2.0; the device stores and returns them |
| 4 | `flags` | uint, optional | 0 to 255 | Bit 0: this line needs concentration. Other bits reserved |

List order is display order. The middle dot is the recommended separator inside `detail`.

### 2.7 Validation the device performs at commit

Order, so that every implementation reports the same first error:

1. The whole object parses under the profile (1.2), else `E_DECODE`, detail 0.
2. `v` is present and an array of at least two uints, else `E_PACK_INVALID` detail 0. Major is 2, else `E_PACK_VERSION` detail 2.
3. Top-level keys 1 to 12 in ascending order: required and missing, wrong type, wrong array length, or any bound broken inside that section gives `E_PACK_INVALID` with that top-level key as the detail byte. `res` ids unique, `quick` ids unique, each die at most once in `hd`.

`abil` and `saves` have exactly 6 elements. Elements beyond those documented in `v`, `res`, `hd` and `quick` entries and in `pact` are ignored. Object size is checked at BEGIN. The last good character stays active on any failure. The web app runs the same checks before it offers the push button, so a device rejection is always a bug in one of the two.

## 3. PLAY STATE

### 3.1 Field table

Same encoding profile. A field that is absent has its default.

| Key | Name | Type | Bounds | Default | Notes |
|---|---|---|---|---|---|
| 0 | `v` | array [major, minor] | major 2 | required | |
| 1 | `cid` | byte string, 8 bytes | | required | Must equal the active pack's `cid` |
| 2 | `pack_rev` | uint | 1 to 4294967295 | required | The pack revision this state was last reconciled against. Ignored in a pushed state; the device writes the active `rev` |
| 3 | `seq` | uint | 0 to 4294967295 | required | Sequence number, see 3.2. Ignored in a pushed state; the device assigns its own |
| 4 | `hp` | uint | 0 to `hp_max` | required | Current HP |
| 5 | `temp` | uint | 0 to 999 | 0 | Temporary HP |
| 6 | `slots_spent` | array of uint | up to 9 elements, each at most the matching max | all 0 | Element 0 is slot level 1 |
| 7 | `pact_spent` | uint | 0 to pact max | 0 | |
| 8 | `res_spent` | map of id to uint | only non-zero entries; value at most that resource's max | empty | Keyed by resource `id`, not by list position |
| 9 | `hd_spent` | map of die to uint | only non-zero entries | empty | Keyed by die size |
| 10 | `death` | array [successes, failures] | each 0 to 3 | [0, 0] | |
| 11 | `cond` | uint bit field | 32 bits | 0 | See below |
| 12 | `exh` | uint | 0 to `exh_max` | 0 | Exhaustion level |
| 13 | `conc` | uint | 0 none; 1 to 250 the `quick` id being concentrated on; 255 concentrating on something not in the list | 0 | Editable on the box: on writes 255, off writes 0; a value 1 to 250 counts as on |
| 14 | `ini` | int | -20 to 60 | absent, meaning none | Tonight's initiative. 0 is a real value |

Keys 15 to 23 are reserved (candidates noted for later: inspiration, a temporary max HP adjustment). Worst-case encoded size measured at 138 bytes without key 14, which adds at most 3; cap 256.

A pushed play state is validated like a pack: profile first (`E_DECODE`), then `v` (`E_PACK_VERSION`), then `cid` (`E_CID_MISMATCH`), then keys 2 to 14 in order against this table and the pack it will run on. A value over its bound, or an id or die the pack does not have, is `E_PACK_INVALID` with detail 0x80 + key. The device does not clamp a pushed state.

Canonical play state: an encoder omits every optional key whose value equals its default, omits zero entries from `res_spent` and `hd_spent`, and trims trailing zeros from `slots_spent` (omitting the key if nothing is left). `death` is written whole when either count is non-zero. A decoder accepts explicit defaults.

`cond` and `exh` are carried and preserved but not editable in the Ledger interface of version 2.0; `conc` and `ini` are editable (Tools page).

An encoder that writes key 14 writes `v` minor 1 or higher. Without key 14 it writes the minor it was given, so earlier golden files keep their bytes. An old app drops the key on reading and never pushes a play state; old firmware skips it. Reference state `play/mid-ini` (`play/mid` with `conc` 255 and `ini` 17, `v` [2, 1]): 46 bytes, CRC32 `0xB05020AB`. The undo history, a pending number and the current screen are device-private and are not in the play state.

Condition bits, in the alphabetical order shared by both rulesets: 0 blinded, 1 charmed, 2 deafened, 3 frightened, 4 grappled, 5 incapacitated, 6 invisible, 7 paralyzed, 8 petrified, 9 poisoned, 10 prone, 11 restrained, 12 stunned, 13 unconscious. Bits 14 to 31 are reserved, preserved on read-modify-write and not drawn. Exhaustion is the separate `exh` level, not a bit.

### 3.2 Sequence number and storage epoch

`seq` answers one question for the web app: has anything happened on this box since I last read it. It never restarts.

- The device keeps one counter for the whole box, not one per character. `seq_high` is the larger `seq` of the two stored play states, worked out at boot; 0 on an empty box.
- Every time the device stores a new or changed play state it writes `seq` = `seq_high` + 1. That covers a play save, a rest, an undo, a fresh state, a reconciliation, an accepted PLAY or BUNDLE, and a rollback. Several button presses saved together count once.
- So the first play state on an empty box has `seq` 1, and `seq` 0 always means "no character".
- A pack push that changes nothing (3.3, identical pack) does not raise it.
- `epoch` is a random non-zero 16-bit number stored beside the characters. It is drawn when the character storage is created or erased, and drawn again if the device ever finds a stored play state unreadable, because then it cannot know the highest `seq` it issued. HELLO_ACK carries it.
- The web app remembers (`epoch`, `cid`, `rev`, `seq`) per character per box. Same `epoch`, `cid` and `seq` means nothing to pull. A different `epoch` means another box or an erased one: remembered values do not apply.

### 3.3 What a push does to play state

The pusher states a policy with every push. There is no implicit overwrite.

| Policy | Wire form | Effect | Device prompt |
|---|---|---|---|
| Identical | PACK, no RESET, bytes equal to the active PACK | Nothing is written, `seq` unchanged, rollback slot untouched, success reported with the "unchanged" bit | No |
| KEEP (default) | PACK, RESET clear, same `cid` | Play state kept and reconciled below | Only if the push is lossy, or `rev` is not higher than the active one |
| KEEP, other character | PACK, RESET clear, different `cid` | Fresh play state. The old character and its state move to the rollback slot | Yes, if a character was active |
| RESET | PACK, RESET set | Fresh play state | Yes, if a character was active |
| REPLACE | BUNDLE: array [PACK, PLAY STATE], equal `cid` in both | Both installed in one atomic step | Yes, if a character was active |
| State only | PLAY | Play state replaced, pack untouched. `cid` must match the active pack | Yes |

Pushing back a character that sits in the rollback slot still gives it a fresh play state; ROLLBACK is the way to return to its old one.

Fresh play state: `hp` = `hp_max`, everything else default (no `ini`), `pack_rev` = the pack's `rev`, `seq` = next.

Reconciliation under KEEP with the same `cid`, in this order. It works on damage taken, so a mistyped maximum that is corrected later returns the same HP.

1. HP. If old `hp` is 0, it stays 0. Otherwise `hp` = new `hp_max` - (old `hp_max` - old `hp`). If that is below 1, `hp` = 1 and the push is lossy.
2. Slots, pact, resources, hit dice: spent = min(spent, new max). A lowered spent count, or a non-zero count dropped because its id or die no longer exists, makes the push lossy. New ids start unspent.
3. `exh` = min(`exh`, new `exh_max`); lowering it makes the push lossy.
4. `conc` becomes 0 if it names a `quick` id that no longer exists. Not lossy.
5. `temp`, `death`, `cond`, `ini` unchanged. `pack_rev` = new `rev`. `seq` = next.

Examples from Mara Vale at 27 of 40: new maximum 48 gives 35; 400 gives 387 and back to 40 gives 27; 20 gives 7; 10 gives 1 and a prompt.

## 4. Rest procedure and fixed arithmetic

This is the whole of the device's rules knowledge. Everything else is a number the player changes by hand.

Short rest: for each resource, spent decreases by its `sr` amount (255 means to zero), not below zero. If flag bit 2, pact spent = 0. If flag bit 3, all slots spent = 0. HP, temp HP, hit dice, conditions, death saves and concentration are not changed by the rest itself. If flag bit 5, the interface may offer "spend a hit die", which adds 1 to `hd_spent` for the chosen die; the healing is entered by the player.

Long rest: `hp` = max(`hp`, floor(`hp_max` x `lr_hp_pct` / 100)). If flag bit 4, `temp` = 0. If flag bit 0, all slots spent = 0. If flag bit 1, pact spent = 0. Each resource's spent decreases by its `lr` amount. Hit dice regained = max(`lr_hd_min`, floor(total hit dice x `lr_hd_pct` / 100)), limited to the number spent, returned to the largest die size first. `exh` decreases by `lr_exh`, not below 0. `death` = [0, 0]. `conc` = 0. Conditions are not changed.

Both rests remove `ini`. Any change that leaves `hp` at 0 sets `conc` to 0; undo brings it back. When damage n settles while concentrating and `hp` stays above 0, the box shows the save DC, the higher of 10 and floor(n / 2), with n as entered (before temporary HP).

A rest that restores more than was spent stops at zero spent. A long rest with nothing spent regains no hit dice.

Fixed arithmetic, matching the reviewed prototype:

| Action | Effect |
|---|---|
| Damage n | `temp` drops first, the rest comes off `hp`, floor 0 |
| Heal n | `hp` = min(`hp_max`, `hp` + n) |
| Temp HP n | `temp` = max(`temp`, n), cap 999 |
| Spend or restore | Spent count plus or minus 1, held between 0 and max |
| Pass or fail at 0 HP | `death` successes or failures + 1, cap 3 |
| Fail while stable (3 successes) | `death` = [0, 1] |
| Any change that leaves `hp` above 0 | `death` = [0, 0] |

Three failures is dead, else three successes is stable, else 0 HP is dying. Returning hit dice largest-first is a device simplification; the rules let the player choose, and the player can correct it by hand.

## 5. Versioning and unknown fields

- `v` is [major, minor]. This document defines 2.0, and 2.1 for a play state that carries `ini`. v1 packs (compiled-in headers) are not accepted over the air; the web app converts v1 JSON to v2.
- Major differs from what the device supports: reject with `E_PACK_VERSION`, keep the last good character. The web app reads the device's supported major in the handshake and should refuse earlier with a clear message.
- Minor higher than the device knows: accept. Unknown map keys are skipped, extra trailing array elements are ignored, unknown flag bits are ignored, unknown `kind` values are shown as notes. Because the device stores the pack bytes unmodified, unknown content survives read-back.
- A minor version may only add optional keys, append optional array elements, or assign reserved bits. Changing the meaning, type or bounds of anything existing requires a new major.
- Play state: the firmware may hold it in a fixed struct. Decided: unknown top-level keys in a pushed play state are dropped, and all 32 bits of `cond` are kept.

## 6. Worked example: Mara Vale

This is the only Mara Vale. Editor samples, screens, simulator fixtures and tests all use these values; the versions with DC 12, DEX 12 or one Second Wind in older drawings are superseded.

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

Encoded PACK: 392 bytes, CRC32 `0x079CC3CE` (reproduced by three separate scratch encoders).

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
| Fresh, first on an empty box | `seq` 1, `hp` 40 | 22 | `0x7E4882E0` | `a50082020001484d41524156414c4502070301041828` |
| Mid-session | `seq` 23, `hp` 27, `temp` 5, 2 first-level slots spent, 2nd Wind 1 spent, Surge 1 spent, one d10 spent, poisoned | 41 | `0x1F75FE17` | `aa0082020001484d41524156414c450207031704181b050506810208a20101020109a10a010b190200` |

Canonical JSON for a play state uses the names in 3.1, `cid` as hex, and decimal strings as the keys of `res_spent` and `hd_spent`. Mid-session: `{"v":[2,0],"cid":"4d41524156414c45","pack_rev":7,"seq":23,"hp":27,"temp":5,"slots_spent":[2],"res_spent":{"1":1,"2":1},"hd_spent":{"10":1},"cond":512}`.

The second fixture, the synthetic Cleric 3 "Bram Thorn", is in `VECTORS.md` section 3.

## 7. What the Ledger interface reads

| Ledger element | Source |
|---|---|
| Name in the strip | `ident.name`, cut by pixels, not characters |
| Hero, bar, colour bands | `hp`, `core.hp_max`, `temp` |
| First stat cell | "AC" and `core.ac`, or `--` |
| Second stat cell | "DC" and `cast.dc` if present, else "INIT" and `core.init`, else `--` |
| Pools page rows, in order | "Slot 1" to "Slot 9" for each level with max above 0; "Pact" if `pact`; `res` in pack order using `label`; "Hit dice" once per `hd` entry (add the die when there is more than one); UNDO last |
| Main screen pools | The first two rows that are slots, pact or `res` |
| Rest sheet | The difference between the play state and the section 4 rest run on a copy |
| Dice line on the rest sheet | For each die: left `d` size, plus left times `core.hd_mod`, for example `4d10+12`. Missing `hd_mod` omits the bonus |

There are no separate short labels, stat cells, rest-operation tables or display settings in the pack. The Ledger SPEC section 6 list is replaced by this table.

## 8. Decisions

| # | Decision | Why |
|---|---|---|
| P1 | CBOR with integer keys, deterministic profile, hand-written codecs on both sides | Byte-exact vectors, small, no library risk |
| P2 | One box-wide `seq` counter that never restarts, plus a random storage `epoch` | Fixes C1 for reset, character swap and rollback, and separates two boxes |
| P3 | A box's first play state is `seq` 1; 0 means none | Gives the host an unambiguous "empty" |
| P4 | Reconcile on damage taken; floor 1 for a character who was up; 0 stays 0 | C2. A sheet edit should neither heal, knock out nor revive |
| P5 | Any lossy KEEP asks on the device | C2 |
| P6 | Identical pack is a no-op | C4. A double tap cannot destroy the rollback copy |
| P7 | A push whose `rev` is not above the active one, with different bytes, asks on the device | C3, second guard behind `expect_rev` |
| P8 | `rev` rises on push or export of changed bytes, not on autosave | C13 |
| P9 | One Mara Vale: this file's, 392 bytes, CRC32 0x079CC3CE | A7, L10 |
| P10 | No Ledger-only fields in the pack; rest preview is computed | A3. Keeps the reviewed bytes unchanged |
| P11 | Second stat cell is DC for casters, else initiative | Closes Ledger open question 4 with a default |
| P12 | Unknown play state keys are dropped; pack bytes are stored whole | Lets the firmware use a fixed struct |
| P13 | Pushed play states are validated, never clamped | An app bug should be visible |
| P14 | Presets are editable numbers, default 2014; 2024 values are unverified | SRD 5.1 is the only bundled source |
