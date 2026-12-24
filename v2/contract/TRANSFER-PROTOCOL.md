# Turnkeep transfer protocol v2

Status: design round 1, 2026-12-24. Specification only. Nothing here is built or tested on a radio. Object formats are in `CHARACTER-PACK-V2.md`. Hex vectors were computed with a scratch encoder and must be reproduced by an independent implementation before they are trusted.

Thesis: one small frame protocol carries objects to and from the device. Bluetooth LE and USB serial are just two carriers for the same frames. A transfer is staged, checked and then activated in one atomic step, so a failed push always leaves the last good character running.

## 1. Carriers

### 1.1 Bluetooth LE service

One custom primary service with a 128-bit UUID (to be generated once and frozen; not invented here). The web app must name this UUID in its device request, and the device must include it in its advertisement so the browser's chooser can filter on it.

| Characteristic | Properties | Role |
|---|---|---|
| RX | Write (with response) | Host to device frames. One frame per write |
| TX | Notify | Device to host frames. One frame per notification |
| INFO | Read | The 14-byte HELLO_ACK body (section 2.3) as a snapshot. Lets a host learn the frame size and link state before it sends anything |

Why one pipe and not separate control, data and status characteristics: control and data are frame types, not characteristics. That keeps ordering trivial (one write queue), and it is what lets the identical frames run over a serial port, which has only one pipe.

Rules:

- The radio is off except while a link window is open (section 4). No background advertising, so no idle radio cost and nothing to find in a bag.
- Advertised name `Turnkeep-XXXX`, where XXXX is four hex digits from the device address. The same four digits are on the screen during the window, so two boxes at one table can be told apart.
- One central at a time. Advertising stops on connect.
- Version 2.0 uses write with response on RX. It is the slowest option and the only one that needs no flow-control guesswork in a browser. Write without response is reserved behind a capability bit.

### 1.2 Frame size

A browser page cannot read the negotiated ATT MTU (Web Bluetooth exposes no such value; lead from the research notes, consistent with my understanding of the API). So the device, which does know it, tells the host.

- `frame_max` = min(ATT_MTU - 3, 244) on Bluetooth. The minimum is 20 (ATT_MTU 23). 244 is one link-layer packet when data length extension is active (251 - 4 - 3); larger frames would only fragment.
- `frame_max` = 244 on USB serial.
- Every frame a host sends before it has read `frame_max` must be 20 bytes or less. All handshake frames are.
- A DATA frame has a 4-byte header, so it carries `frame_max` - 4 bytes: 16 at the minimum, 240 at the maximum.

| Object | Size | Chunks at `frame_max` 20 | Chunks at 244 |
|---|---|---|---|
| Mara Vale PACK | 392 | 25 (24 x 16 + 8) | 2 (240 + 152) |
| Worst-case ASCII PACK | 1242 | 78 | 6 |
| Hard-cap PACK | 4096 | 256 | 18 |

Time estimate, not measured: a write with response costs about two connection intervals. At a 30 ms interval the Mara Vale pack takes roughly 25 x 60 ms = 1.5 s at the minimum frame and well under 0.5 s at 244. A hard-cap pack at the minimum frame is roughly 256 x 60 ms = 15 s. Real phone connection intervals are unknown to me and must be measured.

### 1.3 USB serial

The same frames, wrapped for a byte stream:

- On the wire: COBS( frame followed by CRC32 of the frame, little-endian ), then one 0x00 delimiter byte.
- A receiver resynchronises on 0x00 and silently drops anything that fails COBS decoding or CRC. Stray log text therefore cannot be mistaken for a frame. Release firmware should still keep logs off this port.
- Baud rate is irrelevant on a native USB CDC port. Lead, unverified: the T-Display-S3 USB-C socket is the chip's native USB with no bridge chip; confirm on the bench.
- Bluetooth frames need no per-frame CRC because the link layer already carries one. The whole-object CRC32 applies on both carriers.

