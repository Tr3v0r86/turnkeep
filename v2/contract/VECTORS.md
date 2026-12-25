# Golden vectors

Status: contract round 2, 2026-12-24; round 3 additions 2026-12-25 (`ROUND3-SPEC.md` section 5). This file says what `v2/contract/vectors/` must contain and gives enough reference values to check the generator itself. The files do not exist until the generator has been written and run. Reference values below came from a scratch encoder and from running the prototype headlessly (its self-check, cases 4 to 16, passed in the same run). They were not produced by firmware or web app code.

Thesis: one generator writes the files, two independent implementations (firmware host tests in C, web app tests in TypeScript) must both reproduce them. A disagreement is settled by the two contract documents, not by whichever code came first.

## 1. Rules for the generator and the files

- One command, no network, no clock, no randomness: running it twice gives identical bytes. It has a `--check` mode that fails if any file on disk differs.
- Its encoder must be its own code, not the web app's encoder imported. It checks itself against every reference value in this file and fails loudly on a mismatch.
- Text files are UTF-8, LF, final newline. JSON is indented by 2 spaces. Hex is lowercase with no spaces.
- `.hex` files hold one line of hex. `.cbor` files hold the raw bytes. Both forms of a vector must agree.
- `manifest.json` lists every other file with `path`, `bytes` and `crc32` (8 lowercase hex digits, of the file as stored).

| Path under `vectors/` | Content |
|---|---|
| `manifest.json` | See above |
| `packs/mara-vale.json`, `.cbor`, `.hex` | The canonical Mara Vale |
| `packs/bram-thorn.json`, `.cbor`, `.hex` | The synthetic caster |
| `packs/mara-vale-rev8.json`, `.cbor`, `.hex` | Test edit: Mara Vale with `rev` 8 and `hp_max` 48, nothing else changed |
| `packs/worst-ascii.json`, `.cbor`, `.hex` | Every bound at its largest, section 3 |
| `play/<name>.json`, `.cbor`, `.hex` | Play states, section 3 |
| `party.json` | Party beacons P1 to P9 and refusals, section 8 |
| `log/<name>.hex`, `.json` | Session logs and their summaries, section 9 |
| `portrait/test.json` | The portrait test image as a rule, section 10 |
| `checksums.json` | CRC32 and serial wrap, section 2 |
| `codec-cases.json` | Accept and reject cases, section 4 |
| `rules-cases.json` | Reconciliation, rest and arithmetic, section 5 |
| `frames/<id>.frames` | Transfer transcripts, section 6 |
| `ledger/<id>.json` | Timed button scenarios, section 7 |

## 2. Checksums and serial wrap

`checksums.json`: `{"crc32": [{"id","input_hex","crc32"}], "serial": [{"id","frame_hex","wire_hex"}], "serial_streams": [{"id","wire_hex","frames_hex":[...]}]}`.

| ID | Input | Expected |
|---|---|---|
| K1 | ASCII `123456789` | cbf43926 |
| K2 | empty | 00000000 |
| K3 | byte 00 | d202ef8d |
| K4 | bytes 00 to ff in order | 29058c73 |
| S1 | HELLO `01000200` | `0201020205fbdaceab00` |
| S2 | COMMIT txn 1 `0401` | `0704016de7b25200` |
| S3 | BEGIN of `01-clean-20` | `04020101078801cec39c0701010101010101059c92951800` |
| S4 | Stream: ASCII `boot ok`, 00, then S1 | One frame: S1's |
| S5 | S2 with the lowest bit of its third byte flipped | No frame |

## 3. Packs and play states

| File | Bytes | CRC32 |
|---|---|---|
| `packs/mara-vale` | 392 | 079cc3ce |
| `packs/mara-vale-rev8` | 392 | e27d94ed |
| `packs/bram-thorn` | 301 | c5b7a346 |
| `packs/worst-ascii` | 1242 | generator's own; size is the check |

Mara Vale's JSON and hex are in `CHARACTER-PACK-V2.md` section 6. Bram Thorn is an invented Cleric 3 whose numbers match the prototype's second character ("Flare" is a made-up resource; spell names are in SRD 5.1):

```json
{
  "v": [2, 0], "cid": "4252414d5448524e", "rev": 1,
  "ident": {"name": "Bram Thorn", "ancestry": "Human", "cls": "Cleric", "level": 3},
  "rules": {"set": 2024, "flags": 55, "lr_hp_pct": 100, "lr_hd_pct": 100, "lr_hd_min": 1, "lr_exh": 1, "exh_max": 6},
  "core": {"hp_max": 24, "ac": 18, "speed": 30, "init": 0, "prof": 2, "pp": 13, "hd_mod": 2},
  "abil": [14, 10, 14, 10, 16, 12],
  "saves": [2, 0, 2, 0, 5, 3],
  "save_prof": 48,
  "cast": {"dc": 13, "atk": 5, "slots": [4, 2]},
  "res": [[1, "Channel", 2, 1, 255], [2, "Flare", 3, 0, 255]],
  "hd": [[8, 3]],
  "quick": [
    [1, 0, "Mace", "+4 · 1d6+2 blunt · 5 ft"],
    [2, 1, "Sacred Flame", "60 ft · DEX DC 13 · 1d8"],
    [3, 1, "Cure Wounds", "Touch · heal 1d8+3"],
    [4, 1, "Bless", "30 ft · 3 allies · +1d4", 1]
  ]
}
```

