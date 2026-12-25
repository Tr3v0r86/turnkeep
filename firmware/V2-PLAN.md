# Firmware v2 plan

Behaviour sources, in order: `v2/contract/*.md`, `vectors/OPEN-QUESTIONS.md`, `v2/ui/prototype/index.html` (lines 95-495, 689-935), then this plan. `v2/contract/tools/*.mjs` settles details the documents leave open. Port; do not reinterpret.

## 1. Layout

```
firmware/core/                 component turnkeep_core, pure C99
  CMakeLists.txt include/tk_*.h src/tk_*.c
firmware/boards/tdisplay-s3-v2/
  CMakeLists.txt partitions.csv sdkconfig.defaults
  main/ CMakeLists.txt idf_component.yml board.h main.c
        bsp_display.c bsp_buttons.c bsp_power.c ui_lvgl.c kv_nvs.c ble.c usb.c (+ .h)
  main/fonts/tk_{h104,h90,b28,b20,r20}.c      generated
firmware/hosttest/ unit.c vec.c sim.c kv_mem.c raster.c shim/lvgl.h
firmware/tools/host-test.mjs
firmware/tools/fonts/ttf2lv.py                stdlib only
firmware/build-host/                          output, already ignored
```

Core rules: includes only `stdint stdbool stddef string` and own headers; no malloc, clock, stdio, float or mutable globals; no function frame over 256 bytes. Compare times by subtraction.

## 2. Core interfaces

`u8` to `i16` abbreviate stdint types here only; `t` is ms. Structs not shown are the coder's to define.

