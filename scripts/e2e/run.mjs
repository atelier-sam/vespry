import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const deadline = Date.now() + 175_000;
const run = (binary, args) => execFileSync(binary, args, {
  stdio: 'inherit', timeout: Math.max(1, deadline - Date.now()),
  env: { ...process.env, VESPRY_E2E_DIST: 'dist-e2e', VESPRY_E2E_BASELINE: '0' },
});

if (!process.argv.includes('--release-built')) {
  run('npm', ['run', 'build:all']);
}
run(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--mode', 'vespry-e2e']);

const marker = 'vespry-e2e-pacer-clock';
function includesTestClock(dir) {
  return readdirSync(dir, { recursive: true }).some((name) =>
    name.endsWith('.js') && readFileSync(join(dir, name), 'utf8').includes(marker));
}
// Contrôle positif du marqueur, puis preuve sur les deux répertoires qui
// partent réellement dans les paquets.
assert.ok(includesTestClock('dist-e2e'), 'horloge de test présente dans la construction du banc');
assert.ok(!includesTestClock('dist'), 'horloge de test absente de Chromium publié');
assert.ok(!includesTestClock('dist-firefox'), 'horloge de test absente de Firefox publié');

run(process.execPath, ['--test', '--test-concurrency=3',
  'scripts/e2e/formats.test.mjs', 'scripts/e2e/recovery.test.mjs',
  'scripts/e2e/benchmark.mjs', 'scripts/e2e/reproduction.mjs']);