### 1.4 Other carriers

The frame layer assumes only an ordered pipe. A device-hosted Wi-Fi page or a native app can carry the same frames or post a whole object with the same BEGIN fields. Neither is specified in this round. The `.tkpack` file (raw PACK bytes) is the zero-radio fallback between people.

## 2. Frames

### 2.1 Layout

Every frame is `[type: 1 byte][txn: 1 byte][body]`. Multi-byte integers are little-endian. A reply has the request's type with bit 7 set. `txn` is a transfer id chosen by the host, 1 to 255, different from the one it used last; it is 0 on frames that belong to no transfer. The device discards transfer frames whose `txn` is not the current one.

### 2.2 Frame types

| Type | Name | Direction | Body | Total bytes |
|---|---|---|---|---|
| 0x01 | HELLO | host to device | protocol u8 (= 2), flags u8 (= 0) | 4 |
| 0x81 | HELLO_ACK | device to host | see 2.3 | 16 |
| 0x06 | STAT | host to device | none | 2 |
| 0x86 | STAT_ACK | device to host | slots u8 (bit 0 active character present, bit 1 previous present), active cid 8 bytes, pack rev u32, play seq u32 | 19 |
| 0x02 | BEGIN | sender to receiver | object u8, flags u8, length u32, CRC32 u32, base seq u32 | 16 |
| 0x82 | BEGIN_ACK | receiver to sender | ack_every u8 | 3 |
| 0x03 | DATA | sender to receiver | chunk seq u16, then data | 5 to `frame_max` |
| 0x83 | ACK | receiver to sender | next expected chunk seq u16 | 4 |
| 0x04 | COMMIT | sender to receiver | none | 2 |
| 0x84 | COMMIT_ACK | receiver to sender | pack rev u32, play seq u32 (device as receiver); zeros (host as receiver) | 10 |
| 0x05 | ABORT | either | reason u8 (an error code) | 3 |
| 0x85 | ABORT_ACK | either | none | 2 |
| 0x07 | GET | host to device | object u8 | 3 |
| 0x08 | ROLLBACK | host to device | none | 2 |
| 0x88 | ROLLBACK_ACK | device to host | pack rev u32, play seq u32 | 10 |
| 0x09 | BYE | host to device | none | 2 |
| 0x7F | ERROR | device to host | code u8, detail u8 | 4 |

Every fixed frame fits in 20 bytes. A success is always the matching ACK; a failure is always ERROR. A receiver ignores extra bytes after the body it knows, so later versions can extend a body.

Object types: 1 PACK, 2 PLAY, 3 BUNDLE (a CBOR array of [PACK, PLAY]). BEGIN flags when the host sends: bit 0 on a PACK means RESET play state; bit 0 on a PLAY means force (ignore base seq). `base seq` is only meaningful for PLAY and is 0 otherwise.

### 2.3 HELLO_ACK body (also the INFO characteristic value)

| Offset | Field | Type | Notes |
|---|---|---|---|
| 0 | protocol | u8 | 2 |
| 1 | frame_max | u16 | For this connection |
| 3 | obj_max | u16 | Largest object accepted. 4608 in version 2.0 (4096 PACK + 256 PLAY + margin) |
| 5 | link | u8 | 0 window closed, 1 window open, 2 window open and link encrypted with a bonded peer |
| 6 | window_left | u8 | Seconds left to start a session, 0 once a session is running |
| 7 | firmware | 3 x u8 | major, minor, patch |
| 10 | pack_major | u8 | Highest PACK major accepted (2) |
| 11 | caps | u8 | Bit 0 rollback supported, bit 1 passkey pairing available, bit 2 write without response accepted, others 0 |
| 12 | reserved | 2 x u8 | 0 |

### 2.4 Sequence numbers and acknowledgement