```
ad0082020001484252414d5448524e020103a4006a4272616d2054686f726e01
6548756d616e0266436c65726963030304a7001907e801183702186403186404
010501060605a7001818011202181e03000402050d060206860e0a0e0a100c07
8602000200050308183009a3000d0105028204020a828501674368616e6e656c
020118ff850265466c617265030018ff0b818208030c84840100644d61636578
192b3420c2b7203164362b3220626c756e7420c2b720352066748402016c5361
6372656420466c616d657819363020667420c2b72044455820444320313320c2
b7203164388403016b4375726520576f756e647373546f75636820c2b7206865
616c203164382b3385040165426c6573737819333020667420c2b7203320616c
6c69657320c2b7202b31643401
```

`worst-ascii`: `v` [2, 255]; `cid` as Mara; `rev` 4294967295; name, ancestry and cls of 20, 16 and 24 letters `A`, level 20; rules 65535, 255, 100, 100, 20, 6, 10; core 999, 99, 995, -20, 20, 99, -20; `abil` all 30; `saves` all -30; `save_prof` 63; cast 99, 99, nine levels of 99, pact [9, 99]; 12 `res` with ids 250 down to 239, 10 letters, 250, 255, 255; `hd` dice 12, 10, 8, 6 each 40; 12 `quick` with ids 250 down to 239, kind 1, 16 and 40 letters, flags 255.

Play states, all Mara Vale unless named. "mid" means `temp` 5, one level 1 count of 2, 2nd Wind 1, Surge 1, one d10, poisoned.

| File | Content | Bytes | CRC32 |
|---|---|---|---|
| `play/fresh-first` | rev 7, seq 1, hp 40 | 22 | 7e4882e0 |
| `play/mid` | rev 7, seq 23, hp 27, mid | 41 | 1f75fe17 |
| `play/fresh-after-reset` | rev 7, seq 24, hp 40 | 23 | fa869cbe |
| `play/keep-rev8` | rev 8, seq 24, hp 35, mid | 42 | ca05caec |
| `play/after-rollback` | rev 7, seq 25, hp 27, mid | 42 | bb7d5b3e |
| `play/short-rest` | rev 7, seq 24, hp 27, temp 5, slots 2, one d10, poisoned | 36 | e289d66f |
| `play/long-rest` | rev 7, seq 24, hp 40, poisoned | 27 | 5d05d351 |
| `play/bram-fresh` | Bram rev 1, seq 1, hp 24 | 22 | 51451b50 |
| `play/bram-switched` | Bram rev 1, seq 24, hp 24 | 23 | c85724f4 |
| `play/bundle-mara-mid` | BUNDLE of `mara-vale` and `mid` (`.cbor`, `.hex` only) | 434 | e5ae039b |
| `play/mid-ini` | `play/mid` with `conc` 255 and `ini` 17, `v` [2, 1] | 46 | b05020ab |

## 4. Codec cases

`codec-cases.json`: a list of `{"id","object","hex","expect","detail","note"}`. `object` is `pack`, `play` or `bundle`; `expect` is `ok` or an error name; `detail` is a number, or null for `ok`. A `play` case is judged against the active pack `mara-vale`. "C1" below is the canonical Mara Vale; edits are made to the byte stream or re-encoded as the case says.