```c
/* tk_wire.h */
u32 tk_crc32(u32 crc,const u8 *p,size_t n);   /* start 0, chainable */
size_t tk_wrap(const u8 *f,size_t n,u8 out[250]);
size_t tk_unwrap_push(tk_unwrap_t*,u8 byte,u8 out[249]);   /* frame length or 0 */

/* tk_cbor.h: check all, then walk */
bool tk_cbor_check(const u8 *p,size_t n,bool bundle);
typedef struct {u8 major;u32 n;} tk_item_t;
tk_item_t tk_cbor_next(tk_cur_t*);   /* strings: caller advances n */
void tk_cbor_skip(tk_cur_t*);

/* tk_pack.h */
typedef struct {u8 code,detail;} tk_err_t;   /* protocol 3.8 numbers, 0 ok */
typedef struct {u16 off,len;} tk_str_t;      /* into pack bytes; len 0 absent */
typedef struct {u8 id,max,sr,lr;tk_str_t label;} tk_res_t;
typedef struct {u8 id,kind,flags;tk_str_t label,detail;} tk_quick_t;
typedef struct {
  u8 v_minor,cid[8];u32 rev,has;            /* has: bit per optional field */
  tk_str_t name,ancestry,cls;u8 level;
  u16 set;u8 flags,lr_hp_pct,lr_hd_pct,lr_hd_min,lr_exh,exh_max;
  u16 hp_max,speed;u8 ac,prof,pp;i8 init,hd_mod;
  u8 abil[6];i8 saves[6];u8 save_prof;
  u8 dc;i8 atk;u8 slots[9],pact_level,pact_max;
  u8 n_res,n_hd,n_quick;tk_res_t res[12];tk_hd_t hd[4];tk_quick_t quick[12];
} tk_pack_t;                                  /* tk_hd_t {u8 die,max;} */
typedef struct {                              /* counts are SPENT */
  u8 v_minor;u32 pack_rev,seq;u16 hp,temp;
  u8 slots[9],pact,res[12],hd[4],death[2];u32 cond;u8 exh,conc;
} tk_play_t;                                  /* res, hd by pack position */
typedef struct {u8 bytes[4096];u16 len;tk_pack_t pack;tk_play_t play;} tk_char_t;
tk_err_t tk_pack_decode(const u8*,size_t,tk_pack_t *out);
tk_err_t tk_play_decode(const u8*,size_t,const tk_pack_t*,tk_play_t *out);
tk_err_t tk_bundle_split(const u8*,size_t,size_t *pack_len);
size_t tk_play_encode(const tk_pack_t*,const tk_play_t*,u8 out[256]);
void tk_play_fresh(const tk_pack_t*,u32 seq,tk_play_t *out);
void tk_text(const u8 *bytes,tk_str_t,char *out,size_t cap);  /* outside font: ? */

/* tk_rules.h */
bool tk_reconcile(const tk_pack_t *old,const tk_play_t*,const tk_pack_t *new_pack,
                  tk_play_t *out);            /* true: lossy */
void tk_rest(const tk_pack_t*,tk_play_t*,bool is_long);
void tk_damage(tk_play_t*,u16 n);
void tk_heal(const tk_pack_t*,tk_play_t*,u16 n);
void tk_temp(tk_play_t*,u16 n);
void tk_death(tk_play_t*,bool pass,u8 n);

/* tk_button.h: prototype filterStep, ledger constants */
typedef enum {TK_TICK,TK_TAP,TK_HOLD,TK_REPEAT,TK_SQUEEZE,TK_RELEASE,TK_CANCEL,
              TK_CHORD_TAP,TK_CHORD_HOLD} tk_ev_type_t;
typedef struct {tk_ev_type_t type;u8 btn;u32 press_at,t,chord_since;
                bool down,chord,is_auto;} tk_ev_t;   /* btn: 0 L, 1 R, 2 both */
void tk_filter_init(tk_filter_t*,bool guard);  /* guard: wait for both up 100 ms */
int tk_filter_step(tk_filter_t*,bool l,bool r,u32 t,tk_ev_t out[4]); /* out[0] tick */
void tk_answer_init(tk_answer_t*,u32 t);       /* prompt buttons, protocol 3.4 */
int tk_answer_step(tk_answer_t*,bool l,bool r,u32 t);  /* +1 accept, -1 decline */

/* tk_ledger.h: ledger plus appReduce; edits c->play */
typedef enum {TK_VIEW_HP,TK_VIEW_POOLS,TK_VIEW_REST,TK_VIEW_LINK} tk_view_id_t;
typedef struct {u32 undo_ms;bool wake_consumes,start_dim;} tk_cfg_t;
enum {TK_FX_CHANGED=1,TK_FX_LINK_OPEN=2,TK_FX_LINK_CLOSE=4};
void tk_ledger_load(tk_ledger_t*,tk_char_t *c,const tk_cfg_t*,u32 t);
unsigned tk_ledger_event(tk_ledger_t*,const tk_ev_t*);   /* fx bits */
unsigned tk_ledger_settle(tk_ledger_t*,u32 t);   /* commit pending, HP view */
int tk_ledger_rows(const tk_pack_t*,tk_row_t out[27]);   /* {u8 kind,index;} */

/* tk_store.h: protocol 5.2 */
typedef struct {void *ctx;
  int (*get)(void*,const char *key,u8 *buf,size_t cap);   /* -1 missing */
  bool (*set)(void*,const char *key,const u8*,size_t);    /* commits */
  bool (*erase)(void*,const char *key);} tk_kv_t;
unsigned tk_store_boot(tk_store_t*,const tk_kv_t*,u16 (*rnd)(void),tk_char_t *out);
                                  /* bits HAVE ROLLBACK PLAY_RESET FELL_BACK */
bool tk_store_activate(tk_store_t*,const tk_char_t*);
bool tk_store_save_play(tk_store_t*,const tk_char_t*);
bool tk_store_peek_other(tk_store_t*,tk_char_t *out);

/* tk_xfer.h: sessions, window, transfers */
typedef struct {void *ctx;
  const tk_char_t *(*active)(void*);              /* NULL: empty */
  void (*receiving)(void*);                       /* before BEGIN_ACK */
  bool (*activate)(void*,tk_char_t*,bool play_only);   /* assigns seq */
  bool (*peek_other)(void*,tk_char_t*);           /* NULL out: exists? */
  void (*ended)(void*,tk_err_t);} tk_xfer_ops_t;
void tk_xfer_init(tk_xfer_t*,const tk_xfer_ops_t*,u16 epoch);
void tk_xfer_connect(tk_xfer_t*,u8 carrier,u16 frame_max,u32 t);
void tk_xfer_disconnect(tk_xfer_t*,u8 carrier,u32 t);
void tk_xfer_rx(tk_xfer_t*,u8 carrier,const u8 *f,size_t n,u32 t);
void tk_xfer_tick(tk_xfer_t*,u32 t);
void tk_xfer_window(tk_xfer_t*,u32 ms,u32 t);   /* 0 closes */
void tk_xfer_answer(tk_xfer_t*,bool accept,u32 t);
void tk_xfer_cancel(tk_xfer_t*,u32 t);
size_t tk_xfer_tx(tk_xfer_t*,u8 out[244],u8 *carrier);   /* peek */
void tk_xfer_tx_pop(tk_xfer_t*);
void tk_xfer_info(const tk_xfer_t*,u8 out[14]);

/* tk_box.h: sole API of device and simulator; also wraps tk_xfer */
void tk_box_init(tk_box_t*,const tk_kv_t*,u16 (*rnd)(void),const tk_cfg_t*,u32 t);
void tk_box_poll(tk_box_t*,bool l,bool r,u32 t);   /* every 20 ms */
unsigned tk_box_want(const tk_box_t*);   /* ADVERTISE DISCONNECT DIM SLEEP */

/* tk_view.h */
typedef enum {TK_D_RECT,TK_D_TEXT,TK_D_PIPS,TK_D_RING} tk_op_t;
typedef enum {TK_F_H104,TK_F_H90,TK_F_B28,TK_F_B20,TK_F_R20} tk_font_id_t;
typedef struct {u8 op,font,n,full,pending,square;i16 x,y,w,h;u32 rgb;char text[40];} tk_cmd_t;
typedef struct {u8 n;bool overflow;tk_cmd_t c[64];} tk_view_t;
void tk_view_build(const tk_box_t*,u32 t,int batt_pct,tk_view_t *out);
int tk_text_w(tk_font_id_t,const char*);   /* table from ttf2lv.py */
```

