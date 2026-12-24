import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative, sep } from 'node:path';

export const OUT = fileURLToPath(new URL('../vectors/', import.meta.url));
export function list(dir = OUT) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? list(join(dir, e.name))
    : [relative(OUT, join(dir, e.name)).split(sep).join('/')])).sort();
}
export function differences(files) {
  const out = [];
  const present = new Set(list());
  for (const [path, bytes] of files) {
    if (!present.has(path)) out.push('missing: ' + path);
    else if (!readFileSync(join(OUT, path)).equals(bytes)) out.push('differs: ' + path);
  }
  for (const path of present) if (!files.has(path)) out.push('not generated: ' + path);
  return out;
}
