// scorer.mjs — the per-build fitness kernel. Pure, zero-dependency, witness-gated.
//
// A build's score is NOT a vibe and NOT self-reported. It is a weighted sum of signals
// that an outsider can check without trusting us: did GitHub's own runner go green, is the
// live page reachable by anyone, does the page pass the seven house rules, and of the claims
// the build wrote down FIRST, how many actually pass. Each signal is a boolean or a fraction
// in [0,1]; the weights are fixed here and shown on the page, so the number can be re-derived.
//
// The one honesty rule the kernel enforces: a signal that was never measured scores 0 and is
// recorded as `unknown`, never silently treated as a pass. A green you did not check is not a green.

export const WEIGHTS = Object.freeze({
  ci: 0.30,        // GitHub Actions latest run on the default branch is green — the un-forgeable proof of the code
  live: 0.20,      // the live page answers an anonymous HTTP 200 — the un-forgeable proof it is usable
  house: 0.20,     // the live page passes the seven house-standard rules — the quality bar
  claims: 0.25,    // fraction of pre-registered claims that pass (kept-fails count against, honestly)
  witness: 0.05,   // the CI actually invokes the mutation gate — the build proves itself, not just runs
});

const KEYS = Object.keys(WEIGHTS);

// clamp a value to [0,1]; anything non-finite is treated as unmeasured (null)
function norm(v) {
  if (v === true) return 1;
  if (v === false) return 0;
  if (typeof v === 'number' && Number.isFinite(v)) return v < 0 ? 0 : v > 1 ? 1 : v;
  return null; // unknown
}

// score one build record. Returns { score, parts, unknown } — score in [0,1], parts per signal,
// unknown = the signals that were never measured (each contributes 0 and is named, never hidden).
export function scoreBuild(rec) {
  if (!rec || typeof rec !== 'object') throw new TypeError('scoreBuild needs a record object');
  const signals = rec.signals && typeof rec.signals === 'object' ? rec.signals : {};
  const parts = {};
  const unknown = [];
  let total = 0;
  for (const k of KEYS) {
    const v = norm(signals[k]);
    if (v === null) {
      unknown.push(k);
      parts[k] = { value: null, weighted: 0, weight: WEIGHTS[k] };
    } else {
      const weighted = v * WEIGHTS[k];
      parts[k] = { value: v, weighted, weight: WEIGHTS[k] };
      total += weighted;
    }
  }
  // round to 4dp so the page re-derives byte-identically
  const score = Math.round(total * 1e4) / 1e4;
  return { id: rec.id ?? null, date: rec.date ?? null, score, parts, unknown };
}

// score a list of builds, preserving input order (the collector sorts by date).
export function scoreAll(records) {
  if (!Array.isArray(records)) throw new TypeError('scoreAll needs an array');
  return records.map(scoreBuild);
}
