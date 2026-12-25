# Party link

Status: design and task plan, 2026-12-25, amended the same day by `ROUND3-SPEC.md` 1.2. Nothing here is built and nothing has run on a radio. The hex in section 3.4 was computed with Node's own crypto. Firmware facts were read from `firmware/core` and `firmware/boards/tdisplay-s3-v2`; radio facts marked (IDF) from the ESP-IDF 5.4.5 headers and docs on the development PC. Estimates are labelled.

Thesis: every awake box with a party code shouts a tiny sealed "name and health" message every 2 seconds, and a box listens only while its party screen is open. Nobody pairs, nobody connects, and no box waits for another.

Owner's decisions (2026-12-25): ESP-NOW broadcast; a short party code set from the web app, and only boxes with the same code show each other; a separate party screen reached by one long press; each row a name and an HP bar with numbers; about four to six rows.

"Must" is binding. All integers are little-endian.

## 1. What the player sees

1. In the web app, Box page, "Party": type a code, or tap "Make a code". Open the link window on the box and tap "Set on the box". Everyone at the table does this once with the same code. The box remembers it, across sleep and new characters.
2. On the box, hold both buttons. The rest sheet appears at 1.2 s as today. Keep holding: at 2.4 s it turns into the party screen. Let go.
3. The other boxes fill in within about 2 to 4 s. Tap both to close.

Keep holding past the party screen and the box turns off at 3000 ms (`ROUND3-SPEC.md` 3.A, which also says when a hold can never turn the box off).

### 1.1 Existing gestures, and why this one is free

| Where | Gesture | Does today |
|---|---|---|
| Main | Tap minus or plus | Damage, heal, temp HP; fail or pass at 0 HP |
| Main | Hold minus or plus (400 ms, repeats from 900 ms) | Counts in fives |
| Main | Hold one, press the other | Adds ones |
| Main | Tap both (up to 500 ms) | Undo if fresh, else the pools page; during a pending number, change target or drop it |
| Any play view | Hold both 1200 ms | Commits a pending number, opens the rest sheet |
| Pools | Tap or hold minus, plus | Spend, give back; undo on the UNDO row |
| Pools | Tap both | Next row, then main |
| Rest sheet, armed (both up for 300 ms) | Minus, plus | Short rest, long rest |
| Rest sheet | Tap both | Close |
| Rest sheet, armed | A new both-hold of 1200 ms | Opens the link window |
| Link screen | Tap both | Closes the window |
| Receiving | Hold both 1200 ms | Cancels the transfer |
| Prompt | Hold plus 1000 ms; tap minus or both | Accept; decline |
| Empty box | Any press; tap both | Opens the window; closes it |
| Dimmed | Any press | Wakes only; that press does nothing else |

Every single-button long press on the main screen changes HP, so none can be reused safely. What is unused is time after 1200 ms while both buttons stay down: the filter waits for release, and the sheet says `let go first`.

Decided: **one both-hold, continued to 2400 ms.**

- It cannot open the link: that needs a release, an armed sheet and a second hold.
- It cannot take a rest: that needs an armed sheet and a new press.
- It changes nothing in play except committing a pending number, which the rest hold already does.
- No golden Ledger vector holds both for longer than 1300 ms, and the random sessions in `v2/integration/parity.mjs` stop at about 1800 ms, so none of them changes.

Rules for the builder:

- The filter gains one event, `TK_CHORD_LONG`, at 2400 ms of an unbroken both-hold (`TK_CHORD_LONG_MS`). Lifting either button after 1200 ms enters the guard exactly as now.
- The ledger acts on it only if the view is REST **and** this same press opened the sheet. In every other state (link, receiving, empty, swallowed wake press, hold begun on an open sheet) it is ignored.
- The unarmed sheet's second hint changes from `both: close` to `or hold: party`. The armed hints do not change.

## 2. Party screen (170 x 320)

New view `TK_VIEW_PARTY`, state name `party`. Your own character is not listed; the main screen shows it.

