#ifndef BSP_POWER_H
#define BSP_POWER_H

void bsp_power_init(void);
int bsp_battery_percent(void); /* 0..100, or -1 when unknown. Curve is uncalibrated. */
#endif