TEXT: `x` left edge, `y` baseline, `w` measured width. PIPS: `x,y` first centre, `w` pitch. RING: centre, `w` diameter, `n` percent.

- **Ledger.** Rows follow pack 7. A chord hold on an armed sheet with `press_at >= armed_at` gives LINK; there, chord tap closes the window and singles do nothing.
- **Saving.** On CHANGED: seq = seq_high + 1, save. On failure restore the play state and history from before the event and toast `NOT SAVED`.
- **Input.** Prompt: levels go to `tk_answer`, then the filter restarts guarded. RECEIVING: only chord hold, which cancels. Empty: window opens at boot and on any press while closed.
- **Activation.** Reload the ledger, HP view. "Unchanged" goes to HP and keeps undo.
- **Xfer.** Port `device.mjs`, then add 30 s no-HELLO, 120 s idle, 10 min limit (deferred during a prompt), sender retry, cancel, busy carrier. Control frames use an 8-entry ring; DATA is generated from a cursor. Staging and read snapshot are separate 4608-byte buffers.
- Large structs are always static.

## 3. Screens (170 x 320)

Main, pools, rest, ring, AWAKE: positions and wording from the prototype, 22 px text becoming 20. Differences: DC cell per pack 7; missing values `--`; main pips up to max 5, pools pips up to 8, else `n/max`; `>` replaces the arrow; armed rest sheet hint 2 is `hold both: link`; dim is backlight only.

| Screen | Content (baseline) |
|---|---|
| LINK | `LINK` B20 (21); four digits B28 centred (110); `NN s left` (150), or `connected`; toast at 246; `both: close` (295) |
| RECEIVING | `RECEIVING` (21); percent H90 (110); bar y 152; `hold both: stop` (295) |
| PROMPT | `NEW SHEET?` (21); name B20 (60); `HP n  AC n` (90); one line per reason from 130, step 24: `other character`, `play is replaced`, `play will not fit`, `not newer`, `go back`; `hold +: accept` (295); `tap -: keep` (316) |
| EMPTY | `TURNKEEP` (60); `no character` (100); LINK lines, or `press to link` |

