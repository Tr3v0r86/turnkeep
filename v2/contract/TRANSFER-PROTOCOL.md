# Turnkeep transfer protocol v2

Status: contract round 2, 2026-12-24. This file is the implementation contract; it applies the web app review (C1 to C14) and the interface review (A2, G9). Round 3 (2026-12-25, `ROUND3-SPEC.md` "the round 3 spec", `PARTY-LINK.md`) adds PARTY, SETUP, objects 4 and 5; an old host or box can ignore all of it. Nothing here has run on a radio or a board. Object formats are in `CHARACTER-PACK-V2.md` ("the pack document"); golden files are in `VECTORS.md`. Words like "ACK" are frame names from section 2.

Thesis: one small frame protocol carries objects to and from the device. Bluetooth LE and USB serial are two carriers for the same frames. A transfer is staged, checked and then activated in one atomic step, so a failed push always leaves the last good character running.

"Host" is the web app. "Device" is the box. All multi-byte integers are little-endian. "Must" is binding on both sides.

## 1. Carriers

### 1.1 Bluetooth LE GATT

One custom primary service. These UUIDs are generated once and frozen.

| Item | UUID | Properties | Role |
|---|---|---|---|
| Service | `73410001-7f06-4b82-8176-12364f21eb6f` | primary | |
| RX | `73410002-7f06-4b82-8176-12364f21eb6f` | Write (with response) only | Host to device. One frame per write |
| TX | `73410003-7f06-4b82-8176-12364f21eb6f` | Notify only, with the standard 0x2902 descriptor | Device to host. One frame per notification |
| INFO | `73410004-7f06-4b82-8176-12364f21eb6f` | Read only | The 14-byte body of HELLO_ACK (2.3) |

No characteristic needs encryption or pairing. RX accepts a value of 1 to 244 bytes, long (prepared) writes are refused, and a valid write always gets a normal write response; protocol errors travel only as ERROR frames on TX.

Host order after connecting: discover the service, start notifications on TX, then send HELLO as the first write. The host must take `frame_max` from HELLO_ACK. INFO is for diagnostics; it may have been read before the link size was settled.

Advertising:

| Packet | Bytes | Content |
|---|---|---|
| Advertisement | 21 of 31 | Flags `02 01 06`; complete 128-bit service list `11 07 6f eb 21 4f 36 12 76 81 82 4b 06 7f 01 00 41 73` |
| Scan response | 15 of 31 | Complete local name, `0e 09` then `Turnkeep-XXXX` |

- `XXXX` is the last two bytes of the device's Bluetooth address as four uppercase hex digits. The same digits are on the screen while the link window is open.
- The identifier and the name do not fit in one packet (3 + 18 + 15 = 36 bytes), hence the split. That each browser's chooser shows the scan response name is a bench check.
- The host requests devices filtered on the service UUID.
- The device advertises only while the link window is open and no central is connected. One central at a time.
- The device asks for an ATT MTU of 247.

### 1.2 Frame size

A browser page cannot read the negotiated MTU, so the device tells the host.

- Bluetooth: `frame_max` = min(ATT_MTU - 3, 244), at least 20. The device computes it when it answers HELLO, and it stays fixed until the next HELLO.
- USB serial: `frame_max` = 244.
- Every frame except DATA is 20 bytes or less, so the host can send them before it knows `frame_max`.
- A DATA frame has a 4-byte header and carries up to `chunk` = `frame_max` - 4 bytes: 16 at the minimum, 240 at the maximum.
- The sender must fill every DATA frame to `chunk` bytes except the last one of the object. The receiver accepts any length from 1 to `chunk`.

| Object | Size | DATA frames at 20 | DATA frames at 244 |
|---|---|---|---|
| Mara Vale PACK | 392 | 25 (24 x 16 + 8) | 2 (240 + 152) |
| Worst-case ASCII PACK | 1242 | 78 | 6 |
| Hard-cap PACK | 4096 | 256 | 18 |
| Portrait (object 4) | 32784 | 2049 | 137 |

Time estimate, not measured: at 60 ms per acknowledged write the Mara Vale pack takes about 1.5 s at the minimum frame and well under 0.5 s at 244.

### 1.3 USB serial

The same frames, wrapped for a byte stream:

- On the wire: COBS(frame, then CRC32 of the frame as 4 little-endian bytes), then one 0x00 byte. The longest wrapped frame is 250 bytes.
- The receiver splits on 0x00 and silently drops an empty block, a block over 249 bytes, one that fails COBS decoding, one shorter than 6 bytes decoded, or one that fails its CRC. Stray log text therefore cannot be taken for a frame. Release firmware still keeps logs off this port.
- The host ignores baud rate and opens the port without toggling DTR or RTS where the browser allows it. Whether opening the port resets the board is a bench check.
- Bluetooth frames carry no per-frame CRC; the link layer has one. The whole-object CRC32 applies on both carriers.

### 1.4 Other carriers

The frame layer needs only an ordered pipe. A box-hosted Wi-Fi page is not part of version 2.0. If it is added it posts a whole object with the BEGIN fields, and the section 3 checks apply unchanged. The `.tkpack` file (raw PACK bytes) is the no-radio fallback between people.

## 2. Frames

### 2.1 Header

| Offset | Field | Size | Notes |
|---|---|---|---|
| 0 | `type` | u8 | See 2.2 |
| 1 | `txn` | u8 | Transfer number, 1 to 255; 0 on frames outside a transfer |
| 2 | body | 0 or more | See 2.2 |

