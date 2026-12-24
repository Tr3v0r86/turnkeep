// Writes a hash of the shipped files into the service worker's cache name. Run after changing any of them.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('../', import.meta.url);

export function cacheName() {
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  const files = [...sw.split('const FILES = [')[1].split('];')[0].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const hash = createHash('sha256');
  for (const f of files) hash.update(f).update(readFileSync(new URL(f, root)));
  return `turnkeep-${hash.digest('hex').slice(0, 12)}`;
}

if (process.argv[1]?.endsWith('stamp.mjs')) {
  const path = new URL('sw.js', root);
  const name = cacheName();
  writeFileSync(path, readFileSync(path, 'utf8').replace(/const CACHE = '[^']*';/, `const CACHE = '${name}';`));
  console.log(name);
}
