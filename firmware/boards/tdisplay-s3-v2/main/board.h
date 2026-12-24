/* LilyGo T-Display-S3 (non-touch) pins and orientation. */
#ifndef BOARD_H
#define BOARD_H

#define TK_PIN_LEFT 0    /* BOOT, active low: minus */
#define TK_PIN_RIGHT 14  /* KEY, active low: plus */
#define TK_PIN_POWER 15  /* LCD and battery power hold: drive high first */
#define TK_PIN_BL 38
#define TK_PIN_RD 9
#define TK_PIN_WR 8
#define TK_PIN_DC 7
#define TK_PIN_CS 6
#define TK_PIN_RST 5
#define TK_PINS_DATA { 39, 40, 41, 42, 45, 46, 47, 48 }
#define TK_BATT_ADC_CHANNEL ADC_CHANNEL_3 /* GPIO4, ADC1, behind a 1:2 divider */

#define TK_LCD_W 170
#define TK_LCD_H 320
/* Portrait orientation is not yet seen on the panel; flip these if it is upside down. */
#define TK_LCD_GAP_X 35
#define TK_LCD_GAP_Y 0
#define TK_LCD_MIRROR_X false
#define TK_LCD_MIRROR_Y false

#define TK_BL_FULL_PCT 100
#define TK_BL_DIM_PCT 15
#endif