A reply has the request's type with bit 7 set. PROMPT and ERROR are the two device frames with types of their own. A receiver ignores extra bytes after a body it knows, so a later version can extend a body. A frame shorter than its fixed body is `E_BAD_FRAME`.

### 2.2 Frame types

H is host, D is device. "Total" includes the 2-byte header. Offsets in the body column count from the start of the frame.

| Type | Name | Direction | Body | Total |
|---|---|---|---|---|
| 0x01 | HELLO | H to D | 2 protocol u8 = 2; 3 flags u8 = 0 | 4 |
| 0x81 | HELLO_ACK | D to H | See 2.3 | 16 |
| 0x02 | BEGIN | sender | 2 object u8; 3 flags u8; 4 length u16; 6 crc32 u32; 10 expect_rev u32; 14 base_seq u32 | 18 |
| 0x82 | BEGIN_ACK | receiver | 2 next_offset u16; 4 ack_every u8 | 5 |
| 0x03 | DATA | sender | 2 offset u16; 4 data, 1 to `chunk` bytes | 5 to `frame_max` |
| 0x83 | ACK | receiver | 2 next_offset u16; 4 status u8 (0 progress, 1 rejected) | 5 |
| 0x04 | COMMIT | sender | none | 2 |
| 0x84 | COMMIT_ACK | receiver | 2 rev u32; 6 seq u32; 10 result u8 (bit 0 unchanged) | 11 |
| 0x05 | ABORT | H to D | 2 mode u8 (0 discard, 1 suspend); 3 reason u8 (0, or a section 3.8 code; for the log only) | 4 |
| 0x85 | ABORT_ACK | D to H | none | 2 |
| 0x06 | STAT | H to D | none, `txn` 0 | 2 |
| 0x86 | STAT_ACK | D to H | 2 slots u8 (bit 0 active character, bit 1 rollback copy); 3 active cid, 8 bytes; 11 active rev u32; 15 seq u32 | 19 |
| 0x07 | GET | H to D | 2 object u8 | 3 |
| 0x08 | ROLLBACK | H to D | none, `txn` 0 | 2 |
| 0x88 | ROLLBACK_ACK | D to H | 2 rev u32; 6 seq u32 | 10 |
| 0x09 | BYE | H to D | none, `txn` 0. No reply | 2 |
| 0x0B | PARTY | H to D | 2 op u8 (0 ask, 1 set, 2 clear); 3 key, 16 bytes, zeros for ask and clear. `txn` 0 | 19 |
| 0x8B | PARTY_ACK | D to H | 2 state u8 (0 no code, 1 code set); 3 party tag u16, 0 if none. `txn` 0 | 5 |
| 0x0C | SETUP | H to D | 2 op u8 (0 ask, 1 set role); 3 role u8 (0 player, 1 DM; 0 for ask). `txn` 0 | 4 |
| 0x8C | SETUP_ACK | D to H | 2 features u8 (bit 0 portrait, bit 1 log, bit 2 DM role); 3 role u8; 4 portrait crc32 u32; 8 log next u32. `txn` 0 | 12 |
| 0x8A | PROMPT | D to H | 2 reasons u8 (see 3.4); 3 seconds u8 the prompt will wait | 4 |
| 0x7F | ERROR | D to H | 2 code u8; 3 detail u8 | 4 |

- A device success is always the matching reply and a device failure is always ERROR. ERROR carries the `txn` of the frame it answers.
- The host never sends ERROR; it uses ABORT. The device never sends ABORT; it uses ERROR.
- STAT_ACK with no active character has slots bit 0 clear and `cid`, `rev` and `seq` all zero. It has one spare byte below the 20-byte floor and must not grow.

Objects: 1 PACK (cap 4096 bytes), 2 PLAY (cap 256), 3 BUNDLE (cap 4353), a CBOR array `82` then PACK then PLAY; 4 PORTRAIT (cap 32784, host to device only); 5 LOG (cap 1040, device to host only). Objects 4 and 5 are in 3.11 and 3.12.

BEGIN flags from the host (object 4 takes none): bit 0 RESET (PACK only); bit 1 FORCE (PLAY and BUNDLE only: ignore `base_seq`). Any other bit, or a bit on the wrong object, is `E_UNSUPPORTED`. Flags from the device are 0.

### 2.3 HELLO_ACK body, also the INFO value

| Body offset | Field | Type | Notes |
|---|---|---|---|
| 0 | protocol | u8 | 2 |
| 1 | frame_max | u16 | For this session. INFO read outside a session gives the value for the current link |
| 3 | obj_max | u16 | 4608 in version 2.0. The per-object caps in 2.2 also apply |
| 5 | link | u8 | 0 window closed (possible on USB only), 1 window open. 2 is reserved for an encrypted link |
| 6 | window_left | u8 | Seconds left in the link window, 0 when closed |
| 7 | firmware | 3 x u8 | major, minor, patch |
| 10 | pack_major | u8 | 2 |
| 11 | caps | u8 | Bit 0 rollback supported. Bit 1 passkey pairing and bit 2 write without response are reserved, 0 |
| 12 | epoch | u16 | Storage epoch, non-zero (pack document 3.2) |

### 2.4 Sessions and transfer numbers