| ID | Input | Expect |
|---|---|---|
| C01 | C1 | ok |
| C02 | Bram Thorn | ok |
| C03 | `worst-ascii` | ok |
| C04 | C1 plus top-level key 23 holding text `later` | ok, known fields equal C1 |
| C05 | C1 with `v` [2, 9] | ok |
| C06 | C1 with `v` [2, 0, 7] and a sixth element 0 in the first `res` entry | ok |
| C07 | C1 with only keys 0 to 3 and 5, `core` holding only `hp_max` | ok, everything else unknown |
| C08 | C1 with name `Zo` + U+00EB | ok (drawn as `Zo?`) |
| C09 | First `res` label `Ki · pts`, second ten middle dots | ok, limits count characters |
| C10 | C1 with `quick` kind 9 | ok, treated as note |
| C20 | C1 with an indefinite-length top map | E_DECODE 0 |
| C21 | C1 with top-level keys 5 and 6 swapped | E_DECODE 0 |
| C22 | C1 with key 2 twice | E_DECODE 0 |
| C23 | C1 with `ac` as half-float 18.0 | E_DECODE 0 |
| C24 | C1 with `level` 4 encoded as `1804` | E_DECODE 0 |
| C25 | C1 without its last byte | E_DECODE 0 |
| C26 | C1 plus one byte 00 | E_DECODE 0 |
| C27 | C1 with a name containing C2 20 | E_DECODE 0 |
| C28 | C1 plus key 23 holding arrays nested so that the depth reaches 5 | E_DECODE 0 |
| C29 | C1 plus key 23 holding `f6` (null) | E_DECODE 0 |
| C30 | C1 with `v` [3, 0] | E_PACK_VERSION 2 |
| C31 | C1 without `cid` | E_PACK_INVALID 1 |
| C32 | C1 with `rev` 0 | E_PACK_INVALID 2 |
| C33 | C1 with a name of 21 characters | E_PACK_INVALID 3 |
| C34 | C1 with an empty `cls` | E_PACK_INVALID 3 |
| C35 | C1 with `hp_max` 0, and again with 1000 (C35a, C35b) | E_PACK_INVALID 5 |
| C36 | C1 with five values in `abil` | E_PACK_INVALID 6 |
| C37 | C1 with ten slot levels | E_PACK_INVALID 9 |
| C38 | C1 with both `res` ids 1 | E_PACK_INVALID 10 |
| C39 | C1 with 13 `res` entries | E_PACK_INVALID 10 |
| C40 | C1 with die 7 | E_PACK_INVALID 11 |
| C41 | C1 with a `detail` of 41 characters | E_PACK_INVALID 12 |
| C42 | C1 with name over limit and `hp_max` 0 | E_PACK_INVALID 3, first section wins |
| C50 | `play/mid` | ok |
| C51 | `play/fresh-first` with every optional key written at its default | ok, equal to fresh |
| C52 | `play/mid` with `hp` 41 | E_PACK_INVALID 132 (0x80 + 4) |
| C53 | `play/mid` with `slots_spent` [4] | E_PACK_INVALID 134 |
| C54 | `play/mid` with resource id 9 spent 1 | E_PACK_INVALID 136 |
| C55 | `play/bram-fresh` | E_CID_MISMATCH 0 |
| C56 | `play/mid` with `v` [3, 0] | E_PACK_VERSION 2 |
| C57 | `play/mid-ini` | ok |
| C58 | `play/mid-ini` with `ini` 61 | E_PACK_INVALID 142 |
| C59 | `play/mid-ini` with `ini` -21 | E_PACK_INVALID 142 |
| C60 | `play/bundle-mara-mid` | ok |
| C61 | BUNDLE of `mara-vale` and `play/bram-fresh` | E_CID_MISMATCH 0 |
| C62 | BUNDLE with `83` as its head and a third item 0 | E_DECODE 0 |

Web app only, in the app's own tests: normalising `Zo` + U+00EB + U+2019 + `s ` + U+201C + `Flame` + U+201D + U+2014 + `Blade` gives `Zoe's "Flame"-Blade`; every E_PACK_INVALID case above is refused before a push is offered.

## 5. Rules cases

`rules-cases.json`: a list of `{"id","pack","state","action","expect","lossy"}`. `pack` is a canonical pack JSON or the name of a file in `packs/`; `state` and `expect` are play state JSON in canonical form; `action` is one of `{"push": <pack>}`, `{"rest": "short"|"long"}`, `{"damage": n}`, `{"heal": n}`, `{"temp": n}`, `{"fail": n}`, `{"pass": n}`. `lossy` appears on pushes only. `seq` in `expect` is the state's plus 1. All start from `play/mid` on Mara Vale unless the case says otherwise.

| ID | Case | Expected |
|---|---|---|
| R01 | Push `mara-vale-rev8` | hp 35, equals `play/keep-rev8`, not lossy |
| R02 | Push rev 8 with `hp_max` 20 | hp 7, not lossy |
| R03 | Push rev 8 with `hp_max` 10 | hp 1, lossy |
| R04a, R04b | Push rev 8 with `hp_max` 400, then rev 9 with 40 | hp 387, then 27, neither lossy |
| R05 | Push rev 8 with `slots` [1] | slots_spent [1], lossy |
| R06 | Push rev 8 without resource 2 and with a new id 3 | res_spent {1: 1}, lossy |
| R07 | From hp 0, death [1, 2]: push rev 8 with `hp_max` 48 | hp 0, death [1, 2], not lossy |
| R08 | `conc` 4, push rev 8 without quick id 4 | conc 0, not lossy |
| R10 | Short rest | equals `play/short-rest` |
| R11 | Long rest | equals `play/long-rest` |
| R12 | Short rest with 2nd Wind 3 spent | 2 spent |
| R13 | Long rest, `lr_hd_pct` 50, 3 of 4d10 spent | d10 spent 1 |
| R14 | Long rest, `lr_hd_pct` 50, 5d10 and 3d6, 3d10 and 2d6 spent | regain 4, largest first: d10 0, d6 1 |
| R15 | Long rest, `lr_hd_pct` 50, 1d10 spent 1 | d10 0, the minimum applies |
| R16 | Long rest with flag bit 4 clear | temp stays 5 |
| R17 | Long rest, no `rules` section, 3 of 4d10 spent | as the 2014 preset: d10 spent 1 |
| R18 | Long rest from hp 0, death [0, 2], exh 2 | hp 40, death default, exh 1 |
| R20 | Damage 7 | temp 0, hp 25 |
| R21 | Damage 99 | temp 0, hp 0 |
| R22 | Heal 99 | hp 40, temp 5 |
| R23 | Temp 3, and temp 8 (R23a, R23b) | 5, then 8 |
| R24 | From hp 0, death [1, 2]: heal 4 | hp 4, death default |
| R25 | From hp 0, death [3, 0]: fail 1 | death [0, 1] |
| R30 | Damage 99 with `conc` 4 | hp 0, `conc` 0 |
| R31 | Damage 7 with `conc` 255 | `conc` kept |
| R32 | From hp 0, death [1, 2], no concentration: heal 4 | `conc` stays 0 |
| R33 | Short rest from `play/mid-ini` | `ini` gone, `conc` 255 kept, `v` stays [2, 1] |
| R34 | Long rest from `play/mid-ini` | `ini` gone, `conc` 0 |

R23a changes nothing, so its `seq` does not rise.

## 6. Frame transcripts

### 6.1 Format

`.frames` files, one item per line:

| Line starts | Meaning |
|---|---|
| `#` | Comment, ignored |
| `> ` | Host to device frame, hex, without the serial wrap |
| `< ` | Device to host frame, hex |
| `@ ` | Something outside the frames, see below |

