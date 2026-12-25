idf_component_register(
  SRCS "main.c" "bsp_display.c" "bsp_buttons.c" "bsp_power.c" "ui_lvgl.c" "kv_nvs.c" "ble.c" "usb.c"
       "party_radio.c" "party_aead.c" "art_flash.c"
       "fonts/tk_h104.c" "fonts/tk_h90.c" "fonts/tk_b28.c" "fonts/tk_b20.c" "fonts/tk_r20.c"
  INCLUDE_DIRS "."
  REQUIRES core esp_lcd esp_driver_gpio esp_driver_ledc esp_driver_usb_serial_jtag esp_adc
           esp_lvgl_port nvs_flash bt esp_hw_support
           esp_wifi esp_event esp_partition mbedtls)
target_compile_definitions(${COMPONENT_LIB} PRIVATE LV_LVGL_H_INCLUDE_SIMPLE)
# the 256 byte frame rule, checked by the Xtensa compiler
target_compile_options(${COMPONENT_LIB} PRIVATE -Werror=frame-larger-than=256)
