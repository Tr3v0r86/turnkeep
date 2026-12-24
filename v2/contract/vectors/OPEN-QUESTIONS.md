# Open questions

Places where the contract documents are ambiguous or disagree with themselves, and the choice the generator made. Firmware and web app should follow the choice until a contract document says otherwise. This file is generated from `tools/open-questions.md`.

| # | Question | Choice made |
|---|---|---|
| Q1 | VECTORS.md 6.1 says firmware 0.0.0, but every reference HELLO_ACK hex in 6.3, and every transcript check in 6.2, carries the bytes `02 00 00` | Vectors carry 2.0.0 (the 13 checks then match). A device test must report 2.0.0 to replay them. Fix the sentence in 6.1 |
| Q2 | `10-drop-resume` expects 40 s on the second HELLO_ACK, but the window is paused while connected and no `@ wait` is listed, so it would show 42 | `@ wait 2000` stands between `@ disconnect` and `@ connect` (outside the checked lines) |
| Q3 | No `@` item carries the link frame size, yet 10 changes it from 20 to 244 on reconnect | A device test takes the link size from the next HELLO_ACK in the file (body bytes 1 to 2). A comment line states the starting size |
| Q4 | The starting window on USB is not stated; `07` needs it closed | `@ carrier usb` means the window starts closed with 0 s. Bluetooth files start open with 42 s |
| Q5 | The form of the names in `@ end` is not stated | Bare file stems, for example `@ end mara-vale fresh-first` |
| Q6 | 7.3 says fields not named in a checkpoint are unchanged from the start, which cannot hold for view, row and undo depth (L23 at 9100, L24 at 1100) | The generator checks character fields and `pending` always; `view`, `row`, `undo_depth` and `dim` only where named. The files hold the full prototype state at every step |
| Q7 | `manifest.json` has no stated shape, and this file is itself in `vectors/` | `{"files":[{path,bytes,crc32}]}`, sorted by path, this file included |
| Q8 | R15 says "1d10 spent 1" and "the minimum applies"; on Mara's 4d10 the minimum would not apply | The case uses a pack with `hd` [[10,1]]. R14 uses [[10,5],[6,3]]; R06 adds resource 3 "Luck" |
| Q9 | S5 flips the lowest bit of the third byte, which turns `01` into `00`, a delimiter. No frame results, but the CRC check is never reached | Kept as written. A vector that fails only on CRC (for example the fourth byte) should be added to the contract |
| Q10 | Pushed play state: a missing or wrong-typed `cid`; whether ignored fields `pack_rev` and `seq` are range checked; `conc` 251 to 254 | `E_PACK_INVALID` 0x81; both are checked against the table (so `pack_rev` 0 is refused); 251 to 254 are refused. No codec case depends on these |
| Q11 | A PACK whose top item is not a map, `v` minor above 255, non-integer `v` elements after the second | `E_PACK_INVALID` 0; `E_PACK_INVALID` 0; ignored. No codec case depends on these |
| Q12 | Nesting depth: whether an empty array at level 5 breaks the limit of 4 | Yes, containers count, scalars do not. C28 uses four nested arrays under key 23 |
| Q13 | A DATA frame longer than `chunk` but inside the announced length | The reference device accepts it. No vector depends on it |
| Q14 | Prompt reason bit 3 for a BUNDLE: "different bytes" of what | The PACK bytes only, not the play state |
| Q15 | An unknown frame type before HELLO: `E_BAD_FRAME` or `E_BAD_STATE` | `E_BAD_FRAME` |