- A session runs from a HELLO to the next HELLO, a BYE or a disconnect. HELLO is valid at any time and always starts a new session. An open transfer is suspended by it (3.5).
- Before the first HELLO on a connection every other frame gets `E_BAD_STATE`.
- The host numbers BEGIN and GET with `txn` 1, 2, 3 and so on. A number is never reused in a session, even if the BEGIN was refused. After 255 the host sends HELLO.
- So the pair (`txn`, `offset`) names one chunk within a session, and the play state `seq` never restarts at all (pack document 3.2).
- One transfer at a time.

How the device treats a frame that carries a transfer number:

| Frame | `txn` is the open transfer | `txn` at or below the last one used, not open | `txn` above the last one used |
|---|---|---|---|
| BEGIN | Same 16 body bytes: repeat BEGIN_ACK with the current `next_offset`. Different: `E_BUSY` | `E_BUSY` if a transfer is open, else `E_BAD_STATE` | `E_BUSY` if a transfer is open, else process |
| GET | Repeat the device's BEGIN if no BEGIN_ACK has arrived, else drop | As BEGIN | As BEGIN |
| DATA, ACK, BEGIN_ACK | Process | Drop silently | `E_BAD_STATE` |
| COMMIT | Process; drop a repeat while the first is still being worked on | Most recent transfer: send its final reply again. Older: drop | `E_BAD_STATE` |
| ABORT | Process | ABORT_ACK | ABORT_ACK, the number is not used up |

`E_BUSY` does not disturb the open transfer and does not use up the number on the device.

### 2.5 Chunks and acknowledgement

`offset` is the byte position of the first data byte in the object. Byte offsets, not chunk counts, so a transfer can resume at a different frame size.

Receiver:

1. A DATA frame whose `offset` equals the next expected offset is accepted. If `offset` + data length passes the announced length, answer `E_LENGTH` and drop the transfer.
2. Send ACK status 0 with the new `next_offset` when `ack_every` chunks have been accepted since the last ACK or BEGIN_ACK, and always when the object is complete.
3. A DATA frame with any other `offset` is discarded. Send ACK status 1 with the wanted `next_offset`, at most once per 500 ms until a chunk is accepted. It counts as an ACK for rule 2.

Sender:

1. Start at the `next_offset` in BEGIN_ACK.
2. Never have more than `ack_every` chunks sent since the last ACK or BEGIN_ACK.
3. On ACK status 0, record the offset and carry on. On ACK status 1, move to its `next_offset` and send from there.
4. No ACK within 3 s when one is due: send again from the last acknowledged offset, at most twice, then give up (the host sends ABORT suspend; the device sends `E_TIMEOUT`).

`ack_every` is 8 in version 2.0, sent by the device in BEGIN_ACK when it receives and by the host when it receives. The sender must obey the value it is given, 1 to 255.

### 2.6 CRC32

CRC-32/ISO-HDLC, the zlib and Ethernet one: polynomial 0x04C11DB7 (reflected 0xEDB88320), initial value 0xFFFFFFFF, input and output reflected, final XOR 0xFFFFFFFF. Check value for ASCII `123456789`: 0xCBF43926. It covers the whole object exactly as sent, and nothing else. On the wire it is a little-endian u32. The firmware must use a table or bitwise routine that passes the check value on the host; a chip ROM routine may replace it only after it passes the same vectors on the board.

## 3. Transfers

### 3.1 Every session starts the same way

1. HELLO, HELLO_ACK. The host stops if `protocol` is not 2 (reload or update message) or `pack_major` is not 2.
2. STAT, STAT_ACK. The host always sends STAT, and compares `epoch`, `cid`, `rev` and `seq` with what it remembers.
3. If `link` is 0 (USB, window closed) the host tells the player to open the window on the box and repeats HELLO every second until `link` is 1.

### 3.2 Expected revision

BEGIN for any object carries `expect_rev`: the revision the host believes is active on the box, 0 for "no character".

- If the host remembers this (`epoch`, `cid`), it sends the `rev` it remembers. If STAT shows something else, the app explains ("the box has revision 7, this phone last saw 5"), and only after the player agrees does it send the value from STAT.
- If the host remembers nothing for this box, or the box holds another character, the app shows what is there and, once the player agrees, sends the value from STAT.
- The device compares `expect_rev` with the active `rev` (0 if none). A mismatch is `E_REV_CONFLICT`. There is no wildcard and no force flag for it.
- After agreeing to replace a newer sheet the host gives its pack a `rev` above the box's before sending.

`base_seq` is the `seq` the play state in a PLAY or BUNDLE was based on, 0 for "no character". A mismatch is `E_SEQ_CONFLICT` unless FORCE is set. For PACK the host sends 0 and the device ignores it.

### 3.3 Push, host to device

Checks at BEGIN, in this order. The first failure is the answer.

| # | Check | Error |
|---|---|---|
| 1 | Frame is at least 18 bytes | `E_BAD_FRAME` |
| 2 | HELLO seen | `E_BAD_STATE` |
| 3 | Link window open (4.1) | `E_NOT_AUTHORISED` |
| 4 | Transfer number rules (2.4) | `E_BUSY`, `E_BAD_STATE` |
| 5 | Object is 1 to 4 and flags are allowed for it | `E_UNSUPPORTED`, detail the object or the flags byte |
| 6 | Length is not 0; length is within the object's cap | `E_LENGTH`; `E_TOO_LARGE` |
| 7 | For PLAY and PORTRAIT, a character is active | `E_NO_OBJECT` |
| 8 | `expect_rev` equals the active `rev` | `E_REV_CONFLICT` |
| 9 | For PLAY and BUNDLE without FORCE, `base_seq` equals the current `seq` | `E_SEQ_CONFLICT` |
| 10 | Battery allows a flash write (once a gauge exists) | `E_LOW_BATTERY` |