`@` items: `start empty`, `start mid` (first item of every file), `carrier usb`, `window open`, `connect`, `disconnect`, `player agrees`, `prompt accept`, `wait <ms>`, and as the last item `end <active pack file> <play file>` or `end empty`. `start mid` is a box with `mara-vale` and `play/mid` active and no rollback copy; `start empty` has nothing stored. The carrier is Bluetooth unless stated, and `connect` is implied at the start.

Fixed values: epoch 0x5EED, firmware 2.0.0 (bytes `02 00 00` in HELLO_ACK), caps 01, `window_left` 42 on the first HELLO_ACK, `ack_every` 8. The host always waits for the ACK after eight chunks. ACK lines stand directly after the DATA line that caused them.

How each side uses a file. Device test: feed every `>` line and `@` item to the protocol core, and compare what it emits with the `<` lines in order, then the stored state with `end`. Host test: a scripted fake device answers each `>` line with the `<` lines that follow it; the host engine must emit exactly the `>` lines. Host tests for 03, 04 and 09 need a hook, because a correct host does not skip a chunk, corrupt one or discard by itself; a host may run the reply side only for those.

### 6.2 Files

Counts are of `>` and `<` lines. The check is the first 16 hex digits of the SHA-256 of just the `>` and `<` lines, each followed by LF.

| ID | Start | `frame_max` | Story | > | < | Check | End |
|---|---|---|---|---|---|---|---|
| `01-clean-20` | empty | 20 | Clean transfer of `mara-vale` | 30 | 8 | 28854dff3faf9521 | mara-vale, fresh-first |
| `02-clean-244` | empty | 244 | The same at full frame size | 7 | 5 | 391e60965ba5a469 | mara-vale, fresh-first |
| `03-rejected-chunk` | mid | 20 | Chunk at offset 48 is skipped, 64 is rejected, sender rewinds to 48 | 31 | 8 | 5151ac06fd9c9ac7 | mara-vale-rev8, keep-rev8 |
| `04-crc-mismatch` | mid | 244 | Object byte 100 has its lowest bit flipped; `E_CRC`; STAT unchanged; `txn` 2 succeeds | 12 | 9 | 73c74e66f1be9fb4 | mara-vale-rev8, keep-rev8 |
| `05-revision-conflict` | mid | 244 | `expect_rev` 6 is refused; STAT; `@ player agrees`; `txn` 2 with 7 succeeds | 9 | 7 | 0f472b2eeb566309 | mara-vale-rev8, keep-rev8 |
| `06-auth-prompt-timeout` | mid | 244 | RESET push, PROMPT reason 02, `@ wait 20000`, `E_PROMPT_TIMEOUT`, STAT unchanged | 8 | 7 | 795c034fb884503e | mara-vale, mid |
| `07-auth-window-closed` | mid | 244 | USB. HELLO shows `link` 0 and 0 s; BEGIN gets `E_NOT_AUTHORISED`; `@ window open`; new HELLO shows `link` 1 and 60 s; push succeeds as `txn` 1 | 10 | 8 | 30c628d588a80dc9 | mara-vale-rev8, keep-rev8 |
| `08-abort-resume` | mid | 20 | After offset 160 the host sends ABORT suspend, then the same BEGIN as `txn` 2; `next_offset` is 160 | 32 | 9 | 55aaca8e952ea37d | mara-vale-rev8, keep-rev8 |
| `09-abort-discard` | mid | 20 | As 08 with ABORT discard; `next_offset` is 0; then `@ disconnect` | 15 | 6 | 6526d4a5a9b4c947 | mara-vale, mid |
| `10-drop-resume` | mid | 20, then 244 | `@ disconnect` after offset 160, `@ connect`; second HELLO_ACK shows 40 s; `next_offset` is 160; one chunk of 232 bytes finishes it | 19 | 9 | 50d8685a61233e05 | mara-vale-rev8, keep-rev8 |
| `11-identical` | mid | 244 | `mara-vale` pushed again; COMMIT_ACK rev 7, seq 23, result 01 | 7 | 5 | c9a29e836d92b893 | mara-vale, mid |
| `12-read-play` | mid | 20 | GET PLAY; the device sends 41 bytes | 7 | 7 | 4f570dc1ced46a62 | mara-vale, mid |
| `13-switch-rollback` | mid | 244 | `bram-thorn` pushed, PROMPT reason 01, accepted, seq 24; ROLLBACK, PROMPT reason 10, accepted, seq 25; STAT | 9 | 9 | f3c7135a9b9bff24 | mara-vale, after-rollback |
| `14-party` | mid | 244 | USB. PARTY ask refused with the window closed; window open; new HELLO; ask, set MARA42, ask, set again, clear, ask, op 3, set with a zero key, ask during a transfer, ABORT discard | 18 | 16 | d8585380a19a5da2 | mara-vale, mid |
| `15-setup` | mid | 244 | SETUP ask, set DM, ask, set player, op 2, role 2 | 9 | 8 | a70b2074156bf817 | mara-vale, mid |
| `16-log` | mid | 244 | GET 5 (16 bytes, count 0); push rev 8; GET 5 (one entry of kind 8, `next` 1); BEGIN of object 5 carrying the first log's 16 bytes, `expect_rev` 8, refused; GET 4 refused | 17 | 13 | 1a0a453b79b2d548 | mara-vale-rev8, keep-rev8 |
| `17-portrait-remove` | mid | 244 | SETUP ask (CRC 0); remove with Mara's cid (result 1), the same again; remove with Bram's cid (`E_CID_MISMATCH`) | 13 | 12 | 196462c608107d82 | mara-vale, mid |

