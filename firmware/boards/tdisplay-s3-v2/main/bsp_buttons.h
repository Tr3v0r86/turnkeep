#ifndef BSP_BUTTONS_H
#define BSP_BUTTONS_H
#include <stdbool.h>

/* Raw pressed levels. Debounce and gestures live in the core filter. */
void bsp_buttons_init(void);
void bsp_buttons_read(bool *left, bool *right);
void bsp_buttons_arm_wake(void); /* before deep sleep: either button wakes */
#endif