Checks 1 to 4 also apply to GET, with 3 bytes as the minimum. On success of a push the device commits any pending number on screen, closes the pools page or rest sheet, shows RECEIVING, prepares the staging buffer (RAM, 4608 bytes, static or PSRAM, never on a task stack; object 4 has its own 32784-byte buffer, 3.11) and answers BEGIN_ACK.

DATA and ACK follow 2.5. Then the host sends COMMIT and the device works through this list before it answers:

| # | Step | Error |
|---|---|---|
| a | Received length equals announced length | `E_LENGTH` |
| b | CRC32 matches | `E_CRC` |
| c | PACK with RESET clear and bytes equal to the active PACK: answer COMMIT_ACK with the current `rev` and `seq` and result bit 0 set. Done, nothing is written | |
| d | Decode and validate in the order given in the pack document 2.7 and 3.1. A BUNDLE that is not `82` plus two maps is `E_DECODE` | `E_DECODE`, `E_PACK_VERSION`, `E_PACK_INVALID`, `E_CID_MISMATCH` |
| e | Checks 8 and 9 again | as above |
| f | Compute the new play state (pack document 3.3). If section 3.4 asks for a prompt, send PROMPT and wait | `E_USER_DECLINED`, `E_PROMPT_TIMEOUT` |
| g | Store and activate (5.2) | `E_STORAGE` |
| h | Clear the undo history, draw the main screen, answer COMMIT_ACK with the now active `rev` and `seq` | |

Only COMMIT_ACK means the new character is live. Any ERROR to COMMIT ends the transfer and drops the staging buffer. Until step g completes, the previous character is untouched.

Buttons: while RECEIVING, single presses are ignored and holding both buttons for 1200 ms cancels the transfer on the device (`E_USER_DECLINED`, detail 1, staging dropped). From COMMIT to its reply all input is ignored except the answer to a prompt.

### 3.4 Device prompt

The device asks before anything that can lose play. PROMPT tells the host so the app can say "look at the box".

| Reason bit | Asked when a character is active and |
|---|---|
| 0 | the pushed `cid` is different |
| 1 | the play state is replaced: PACK with RESET, BUNDLE, or PLAY |
| 2 | a same-character KEEP push is lossy |
| 3 | a same-character PACK or BUNDLE has a `rev` equal to or below the active one, with different bytes |
| 4 | ROLLBACK was requested |

All bits that apply are set. An empty box never prompts.

- The prompt shows the incoming name, HP and AC and the reason in words, and waits 20 s.
- Accept: hold plus (right) for 1000 ms. The press must start at least 500 ms after the prompt appeared, with both buttons up at some point since then. A tap on plus does nothing.
- Decline: tap minus (left), or tap both. `E_USER_DECLINED`, detail 0.
- Silence for 20 s: `E_PROMPT_TIMEOUT`. The old character stays.

### 3.5 Abort, suspend and resume

A transfer the device is receiving ends in one of three ways: committed, dropped or suspended. A suspended transfer keeps its staging buffer, its accepted offset and its BEGIN fields.

| Event | Staging |
|---|---|
| ABORT mode 0 | Dropped |
| ABORT mode 1, disconnect, HELLO, `E_TIMEOUT` (gap or total) | Suspended |
| Any other ERROR ending the transfer, cancel on the device | Dropped |
| Link window closes, BYE, device restart | Dropped |

Resume is automatic and needs no flag. When a BEGIN passes the checks and its 16 body bytes equal those of the suspended transfer, BEGIN_ACK answers with the accepted offset and the host continues from there, at whatever `chunk` size now applies. The `txn` may differ. Any other valid BEGIN drops the suspended transfer and starts at 0. The host must always start at `next_offset`, never assume 0. If `next_offset` already equals the length, the host goes straight to COMMIT.

A host that wants a clean start sends ABORT mode 0 first; with any `txn` it also drops a suspended transfer. Reads (3.6) never resume.

ABORT is answered with ABORT_ACK in every state after HELLO. During a prompt, ABORT, HELLO, BYE and a disconnect take the prompt off the screen and have the effect in the table above; nothing has been written yet. Once step g has begun the device finishes it, answers the COMMIT, and then answers the ABORT.

### 3.6 Read-back, device to host

1. The host sends GET with a new `txn` and object 1, 2, 3 or 5. `E_NO_OBJECT` (detail: the object) if there is no character.
2. The device takes a snapshot and becomes the sender: BEGIN with the same `txn`, flags 0, length, CRC32, `expect_rev` = active `rev`, `base_seq` = current `seq`.
3. The host answers BEGIN_ACK with `next_offset` 0. DATA and ACK follow 2.5.
4. The device sends COMMIT. The host checks length and CRC32 and answers COMMIT_ACK with all nine body bytes 0. If the check fails it sends ABORT mode 0 and may GET again with a new `txn`.

Reading changes nothing. Presses during a read apply as usual and show as a higher `seq` next time. The device screen does not have to change during a read.

### 3.7 Rollback

ROLLBACK needs an open window and always prompts (reason bit 4). `E_BUSY` while a transfer is open, `E_NO_OBJECT` with detail 0 if there is no rollback copy. The previous character returns with its own play state as it was when it was replaced, except that `seq` becomes the next box-wide value. The two slots swap roles, so a second ROLLBACK undoes the first. A suspended transfer is dropped. The undo history is cleared.