- Chunk `seq` starts at 0 for each transfer and rises by 1. Every chunk except the last is exactly `frame_max` - 4 bytes.
- The receiver sends ACK after every `ack_every` chunks (8 in version 2.0, announced in BEGIN_ACK) and after the chunk that completes the announced length.
- A chunk with the wrong `seq` is discarded and answered at once with ACK carrying the `seq` the receiver wants next. The sender resumes from there (go-back-N). A duplicate is answered the same way and causes no error.
- The sender may not have more than `ack_every` chunks unacknowledged. With write with response this holds by itself; it matters on serial and for a later write-without-response mode.
- The separate play state `seq` (the sync counter in the pack specification) is unrelated to chunk `seq`.

### 2.5 CRC32

The common zlib and Ethernet CRC-32: reflected polynomial 0xEDB88320, initial value 0xFFFFFFFF, final XOR 0xFFFFFFFF. The check value for the nine ASCII bytes `123456789` is 0xCBF43926. It covers the whole object exactly as sent. The firmware team must confirm that the chip's ROM CRC routine gives this check value with the arguments they use; its conventions are a known trap and I have not verified them.

## 3. Transfers

### 3.1 Push (host to device)

1. HELLO, HELLO_ACK. The host checks `protocol`, `pack_major`, `link` and reads `frame_max`.
2. BEGIN with object type, flags, length and CRC32. The device checks authorisation, size and that no transfer is running, clears its staging buffer (RAM; the largest object is 4.6 KB against 8 MB of PSRAM) and replies BEGIN_ACK.
3. DATA chunks, with ACKs as in 2.4.
4. COMMIT. The device then does all of the following before answering:
   a. received length equals announced length, else `E_LENGTH`;
   b. CRC32 matches, else `E_CRC`;
   c. decode and validate, else `E_DECODE`, `E_PACK_VERSION` or `E_PACK_INVALID`;
   d. for PLAY: `cid` matches the active character, else `E_CID_MISMATCH`; base seq matches or force is set, else `E_SEQ_CONFLICT`;
   e. if the commit would discard play state (PACK with RESET, BUNDLE, PLAY, or a PACK with a different `cid`), ask on the device screen and wait up to 20 s for a button; refusal or silence is `E_USER_DECLINED`;
   f. write to the inactive storage slot, read back, verify, then flip the active pointer (section 5.2), else `E_STORAGE`.
5. COMMIT_ACK with the now-active pack rev and play seq. Only this frame means the new character is live.

Until step 4f completes, the previous character is untouched and still on screen. Disconnect, timeout, ABORT or any ERROR at any point discards the staging buffer and nothing else.

Step 4e is my recommendation, not a brief requirement: the pack specification already makes the web app ask the player, and the device asking too means a buggy or hostile page still cannot wipe a session. A same-character KEEP push needs no button.

### 3.2 Read-back (device to host), for after-game sync

1. STAT, STAT_ACK. If `cid` and play seq equal what the web app last saw, there is nothing to pull.
2. GET with object type 2 (PLAY), 1 (PACK) or 3 (BUNDLE). The host picks the `txn`.
3. The device becomes the sender: BEGIN (length, CRC32, base seq = current play seq), the host answers BEGIN_ACK, the device sends DATA, the host ACKs, the device sends COMMIT, the host verifies length and CRC32 and answers COMMIT_ACK with zeros.
4. Reading changes nothing on the device. The device snapshots the object at GET; button presses during the read apply afterwards and show up as a higher seq next time.

If the host's CRC check fails it sends ABORT and may GET again.

### 3.3 Rollback

ROLLBACK flips the active pointer back to the previous slot (the previous character with its own play state as it was when replaced). It needs an open window and always asks on the device screen. `E_NO_OBJECT` if there is no previous slot. The same action should be reachable from the device's own menu so a bad push can be undone without a phone.

### 3.4 Timeouts

