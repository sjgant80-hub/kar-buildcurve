// curve.mjs — the trend kernel. Pure, zero-dependency, witness-gated.
//
// Given a time-ordered list of scored builds, it answers the only question in the orders:
// ARE THE BUILDS GETTING BETTER? It does so three ways and makes them agree or disagree out loud:
//   · slope   — least-squares slope of score against build index (positive = climbing)
//   · recent  — mean of the last N scores minus the mean of the N before them (momentum)
//   · best    — is the most recent build at or above the running best, or has it regressed?
// A verdict of CLIMBING is only returned when slope > 0 AND recent >= 0. Anything else is named
// honestly: FLAT, REGRESSING, or TOO-FEW (fewer than 3 builds is not a trend, it is noise).

function mean(xs) { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0; }

// least-squares slope of y against its own index 0..n-1
function slope(ys) {
  const n = ys.length;
  if (n < 2) return 0;
  const xs = ys.map((_, i) => i);
  const mx = mean(xs), my = mean(ys);
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  return den === 0 ? 0 : Math.round((num / den) * 1e5) / 1e5;
}

export function trend(scored, { window = 3 } = {}) {
  if (!Array.isArray(scored)) throw new TypeError('trend needs an array');
  const ys = scored.map((s) => {
    if (typeof s.score !== 'number' || !Number.isFinite(s.score)) throw new TypeError('each build needs a finite score');
    return s.score;
  });
  const n = ys.length;
  if (n < 3) {
    return { verdict: 'TOO-FEW', n, slope: 0, recent: 0, best: ys.length ? Math.max(...ys) : 0, latest: ys.at(-1) ?? 0, regressed: false };
  }
  const s = slope(ys);
  const w = Math.max(1, Math.min(window, Math.floor(n / 2)));
  const last = ys.slice(-w);
  const prev = ys.slice(-2 * w, -w);
  const recent = Math.round((mean(last) - mean(prev)) * 1e4) / 1e4;
  const best = Math.max(...ys);
  const latest = ys.at(-1);
  const regressed = latest < best;
  let verdict;
  if (s > 0 && recent >= 0) verdict = 'CLIMBING';
  else if (s < 0 || recent < 0) verdict = 'REGRESSING';
  else verdict = 'FLAT';
  return { verdict, n, slope: s, recent, best: Math.round(best * 1e4) / 1e4, latest: Math.round(latest * 1e4) / 1e4, regressed };
}