Replacing a same-character pack also fills the rollback slot, so rollback after a KEEP push returns the earlier sheet and the play state of that moment.

### 3.8 Error codes

| Code | Name | Meaning | Detail byte |
|---|---|---|---|
| 0x01 | E_NOT_AUTHORISED | No open link window | 0 |
| 0x02 | E_BUSY | A transfer or prompt is already running, or the other carrier holds the session | 0 |
| 0x03 | E_PROTOCOL | HELLO protocol number not supported | Supported number |
| 0x04 | E_BAD_FRAME | Unknown type, or frame too short | Offending type |
| 0x05 | E_BAD_STATE | Frame not valid now | Offending type |
| 0x06 | E_REV_CONFLICT | `expect_rev` is not the active revision | 0 (send STAT) |
| 0x07 | E_TOO_LARGE | Announced length over the cap | Object type |
| 0x08 | E_LENGTH | Length 0, data past the end, or COMMIT too early | 0 |
| 0x09 | E_CRC | Object CRC32 mismatch | 0 |
| 0x0A | E_DECODE | Not valid CBOR in the agreed profile, or bad UTF-8 | 0 |
| 0x0B | E_PACK_VERSION | Object major not supported | Supported major |
| 0x0C | E_PACK_INVALID | A field is missing or out of bounds | Top-level key; 0x80 + key for a play state |
| 0x0D | E_CID_MISMATCH | Play state belongs to another character | 0 |
| 0x0E | E_SEQ_CONFLICT | `base_seq` is not the current `seq` | 0 (send STAT) |
| 0x0F | E_STORAGE | Flash write or verify failed; last good character kept | 0 |
| 0x10 | E_TIMEOUT | A transfer timer expired; staging kept for resume | 0 gap, 1 total |
| 0x11 | E_NO_OBJECT | Nothing stored to read, change or roll back to | Object type |
| 0x12 | E_UNSUPPORTED | Object or flag not supported | Offending value |
| 0x13 | E_USER_DECLINED | Refused on the device | 0 prompt, 1 transfer cancelled |
| 0x14 | E_LOW_BATTERY | Battery too low to write flash. Not sent until a gauge exists | 0 |
| 0x15 | E_PROMPT_TIMEOUT | Nobody answered the device prompt | 0 |

An unknown code is shown to the player as "device error" with the number. A refused HELLO (0x03) does not start a session.

### 3.9 Timeouts

| Timer | Side | Value | On expiry |
|---|---|---|---|
| Link window | Device | 60 s, paused while a central is connected (4.1) | Radio off, window closed |
| Connected, no HELLO | Device | 30 s | Disconnect; window resumes |
| Session idle: no valid frame | Device | 120 s | Disconnect, window closed |
| Window hard limit from the gesture | Device | 10 min | Disconnect, window closed; a running commit finishes first |
| Transfer gap: no frame of the open transfer | Device | 5 s | `E_TIMEOUT` detail 0, suspended |
| Transfer total: BEGIN to COMMIT | Device | 120 s; 300 s for object 4 | `E_TIMEOUT` detail 1, suspended |
| Device prompt | Device | 20 s | `E_PROMPT_TIMEOUT` |
| Reply to HELLO, STAT, BEGIN, GET, ABORT | Host | 3 s, then the same frame once more | Report failure |
| ACK due | Sender | 3 s, see 2.5 | |
| Reply to COMMIT, ROLLBACK | Host | 10 s; after PROMPT, its `seconds` + 10 s | COMMIT once more, then STAT to learn the outcome. ROLLBACK: STAT only |

Gap and total timers stop at COMMIT. When the device is the sender the same gap timer covers a silent host, and a timed-out read is simply dropped. The values are starting points to tune on real phones.

### 3.10 PARTY and SETUP

Both take a 0 `txn`, need no prompt and are answered at once. An ERROR carries the `txn` of the frame (0).

PARTY checks, first failure answers: 19 bytes (`E_BAD_FRAME`); HELLO seen (`E_BAD_STATE`); link window open, for ask too (`E_NOT_AUTHORISED`); no transfer or prompt open (`E_BUSY`); op 0 to 2, and not an all-zero key for set (`E_UNSUPPORTED`, detail the op); stored (`E_STORAGE`, old key kept). Setting the key already stored writes nothing and succeeds. The box forgets the members it knew. A suspended transfer is not touched. The key and tag are defined in `PARTY-LINK.md` 3.3.

SETUP checks, first failure answers: 4 bytes (`E_BAD_FRAME`); HELLO seen (`E_BAD_STATE`); link window open, ask included (`E_NOT_AUTHORISED`); no transfer or prompt open (`E_BUSY`); op 0 or 1, then role 0 or 1 (`E_UNSUPPORTED`, detail the op or the role); stored (`E_STORAGE`, old role kept). Setting the role already stored writes nothing. The box shows `DM BOX` or `PLAYER BOX` for 2.5 s. SETUP does not replace PARTY.

SETUP_ACK's portrait CRC32 is that of the whole object 4 held for the active character, 0 if none. `log next` is the number the next log event will get.

