/* Battery voltage on GPIO4: median of 9, doubled for the divider. */
#include "bsp_power.h"
#include "board.h"
#include "esp_adc/adc_cali.h"
#include "esp_adc/adc_cali_scheme.h"
#include "esp_adc/adc_oneshot.h"

static adc_oneshot_unit_handle_t adc;
static adc_cali_handle_t cali;

void bsp_power_init(void)
{
  const adc_oneshot_unit_init_cfg_t unit = { .unit_id = ADC_UNIT_1 };
  const adc_oneshot_chan_cfg_t chan = { .atten = ADC_ATTEN_DB_12, .bitwidth = ADC_BITWIDTH_DEFAULT };
  const adc_cali_curve_fitting_config_t fit = { .unit_id = ADC_UNIT_1, .chan = TK_BATT_ADC_CHANNEL,
    .atten = ADC_ATTEN_DB_12, .bitwidth = ADC_BITWIDTH_DEFAULT };
  if (adc_oneshot_new_unit(&unit, &adc) != ESP_OK) { adc = NULL; return; }
  if (adc_oneshot_config_channel(adc, TK_BATT_ADC_CHANNEL, &chan) != ESP_OK) adc = NULL;
  if (adc_cali_create_scheme_curve_fitting(&fit, &cali) != ESP_OK) cali = NULL;
}

int bsp_battery_percent(bool *external)
{
  int v[9];
  *external = false;
  if (!adc || !cali) return -1;
  for (int i = 0; i < 9; i++) {
    int raw;
    if (adc_oneshot_read(adc, TK_BATT_ADC_CHANNEL, &raw) != ESP_OK) return -1;
    int at = i;
    while (at > 0 && v[at - 1] > raw) { v[at] = v[at - 1]; at--; }
    v[at] = raw;
  }
  int mv;
  if (adc_cali_raw_to_voltage(cali, v[4], &mv) != ESP_OK) return -1;
  mv *= 2;
  *external = mv > 4300;
  if (mv < 2500) return -1; /* no cell */
  int pct = (mv - 3300) * 100 / (4150 - 3300);
  return pct < 0 ? 0 : pct > 100 ? 100 : pct;
}
