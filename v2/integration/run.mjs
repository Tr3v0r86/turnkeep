#!/usr/bin/env node
// One command for everything across firmware and web app:
//   node v2/integration/run.mjs            build the simulator, then scenarios and parity
//   node v2/integration/run.mjs --all      also the firmware host tests and the web app tests
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from './lib/world.mjs';

const all = process.argv.includes('--all');
const node = (args, cwd) => spawnSync(process.execPath, args, { cwd, stdio: 'inherit' }).status === 0;

const suites = [];
if (all) {
  suites.push(['firmware host tests', node(['tools/host-test.mjs'], join(ROOT, 'firmware'))]);
  suites.push(['web app tests', node(['--test'], join(ROOT, 'v2', 'webapp', 'app'))]);
} else if (!node(['tools/host-test.mjs', '--build-only'], join(ROOT, 'firmware'))) {
  console.error('the firmware simulator did not build');
  process.exit(1);
}

let total = 0;
let failed = 0;
const report = (ok, name, detail) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok && detail) console.log('       ' + detail.replace(/\n/g, '\n       '));
};
const { runScenarios, runRound3 } = await import('./scenarios.mjs');
const { runParity } = await import('./parity.mjs');
for (const suite of [runScenarios, runRound3, runParity]) {
  const r = await suite(report);
  total += r.total;
  failed += r.failed;
}
console.log(`\nintegration: ${total - failed} passed, ${failed} failed`);
for (const [name, ok] of suites) console.log(`${name}: ${ok ? 'passed' : 'FAILED (output above)'}`);
process.exit(failed || suites.some(([, ok]) => !ok) ? 1 : 0);