| Element | Position (baseline for text) | Style |
|---|---|---|
| `PARTY` | x 6, y 23 | B20 white, left |
| `n near` (members not stale) | right edge 165, y 23 | R20 muted |
| Five rows, row k at y = 32 + 48k | | Same pitch as the pools page |
| Name | x 8, y + 19, cut at 156 wide; at 116 beside an initiative, 104 beside `away` | B20 white |
| Initiative, or `away` | right edge 164, y + 19 | the number alone in R20 amber; `away` in R20 muted (4.3) |
| Bar | x 8, y + 30, 70 x 10 | Track, fill and temp HP drawn as on the main bar |
| `27/40` | right edge 164, y + 41 | B20 in the band colour |
| `DOWN`, `STABLE` or `DEAD` | in place of the numbers | B20 red |
| More rows below | as on the pools page | small mark at 160, 270 |
| Hint 1 (y 295) | `both: close` | B20 |
| Hint 2 (y 316) | `- up  + down` with more than 5 members, else `party AE1C` | R20 muted |

- Widths checked against `font_metrics.c`: `999/999` is 81 px, so numbers start at x 83, clear of the bar's end at 78. `STABLE` is 75, `or hold: party` 120, `no party code` 127, `set it in the app` 140.
- Band colours are the main screen's: white (green bar), amber at half, red at a quarter.
- Temp HP shows only as the cyan part of the bar; there is no room for its number.
- A stale member (4.3) keeps its last values with name, bar and words all muted.
- Members with an initiative come first, highest first; ties and members without one stay in the order first heard. With no initiative set this is exactly the order first heard, so rows do not jump as health changes.
- Minus and plus scroll by one row when there are more than five members, else do nothing. They never change play.
- The screen dims after 20 s, like the main screen. It returns to the main screen 120 s after the last press, because listening is the expensive part.

Messages in place of rows, centred at y 140 (B20 white) and 165 (R20 muted):

| State | Text |
|---|---|
| No code | `no party code` / `set it in the app` |
| Code, nobody known, first 10 s | `listening` |
| Code, nobody known, later | `nobody near` |
| Party storage failed (5.2) | `party is off` / `not saved` |

Four hex digits after `party` are the party tag (3.3). The web app shows the same four, so two people can compare without saying the code.

## 3. The beacon

### 3.1 Frame, version 1: always 52 bytes

| Offset | Field | Size | Notes |
|---|---|---|---|
| 0 | magic | 2 | `54 4B` ("TK") |
| 2 | version | u8 | 1 |
| 3 | box id | 3 | Last three bytes of the box's Bluetooth address |
| 6 | epoch | u16 | The storage epoch the box already keeps |
| 8 | boot | u32 | Party boot counter (5.2) |
| 12 | count | u32 | 1 for the first beacon after a boot, then one more each time |
| 16 | sealed body | 28 | Encrypted, below |
| 44 | tag | 8 | Authentication tag |

Body before sealing:

| Offset | Field | Size | Notes |
|---|---|---|---|
| 0 | flags | u8 | bit 0 down (HP 0), bit 1 dead, bit 2 stable, bit 3 leaving, bit 5 asking for a long rest (counts only together with bit 6), bit 6 this is a DM box. Bits 4 and 7 sent 0, ignored on read |
| 1 | initiative | u8 | Initiative + 100 (80 to 160), 0 for none. Any other value is read as none |
| 2 | hp | u16 | Committed HP, never a pending number |
| 4 | hp_max | u16 | |
| 6 | temp | u16 | |
| 8 | name | 20 | One byte per character: 0x20 to 0x7E, or 0xB7 for the middle dot. Zero padded |

- The name limit is 20 characters, so it always fits. The fixed length hides how long a name is.
- Dead and stable cost no bytes and stop a dead ally being shown as merely down.
- A DM box sends name `DM` and HP 1 of 1. It is not listed and not counted in `n near`, but it keeps one of the 8 roster places, so the replay rule covers it.
- Not sent: class, AC, conditions, slots, character id, code or party tag.
- 52 is far below the 250-byte ESP-NOW limit (IDF).

Versioning: a receiver drops any frame that is not exactly 52 bytes with this magic and version 1. A new layout takes a new version number; a later box may send both for a while. The version byte is authenticated.

### 3.2 Sealing

Decided: **AES-128-CCM, 13-byte nonce, 8-byte tag, from mbedTLS in ESP-IDF** (`mbedtls_ccm_encrypt_and_tag`, `mbedtls_ccm_auth_decrypt`).

- Nonce: header bytes 3 to 15 (id, epoch, boot, count).
- Additional authenticated data: header bytes 0 to 15.