| Timer | Value | On expiry |
|---|---|---|
| Link window: gesture to HELLO | 60 s | Radio off, window closed |
| Session idle: no valid frame | 120 s | Device disconnects, window closed |
| Session total | 10 min | Device disconnects, window closed |
| Transfer gap: between frames of one transfer | 5 s | Receiver drops staging, sends ERROR `E_TIMEOUT` |
| Transfer total: BEGIN to COMMIT | 60 s | Same |
| Device confirm prompt | 20 s | ERROR `E_USER_DECLINED` |
| Host wait for COMMIT_ACK | 30 s (covers the prompt plus flash writes) | Host sends STAT to learn the true outcome before telling the user anything |
| Host wait for any other reply | 3 s, then one retry | Report failure |

The values are starting points to be tuned on real phones.

### 3.5 Error codes

| Code | Name | Meaning | Detail byte |
|---|---|---|---|
| 0x01 | E_NOT_AUTHORISED | No open link window, or encryption required and absent | 0 |
| 0x02 | E_BUSY | A transfer is already running, or the device is in a screen that cannot be interrupted | 0 |
| 0x03 | E_PROTOCOL | HELLO protocol number not supported | Supported number |
| 0x04 | E_BAD_FRAME | Unknown type or frame too short | Offending type |
| 0x05 | E_BAD_STATE | Frame not valid now, for example DATA before BEGIN | Offending type |
| 0x07 | E_TOO_LARGE | Announced length over `obj_max` or over the object's own cap | 0 |
| 0x08 | E_LENGTH | COMMIT with received length not equal to announced | 0 |
| 0x09 | E_CRC | Object CRC32 mismatch | 0 |
| 0x0A | E_DECODE | Not valid CBOR in the agreed profile, or bad UTF-8 | 0 |
| 0x0B | E_PACK_VERSION | PACK major not supported | Supported major |
| 0x0C | E_PACK_INVALID | A field is missing or out of bounds | Top-level key that failed |
| 0x0D | E_CID_MISMATCH | PLAY for a character that is not the active one | 0 |
| 0x0E | E_SEQ_CONFLICT | PLAY base seq is stale | 0 (read STAT for the current seq) |
| 0x0F | E_STORAGE | Flash write or verify failed; last good character kept | 0 |
| 0x10 | E_TIMEOUT | A transfer timer expired | 0 |
| 0x11 | E_NO_OBJECT | Nothing stored to GET or to roll back to | Object type |
| 0x12 | E_UNSUPPORTED | Object type or flag not supported | Offending value |
| 0x13 | E_USER_DECLINED | Refused or ignored at the device prompt | 0 |
| 0x14 | E_LOW_BATTERY | Battery too low to write flash safely. Threshold unknown until power is measured | 0 |

Unknown codes must be shown to the user as "device error" with the number.

## 4. Authorisation

### 4.1 Level 0: physical button window (the default, and the only level in the first build)

- The player opens a link window with a deliberate gesture on the device. Which gesture is the interface team's call; the contract only requires that it cannot happen by a single accidental press.
- While the window is open the screen shows that it is open, the four-digit name suffix and the seconds left.
- The first HELLO inside the window starts the session. The session ends at disconnect, BYE or a session timeout, and the window closes with it. A new session needs a new gesture.
- Everything except HELLO and reading INFO needs an open window. That includes read-back.
- USB serial follows the same rule. HELLO and STAT are answered without a window so a desktop tool can say "press the button on the box"; all other frames return `E_NOT_AUTHORISED`.

What this does and does not protect: an attacker must be in radio range during a window the owner opened, and must connect before the owner's phone does. The link is not encrypted, so a nearby listener could read the character as it is sent. For a character sheet at a friend's table I judge that acceptable. The device-side prompt in 3.1 step 4e and the rollback slot limit the damage of a wrong push to one button press.

### 4.2 Level 1: passkey pairing (optional upgrade)

