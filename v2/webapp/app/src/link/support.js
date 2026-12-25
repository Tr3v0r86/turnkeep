// @ts-check
// What to tell a browser that cannot reach the box. Pure, so it can be tested.

/** iPadOS reports itself as a Mac, but a Mac has no touch screen. */
export const isIos = (/** @type {any} */ nav) =>
  /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1);

/** @returns {string|null} null when Bluetooth is there */
export function noRadioNote(/** @type {any} */ nav, /** @type {boolean} */ ble, /** @type {boolean} */ usb) {
  if (ble) return null;
  if (isIos(nav)) {
    return 'iPhone and iPad cannot send to the box: no browser there has Bluetooth or USB access. Use Chrome or Edge on a computer, or Chrome on Android. To move your characters there, use "Back up all" here and "Import file" there.';
  }
  return usb
    ? 'This browser cannot use Bluetooth. Use the USB cable, or Chrome or Edge on a computer or Android.'
    : 'This browser cannot reach the box over Bluetooth or USB. Use Chrome or Edge on a computer or Android, over HTTPS or localhost.';
}