PARTY and SETUP cases that no well-formed host call produces (a short frame, a frame before HELLO) and `E_STORAGE` are not in 14 or 15; they are unit tests (6.4).

Every file runs HELLO, HELLO_ACK, STAT, STAT_ACK, the story, then BYE, except 09, which ends at the disconnect. Files 03 to 05, 07 to 10 push `mara-vale-rev8`; 06 pushes it with the RESET flag. All use `expect_rev` 7 except where stated, and `base_seq` 0. In 07 the opening STAT exchange happens in both sessions. In 04, 05 and 06 a STAT exchange follows the ERROR.

### 6.3 Reference transcripts

`02-clean-244` (the two DATA lines are 244 and 156 bytes: header plus object bytes 0 to 239 and 240 to 391):

```
> 01000200
< 810002f4000012012a0200000201ed5e
> 0600
< 86000000000000000000000000000000000000
> 020101008801cec39c070000000000000000
< 8201000008
> 03010000 + 240 bytes
> 0301f000 + 152 bytes
< 8301880100
> 0401
< 8401070000000100000000
> 0900
```

`03-rejected-chunk`, the part around the rejection (`frame_max` 20):

```
> 020101008801ed947de20700000000000000
< 8201000008
> 03010000ad0082020001484d41524156414c4502
> 030110000803a400694d6172612056616c650163
> 03012000456c66026f456c647269746368204b6e
> 03014000186403186404010501060605a7001830
< 8301300001
> 0301300069676874030404a7001907e801183702
> 03014000186403186404010501060605a7001830
```

The next ACK comes eight accepted chunks after the rejection, at offset 176 (`8301b00000`), then 304 (`8301300100`), then 392 (`8301880100`).

`08-abort-resume`, the part around the abort:

```
> 030180002057696e64030118ff85026553757267
> 03019000650118ff18ff0b81820a040c86840100
> 05010100
< 8501
> 020201008801ed947de20700000000000000
< 8202a00008
> 0302a000694c6f6e6773776f726478192b3620c2
```

After a resume the ACK count starts again: the next ACKs are at 288 (`8302200100`) and 392 (`8302880100`).

`12-read-play`, complete after the opening:

```
> 070102
< 02010200290017fe751f0700000017000000
> 8201000008
< 03010000aa0082020001484d41524156414c4502
< 0301100007031704181b050506810208a2010102
< 030120000109a10a010b190200
> 8301290000
< 0401
> 8401000000000000000000
> 0900
```

Single frames that appear in the other files:

| Frame | Hex |
|---|---|
| HELLO_ACK, `frame_max` 20, 42 s | `81000214000012012a0200000201ed5e` |
| HELLO_ACK on USB, window closed | `810002f400001200000200000201ed5e` |
| STAT_ACK, mid | `8600014d41524156414c450700000017000000` |
| COMMIT_ACK, rev 8, seq 24, `txn` 1 | `8401080000001800000000` |
| BEGIN with stale revision 6 | `020101008801ed947de20600000000000000` |
| BEGIN with RESET | `020101018801ed947de20700000000000000` |
| BEGIN for Bram Thorn | `020101002d0146a3b7c50700000000000000` |
| ERROR `E_CRC`, `E_REV_CONFLICT`, `E_NOT_AUTHORISED`, `E_PROMPT_TIMEOUT`, `txn` 1 | `7f010900`, `7f010600`, `7f010100`, `7f011500` |
| PROMPT for RESET, for another character, for ROLLBACK | `8a010214`, `8a010114`, `8a001014` |
| COMMIT_ACK, unchanged | `8401070000001700000001` |
| COMMIT_ACK, Bram rev 1, seq 24 | `8401010000001800000000` |
| ROLLBACK_ACK, rev 7, seq 25 | `88000700000019000000` |
| STAT_ACK after rollback | `8600034d41524156414c450700000019000000` |

### 6.4 Behaviour to test without a golden file