Text stays within x 4 to 166; on overflow shorten wording, never size.

## 4. Device glue (builds with real LVGL; round 3 never flashed)

- **One app task**, 8192 bytes, 20 ms: drain RX queue (16 frames; connect, disconnect and MTU are state applied by `tk_link`, not queued), read buttons, poll, send TX until notify refuses, rebuild view, invalidate if changed. Radio callbacks only queue.
- **`ui_lvgl.c`**: one object; its draw-main handler walks a static `tk_view_t` under the LVGL lock; static descriptors, `text_local = 1`.
- **Display**: 170 x 320, no swap, x gap 35, y gap 0; mirrors in `board.h`. LEDC on GPIO38: 100 and 15 percent. GPIO15 high first.
- **`board.h`**: `TK_PIN_LEFT 0`, `TK_PIN_RIGHT 14`.
- **BLE**: contract 1.1 bytes exactly, MTU 247, one connection, no security, prepared writes refused, over 244 rejected.
- **USB**: serial-JTAG driver, `tk_wrap`; console on UART0; unplug means disconnect.
- **sdkconfig**: v1 defaults plus NimBLE peripheral.
- **NVS**: partition `tkdata`, namespace `tk`; `act` u8, `ep` u16, others blobs.
- **Partitions**: contract 5.1 verbatim.
- **Battery**: GPIO4, median of 9, times 2, once per 10 s.

## 5. Simulator and tests

`build-host/turnkeep-sim[.exe]`: line in, zero or more lines out, then `ok` or `err <why>`, flushed. Virtual time; first poll at t = 0.

| Input | Effect |
|---|---|
| `> <hex>` | Host frame; prints `< <hex>` replies |
| `@ start empty` / `@ load <packhex> <playhex>` | Fresh box, epoch 5eed, clock reset |
| `@ config undo_ms=5000 wake=1 dim=0` | Used by the next start or load |
| `@ carrier ble\|usb`, `@ connect <frame_max>`, `@ disconnect` | Link |
| `@ window <seconds>` | Set window; 0 closes |
| `@ edge <t> <L\|R> <0\|1>` | Queue, as prototype `makeRunner` |
| `@ until <t>` / `@ wait <ms>` | Poll every 20 ms, inclusive |
| `@ press <L\|R\|LR> <ms>` | Down, up, then 120 ms |
| `@ prompt accept\|decline` | Direct answer |
| `@ kv fail <n>\|cut <n>\|ok`, `@ reboot` | Storage faults |
| `@ state` | `= {json}`: ledger vector fields, `screen, rev, seq, epoch, pack_len, pack_crc, play_hex, slots, window_ms, prompt` |
| `@ screen` / `@ shot <file.ppm>` | Draw list JSON / raster |

`vec` takes `pack|play|bundle <hex>`, `rule <packhex> <playhex> <verb> <arg>` (push arg: pack hex), `crc`, `wrap`, `unwrap`; prints JSON.

`node tools/host-test.mjs [--only name] [--shots]` spawns zig cc (`TK_PYTHON` overrides the venv path) with argument arrays, since paths contain spaces: `-std=c99 -Wall -Wextra -Werror -pedantic -fsanitize=undefined`. Prints counts; any failure exits non-zero.

| Test | Pass |
|---|---|
| purity | No forbidden include in `core/` |
| frames | `core/src` compiles with `-Os -Wframe-larger-than=256 -Werror` |
| checksums | All K, S cases |
| codec | 44 of 44; `ok` cases equal contract `decodePack`/`decodePlay` JSON; play files re-encode byte for byte |
| rules | 25 of 25, `lossy` included |
| transcripts | 13 of 13: exact `<` order, end pack CRC and play bytes |
| ledger | 32 of 32, every step deep-equal |
| session | All of `test-session.mjs` ported, plus every untested 6.4 item, each timer, cancel, sender retry, GET PACK at 20, GET BUNDLE at 244, busy carrier |
| prompt | Early hold, tap plus, 980 ms: no accept; 1000 ms accepts; tap minus and tap both decline |
| store | Cut after every step of activate, save, rollback; reboot gives whole old or new. Failed save reverts |
| filter | Second-button offset 0 to 600; 10,000 seeded traces: HP never changes from a cancelled gesture |
| view | Every screen with Mara, Bram, worst-ascii, HP 999, pending -999: no overflow, x bounds hold |
| fuzz | 20,000 seeded mutated packs and frames: no trap, active character intact |
| link | No connect or disconnect lost; frames before a disconnect handled; stale frames dropped |
| fonts | `ttf2lv.py` at bold 22 and 28 against v1 files: advances equal, boxes within 1 px |