An old box answers `E_BAD_FRAME` with detail 0x0B or 0x0C and the session goes on; the host treats the feature as absent. An old box also answers `E_UNSUPPORTED` detail 4 or 5 for those objects. The host asks SETUP after every HELLO and STAT with the window open. One send runs: HELLO, STAT, SETUP ask, GET log, PACK, GET play state, SETUP ask, portrait if the app has one and its CRC differs (or a remove if the player removed it in this app and the box still has one), BYE. Log and portrait failures are reported but never turn a good send into a failed one.

### 3.11 Portrait, object 4

| Offset | Field | Size | Notes |
|---|---|---|---|
| 0 | version | u8 | 1 |
| 1 | format | u8 | 1: RGB565, u16 little-endian, red in the top 5 bits |
| 2, 3 | width, height | u8 each | 128 and 128, or 0 and 0 for "remove the portrait" |
| 4 | cid | 8 | Must be the active character |
| 12 | reserved | 4 | 0, ignored on read |
| 16 | pixels | 32768 | Rows from the top, left to right. None when removing |

Exact length 32784, or 16 to remove. BEGIN: flags 0, `expect_rev` the active revision, `base_seq` 0 and ignored. The checks of 3.3 apply, check 7 included (`E_NO_OBJECT` detail 4); check 9 does not. GET 4 is `E_UNSUPPORTED` detail 4. COMMIT steps, first failure answers:

1. Length, then CRC32, as for other objects.
2. Version, format, sizes and exact length, else `E_DECODE` detail 0. Then cid, else `E_CID_MISMATCH`.
3. `expect_rev` again. No prompt, because no play can be lost.
4. Nothing to do: COMMIT_ACK with result bit 0 set, nothing written. That is an image whose CRC32 equals the stored portrait of this character, or a remove when this character has none stored.
5. Store or remove, else `E_STORAGE`. Then COMMIT_ACK with the current `rev` and `seq`, result 0.

A portrait changes no `seq`, play state or undo history. HELLO_ACK `obj_max` stays 4608; it describes objects 1 to 3. The receiver writes DATA only inside the buffer chosen at BEGIN, and only within both the announced length and that buffer's size. A suspended portrait keeps its buffer; any other BEGIN drops it, and the box then reloads the stored picture.

### 3.12 Session log, object 5

Read only: BEGIN 5 is `E_UNSUPPORTED` detail 5. GET 5 works as 3.6. At most 1040 bytes.

| Offset | Field | Size | Notes |
|---|---|---|---|
| 0 | version | u8 | 1 |
| 1 | count | u8 | Entries that follow, 0 to 128 |
| 2 | entry size | u8 | 8. A reader steps by this value |
| 3 | reserved | u8 | 0 |
| 4 | next | u32 | Number the next event will get. The first event ever is 0 |
| 8 | cid | 8 | Active character |
| 16 | entries | 8 each | Oldest first |

Entry: kind u8, arg u8, amount u16, hp u16, temp u16 (the last two after the event).

| Kind | Meaning | amount | arg |
|---|---|---|---|
| 1 | Damage | HP plus temporary HP lost | 0 |
| 2 | Heal | HP gained | 0 |
| 3 | Temporary HP | New value | 0 |
| 4 | Death saves | 0 | passes x 16 + fails |
| 5, 6 | Short rest, long rest | 0 | 0 |
| 7 | Undo | 0 | How many entries it cancels, 1 or more |
| 8 | New sheet for the same character | 0 | 0 |

- Kind 8 is written when a PACK or BUNDLE with the same cid is activated (not an "unchanged" push, not a PLAY push, not ROLLBACK). Any activation of a different cid empties the log; `next` keeps counting.
- Known limit: a ROLLBACK to the same cid or a PLAY push can change HP and adds no entry, so until the next entry the summary's HP at the end, and the HP before used for times down, can be out of date.
- Entries are only added. Two numbers merged within 3 s are two entries, and one undo cancels both (`arg` 2). Undoing something that is not logged adds nothing. If a merge leaves nothing changed, the log adds a kind 7 for the entries that step had, and no entry for the second number. Unknown kinds are skipped by the reader.
- Reader: keep the entries that still count and a stack of those an undo can still cancel. Kinds 1 to 6 join both. Kind 7 removes the top `arg` of the stack from both; if the stack runs out, the rest of that undo is ignored. Kind 8 empties the stack and cancels nothing.
- Summary: damage, healing, times down and rests count only entries that still stand. HP at the end is the `hp` of the last entry. Lowest HP is the lowest `hp` among standing entries and HP at the end. Times down counts standing damage entries with `hp` 0 whose HP before (the `hp` of the entry before, taken as up if there is none) was above 0.
- The app remembers `next` beside (`epoch`, `cid`). New entries are those numbered from there. If `next` is lower than remembered, all are new. If more than `count` are missing, the summary says "some earlier events were lost". The app reads the log before it sends.

## 4. Authorisation

### 4.1 The link window

The physical window is the whole security model of version 2.0.

Gesture, decided with the Ledger grammar: hold both buttons 1200 ms to open the rest sheet, let go, then, once the sheet is armed, hold both buttons 1200 ms again. The rest sheet does nothing with a second hold in the reviewed prototype, so no existing gesture changes, and no single press can open the radio. A single unbroken hold goes on instead to the party screen (2400 ms) or off (3000 ms) and never opens the window (`ROUND3-SPEC.md` 3.A). The sheet's hint line names it. A box with no character opens the window by itself at boot, and again on any press after it closes. A DM box (`ROUND3-SPEC.md` 3.J) without a character does not open it at boot; there the second hold on the DM sheet opens it.