- LE Secure Connections with the device as display-only: a 6-digit passkey appears on the device screen and is typed on the phone. RX and TX then require an encrypted, authenticated link. Bonds are stored on the device; a "forget phones" action must exist. Suggested limit: 4 bonds.
- The window gesture is still required by default. A setting may allow a bonded phone to connect without it while the device is awake; that needs advertising while awake and its power cost must be measured first.
- This level is gated on a bench matrix. Web Bluetooth has no pairing call; the operating system raises the passkey prompt when an encrypted characteristic is touched, and how Chrome on Android, Windows and macOS behave is unverified. Level 1 ships only after that matrix passes, and the capability bit tells the web app whether to offer it.

iPhone note for the web app team: Safari has no Web Bluetooth (research notes, late 2026). Nothing in this protocol fixes that. The iPhone routes are a third-party browser that implements Web Bluetooth, a laptop over Bluetooth or USB, a `.tkpack` file handed to someone with a supported browser, or a later carrier from 1.4.

## 5. Storage on the 16 MB flash

### 5.1 Partition proposal

| Name | Type | Subtype | Offset | Size | Purpose |
|---|---|---|---|---|---|
| nvs | data | nvs | 0x009000 | 0x006000 (24 KiB) | System settings, radio calibration, Bluetooth bonds |
| otadata | data | ota | 0x00F000 | 0x002000 (8 KiB) | Which app slot boots |
| phy_init | data | phy | 0x011000 | 0x001000 (4 KiB) | As v1 |
| ota_0 | app | ota_0 | 0x020000 | 0x400000 (4 MiB) | Firmware slot A |
| ota_1 | app | ota_1 | 0x420000 | 0x400000 (4 MiB) | Firmware slot B |
| tkdata | data | nvs | 0x820000 | 0x040000 (256 KiB) | Characters and play state only |
| coredump | data | coredump | 0x860000 | 0x010000 (64 KiB) | Crash capture for bug reports |
| assets | data | (file system, undecided) | 0x870000 | 0x400000 (4 MiB) | Reserved, unformatted. Future fonts or art |
| (unallocated) | | | 0xC70000 | 0x390000 (3.56 MiB) | Headroom |

Arithmetic: 0x020000 + 0x400000 = 0x420000; + 0x400000 = 0x820000; + 0x040000 = 0x860000; + 0x010000 = 0x870000; + 0x400000 = 0xC70000; 0x1000000 - 0xC70000 = 0x390000 = 3,735,552 bytes.

Reasons and unknowns:

- v1 has a single 3 MiB factory slot and no update path. Two 4 MiB slots give rollback on a bad firmware and one third more room than v1 for the Bluetooth stack. The real v2 image size is unknown; nobody has built it. If it is under 3 MiB the slots can shrink before the first release, never after.
- There is no factory slot. Recovery from a bricked image is the chip's USB boot loader, which cannot be erased.
- This protocol does not carry firmware. The two slots serve USB flashing from a browser today and leave the door open for an over-the-air update later.
- Character data has its own partition so that erasing or reflashing system settings never touches a character, and so character writes do not wear the partition that holds radio bonds.

### 5.2 Layout inside `tkdata` and atomic activation

Two slots, 0 and 1. One is active; the other holds the previous character or the transfer being activated.

| Key | Content |
|---|---|
| `pk0`, `pk1` | PACK bytes exactly as received, followed by their CRC32 |
| `pl0`, `pl1` | PLAY STATE bytes in canonical form, followed by their CRC32 |
| `act` | One byte: 0, 1, or 255 for "no character yet" |

Activation of a push into inactive slot S:

1. Write `pkS` (and the reconciled, fresh or supplied play state to `plS`).
2. Read both back and check their CRC32.
3. Write `act` = S. This single one-byte write is the commit point.
4. Send COMMIT_ACK.

Power loss before step 3 leaves the old slot active and intact. Power loss after step 3 leaves the new slot active and complete. The old slot is not erased; it is the rollback copy until the next push overwrites it.

