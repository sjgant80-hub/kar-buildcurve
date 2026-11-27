// house.test.mjs — hold the built page to the AI Native house standard, plus the things a build-time
// check can see that the standard's gate does not: the inline script parses, no marker is left
// unresolved, and the real kernels + the honest kept-fail are actually in the static HTML.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import STANDARD from './vendor/house/standard.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const html = () => readFileSync(join(HERE, 'index.html'), 'utf8');

test('the built page passes all seven house-standard rules', () => {
  const r = STANDARD.check(html());
  const failed = r.rules.filter((x) => !x.pass).map((x) => `${x.id} ${x.name}: ${x.why}`);
  assert.equal(r.pass, true, 'house rules failed:\n  ' + failed.join('\n  '));
});

test('every inline module script on the page parses', () => {
  const scripts = [...html().matchAll(/<script type="module">([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length >= 1, 'the page has its module script');
  const dir = mkdtempSync(join(tmpdir(), 'bc-house-'));
  try {
    scripts.forEach((m, i) => {
      const file = join(dir, 's' + i + '.mjs');
      writeFileSync(file, m[1]);
      const c = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
      assert.equal(c.status, 0, 'script ' + i + ' does not parse: ' + (c.stderr || '').split('\n').slice(0, 4).join(' '));
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('no build marker was left unresolved', () => {
  const h = html();
  for (const marker of ['/*HOUSE_CSS*/', '/*KERNELS*/', '/*APP*/', '/*RECEIPTS*/', '/*CLAIMS*/', '/*STACK*/', '/*FACES*/', '/*RECORDS*/']) {
    assert.ok(!h.includes(marker), 'unresolved marker: ' + marker);
  }
});

test('the honest kept-fail and the real kernels are baked into the static HTML', () => {
  const h = html();
  assert.match(h, /class="srow red"/, 'the kept claim C7 must be in the static HTML, in red');
  assert.match(h, /fail · kept|fail &middot; kept|fail \xb7 kept/, 'the fail must be labelled as kept');
  for (const fn of ['function scoreBuild', 'function scoreAll', 'function trend']) {
    assert.ok(h.includes(fn), 'inlined kernel missing: ' + fn);
  }
  assert.match(h, /<canvas id="crystal"/, 'the crystal hero');
  assert.ok(h.includes('Powered by the Konomi architecture, created by Thomas Frumkin.'), 'the credit line');
});

test('the shipped records are real: every build carries the five signals', () => {
  const recs = JSON.parse(readFileSync(join(HERE, 'records.json'), 'utf8'));
  assert.ok(recs.length >= 3, 'need at least a few builds for a curve');
  for (const r of recs) {
    for (const k of ['ci', 'live', 'house', 'claims', 'witness']) {
      assert.ok(k in r.signals, `${r.id} missing signal ${k}`);
    }
  }
});