| Option | Verdict |
|---|---|
| ESP-NOW's own encryption | Impossible: encrypting multicast frames is not supported (IDF), and broadcast is multicast |
| HMAC tag over a clear payload | Stops spoofing, but a stranger still reads names and health |
| AES-CCM in the application | Chosen: one standard primitive that hides and authenticates, shipped with IDF and in Node for independent vectors |

CCM fails badly if a nonce repeats under one key. The id separates boxes, `count` separates beacons, `boot` separates restarts, and `epoch` changes when storage is erased.

Acceptance, in this order; any failure drops the frame silently:

1. Length, magic, version.
2. The box id is not this box's own.
3. The tag verifies under this box's key.
4. `hp_max` 1 to 999, `hp` at most `hp_max`, `temp` at most 999, first name byte not zero. Any other name byte outside the set is drawn as `?`.
5. Replay: for a known id with the same epoch, (`boot`, `count`) must be higher than the last accepted pair. With a different epoch, accept only if that member is stale.

### 3.3 From code to key

The web app turns the code into a key; the box stores only the key.

1. Normalise: uppercase, drop everything except A to Z and 0 to 9. The result must be 6 to 12 characters. `mara-42` and `MARA42` are the same code.
2. Key = PBKDF2-HMAC-SHA-256(code as ASCII, salt `turnkeep party v1`, 200000 iterations, 16 bytes), with Web Crypto.
3. Party tag, for display only = low 16 bits of the CRC32 (protocol 2.6) of the key, as four uppercase hex digits.

