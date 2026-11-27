// collect.mjs — pull REAL, outsider-checkable signals for each build and write records.json.
// Nothing here is hand-entered: CI comes from GitHub's own runner, `live`/`house` come from an
// anonymous fetch of the live page, `witness` from the committed workflow file, dates from the
// GitHub API. A signal we cannot fetch is written `null` (unknown) — never guessed into a pass.
//
//   node collect.mjs            # collect all repos in builds.json, write records.json
//   node collect.mjs --offline  # re-score the existing records.json without touching the network
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import https from 'node:https';
import STANDARD from './vendor/house/standard.mjs';
import RECEIPTS from './vendor/house/receipts.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OWNER = 'sjgant80-hub';
const builds = JSON.parse(readFileSync(join(HERE, 'builds.json'), 'utf8'));

function gh(args) {
  try { return execFileSync('gh', args, { encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'ignore'] }); }
  catch { return null; }
}
function ghJson(args) { const s = gh(args); if (!s) return null; try { return JSON.parse(s); } catch { return null; } }

// anonymous GET — returns { status, body } or { status: 0 } on failure. No auth, no headers that identify us.
function get(url) {
  return new Promise((resolve) => {
    const req = https.get(url, { timeout: 20000 }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume(); return resolve(get(new URL(res.headers.location, url).href));
      }
      let body = ''; res.on('data', (d) => (body += d)); res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', () => resolve({ status: 0, body: '' }));
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, body: '' }); });
  });
}

async function collectOne(b) {
  const repo = b.repo;
  const rec = { id: b.id, repo, date: null, live_url: `https://${OWNER.toLowerCase()}.github.io/${repo}/`, signals: {}, note: b.note || '' };

  // real birth date from the GitHub API (orders the curve; our memory never gets to pick it)
  const meta = ghJson(['api', `repos/${OWNER}/${repo}`, '--jq', '{created:.created_at,branch:.default_branch,private:.private}']);
  rec.date = meta?.created || b.date || null;
  const branch = meta?.branch || 'main';

  // CI: GitHub's own latest completed run on the default branch. `--jq .conclusion` emits a bare
  // string ("success"), not JSON — read it raw and trim, don't JSON.parse it.
  const concl = (gh(['api', `repos/${OWNER}/${repo}/actions/runs?branch=${branch}&status=completed&per_page=1`, '--jq', '.workflow_runs[0].conclusion']) || '').trim();
  rec.signals.ci = concl === '' || concl === 'null' ? null : concl === 'success';

  // witness: does the committed workflow actually invoke the mutation gate?
  const wf = ghJson(['api', `repos/${OWNER}/${repo}/contents/.github/workflows`, '--jq', '[.[].name]']);
  let witness = null;
  if (Array.isArray(wf)) {
    witness = false;
    for (const name of wf) {
      const raw = gh(['api', `repos/${OWNER}/${repo}/contents/.github/workflows/${name}`, '--jq', '.content']);
      if (raw && Buffer.from(raw, 'base64').toString('utf8').toLowerCase().includes('witness')) { witness = true; break; }
    }
  }
  rec.signals.witness = witness;

  // live + house: fetch the page anonymously, then run the seven-rule check on exactly what a stranger gets.
  // Retry a non-200 a couple of times — a single transient blip must not score a healthy build as dead
  // (one flaky fetch would otherwise flip the whole verdict). Only a page that fails every try is called down.
  let page = await get(rec.live_url);
  for (let tries = 0; page.status !== 200 && tries < 2; tries++) {
    await new Promise((r) => setTimeout(r, 1500));
    page = await get(rec.live_url);
  }
  rec.signals.live = page.status === 200;
  if (page.status === 200 && page.body) {
    try { rec.signals.house = STANDARD.check(page.body).pass; } catch { rec.signals.house = false; }
  } else {
    rec.signals.house = null;
  }

  // claims: read LIVE from the repo's OWN baked page using house-standard's tested claim reader
  // (RECEIPTS.claims parses the actual claim rows — table or .srow — so quoted examples are ignored).
  // This is always current: a repo that reseals (e.g. the-distillation between rounds) changes its page,
  // and the next collect re-reads the new verdicts. No hand-typed claims.json that silently goes stale.
  rec.signals.claims = null;
  if (page.status === 200 && page.body) {
    const c = RECEIPTS.claims(page.body);
    if (c.length > 0) rec.signals.claims = c.filter((x) => x.pass === true).length / c.length;
  }
  // fallback (older builds that render claims client-side, so nothing is in the static HTML): a claims.json
  // the repo writes from its OWN record and holds with its OWN test (--check in CI) — current, not hand-typed.
  // `--jq .content` emits a bare base64 string, not JSON: read it raw.
  if (rec.signals.claims === null) {
    const cj = (gh(['api', `repos/${OWNER}/${repo}/contents/claims.json`, '--jq', '.content']) || '').trim();
    if (cj) {
      try { const c = JSON.parse(Buffer.from(cj, 'base64').toString('utf8')); if (Number.isFinite(c.total) && c.total > 0) rec.signals.claims = c.passed / c.total; }
      catch { /* leave unknown */ }
    }
  }

  return rec;
}

async function main() {
  if (process.argv.includes('--offline')) {
    console.log('offline: records.json left as-is (re-score via build-house.mjs)');
    return;
  }
  const out = [];
  for (const b of builds) {
    process.stderr.write(`· ${b.repo} … `);
    const rec = await collectOne(b);
    const s = rec.signals;
    process.stderr.write(`ci=${s.ci} live=${s.live} house=${s.house} witness=${s.witness} claims=${s.claims}\n`);
    out.push(rec);
  }
  out.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  writeFileSync(join(HERE, 'records.json'), JSON.stringify(out, null, 2) + '\n');
  console.log(`\nwrote records.json · ${out.length} builds · ${existsSync(join(HERE, 'records.json'))}`);
}
main();