LINK screen, shown while the window is open: the four digits of the name, the seconds left, and how to close. Tapping both closes the window. Single presses do nothing. After a successful push the main screen returns and play can go on while the host is still connected.

| State | Event | Next |
|---|---|---|
| CLOSED | Gesture | OPEN for 60 s: Bluetooth advertises, and HELLO on USB now reports `link` 1 |
| OPEN | Central connects, or HELLO arrives on USB | LINKED, the 60 s timer pauses, advertising stops |
| OPEN | 60 s run out, or player closes | CLOSED |
| LINKED | Disconnect or USB unplugged, no successful COMMIT or ROLLBACK yet | OPEN with the seconds that were left, raised to 20 if fewer |
| LINKED | Disconnect after a successful COMMIT or ROLLBACK | CLOSED |
| LINKED | BYE, session idle, hard limit, or player closes | CLOSED; Bluetooth is disconnected |

- A successful COMMIT does not end the session; the host may still read or push until it leaves. A read alone does not close the window early. "Unchanged" counts as success. So do a successful PARTY set or clear and a successful SETUP set; asking does not.
- HELLO and STAT are answered on USB with the window closed. Everything else needs it open, reads included.
- While one carrier is LINKED, HELLO on the other gets `E_BUSY`.
- The app should open the browser's chooser first and tell the player to do the gesture while it scans.

What this protects: an attacker must be in range during a window the owner opened and connect first, and cannot replace play without a second physical hold. The link is not encrypted, so a nearby listener could read a character sheet as it is sent. That is accepted for version 2.0.

### 4.2 Passkey pairing

Not in version 2.0. The `link` value 2 and caps bit 1 are reserved for it.

## 5. Storage on the 16 MB flash

### 5.1 Partition table

| Name | Type | Subtype | Offset | Size | Purpose |
|---|---|---|---|---|---|
| nvs | data | nvs | 0x009000 | 0x006000 (24 KiB) | System settings, radio calibration |
| otadata | data | ota | 0x00F000 | 0x002000 (8 KiB) | Which app slot boots |
| phy_init | data | phy | 0x011000 | 0x001000 (4 KiB) | As v1 |
| ota_0 | app | ota_0 | 0x020000 | 0x400000 (4 MiB) | Firmware slot A |
| ota_1 | app | ota_1 | 0x420000 | 0x400000 (4 MiB) | Firmware slot B |
| tkdata | data | nvs | 0x820000 | 0x040000 (256 KiB) | Characters and play state only |
| coredump | data | coredump | 0x860000 | 0x010000 (64 KiB) | Crash capture for bug reports |
| assets | data | (used raw) | 0x870000 | 0x400000 (4 MiB) | Unformatted. Portraits in the first 128 KiB, the rest reserved |
| (unallocated) | | | 0xC70000 | 0x390000 (3.56 MiB) | Headroom |

Arithmetic: 0x020000 + 0x400000 = 0x420000; + 0x400000 = 0x820000; + 0x040000 = 0x860000; + 0x010000 = 0x870000; + 0x400000 = 0xC70000; 0x1000000 - 0xC70000 = 0x390000 = 3,735,552 bytes.

Reasons and unknowns:

- v1 has a single 3 MiB factory slot and no update path. Two 4 MiB slots give rollback on a bad firmware and one third more room than v1 for the Bluetooth stack. The real v2 image size is unknown; nobody has built it. If it is under 3 MiB the slots can shrink before the first release, never after.
- There is no factory slot. Recovery from a bricked image is the chip's USB boot loader, which cannot be erased.
- This protocol does not carry firmware. The two slots serve USB flashing from a browser today and leave the door open for an over-the-air update later.
- Character data has its own partition so that erasing or reflashing system settings never touches a character, and so character writes do not wear the partition that holds system settings.

### 5.2 Layout inside `tkdata` and atomic activation

Two slots, 0 and 1. One is active; the other holds the rollback copy or the transfer being activated. Key-value store, namespace `tk`.

| Key | Content |
|---|---|
| `pk0`, `pk1` | Blob: PACK bytes exactly as received, then their CRC32, 4 bytes little-endian |
| `pl0`, `pl1` | Blob: play state in canonical form, then its CRC32 likewise |
| `act` | u8: 0 or 1; missing or any other value means no character |
| `ep` | u16: storage epoch, non-zero |
| `pty` | Party key, 16 bytes, then CRC32. Missing or bad means no code (`PARTY-LINK.md` 5.2) |
| `pbc` | Party boot counter, u32, then CRC32 |
| `rol` | u8: 0 player, 1 DM, then CRC32. Missing or bad means player |
| `log` | Object 5 bytes, then CRC32. Missing, bad or for another cid means an empty log. Written when the screen dims, the link window opens, on GET and before sleep, only if changed; a failed write is ignored |

Activation into the inactive slot S:

1. Erase `plS`, write `pkS`, write `plS` (reconciled, fresh or supplied, with its new `seq`).
2. Read both back and check their CRC32.
3. Write `act` = S and commit. This single write is the commit point.
4. Send COMMIT_ACK.

A PLAY push writes only the active `pl`, as a routine play save does. ROLLBACK rewrites the inactive `pl` with its new `seq`, verifies it, then writes `act`.

Power loss before step 3 leaves the active slot intact; the rollback copy may be gone, and the slot counts as "no rollback copy" unless both its blobs verify. Power loss after step 3 leaves the new character active and complete. A failed write or verify is `E_STORAGE` with `act` unchanged.

