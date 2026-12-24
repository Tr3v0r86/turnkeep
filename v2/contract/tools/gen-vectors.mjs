// node gen-vectors.mjs          write v2/contract/vectors/
// node gen-vectors.mjs --check  fail if any file on disk differs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { build } from './build.mjs';
import { OUT, differences } from './disk.mjs';

const { files, problems } = build();
if (problems.length) {
  console.error('REFERENCE CHECKS FAILED, nothing written:\n' + problems.map((p) => '  ' + p).join('\n'));
  process.exit(1);
}
if (process.argv.includes('--check')) {
  const diff = differences(files);
  if (diff.length) { console.error(diff.join('\n')); process.exit(1); }
  console.log(`gen-vectors --check: ${files.size} files identical`);
} else {
  for (const [path, bytes] of files) {
    mkdirSync(dirname(join(OUT, path)), { recursive: true });
    writeFileSync(join(OUT, path), bytes);
  }
  console.log(`gen-vectors: wrote ${files.size} files`);
}
