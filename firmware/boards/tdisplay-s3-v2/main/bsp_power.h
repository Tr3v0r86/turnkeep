#ifndef BSP_POWER_H
#define BSP_POWER_H
#include <stdbool.h>

void bsp_power_init(void);
/* 0..100, or -1 when unknown. Curve is uncalibrated. *external: the reading is above what a
 * cell alone gives, a guess that a charger is connected. */
int bsp_battery_percent(bool *external);
#endif