Unit tests on each side, from the protocol document: a duplicate chunk; two rejections inside 500 ms; data past the end; COMMIT early; COMMIT repeated after its reply; BEGIN while a transfer is open; a reused `txn`; unknown frame type; unknown object and flag bits; length 4097 for a PACK; PLAY with a stale `base_seq`, then with FORCE; gap timeout then resume; prompt declined by a tap; a tap on plus that does not accept; a hold that began before the prompt was armed; frames before HELLO; HELLO with protocol 3 (`7f000302`); window timer across a drop; power cut simulated between each storage step.

Round 3: the PARTY and SETUP check orders, `E_STORAGE` included; PARTY ask is no success for the window and set is; an old box refusing PARTY, SETUP and objects 4 and 5; portrait store, unchanged, remove and every refusal; BEGIN of object 4 with 32785 bytes; the 300 s total timer; a different character emptying the log; the summary cases of the round 3 spec 3.M.

## 7. Ledger scenarios

### 7.1 Source and conversion

Expected states come from running the Ledger half of `v2/ui/prototype/index.html` through its own `TK.run`. The generator may load that file and take the snapshots, or use its own port; either way every checkpoint in 7.3 must hold. The prototype itself is not changed.

Filter constants the scenarios rely on: poll every 20 ms from t = 0, pair window 100, hold 400, chord tap up to 500, chord hold 1200, repeats at 900, 1300, 1700, 2100 and then every 280, squeeze repeat 360, guard 100. Commit 1200 (2500 for TEMP), coalesce 3000, fresh undo 5000, lockout 1500, sheet arm 300, sheet timeout 6000, pools timeout 10000, toast 2500, dim 20000.

An edge at time t is seen by the poll at t. A state "at t" is the state after that poll. All times are multiples of 20.

The prototype counts what remains; these files count what is spent, like the play state: spent = max - remaining.

### 7.2 File format

```json
{
  "id": "L01",
  "title": "Hold to five, squeeze two: 7 damage",
  "source": "prototype self-check 6",
  "pack": "mara-vale",
  "config": {"undo_ms": 5000, "wake_consumes": true, "start_dim": false},
  "start": {"hp": 40, "temp": 0, "slots_spent": [0], "res_spent": {"1": 0, "2": 0}, "hd_spent": {"10": 0}, "death": [0, 0]},
  "steps": [
    {"t": 0, "edges": [["L", 1]], "after": {"...": "full state"}},
    {"t": 2500, "edges": [], "after": {"...": "full state"}}
  ]
}
```

- `steps` has one entry for every time with an edge and one for every checkpoint time in 7.3, in time order. Edges at the same time share a step. 1 is down, 0 is up. `L` is minus, `R` is plus.
- `after` always holds every field: `view` (`hp`, `pools`, `rest`, `link`, `party`, `tools`, `dice`, `ask`, `off`, `dm`), `row` (0 unless on pools or tools), `pending` (null or `{"target","n"}` with target DAMAGE, HEAL, TEMP, PASS or FAIL and `n` not negative), the six `start` fields (all levels, resources and dice listed, zeros included), `undo_depth`, `dim`.
- `config` may also carry `wake_lock_ms` (L56 to L59) and `mark_lock_ms` (L62); missing means 0.
- `ini` (null or a number) and `conc` (0 or 255) appear in `after` only in L52 to L54 and L61. `off_warn` (the off countdown is on screen; false on the `off` screen itself) only in L50 and L56 to L59. A reader compares only the fields a file has.
- L55 and L60 begin with the rest question already open: `start` carries `"view": "ask"` and time 0 is when it appeared.
- Labels, toasts and drawing are not part of the vectors.

### 7.3 Scenarios and checkpoints

Edges are written `L 0-1300` for left down at 0 and up at 1300; `LR` is both. Start is fresh unless given. "Spent" start: Mara at hp 17, temp 5, slots 2, 2nd Wind 2, Surge 1, dice 2 spent; Bram at hp 1, temp 5, slots [2, 0], Channel 2, Flare 2, dice 2 spent. "Hurt" start: Mara at hp 20. Fields not named in a checkpoint are unchanged from the start, with pending null.