Routine play saves rewrite `pl` of the active slot. At boot, if the active `pl` fails its CRC the device builds a fresh play state from the pack and tells the player; if the active `pk` fails its CRC the device falls back to the other slot if that one is good, else shows "no character".

Two claims here rest on the storage library and are unverified by me: that replacing a single value is power-loss safe (old or new, never half), and that wear is levelled across the partition. The power-cut vectors in section 6 exist to prove or break the first. Wear estimate, arithmetic only: a play save of about 50 to 140 bytes occupies roughly 4 to 7 entries of 32 bytes, a 4 KiB page holds about 126 entries, so roughly 18 to 30 saves per page and, over about 62 usable pages, more than 1000 saves per erase cycle of the partition. At a typical rated 100,000 erase cycles that is on the order of 100 million saves. Even if this is wrong by a factor of 100 it is not a constraint.

A plain two-file layout on a small flash file system would also satisfy this contract. I prefer the key-value store because v1 already uses it with save-failure rollback and it adds no new component.

## 6. Test vectors both sides must pass

Each vector gets a file in a shared fixtures folder when implementation starts; the hex below is the reference content. "Both" means the firmware host tests and the web app tests each run it.

### 6.1 Checksums and wrapping

| ID | Input | Expected | Side |
|---|---|---|---|
| K1 | CRC32 of ASCII `123456789` | 0xCBF43926 | Both |
| K2 | CRC32 of empty input | 0x00000000 | Both |
| K3 | CRC32 of the single byte 0x00 | 0xD202EF8D | Both |
| K4 | CRC32 of bytes 0x00 to 0xFF in order | 0x29058C73 | Both |
| S1 | Serial wrap of HELLO `01000200` | `0201020205fbdaceab00` | Both |
| S2 | Serial wrap of COMMIT txn 1 `0401` | `0704016de7b25200` | Both |
| S3 | Serial wrap of the F2 BEGIN frame | `040201010388010105cec39c07010101054d48f7a200` | Both |
| S4 | Serial stream: 7 bytes of ASCII log text, 0x00, then S1 | Exactly one HELLO delivered, garbage dropped | Both |
| S5 | S2 with one bit flipped | No frame delivered, no reply | Both |

### 6.2 Codec

| ID | Input | Expected | Side |
|---|---|---|---|
| C1 | Mara Vale canonical JSON (pack specification section 6) | The 392-byte PACK there, CRC32 0x079CC3CE | Web app encodes; firmware decodes to the same field values |
| C2 | Fresh play state for Mara Vale | 22 bytes `a50082020001484d41524156414c4502070300041828`, CRC32 0xC6F4E585 | Both encode |
| C3 | Mid-session play state | 41 bytes, CRC32 0x1F75FE17 (hex in the pack specification) | Both encode |
| C4 | BUNDLE of C1 and C3 | 434 bytes: 0x82, then C1, then C3. CRC32 0xE5AE039B | Both |
| C5 | C1 with an extra unknown top-level key 23 holding a text string | Accepted; known fields identical to C1; read-back returns the pushed bytes unchanged | Firmware |
| C6 | C1 with `v` = [3, 0] | `E_PACK_VERSION`, detail 2 | Firmware |
| C7 | C1 with `v` = [2, 9] | Accepted | Firmware |
| C8 | C1 re-encoded with an indefinite-length top map | `E_DECODE` | Firmware |
| C9 | C1 with map keys out of order, and separately with a duplicated key | `E_DECODE` | Firmware |
| C10 | C1 with a float where `ac` should be | `E_DECODE` | Firmware |
| C11 | Name of 21 characters | Web app refuses to encode; firmware answers `E_PACK_INVALID` detail 3 | Both |
| C12 | Label `Ki · pts` (8 characters, 9 bytes) and a 10-character label made only of middle dots (20 bytes) | Both accepted: limits count characters | Both |
| C13 | Web app input `Zoe's "Flame"-Blade` typed with e-diaeresis (U+00EB), a curly apostrophe (U+2019), curly double quotes (U+201C, U+201D) and a long dash (U+2014) | Normalised to plain `Zoe's "Flame"-Blade` before encoding | Web app |
| C14 | A text string containing a valid code point outside the repertoire (for example U+00E9) | Accepted; drawn as `?` | Firmware |
| C15 | A text string with invalid UTF-8 (byte 0xC2 followed by 0x20) | `E_DECODE` | Firmware |
| C16 | Pack with no `cast`, `abil`, `res`, `hd` or `quick` | Accepted; missing values drawn as `--`, never 0 | Firmware |
| C17 | Two resources with the same id | `E_PACK_INVALID` detail 10 | Both |
| C18 | PACK of 4097 bytes | BEGIN refused with `E_TOO_LARGE` | Firmware |
| C19 | Synthetic worst-case pack: every list full, every string at its limit, every number at its largest | Accepted; 1242 bytes with ASCII text | Both |