"Make a code" draws 6 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` with `crypto.getRandomValues` (30 bits).

Why in the app: the slow step costs a phone a moment and the box nothing, and the code itself never reaches the box or the air.

What this protects, plainly:

- Someone without the code cannot read a name or HP, or invent a party member.
- A six-character code is short. Someone who records beacons and tries every code on strong graphics hardware could plausibly find a random one in hours to days (estimate), and a guessable word much faster. Right for a game, not for secrets.
- The key crosses Bluetooth unencrypted while the link window is open, like the character sheet (protocol 4.1). USB avoids that.
- Everyone with the code can pretend to be anyone. There is no per-person identity.
- Anyone nearby can see that a Turnkeep box is present, from the magic, the id and the radio address.
- A recorded beacon can be replayed to a box that has not yet heard the real one since it started. It shows an old true value until the real box is heard.

### 3.4 Test vectors

Code `MARA42`: key `03175cad55d9495954d13d143274eacc`, tag `AE1C`.
Code `BRAM42`: key `b7ff0a0a2eebc700de5261d651e79dd8`, tag `BD38`.

| ID | Key | id, epoch, boot, count | Content |
|---|---|---|---|
| P1 | MARA42 | c31a2b, 0x5EED, 1, 1 | Mara Vale 27/40, temp 5 |
| P2 | MARA42 | c33c4d, 0x1234, 7, 300 | Bram Thorn 0/24, down |
| P3 | MARA42 | c31a2b, 0x5EED, 1, 2 | As P1, leaving |
| P4 | MARA42 | c35e6f, 0xFFFF, 0xFFFFFFFF, 0xFFFFFFFF | 999/999, temp 999, name `W`, middle dot, 18 x `W` |
| P5 | BRAM42 | as P1 | As P1. Must be refused by a MARA42 box |

```
P1 body  00001b00280005004d6172612056616c650000000000000000000000
P1 frame 544b01c31a2bed5e0100000001000000095ecd431dd5d75e29197624284e1e17e78d6a0095c8ca27f4d60208c9cd8a4d2960d22d
P2 body  01000000180000004272616d2054686f726e00000000000000000000
P2 frame 544b01c33c4d3412070000002c0100007edb2c52739b75ec778f3e8451f8439413fb150b51bbcb4996e024c6746a9ca578db5e53
P3 body  08001b00280005004d6172612056616c650000000000000000000000
P3 frame 544b01c31a2bed5e01000000020000005084d755ede6ad6880303aa5653aeaccdcba77dde69797e094af2b8b0ba72fdc74885305
P4 body  0000e703e703e70357b7575757575757575757575757575757575757
P4 frame 544b01c35e6ffffffffffffffffffffffe95f1621d1ffc728e1b582c1f02fab222b4706d0ed1e2573b55f32d17db5026da4e41b3
P5 body  00001b00280005004d6172612056616c650000000000000000000000
P5 frame 544b01c31a2bed5e0100000001000000bf68b513ed5b828b7c9647954c9fcafd5795c931fed8dde00ad489bb112281536ce63d36
```

Round 3 adds four beacons under MARA42:

| ID | id, epoch, boot, count | Content |
|---|---|---|
| P6 | c31a2b, 0x5EED, 1, 3 | Mara Vale 0/40, down, initiative 17 |
| P7 | c31a2b, 0x5EED, 1, 4 | Mara Vale 27/40, temp 5, initiative 17, rest flag without the DM flag: the member is read, the flag is ignored |
| P8 | c37a8b, 0x7777, 2, 1 | DM box asks for a rest |
| P9 | c37a8b, 0x7777, 2, 2 | DM box, request over |

```
P6 body  01750000280000004d6172612056616c650000000000000000000000
P6 frame 544b01c31a2bed5e0100000003000000f3586060f03a2ed72d207ddc89e7b60b974c62decc09e041bdd59fbaa50441d6e4e4b5d1
P7 body  20751b00280005004d6172612056616c650000000000000000000000
P7 frame 544b01c31a2bed5e01000000040000009a55a21cbfe4e36961621b215bdb262677756ff5012cda3bc05c9f494bb4280f12b84e0e
P8 body  6000010001000000444d000000000000000000000000000000000000
P8 frame 544b01c37a8b777702000000010000009cd99d41f4d54dc7e9738ab76b465c9bf33347d04036473d9125a86c2963d74e1f76642c
P9 body  4000010001000000444d000000000000000000000000000000000000
P9 frame 544b01c37a8b77770200000002000000c8d161f97469bf56f6aa9a0ccce6aef43ef51b74163cb07ab98c9a022b4f1f869912c783
```

`vectors/party.json` holds P1 to P9 and the refusals below.

Refusals to test: P1 with any single bit flipped; P1 cut to 51 or padded to 53 bytes; version 2; P1 again after P3; P5 under MARA42; a frame with this box's own id; and correctly sealed bodies with HP over the maximum, maximum 0 and an empty name.

## 4. Radio behaviour

### 4.1 When the radio runs

| State | Send | Listen |
|---|---|---|
| No code, no character (player box), or party storage failed | no | no. Wi-Fi is never started |
| Awake with a code | yes | no |
| Awake, party screen open | yes | yes |
| DM box with a code (`ROUND3-SPEC.md` 3.J) | only while it asks for a rest, and the three closing beacons after that; never a leaving beacon | whenever awake and the link window is closed |
| Link window open, or Bluetooth connected | paused | paused |
| Deep sleep | no | no |

Because listeners listen continuously and senders send often, no box has to match another's wake times. A box whose party screen is closed learns nothing; it fills in on opening.

### 4.2 Numbers

| Item | Value | Why |
|---|---|---|
| Channel | 11, fixed | All boxes must share one. Channel 11 (2451 to 2473 MHz) misses all three Bluetooth advertising channels (2402, 2426, 2480) and is allowed in the driver's default country setting |
| Interval | 2000 ms plus 0 to 255 ms | The extra is `(count * 37 + last id byte) & 255`, so two boxes that start together drift apart and tests stay exact |
| On a change of HP, maximum, temp HP, name, initiative or flags | At once, then after 150 and 400 ms, then normal | Broadcasts are not acknowledged; two repeats cover a miss. Never closer than 100 ms |
| Rate | 1 Mbit/s, the ESP-NOW default | Best range. A frame is about 1 ms on air (estimate) |
| Transmit power | 13 dBm (`esp_wifi_set_max_tx_power(52)`) | Room range, lower current peaks |
| Listening | `esp_now_set_wake_window(65535)`, default interval | The mode IDF recommends alongside Bluetooth |
| Sending only | `esp_now_set_wake_window(0)` | Sending works at any time while the radio sleeps (IDF) |

Nine boxes use about half a percent of the air time (estimate), so collisions are rare.

### 4.3 Stale, gone, asleep

- **Fresh:** a beacon in the last 10 s, about four missed beacons.
- **Stale:** nothing for 10 s, or its last beacon had the leaving flag. Shown muted with the last values. A later valid beacon makes it fresh.
- **Away:** a member whose last beacon had the leaving flag is away, not only stale. It is muted and carries the word `away`. A member that merely fell silent has no word.
- **Gone:** an away member is removed 6 h after that beacon; any other 30 min after its last beacon.
- The list is in RAM and is cleared by deep sleep, restart or a changed code. It survives closing the screen. On reopening, rows older than 10 s start muted and turn bright within seconds.
- A box that is about to deep sleep, or that opens its link window, sends one leaving beacon first. If it is missed, the 10 s rule does the same job.
- A sleeping box cannot be seen by someone who opens the party screen later. The party link never keeps a box awake: beacons are not activity. A player box sleeps after 5 min (`ROUND3-SPEC.md` 3.A).

### 4.4 With Bluetooth

- Party radio and Bluetooth link never work at the same moment. The window lasts 60 s and a push a few seconds; others see that box muted meanwhile. This leaves the untested push path as it is.
- The Bluetooth stack stays loaded, so both radios are initialised together. The Wi-Fi driver must use `WIFI_PS_MIN_MODEM`: sleeping between beacons depends on it, and I recall `WIFI_PS_NONE` being refused when Bluetooth is on (from memory, not checked).
- A USB session with the window closed does not pause the party link.
- Order for deep sleep: leaving beacon, party radio off, then the existing `ble_stop`, display off, sleep.

### 4.5 Battery, estimate only

No current has been measured on this board. Assumed: about 100 mA awake with the screen lit, about 90 mA extra while a radio listens, 340 mA for 1 ms while sending plus 5 ms of start-up at 100 mA. The cell's capacity is not recorded; the brief's class is 500 to 700 mAh.

| Use | Extra average | A 700 mAh cell lasts |
|---|---|---|
| Party link off | 0 | 7.0 h |
| Sending only | 0.4 mA | 7.0 h |
| Party screen open 10 min in each hour | 15 mA | 6.1 h |
| Party screen always open | 90 mA | 3.7 h |

The "sending only" row depends on the radio really sleeping between beacons (`CONFIG_ESP_WIFI_STA_DISCONNECTED_PM_ENABLE`). If the bench shows more than 5 mA extra, the fix is fixed now: the glue calls `esp_wifi_stop` after each beacon and `esp_wifi_start` before the next. Core does not change.

## 5. Setting and storing the code

### 5.1 One new frame pair

Added to `TRANSFER-PROTOCOL.md` 2.2:

| Type | Name | Direction | Body | Total |
|---|---|---|---|---|
| 0x0B | PARTY | H to D | 2 op u8 (0 ask, 1 set, 2 clear); 3 key, 16 bytes, zeros for ask and clear. `txn` 0 | 19 |
| 0x8B | PARTY_ACK | D to H | 2 state u8 (0 no code, 1 code set); 3 party tag u16, 0 if none. `txn` 0 | 5 |

0x0A is skipped because its reply would be 0x8A, which is PROMPT. Both frames fit the 20-byte floor.

Checks, first failure answers: 19 bytes (`E_BAD_FRAME`); HELLO seen (`E_BAD_STATE`); link window open, for ask too (`E_NOT_AUTHORISED`); no transfer or prompt open (`E_BUSY`); op 0 to 2, and not an all-zero key for set (`E_UNSUPPORTED`, detail the op); stored (`E_STORAGE`, old key kept).

- No prompt on the box: opening the window is the consent, and no play can be lost.
- A successful set or clear counts as a success in 4.1, so the window closes when the host leaves. Ask does not.
- Setting the key already stored writes nothing and succeeds.
- The box shows `PARTY SET` or `PARTY OFF` for 2.5 s, and forgets the members it knew.
- A suspended transfer is not touched.

Rejected: a new key inside the PACK. It would need no new frame, but the code would travel in every exported character, raise its revision, and vanish on a character change or rollback. The code belongs to the box.

Mixed versions, with no change to HELLO or to any existing golden file:

| Pair | Result |
|---|---|
| New app, old box | The box answers `E_BAD_FRAME` detail 0x0B and the session carries on. The app says "This box needs a firmware update for parties" |
| Old app, new box | Works as before; the app never sends 0x0B |
| Old box at a new table | Not shown. It sends and hears nothing |

The app must detect support by sending ask. The `caps` byte stays 1 on purpose: changing it would alter HELLO_ACK in all 13 golden transcripts.

### 5.2 Storage

Two keys in `tkdata`, namespace `tk`, through the existing `tk_kv_t`, each followed by its CRC32 like the other blobs:

| Key | Content |
|---|---|
| `pty` | Key, 16 bytes. Missing means no code |
| `pbc` | Party boot counter, u32 |

- At boot, only if `pty` is good: read `pbc`, add 1, write it, and only then allow beacons. The same happens the first time a code is set after a boot that had none.
- `pbc` missing or bad while `pty` exists: draw a new storage epoch first, as the pack document 3.2 does for an unreadable play state, and start at 1.
- The counter cannot be written: no beacons until the next boot, and the party screen says so.
- `pty` bad: treat as no code.
- With no code, boot reads one key and writes nothing, so existing storage tests keep their write counts.
- Clear erases `pty` and keeps `pbc`.

### 5.3 Web app

- Box page, new section "Party" using the existing `linkRunner`: code field, "Make a code", "Set on the box", "Leave the party", and the tag of the typed code.
- The code is remembered in `localStorage` under `turnkeep.party`. It is not put in backup files, which people pass around; it is six characters to type again.
- The journey `setParty` does HELLO, waits for the window, sends PARTY, checks that the returned tag equals its own, then BYE.

## 6. Keeping the core portable

The radio stays outside core, in the same style as the link: core asks and hands over bytes, the glue sends them.

```c
/* tk_party.h: beacon, roster, timing. No radio, clock, heap or library. */
#define TK_BEACON_LEN 52
#define TK_ROSTER_MAX 8

