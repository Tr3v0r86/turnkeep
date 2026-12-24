// @ts-check
import { h, replace } from './dom.js';
import { accountState } from '../model/account.js';

export function aboutView(app, root) {
  const account = accountState();
  replace(root,
    h('h1', {}, 'About Turnkeep'),
    h('p', {}, 'Edit a character, check how the box will show it, and send it over Bluetooth or a USB cable.'),
    h('h2', {}, 'Account'),
    h('p', {}, account.available ? '' : 'Sign-in is not built yet. Characters live in this browser only.'),
    h('h2', {}, 'Storage'),
    h('p', {}, app.store.persistent
      ? 'Saved on this device, under this web address. Clearing site data removes it, so keep a backup file.'
      : 'This browser would not open storage. Characters are lost when the page closes. Export a backup.'),
    h('h2', {}, 'Privacy'),
    h('p', {}, 'No account, no analytics, no third-party scripts or fonts. What you type stays on this device unless you export it, share a link or send it to a box. A hand-off link carries the character after the # sign, which browsers do not send to the server. The Bluetooth link to the box is not encrypted.'),
    h('h2', {}, 'Game content'),
    h('p', {}, 'This work includes material taken from the System Reference Document 5.1 (\u201cSRD 5.1\u201d) by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.'),
    h('p', { class: 'muted' }, 'The 2024 rest preset has not been checked against a rulebook. Check it with your table.'),
    h('h2', {}, 'Fonts'),
    h('p', {}, h('a', { href: 'LICENSES/IBM-Plex-OFL.txt' }, 'IBM Plex, SIL Open Font License 1.1')));
}