| ID | Source | Start | Edges | Checkpoints |
|---|---|---|---|---|
| L01 | check 6, task 1 | | L 0-1300, R 1000-1060, R 1140-1200 | 2480: DAMAGE 7, hp 40. 2500: hp 33, undo 1 |
| L02 | check 6, task 2 | | L 0-2600, R 2200-2240, R 2300-2340, R 2400-2440 | 2100: DAMAGE 20. 2600: DAMAGE 23. 6000: hp 17, undo 1 |
| L03 | task 3 | hurt | R 0-1000 | 400: HEAL 1. 900: HEAL 5. 4000: hp 25, undo 1 |
| L04 | task 4 | | LR 0-100, L 500-600 | 100: pools row 0. 600: pools row 0, slots [1], undo 1 |
| L05 | task 5 | spent | LR 0-1300, L 1900-2000 | 1200: rest. 2000: hp view, 2nd Wind 1, Surge 0, undo 1 |
| L06 | task 6 | spent | LR 0-1300, R 1900-2000 | 2000: hp view, hp 40, temp 0, nothing spent, undo 1 |
| L07 | check 7 | hp 12, temp 5 | L 0-5000 | 5000: DAMAGE 17. 8000: hp 0, temp 0, undo 1 |
| L08 | check 8 | | L 0-100, LR 3300-3400 | 1280: DAMAGE 1. 1300: hp 39, undo 1. 3400: hp 40, undo 0, hp view |
| L09 | check 8 | | L 0-100, LR 7300-7400 | 7400: pools row 0, hp 39, undo 1 |
| L10 | check 9 | | L tap of 100 at 0, 4000, ... 36000; LR tap of 100 at 38000, 38500, ... 42000 | 37900: hp 30, undo 8. 38100: hp 31, undo 7. 41600: hp 38, undo 0. 42100: pools, hp 38 |
| L11 | check 10 | | L01's edges, then LR 1600-2900 | 2780: DAMAGE 7. 2800: rest, hp 33, undo 1. 3400: the same |
| L12 | check 11 | hp 1 | L 0-100, L 1700-1800 | 1320: hp 0, undo 1. 6000: hp 0, death [0, 0], undo 1 |
| L13 | check 16 | dim, wake consumes | L 0-100 | 100: pending null, dim false. 6000: hp 40, undo 0 |
| L14 | check 16 | dim, wake counts | L 0-100 | 100: DAMAGE 1. 6000: hp 39, undo 1 |
| L15 | check 4 | | L 0-450, R 200-260 | 200, 460 and 6000: unchanged, undo 0 |
| L16 | check 4 | | L 0-200, R 80-200 | 200: pools row 0, undo 0 |
| L17 | check 5 | | L 0-200, R 0-340 | 200: hp view. 340 and 6000: pools row 0 |
| L18 | plan, 0 HP | hp 0 | R taps of 100 at 0, 300, 600 | 100: PASS 1. 700: PASS 3. 2000: death [3, 0], undo 1 |
| L19 | plan, targets | | R taps of 100 at 0, 300, 600, 900, 1200 | 1300: TEMP 5. 3780: TEMP 5. 3800: temp 5, undo 1 |
| L20 | plan, chord rule 2 | hurt | L19's edges, LR 1600-1700 | 1300: HEAL 5. 1700: TEMP 5. 4200: hp 20, temp 5, undo 1 |
| L21 | plan, counting | | L taps of 100 at 0, 300, 600, R 900-1000 | 700: DAMAGE 3. 1000: DAMAGE 2. 3000: hp 38, undo 1 |
| L22 | plan, rest | spent | LR 0-1300 | 7180: rest. 7200: hp view, unchanged, undo 0 |
| L23 | plan, pools | | L 0-100, LR taps of 100 at 7000, 7500, 8000, 8500, 9000, L 9500-9600 | 9100: pools row 4 (UNDO), hp 39. 9600: pools row 4, hp 40, undo 0 |
| L24 | task 4, Bram | | LR 0-100, LR 500-600, L 1000-1100 | 600: pools row 1. 1100: slots [0, 1], undo 1 |
| L25 | task 5, Bram | spent | LR 0-1300, L 1900-2000 | 2000: hp view, hp 1, Channel 1, Flare 2, undo 1 |
| L26 | plan, coalesce | | L 0-100, L 2000-2100, LR 4000-4100 | 1320: hp 39, undo 1. 3320: hp 38, undo 1. 4100: hp 40, undo 0 |
| L27 | plan, 0 HP | hp 0, death [1, 2] | R 0-100, LR 300-400, R 700-800 | 100: PASS 1. 400: HEAL 1. 800: HEAL 2. 3000: hp 2, death [0, 0], undo 1 |
| L28 | plan, 0 HP | hp 0 | L 0-2000 | 400: FAIL 1. 2000: FAIL 1. 4000: death [0, 1], undo 1 |
| L29 | plan, rest | spent | LR 0-1300, L 1500-1600 | 1600 and 5000: rest, unchanged (sheet not armed yet) |
| L30 | plan, chord rule 1 | spent | LR 0-1300, LR 2000-2100 | 2100: hp view, unchanged, undo 0 |
| L31 | plan, 0 HP | hp 0, death [3, 0] | L 0-100 | 2000: death [0, 1], undo 1 |
| L40 | contract 4.1, by hand | spent | LR 0-1300, LR 2000-3300 | 3180: rest. 3200: link, unchanged, undo 0 |
| L41 | party link, by hand | spent | LR 0-2500 | 1200: rest. 2380: rest. 2400: party. 2500: party, unchanged, undo 0 |
| L50 | round 3, by hand | spent | LR 0-3100 | 1200: rest. 2400: party. 2980: party. 3000: off, character unchanged, undo 0. `off_warn` false throughout |
| L51 | round 3, by hand | spent | LR 0-1300, LR 2000-5100 | 3200: link. 5100: link, not off |
| L52 | round 3, by hand | fresh | LR 0-100, R 1000-1500 | 100: pools row 0. 1400: tools row 0. 1500: tools row 0, unchanged, undo 0 |
| L53 | round 3, by hand | fresh | L52's edges, LR 2000-2100, LR 2500-2600, R 3000-3100, R 3300-3400 | 2600: tools row 2. 3100: `ini` 10. 3400: `ini` 11, undo 1 |
| L54 | round 3, by hand | fresh | L52's edges, LR 2000-2100, R 2500-2600, LR 3000-3100, LR 3500-3600, LR 4000-4100, L 5000-5100 | 2600: `conc` 255. 4100: hp view. 6320: hp 39, `conc` 255, undo 2 |
| L55 | round 3, by hand | spent, question open at 0 | R 100-200, R 700-1800 | 200: `ask`, unchanged. 1680: `ask`. 1700: hp view, hp 40, undo 1 |
| L56 | round 3, by hand | spent, dim, wake lock 500 | LR 0-3100 | 1180: hp view, `off_warn` false. 1200 and 2980: hp view, `off_warn` true, unchanged. 3000: off |
| L57 | round 3, by hand | spent, dim, wake lock 500 | LR 0-2000 | 1980: `off_warn` true. 2000: hp view, `off_warn` false. 6000: unchanged, undo 0 |
| L58 | round 3, by hand | spent, dim, wake lock 500 | L 0-100, LR 600-1900 | 1780: hp view. 1800: rest, `off_warn` false, unchanged |
| L59 | round 3, by hand | spent, dim, wake lock 500 | L 0-100, LR 480-3600 | 1660: `off_warn` false. 1680: hp view, `off_warn` true. 3480: off |
| L60 | round 3, by hand | spent, question open at 0 | L 700-800 | 780: `ask`. 800: party, unchanged, undo 0 |
| L61 | round 3, by hand | fresh | L52's edges, LR 2000-2100, R 2500-2600, LR 3000-3100, LR 3500-3600, LR 4000-4100, LR 4500-4600 | 4100: hp view. 4600: pools row 0, `conc` still 255, undo 1 |
| L62 | round 3, by hand | hp 0, mark lock 1500 | R taps of 100 at 0, 300, 600, 2500, 3500 | 2000: death [3, 0], undo 1. 2600: pending null. 3600: HEAL 1, death [3, 0] |