### 6.3 Frames

| ID | Frame | Hex |
|---|---|---|
| F1 | HELLO | `01000200` |
| F2 | BEGIN, txn 1, PACK, KEEP, length 392, CRC32 0x079CC3CE | `0201010088010000cec39c0700000000` |
| F3 | First DATA of C1 at `frame_max` 20 (seq 0) | `03010000ad0082020001484d41524156414c4502` |
| F4 | Last DATA of C1 at `frame_max` 20 (seq 24, 8 bytes) | `030118006431302066697265` |
| F5 | ACK after the last chunk (next seq 25) | `83011900` |
| F6 | COMMIT_ACK, pack rev 7, play seq 24 | `84010700000018000000` |
| F7 | ERROR `E_CRC` on txn 1 | `7f010900` |
| F8 | STAT_ACK, active present, Mara Vale, rev 7, seq 23 | `8600014d41524156414c450700000017000000` |
| F9 | BEGIN, txn 2, PLAY C3, base seq 23 | `020202002900000017fe751f17000000` |

Chunking checks: C1 at `frame_max` 20 is 25 chunks (24 of 16 bytes and one of 8); at 244 it is 2 chunks (240 and 152).

### 6.4 Transfer scenarios

Start state for each unless stated: Mara Vale rev 7 active with play state C3 (seq 23), window open.

| ID | Scenario | Expected |
|---|---|---|
| T1 | Push C1 again, KEEP, at `frame_max` 20 | COMMIT_ACK rev 7, seq 24. Play state equals C3 with seq 24. No device prompt |
| T2 | T1 at `frame_max` 244 and over serial | Same result |
| T3 | Push with one data byte altered | ERROR `E_CRC` at COMMIT. STAT still shows rev 7, seq 23 |
| T4 | Disconnect after chunk 10 | Staging dropped. After reconnect STAT shows rev 7, seq 23 |
| T5 | Skip chunk seq 5 | Device answers ACK next = 5 on receiving 6; sender resumes from 5; transfer completes |
| T6 | Send chunk seq 3 twice | ACK next = 4; no error; transfer completes |
| T7 | Stop sending for 6 s mid-transfer | ERROR `E_TIMEOUT`; old character intact |
| T8 | COMMIT after only 300 of 392 bytes | ERROR `E_LENGTH` |
| T9 | BEGIN with the window closed (serial) | ERROR `E_NOT_AUTHORISED`. HELLO and STAT still answered |
| T10 | Second BEGIN while a transfer is open | ERROR `E_BUSY`; first transfer unaffected |
| T11 | Cut power at a random point between COMMIT and COMMIT_ACK, 50 times | After every boot the device runs either the complete old character and state or the complete new one. Never a mix, never none |
| T12 | Cut power during a routine play save, 50 times | After boot play state is the old or the new value with a valid CRC |
| T13 | GET PLAY | Bytes equal C3; host COMMIT_ACK; STAT unchanged (seq 23) |
| T14 | GET PACK after C5 was pushed | Bytes and CRC32 identical to what was pushed, unknown key included |
| T15 | Push PLAY with base seq 20 while device is at 23 | ERROR `E_SEQ_CONFLICT`. With the force flag: device prompt, then accepted, seq 24 |
| T16 | Push PLAY whose `cid` differs | ERROR `E_CID_MISMATCH` |
| T17 | Push PACK with RESET, press nothing at the prompt | ERROR `E_USER_DECLINED` after 20 s; state unchanged |
| T18 | Push PACK with RESET, confirm | Play state is fresh: hp 40, seq 0 |
| T19 | Push a pack with a different `cid`, confirm, then ROLLBACK, confirm | After the push: new character, fresh state. After rollback: Mara Vale rev 7 with play state C3 |
| T20 | ROLLBACK with nothing in the other slot | ERROR `E_NO_OBJECT` |
| T21 | HELLO with protocol 3 | ERROR `E_PROTOCOL` detail 2 |
| T22 | Host is silent for 121 s after HELLO | Device disconnects; radio off |

