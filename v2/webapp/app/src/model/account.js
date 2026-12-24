// @ts-check
// ACCOUNT SEAM
// Sign-in is deferred (architecture order: after the first working push). Characters live in this browser.
// When it arrives, sync goes behind this module; nothing else should need to know about accounts.
export const accountState = () => ({ available: false });
