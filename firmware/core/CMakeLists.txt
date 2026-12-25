idf_component_register(
  SRCS "src/wire.c" "src/cbor.c" "src/pack.c" "src/rules.c" "src/button.c" "src/ledger.c"
       "src/store.c" "src/xfer.c" "src/box.c" "src/view.c" "src/link.c" "src/font_metrics.c"
       "src/party.c" "src/dice.c" "src/log.c" "src/art.c"
  INCLUDE_DIRS "include")
# the 256 byte frame rule, checked by the Xtensa compiler
target_compile_options(${COMPONENT_LIB} PRIVATE -Werror=frame-larger-than=256)