### 6.5 Reconciliation and rests

Each starts from play state C3 on pack C1. These define the firmware's reducer; the web app needs them only if it previews a rest or a re-push.

| ID | Action | Expected play state |
|---|---|---|
| R1 | KEEP push of rev 8 with `hp_max` 48, otherwise as C1 | hp 35 (27 + 8), pack_rev 8, seq 24, rest unchanged. 42 bytes, CRC32 0xCA05CAEC |
| R2 | KEEP push with `hp_max` 20 | hp 20 |
| R3 | KEEP push with `slots` [1] | slots_spent [1] |
| R4 | KEEP push that removes resource id 2 and adds id 3 | res_spent {1: 1}; id 3 unspent |
| R5 | Short rest (2024 preset) | 2nd Wind spent 0 (one restored), Surge spent 0, slots_spent [2] unchanged, hp 27, temp 5, d10 spent 1, poisoned kept, seq 24. 36 bytes, CRC32 0xE289D66F |
| R6 | Long rest (2024 preset) | hp 40, temp 0, nothing spent, poisoned kept, seq 24. 27 bytes, CRC32 0x5D05D351 |
| R7 | Long rest with `lr_hd_pct` 50, `lr_hd_min` 1, hit dice 4d10 with 3 spent | Regain max(1, floor(4 x 50 / 100)) = 2; d10 spent 1 |
| R8 | Long rest with `lr_hd_pct` 50, hit dice 5d10 and 3d6, spent 3d10 and 2d6 | Regain floor(8 x 50 / 100) = 4, largest first: d10 spent 0, d6 spent 1 |
| R9 | Long rest with `lr_hd_pct` 50, `lr_hd_min` 1, hit dice 1d10 with 1 spent | floor(1 x 50 / 100) = 0, minimum 1 applies; d10 spent 0 |
| R10 | Short rest with 2nd Wind spent 3 of 3 | Spent 2 (`sr` = 1 restores one use) |
| R11 | Long rest with flag bit 4 clear and temp 5 | temp stays 5 |
| R12 | hp 0 with death [1, 2], then heal 4 | hp 4, death [0, 0] |
| R13 | Pack with no `rules` section, long rest | Behaves as the 2014 preset |

## 7. Open points

1. Passkey pairing behaviour per browser and operating system is unverified; level 1 stays off until a bench matrix exists.
2. The v2 firmware image size with the Bluetooth stack is unknown; the 4 MiB slots are a guess with margin.
3. Storage power-loss behaviour is assumed from the library's design, not tested. T11 and T12 decide it.
4. Real connection intervals and negotiated frame sizes on Trevor's phones are unknown; the timing estimates are arithmetic.
5. The service UUID, the window gesture and the wording of device prompts are left to the firmware and interface teams.