typedef struct {            /* AES-128-CCM, 13-byte nonce, 8-byte tag */
  void *ctx;
  bool (*seal)(void *ctx, const uint8_t key[16], const uint8_t nonce[13], const uint8_t *aad, size_t aad_n,
               const uint8_t *in, size_t n, uint8_t *out, uint8_t tag[8]);
  bool (*open)(void *ctx, const uint8_t key[16], const uint8_t nonce[13], const uint8_t *aad, size_t aad_n,
               const uint8_t *in, size_t n, uint8_t *out, const uint8_t tag[8]);
} tk_aead_t;

typedef struct {
  uint8_t id[3], flags, ini; /* ini: initiative + 100, 0 none */
  uint16_t epoch, hp, hp_max, temp;
  uint32_t boot, count, heard_at, down_at;
  bool fell;                /* went from above 0 to 0 while listed */
  char name[41];            /* UTF-8 */
} tk_member_t;

/* tk_box.h additions */
void tk_box_party_init(tk_box_t *b, const uint8_t id[3], const tk_aead_t *aead); /* after tk_box_init */
size_t tk_box_party_tx(tk_box_t *b, uint8_t out[TK_BEACON_LEN]);  /* 0: nothing due. Taking it counts as sent */
void tk_box_party_rx(tk_box_t *b, const uint8_t *f, size_t n, uint32_t t);
enum { TK_W_PARTY = 16, TK_W_PARTY_RX = 32 };                     /* new tk_box_want bits */
```

- `tk_box_party_rx` must not touch `active_at`, `dim` or `last_at`.
- `TK_W_PARTY` stays set until a due leaving beacon has been taken, and `TK_W_SLEEP` is held back until then. A failed send still counts as taken, so a dead radio can never stop the box from sleeping.
- Without `tk_box_party_init` the feature is off and nothing else changes.
- Roster full: a newcomer replaces the longest-silent stale member that is not away, and only then the longest-away one; if none is stale it is ignored.
- On the board `tk_aead_t` is mbedTLS. On the PC it is a small CCM in `hosttest/`, checked against the vectors above, which came from a third implementation (Node).
- The board opens P1 and re-seals it once before starting the radio. If the bytes differ, the party link stays off and logs why.

## 7. Limits

- **Party size:** 8 others are remembered, 5 visible at once. Nine boxes at one table; a tenth is not shown.
- **Range:** expected to cover one room, roughly 10 m or more in the open (estimate). There is no distance limit, so a box next door with the same code also shows. The battery and magnets sit close to the antenna.
- **Delay:** a change should show within about half a second on a listening box, under 3 s if all three sends miss.
- **Two games nearby** do not see each other unless they share a code.

Unverified until tried on two boards: that ESP-NOW runs beside the loaded Bluetooth stack; how much a listening box misses while the coexistence module shares the radio; internal RAM left after Wi-Fi starts; image size (now 973,408 bytes in the last PC build, 77 percent of the slot free); real range in the closed case; every number in 4.5; that Bluetooth pushes still work after the party radio has been paused and resumed; and whether 2400 ms feels right.

## 8. Tasks for the builder, in order

Each step ends with its tests passing. Host work (1 to 7) needs no board.

1. **Reference and vectors.** Add `v2/contract/tools/party.mjs` (key, tag, seal, open with Node crypto) and PARTY to `frames.mjs` and `device.mjs`. Through `build.mjs`, generate `vectors/party.json` (3.4, with the refusals), `vectors/frames/14-party.frames` (ask, set, ask, clear, and each error in 5.1) and `vectors/ledger/L41.json`: `LR 0-2500` from the "spent" start, 1200 rest, 2380 rest, 2400 party, 2500 party, all unchanged, undo 0. L41 is written by hand like L40. *Check:* every existing vector file except `manifest.json` is byte-identical; the bytes equal 3.4.
2. **Contract text.** `TRANSFER-PROTOCOL.md`: the frame rows, 4.1 success rule, the two keys in 5.2, a decision row. `VECTORS.md`: the new files. `CHARACTER-PACK-V2.md`: no change.
3. **Core button and ledger.** `tk_button.h`, `button.c`, `tk_ledger.h`, `ledger.c`: `TK_CHORD_LONG`, `TK_VIEW_PARTY`, remembered press of the rest sheet, tap both closes, dim at 20 s, close at 120 s, scroll. *Tests:* L41; lifting at 1220 to 2380 stays on the rest sheet; a hold begun on an open sheet, armed or not, never gives party; the same from pools, with a pending number, and from dim; a hold of 3 s and longer on every screen (3000 ms is now off, `ROUND3-SPEC.md` 3.A); single presses on the party screen never change play.
4. **Core party.** New `tk_party.h`, `party.c`; `core/CMakeLists.txt`; `tk_store.h`, `store.c` (two keys, counter); `tk_xfer.h`, `xfer.c` (PARTY through a new op); `tk_box.h`, `box.c`; `tk_view.h`, `view.c` (screen and rest hint). Keep to 256-byte frames and the include rule.
5. **Host harness.** New `hosttest/ccm_host.c`, `.h`; link them in `tools/host-test.mjs`. `sim.c`: `@ party id <hex6>`, `@ party rx <hex>`, `@ party tx on|off` (prints `~ <hex>` when on, off by default), view name `party`, and a `party` field in `@ state` only when a code is set. The in-memory store (`kv_mem`) needs 10 entries, not 8. *New group `party`:* all vectors both ways; interval, jitter and change repeats at exact times; the replay and epoch rules; stale at 10 s, leaving and `away`, gone at 30 min (away: 6 h), full roster; time wrap; pause and resume around a window; leaving beacon before the sleep bit; no `active_at` change from received beacons; storage cut at each write never repeats a nonce; a failed counter write sends nothing; two simulators fed each other's beacons. *Fuzz:* 20,000 mutated beacons change nothing. *View:* every state in section 2 with the longest names and 999/999, no overflow. Add `--shots` for the party screen.
6. **Web app.** `core/frames.js`; new `core/party.js` (normalise, key, tag); `link/client.js` (`party(op, key)`); `link/flow.js` (`setParty`); `link/errors.js` (old-box message); `ui/push.js` (section on the Box page); `sim/box.js`; `sw.js` file list, then `node tools/stamp.mjs`. *Tests:* key vectors, normalising, an old box, wrong tag, window closed first, storage error, transcript 14.
7. **Integration.** `v2/integration`: a scenario that sets a code on two simulated boxes, passes beacons, takes damage on one and reads it on the other. In `parity.mjs`, allow the party view for L41 as it allows link for L40. Run `node v2/integration/run.mjs --all`.
8. **Board glue.** New `main/party_radio.c`, `.h` and `main/party_aead.c`, `.h`.
   - Start on the first `TK_W_PARTY`: default event loop, `esp_wifi_init`, RAM storage, station mode, `WIFI_PS_MIN_MODEM`, start, power, channel 11, `esp_now_init`, broadcast peer. Never connect. Any failure logs, turns the feature off and lets the box run on.
   - The receive callback only checks the length and queues (8 frames, drop when full). The app task does the rest.
   - `main.c`: call `tk_box_party_init`; in the loop, receive, poll, send, then apply the two want bits. Before stopping the radio wait for the send callback, at most 50 ms. In `deep_sleep`, stop the party radio before `ble_stop`.
   - `main/CMakeLists.txt`: `esp_wifi esp_event mbedtls`. `sdkconfig.defaults`: `CONFIG_ESP_WIFI_STA_DISCONNECTED_PM_ENABLE=y`, `CONFIG_ESP_COEX_SW_COEXIST_ENABLE=y`, `CONFIG_MBEDTLS_CCM_C=y`. Delete the old `sdkconfig` in the build copy.
   - *Check:* builds; record image size, free internal RAM before and after Wi-Fi starts (stop and report below 40 KB), and stack high-water marks.
9. **Docs.** `firmware/README.md` (party section, sim commands), `firmware/V2-PLAN.md` (decision row), `v2/integration/TEST-ON-HARDWARE.md` (section 9 below), web app `README.md`. Mark every board step as not done until it is.

## 9. On-hardware test, two boards on USB

Use PowerShell and the build copy, as in `TEST-ON-HARDWARE.md` section A. Identify each board's port first, by plugging in one at a time, and make sure no other session is using either. The partition table does not change, so flash **without** erasing: `idf.py -C boards/tdisplay-s3-v2 -B build-v2 -p COMx flash`, once per port. Logs are on UART0, not USB, so judge by the screens. Call the boxes A (Mara Vale) and B (Bram Thorn).

| # | Do | Expect |
|---|---|---|
| 1 | Flash both, look at the main screens | Any stored character is still there |
| 2 | Push Mara to A and Bram to B, by Bluetooth | Both succeed as before |
| 3 | On A, hold both. Let go at the rest sheet; tap both | Rest sheet, then main. Nothing changed |
| 4 | On A, hold both until `PARTY` shows, then let go | Rest sheet, then `PARTY`, `no party code` |
| 5 | Web app, Box page, Party: code `MARA42`, set on A over USB, then on B over Bluetooth | App and boxes say set; both show tag `AE1C` |
| 6 | Open the party screen on both | Within 4 s A lists Bram and B lists Mara, right numbers. `1 near` |
| 7 | On B, close the screen and take 7 damage. Watch A | A changes within about half a second of B settling, not while the number is pending |
| 8 | Take B to 0 HP, then 3 fails, then heal | `DOWN`, `DEAD`, then numbers |
| 9 | Give B temp HP | Cyan on B's bar on A |
| 10 | Open the link window on B | B goes muted on A at once. Close it: bright again within 3 s |
| 11 | Push to B while A's party screen is open. Repeat 5 times | Every push succeeds, B returns each time |
| 12 | Unplug B's USB with no battery fitted | Muted on A after 10 s, last values kept. Plug in: bright within a few seconds |
| 13 | Set B to code `BRAM42` | A shows B muted; B says `nobody near`. Set it back: both return |
| 14 | Leave A's party screen alone | Dims at 20 s, main screen at 120 s |
| 15 | Leave both for 5 min, on battery | Both sleep. Each wakes on a press with its code kept |
| 16 | Leave A's screen open 10 min (press now and then), 1 m apart | B never goes muted. If it does, count how often |
| 17 | Walk B away: 5 m, 10 m, next room; cases open, then closed | Write down where it goes muted |
| 18 | USB power meter on A: no code; code set; party screen open | Three currents. Compare with 4.5 and apply its 5 mA rule |

## 10. Decisions

| # | Decision | Why |
|---|---|---|
| L1 | Send always, listen only on the party screen | No wake times to match; listening is nearly all of the cost |
| L2 | AES-CCM in the application, key from PBKDF2 in the web app | Broadcast cannot use ESP-NOW encryption; the box needs no slow step |
| L3 | Stored boot counter plus storage epoch in the nonce | Never repeats, and gives replay order without a clock |
| L4 | One 52-byte frame, no optional parts | Simple to check and test |
| L5 | A new frame pair, not a pack field; `caps` unchanged | The code belongs to the box; no golden file changes |
| L6 | The rest hold continued to 2400 ms | The only long press left that cannot change play |
| L7 | Party radio pauses during linking | The push path keeps its behaviour |
| L8 | Beacons never keep a box awake | Battery first; stale rows show the truth |
| L9 | Channel 11, 13 dBm, 2 s | Clear of Bluetooth advertising, room range, negligible sending cost |