`--shots` writes PNGs (Node zlib) to `build-host/shots/`.

## 6. Build order

1. Runner, wire, CBOR, pack, `vec`: checksums, codec.
2. Rules. 3. Button, ledger. 4. Store. 5. Xfer.
6. Box, `sim`: transcripts, ledger, session, prompt.
7. Fonts, view, raster, shots.
8. Glue. 9. README: host tests; then the on-device list: build, image size, flash (new partitions erase v1 data), rotation, left and right, colours, backlight, contract section 6, stack high-water marks, battery calibration, currents, deep-sleep wake.

## 7. Decisions

- D1. v1 is kept unchanged; v2 is a new project, `boards/tdisplay-s3-v2`, sharing only TTF files.
- D2. Firmware reports 2.0.0; all OPEN-QUESTIONS choices are followed.
- D3. One app task owns all state; radio and USB only queue frames.
- D4. LVGL draws a command list through one object; no TrevOS shell.
- D5. Fonts are generated in this repo by a small stdlib rasteriser; lv_font_conv is not installed. If it fails its test, report that, never substitute smaller fonts silently.
- D6. Text the prototype drew at 22 px is drawn at 20 px.
- D7. Undo snapshots include `cond`, `exh` and `conc`; prototype `marks` is dropped.
- D8. Undo and toast labels use the pack's own labels.
- D9. Hit dice rows always show, whatever flag bit 5 says; more than one die reads `Hit d10`.
- D10. As sender: one resend after 3 s, then the 5 s gap timer silently drops the read. The second retry in protocol 2.5 is unreachable under 3.9.
- D11. A reply offset past the object is ignored; `ack_every` 0 is treated as 1.
- D12. Decline also needs a press begun 500 ms after the prompt appeared.
- D13. Closing the window stops advertising and disconnects; the radio stack stays loaded.
- D14. The v1 sleep chord is gone. The box dims at 20 s and deep-sleeps after 5 min idle (DM box: 30 min, never on USB), never while linked, pending or prompting. Holding both for 3 s switches it off.
- D15. Battery percent is uncalibrated: a gauge on every screen, the number on Tools, and `BATT n%` in place of the name at 15 or below. USB power is a connected computer or a reading above 4300 mV (a guess). It blocks nothing.
- D16. Left is GPIO0 and right is GPIO14 until checked on the board; one line swaps them.
- D17. If the active pack is unreadable at boot and the other slot is good, `act` is rewritten to that slot.
- D18. A failed push or rollback shows a 2.5 s `PUSH FAILED` toast. A decline or a cancel on the box does not. While the window is open and nothing has succeeded, a push that ends this way or by a dropped link returns the box to LINK (protocol 4.1).
- D19. A PLAY or BUNDLE push without FORCE commits a pending number before the sequence check.
- D20. A `tkdata` partition that will not open shows `NO STORAGE`; it is never erased automatically.

## 8. Reviewer checklist

- [ ] `node firmware/tools/host-test.mjs` passes from a clean `build-host`, with the counts in section 5.
- [ ] Runner reads the real vector files; none skipped, edited or special-cased.
- [ ] v1 sources and everything outside `firmware/` unchanged.
- [ ] The frame test fails when given a 300-byte local.
- [ ] `act` is written last; COMMIT_ACK follows it.
- [ ] UUIDs, advertisement bytes and partition table match the contract.
- [ ] PNGs viewed: main, pending, 0 HP, pools, rest, link, receiving, prompt, empty.
- [ ] README marks every device step not done.
- [ ] LF only; no em or en dashes.
