// kernel.test.mjs — the two pure kernels against their boundaries. Witness mutates these.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreBuild, scoreAll, WEIGHTS } from './scorer.mjs';
import { trend } from './curve.mjs';

test('weights sum to 1 exactly', () => {
  const s = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);
  assert.equal(Math.round(s * 1e6) / 1e6, 1);
});

test('a build that passes everything scores 1', () => {
  const r = scoreBuild({ id: 'x', signals: { ci: true, live: true, house: true, claims: 1, witness: true } });
  assert.equal(r.score, 1);
  assert.deepEqual(r.unknown, []);
});

test('a build that fails everything scores 0', () => {
  const r = scoreBuild({ id: 'x', signals: { ci: false, live: false, house: false, claims: 0, witness: false } });
  assert.equal(r.score, 0);
});

test('an unmeasured signal scores 0 AND is named — never a silent pass', () => {
  const r = scoreBuild({ id: 'x', signals: { ci: true, live: true, house: true, witness: true } }); // claims missing
  assert.ok(r.unknown.includes('claims'), 'claims must be reported unknown');
  assert.equal(r.parts.claims.weighted, 0, 'unknown contributes 0, not a pass');
  assert.equal(r.score, 1 - WEIGHTS.claims); // exactly the claims weight is withheld
});

test('a fractional claims signal is weighted, not rounded to pass/fail', () => {
  const r = scoreBuild({ id: 'x', signals: { ci: true, live: true, house: true, claims: 0.5, witness: true } });
  assert.equal(r.score, Math.round((1 - WEIGHTS.claims * 0.5) * 1e4) / 1e4);
});

test('out-of-range and garbage signals are clamped or treated as unknown', () => {
  const r = scoreBuild({ id: 'x', signals: { ci: 5, live: -3, house: 'yes', claims: NaN, witness: null } });
  assert.equal(r.parts.ci.value, 1);        // 5 clamps to 1
  assert.equal(r.parts.live.value, 0);      // -3 clamps to 0
  assert.ok(r.unknown.includes('house'));   // 'yes' is not a number/bool -> unknown
  assert.ok(r.unknown.includes('claims'));  // NaN -> unknown
  assert.ok(r.unknown.includes('witness')); // null -> unknown
});

test('scoreBuild rejects non-objects', () => {
  assert.throws(() => scoreBuild(null), TypeError);
  assert.throws(() => scoreBuild(5), TypeError);      // a truthy non-object must still throw, not score
  assert.throws(() => scoreAll('nope'), TypeError);
});

test('a rise whose last window matches the one before it (recent 0) is still CLIMBING, not FLAT', () => {
  // slope > 0 but recent momentum exactly 0 — the boundary the verdict must call CLIMBING
  assert.equal(trend([{ score: 0.2 }, { score: 0.6 }, { score: 0.3 }, { score: 0.5 }]).verdict, 'CLIMBING');
});

test('a negative slope is REGRESSING even when the recent window did not drop', () => {
  // slope < 0 while recent >= 0 — REGRESSING must still fire on the slope alone
  assert.equal(trend([{ score: 1.0 }, { score: 0.1 }, { score: 0.2 }, { score: 0.3 }, { score: 0.25 }]).verdict, 'REGRESSING');
});

test('exactly three builds is a trend, not TOO-FEW', () => {
  assert.equal(trend([{ score: 0.2 }, { score: 0.5 }, { score: 0.9 }]).verdict, 'CLIMBING');
});

test('a non-finite score throws, Infinity included (not just non-numbers)', () => {
  assert.throws(() => trend([{ score: 0.5 }, { score: Infinity }, { score: 0.5 }]), TypeError);
});

test('trend calls three or fewer builds TOO-FEW, not a trend', () => {
  assert.equal(trend([{ score: 0.2 }, { score: 0.9 }]).verdict, 'TOO-FEW');
});

test('a rising series is CLIMBING with positive slope', () => {
  const t = trend([{ score: 0.2 }, { score: 0.4 }, { score: 0.5 }, { score: 0.7 }, { score: 0.9 }]);
  assert.equal(t.verdict, 'CLIMBING');
  assert.ok(t.slope > 0);
  assert.equal(t.regressed, false);
});

test('a falling series is REGRESSING and the drop from best is flagged', () => {
  const t = trend([{ score: 0.9 }, { score: 0.8 }, { score: 0.6 }, { score: 0.5 }]);
  assert.equal(t.verdict, 'REGRESSING');
  assert.ok(t.slope < 0);
  assert.equal(t.regressed, true);
  assert.equal(t.best, 0.9);
});

test('a flat series is FLAT, not falsely CLIMBING', () => {
  const t = trend([{ score: 0.5 }, { score: 0.5 }, { score: 0.5 }, { score: 0.5 }]);
  assert.equal(t.verdict, 'FLAT');
  assert.equal(t.slope, 0);
});

test('trend demands a finite score on every build', () => {
  assert.throws(() => trend([{ score: 0.5 }, { score: 'x' }, { score: 0.5 }]), TypeError);
});