L40 is not in the prototype, which ignores a chord hold on the rest sheet. Its expected states are written by hand from `TRANSFER-PROTOCOL.md` 4.1: the sheet must be armed when the hold begins.

In the prototype a start state at hp 0 also carries the order of marks; it has no effect on these fields. The start of L27 uses marks `FPF`.

L41 and L50 on use screens the prototype does not have. Like L40 they are written by hand (`tools/ledger.mjs`, table `HAND`), and every step has a full `after`. In them "spent" is the start of 7.3, "dim" means `start_dim` true, and "wake lock 500" is `wake_lock_ms`. `tools` rows count from 0 (Dice, Concentration, Initiative, Party).

## 8. Party beacons

`party.json`: `{"codes": [{"code","normalised","key","tag"}], "beacons": [{"id","code","box","epoch","boot","count","fields","body","frame"}], "refused": [{"id","note","own","after","frame","reason"}]}`. `body` is the 28 clear bytes and `frame` the 52 sealed ones (`PARTY-LINK.md` 3). `fields` holds what was sealed: `name`, `hp`, `hp_max`, `temp`, and where set `down`, `leaving`, `ask`, `dm`, `ini`; a missing flag is false. P7 seals `ask` without `dm`, which a receiver reads as no request.

Each refusal is judged by a box with the MARA42 key and the box id `own`, after it has accepted the beacons named in `after`. `reason` says which check refuses it: `format`, `own`, `tag`, `body` or `replay` (`PARTY-LINK.md` 3.2); it is a label, the box drops the frame silently. A test must also flip each of the 416 bits of P1 in turn and see every one refused.

## 9. Session logs

`log/<name>.hex` is the object 5 bytes. `log/<name>.json`: `{"length","crc32","next","cid","entries":[{"n","kind","arg","amount","hp","temp"}],"summary"}`, where `n` is the event number (`next` minus count plus position). `summary` is for a reader with nothing remembered: `{"damage","healed","lowest","down","short_rests","long_rests","hp_end","lost"}`.

| File | Bytes | CRC32 | Summary |
|---|---|---|---|
| `log/example` | 72 | ae6fda09 | 40 damage, 4 healed, lowest 0, down once, one long rest, ends at 40 |
| `log/undo-twice` | 56 | 61d4bf56 | 4 damage, 0 healed, lowest 36, ends at 36 |

## 10. Portrait test image

`portrait/test.json`: `{"cid","width","height","pixel","order","length","crc32","head_hex","remove":{"length","crc32","hex"}}`. The 32,784-byte object is not stored. Build it from `head_hex` followed by the pixels: for each y from 0 to 127, each x from 0 to 127, the u16 little-endian value of `pixel`. Its CRC32 is `crc32`.

## 11. Decisions

| # | Decision | Why |
|---|---|---|
| V1 | Transcripts hold unwrapped frames; the serial wrap has its own vectors | One set serves both carriers |
| V2 | `mara-vale-rev8` is a derived test edit, not a second Mara Vale | A push needs something different to send |
| V3 | "Authorisation timeout" is two files: nobody answers the prompt (06), and no open window (07) | Both are ways permission is not given |
| V4 | Two resume files: a deliberate suspend (08) and a dropped link with a larger frame size (10) | The second proves byte offsets |
| V5 | Ledger states count spent, like the play state | One convention across the contract |
| V6 | Reference checks are printed here so a wrong generator cannot bless itself | Two sources for each value |