At boot:

1. No usable `ep`: draw one and store it.
2. Active `pk` bad: use the other slot if both its blobs verify, else show "no character".
3. Active `pl` bad: build a fresh play state from the pack, draw a new `ep`, tell the player.
4. `seq_high` = the larger `seq` among the play states that verify, else 0.
5. A present but unreadable inactive `pl` also draws a new `ep`. A missing one does not: step 1 of an activation erases it on purpose, and the active state always holds the highest `seq` any host has seen.

Two claims here rest on the storage library and are unverified: that replacing a single value is power-loss safe (old or new, never half), and that wear is levelled across the partition. Bench check 1 in section 6 exists to prove or break the first. Wear estimate, arithmetic only: a play save of about 50 to 140 bytes occupies roughly 4 to 7 entries of 32 bytes, a 4 KiB page holds about 126 entries, so roughly 18 to 30 saves per page and, over about 62 usable pages, more than 1000 saves per erase cycle of the partition. At a typical rated 100,000 erase cycles that is on the order of 100 million saves. Even if this is wrong by a factor of 100 it is not a constraint.

A plain two-file layout on a small flash file system would also satisfy this contract. The key-value store is chosen because v1 already uses it with save-failure rollback and it adds no new component.

Portraits use the `assets` partition raw: two slots of 64 KiB at offsets 0 and 0x10000. In a slot a 24-byte header sits at 0 (magic `TKPT`, object length u32, object CRC32, cid, CRC32 of the first 20 bytes) and the object starts at 0x100. Erase 9 sectors of 4 KiB, never the whole slot, one at a time; write the object; read it back; write the header last. A slot without a good header holds no portrait. Removing erases the first sector only. Slot choice: the one with this cid, else an empty one, else the one whose cid is not the active character's.

A player box sleeps after 5 min without a press (with a party code too, until the owner decides otherwise); a DM box after 30 min on battery, never on USB power. Sleep ends the undo history.

## 6. Bench checks this contract depends on

Nothing below can be proven on the desktop.

1. Single-value writes in the key-value store are power-loss safe (old or new, never half): 50 random power cuts between COMMIT and COMMIT_ACK, and 50 during play saves. After each boot the box runs the complete old or the complete new character, never a mix, never none.
2. Every target browser shows the scan response name, sends acknowledged writes of 244 bytes when the MTU allows, and delivers TX notifications in order.
3. Opening the USB port does not reset the board, and the console is off that port.
4. Which button is physically left in portrait. "Plus" and "minus" here mean right and left in portrait.
5. 20 pushes in a row per phone or laptop, with three deliberate interruptions, before the timeouts are frozen.
6. Image size with the Bluetooth stack against the 4 MiB slots.

## 7. Decisions

| # | Decision | Why |
|---|---|---|
| T1 | Service UUID 73410001 and siblings are frozen | Both sides can start |
| T2 | `expect_rev` in every BEGIN, no wildcard; a mismatch is `E_REV_CONFLICT` | C3. A stale laptop cannot silently replace a newer sheet |
| T3 | BEGIN length is u16, so BEGIN with `expect_rev` is 18 bytes | Stays under the 20-byte floor |
| T4 | DATA carries a byte offset, not a chunk number | Resume works when the frame size changes |
| T5 | ACK has a status byte, and rejections are limited to one per 500 ms | A rejected chunk causes one rewind, not several |
| T6 | `txn` rises by 1 and is never reused in a session; COMMIT may be repeated and gets the same answer | Old frames cannot be mistaken for new ones; a lost reply is recoverable |
| T7 | Suspended transfers resume automatically when the BEGIN body matches | "Resume where it stopped" without a second code path |
| T8 | Host sends STAT after every HELLO | One start for every flow |
| T9 | Window: second both-hold on the rest sheet, 60 s, survives drops, pauses while connected, closes after a success once the host leaves | A2, C5, C6. Uses a gesture the prototype leaves free |
| T10 | Prompt accept is a 1000 ms hold on plus, never a tap; silence is its own error | UI review graft 3; the app can tell "no" from "nobody looked" |
| T11 | PROMPT frame added | The app can tell the player to look at the box |
| T12 | Identical push is acknowledged with an "unchanged" bit and writes nothing | C4 |
| T13 | Storage epoch replaces the two reserved HELLO_ACK bytes | Needed for "nothing changed" across boxes and erases (P2) |
| T14 | Transfer total raised to 120 s | C8: slow links with a hard-cap pack |
| T15 | Input is frozen from COMMIT to its reply | C9 |
| T16 | Identifier in the advertisement, name in the scan response | C7: they do not fit together |
| T17 | Notifications on before the first write; `frame_max` from HELLO_ACK only | C11 |
| T18 | No pairing, no write without response, no Wi-Fi carrier in 2.0 | Unproven per platform; bits reserved |
| T19 | Protocol number stays 2 | No earlier version was ever built |
| T20 | Undo history is cleared by any activation or rollback | Its entries describe another sheet |
| T21 | New frame pairs PARTY (0x0B) and SETUP (0x0C); `caps` and HELLO_ACK unchanged | No existing golden transcript changes, and an old box refuses them harmlessly |
| T22 | Portrait is object 4 with its own buffer and a 300 s total timer; no prompt | 137 DATA frames at 244, and no play can be lost |
| T23 | Session log is object 5, read only, with no times | The box has no clock |
| T24 | The DM role is set over the link and stored as `rol` | No settings screen on the box |
