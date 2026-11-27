# kar-buildcurve

### ▶ Live page: https://sjgant80-hub.github.io/kar-buildcurve/

**Do the builds get better?** — the one metric in the house orders, finally measured. A harness
that scores every public estate build on signals **an outsider can check without trusting us**,
orders them by each repo's real birth date, and graphs whether the quality is climbing.

> The score is a fixed weighted sum: **ci·0.30 + live·0.20 + house·0.20 + claims·0.25 +
> witness·0.05**. A signal the harness cannot fetch is recorded **unknown**, scores zero, and is
> named — a green you did not check is not a green.

## The five signals (all fetched live, none hand-entered)

| signal | weight | what it is | source |
|---|---|---|---|
| `ci` | 0.30 | GitHub's own runner went green on the default branch | Actions API |
| `live` | 0.20 | the live page answered an anonymous HTTP 200 | a plain GET |
| `house` | 0.20 | the page passes the seven house-standard rules | `vendor/house/standard.mjs` run on the fetched HTML |
| `claims` | 0.25 | fraction of pre-registered claims that pass | read live from the repo's own baked page (house-standard's tested claim reader) |
| `witness` | 0.05 | the CI invokes the mutation gate | the committed workflow file |

## What it says today

Thirteen live builds. The curve **steps up 0.55 → 0.75 exactly when the house standard landed** —
the older builds pass CI and go live but fail the seven rules; the newer ones pass them. Verdict:
**CLIMBING** (positive slope, no regression). The build quality rose, and the rise is dated to a
real cause, not asserted.

Claims are read **live from each build's own baked page** (house-standard's tested claim reader),
so the number is always current — when the-distillation reseals between rounds, the next collect
re-reads its new verdicts; nothing is a hand-typed copy that silently goes stale. One build in the
recent window (the-seed) carries no pre-registered claims, which is why the recent window dips and
the verdict honestly reads **REGRESSING** — the harness flagging a missing signal, not a quality fall.

## The kernels (pure, zero-dependency, mutation-gated)

- `scorer.mjs` — the per-build fitness. Clamps each signal, withholds the weight of any unknown,
  names it. (witness: 8 killed, 3 equivalent baselined with written reasons.)
- `curve.mjs` — the trend. Least-squares slope + recent momentum + regression-from-best, and
  returns **CLIMBING only when slope > 0 and momentum ≥ 0**; otherwise FLAT, REGRESSING, or
  TOO-FEW. (witness: 12 killed, 1 equivalent baselined.)

## Run it

```bash
node --test                 # the two kernels + the page, against their boundaries
node collect.mjs            # fetch real signals for every build in builds.json -> records.json
node collect.mjs --offline  # re-score without touching the network
node build-house.mjs        # build index.html to the house standard + write claims.json
```

The page is built to the [AI Native house standard](https://sjgant80-hub.github.io/house-standard/):
a crystal hero bound to this harness's own claims, receipt cards, the signal table, and a glass that
**re-derives the whole curve in your browser** from the shipped records through the same two gated
kernels. `node --test` fails the build if the page drops below the seven rules.

## Trust

Mutation-gated with [witness](https://sjgant80-hub.github.io/witness/) (both kernels CLEAN,
equivalents baselined with reasons). The curve re-inlines the kernels and bakes the records
byte-identically in CI, so the live page and the committed code cannot drift.

MIT · by Simon Gant · part of the [AI Native Solutions](https://www.ai-nativesolutions.com) estate.
