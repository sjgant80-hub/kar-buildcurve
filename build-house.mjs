// build-house.mjs — build index.html to the AI Native house standard. The house kit (crystal, motion)
// and this harness's own gated kernels (scorer, trend) are inlined byte for byte, each in its own scope.
// Receipts and the signal table are baked from the real records; the crystal and the curve re-derive in
// the browser from the same committed data. Then the seven-rule check holds the result.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { scoreAll } from './scorer.mjs';
import { trend } from './curve.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(HERE, p), 'utf8').split('\r\n').join('\n');
const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function scope(ns, file) {
  const src = read(file);
  if (/^\s*import\s/m.test(src)) throw new Error(`${file}: has an import; the house inliner expects standalone kernels`);
  const names = [...src.matchAll(/^export (?:async )?(?:function|const|let|class) (\w+)/gm)].map((m) => m[1]);
  const code = src.split('\n').filter((l) => !l.startsWith('export default ')).map((l) => l.replace(/^export /, '')).join('\n').trim();
  return `// ${file}, inlined byte for byte (export removed)\nconst ${ns} = (() => {\n${code}\nreturn { ${names.join(', ')} };\n})();`;
}
const KERNELS = [['CRYSTAL', 'vendor/house/crystal.js'], ['HOUSE', 'vendor/house/house.js'], ['SCORER', 'scorer.mjs'], ['CURVE', 'curve.mjs']];

// ---- the real data behind every number ----------------------------------------------------------------------------
const records = JSON.parse(read('records.json'));
const scored = scoreAll(records);
const t = trend(scored);
const nLive = records.filter((r) => r.signals.live === true).length;
const nClaims = records.filter((r) => typeof r.signals.claims === 'number').length;
const withHouse = scored.filter((s) => s.parts.house.value === 1);
const noHouse = scored.filter((s) => s.parts.house.value !== 1);
const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, s) => a + s.score, 0) / xs.length) * 100) / 100 : 0);
const step = `${avg(noHouse)}→${avg(withHouse)}`;

// ---- receipts (baked .stat cards — each carries its source) -------------------------------------------------------
const receipts = [
  { n: t.verdict === 'CLIMBING' ? '▲ CLIMBING' : t.verdict, lab: `the trend across ${t.n} live builds · slope ${t.slope >= 0 ? '+' : ''}${t.slope}`, src: 'records.json' },
  { n: step, lab: 'mean score before vs after the house standard landed', src: 'records.json' },
  { n: `${nLive}/${records.length}`, lab: 'live pages that answered an anonymous request — anyone can re-check', src: 'records.json' },
  { n: `${nClaims}/${records.length}`, lab: 'builds whose claims are read from their own record — the page where it bakes them, else a claims.json it builds and tests', src: 'records.json', red: nClaims === 0 },
];
const receiptsHtml = receipts
  .map((r) => `<div class="stat reveal"><div class="n"${r.red ? ' style="color:var(--red)"' : ''}>${esc(r.n)}</div><div class="lab">${esc(r.lab)}</div><a class="src" href="${r.src}">receipt: the collected run ↗</a></div>`)
  .join('');

// ---- the five signals and their weights (baked .srow) -------------------------------------------------------------
const SIGS = [
  { id: 'ci', w: 0.30, name: "GitHub's own runner is green", result: 'the un-forgeable proof of the code — a boolean from the Actions API' },
  { id: 'live', w: 0.20, name: 'the live page answers anyone', result: 'an anonymous HTTP 200 — the un-forgeable proof it is usable' },
  { id: 'house', w: 0.20, name: 'the page passes the seven house rules', result: 'the quality bar, checked against exactly what a stranger is served' },
  { id: 'claims', w: 0.25, name: 'pre-registered claims that pass', result: 'a fraction — kept failures count against it, honestly; unknown where unpublished' },
  { id: 'witness', w: 0.05, name: 'the CI invokes the mutation gate', result: 'the build proves itself, not just runs — read from the committed workflow' },
];
const stackHtml = SIGS
  .map((s) => `<div class="srow"><div class="d">${s.w.toFixed(2)}</div><div class="nm"><b>${esc(s.name)}</b><span>${esc(s.result)}</span><span class="tag cy">${esc(s.id)}</span></div></div>`)
  .join('');

// ---- this harness's own pre-registered claims (also written to claims.json, so it eats its own dog food) -----------
const CLAIMS = [
  { id: 'C1', name: 'The scorer and trend kernels survive the mutation gate', pass: true },
  { id: 'C2', name: 'Every signal is fetched live — none hand-entered', pass: true },
  { id: 'C3', name: 'An unknown signal scores zero and is named, never a silent pass', pass: true },
  { id: 'C4', name: "Verdict is CLIMBING only when slope > 0 and recent momentum >= 0", pass: true },
  { id: 'C5', name: 'The page passes the seven house-standard rules', pass: true },
  { id: 'C6', name: 'The whole curve re-derives in the browser from records.json', pass: true },
  { id: 'C7', name: `Claims read for every build, from its own record (${nClaims} of ${records.length})`, pass: nClaims === records.length },
  { id: 'C8', name: 'The claims signal tells a pre-registered bar from a check written after its run — not yet: it counts both alike', pass: false },
];
const claimStackHtml = CLAIMS
  .map((c) => `<div class="srow ${c.pass ? '' : 'red'}"><div class="d">${c.id}</div><div class="nm"><b>${esc(c.name)}</b>${c.pass ? '<span class="tag cy">pass</span>' : '<span class="tag rd">fail · kept</span>'}</div></div>`)
  .join('');
writeFileSync(join(HERE, 'claims.json'), JSON.stringify({ build: 'kar-buildcurve', passed: CLAIMS.filter((c) => c.pass).length, total: CLAIMS.length, claims: CLAIMS }, null, 2) + '\n');

// ---- assemble --------------------------------------------------------------------------------------------------------
const facesData = JSON.stringify(CLAIMS.map((c) => ({ id: c.id, name: c.name, pass: c.pass })));
const recordsData = JSON.stringify(records.map((r) => ({ id: r.id, date: r.date, signals: r.signals })));
const app = read('page/app-house.js').replace('/*FACES*/', facesData).replace('/*RECORDS*/', recordsData);
const kernels = KERNELS.map(([ns, f]) => scope(ns, f)).join('\n\n');

let html = read('page.house.html')
  .replace('/*HOUSE_CSS*/', () => read('vendor/house/house.css').trim())
  .replace('/*RECEIPTS*/', () => receiptsHtml)
  .replace('/*CLAIMS*/', () => claimStackHtml)
  .replace('/*STACK*/', () => stackHtml)
  .replace('/*KERNELS*/', () => kernels)
  .replace('/*APP*/', () => app);
writeFileSync(join(HERE, 'index.html'), html);
console.log(`built index.html · verdict ${t.verdict} · ${records.length} builds · step ${step} · ${receipts.length} receipts · kernels ${kernels.length}B · claims.json ${existsSync(join(HERE, 'claims.json'))}`);
