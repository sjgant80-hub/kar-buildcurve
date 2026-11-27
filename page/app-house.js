// app-house.js — the harness's own page. The scorer and trend kernels above are the gated code,
// inlined byte for byte; here we feed them the real records that shipped with the page and draw the
// curve. Nothing is re-fetched: the scores you see are computed in your browser from committed data.
const $ = (id) => document.getElementById(id);
const FACES = /*FACES*/;     // this harness's own pre-registered claims: [{ id, name, pass }]
const RECORDS = /*RECORDS*/; // the collected builds: [{ id, date, signals, note, live_url }]

const NS = 'http://www.w3.org/2000/svg';
const el = (n, a = {}) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };

// re-score and read the trend with the real, gated kernels
function derive() {
  const scored = SCORER.scoreAll(RECORDS);
  const t = CURVE.trend(scored);
  return { scored, t };
}

const PAD = { l: 40, r: 16, t: 18, b: 42 }, W = 640, H = 300;
function draw(scored) {
  const svg = $('chart');
  while (svg.firstChild) svg.removeChild(svg.firstChild);
  const n = scored.length;
  const x = (i) => PAD.l + (n <= 1 ? 0 : (i * (W - PAD.l - PAD.r)) / (n - 1));
  const y = (s) => PAD.t + (1 - s) * (H - PAD.t - PAD.b);

  // y gridlines at 0, .25, .5, .75, 1
  for (const g of [0, 0.25, 0.5, 0.75, 1]) {
    svg.appendChild(el('line', { class: 'grid', x1: PAD.l, y1: y(g), x2: W - PAD.r, y2: y(g) }));
    const lab = el('text', { class: 'lbl', x: PAD.l - 6, y: y(g) + 4, 'text-anchor': 'end' }); lab.textContent = g.toFixed(2); svg.appendChild(lab);
  }
  svg.appendChild(el('line', { class: 'axis', x1: PAD.l, y1: PAD.t, x2: PAD.l, y2: H - PAD.b }));
  svg.appendChild(el('line', { class: 'axis', x1: PAD.l, y1: H - PAD.b, x2: W - PAD.r, y2: H - PAD.b }));

  // the house-standard step: first build whose house signal is true
  const stepI = scored.findIndex((s) => s.parts.house.value === 1);
  if (stepI > 0) {
    const sx = (x(stepI) + x(stepI - 1)) / 2;
    svg.appendChild(el('line', { class: 'step', x1: sx, y1: PAD.t, x2: sx, y2: H - PAD.b }));
    const lab = el('text', { class: 'lbl', x: sx + 4, y: PAD.t + 10 }); lab.textContent = 'house standard'; svg.appendChild(lab);
  }

  // the line
  const d = scored.map((s, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(s.score).toFixed(1)}`).join(' ');
  svg.appendChild(el('path', { class: 'line', d }));

  // dots (gold ring if any signal is still unknown), each hoverable
  scored.forEach((s, i) => {
    const dot = el('circle', { class: 'dot' + (s.unknown.length ? ' unknown' : ''), cx: x(i), cy: y(s.score), r: 5, tabindex: '0', role: 'img', 'aria-label': `${s.id}: ${s.score}` });
    const show = () => facet(s);
    dot.addEventListener('mouseenter', show); dot.addEventListener('focus', show);
    svg.appendChild(dot);
  });

  // x end labels (first + last build date)
  if (n) {
    const first = el('text', { class: 'lbl', x: PAD.l, y: H - PAD.b + 16 }); first.textContent = (scored[0].date || '').slice(0, 7); svg.appendChild(first);
    const last = el('text', { class: 'lbl', x: W - PAD.r, y: H - PAD.b + 16, 'text-anchor': 'end' }); last.textContent = (scored[n - 1].date || '').slice(0, 7); svg.appendChild(last);
  }
}

function facet(s) {
  const sig = s.parts;
  const mark = (k) => sig[k].value === 1 ? '✓' : sig[k].value === 0 ? '✕' : sig[k].value === null ? '?' : (sig[k].value).toFixed(2);
  $('cfacet').innerHTML = `<b>${s.id}</b> · ${(s.date || '').slice(0, 10)} · score ${s.score} — ` +
    ['ci', 'live', 'house', 'claims', 'witness'].map((k) => `${k} ${mark(k)}`).join(' · ');
}

function render() {
  const { scored, t } = derive();
  draw(scored);
  const v = $('verdict');
  v.className = 'verdict ' + t.verdict.toLowerCase().replace('-', '');
  v.textContent = t.verdict === 'CLIMBING' ? '▲ CLIMBING' : t.verdict === 'REGRESSING' ? '▼ REGRESSING' : t.verdict === 'FLAT' ? '◆ FLAT' : '· too few';
  $('out').innerHTML = `<span class="pass">✓ re-derived from the shipped records</span> · ${t.n} builds · slope ${t.slope >= 0 ? '+' : ''}${t.slope} · best ${t.best} · latest ${t.latest}${t.regressed ? ' <span class="fail">(below best)</span>' : ''}`;
  return { scored, t };
}

const map = (p) => (p === true ? 1 : p === false ? 3 : 2);
render();
$('rederive').addEventListener('click', render);

const npass = FACES.filter((f) => f.pass === true).length, nfail = FACES.filter((f) => f.pass === false).length;
$('facet').innerHTML = `${npass} of this harness's own claims pass${nfail ? ` · ${nfail} failed and kept` : ''} · point at a face`;
const S = { crystal: CRYSTAL.mount($('crystal'), { energy: 0.9 }) };
if (S.crystal) {
  S.crystal.setFaces(Array.from({ length: 32 }, (_, i) => map(FACES[i % FACES.length].pass)));
  S.crystal.onHover((i) => { const f = FACES[i % FACES.length]; if (f) $('facet').innerHTML = `<b>${f.id} ${f.name}</b> · ${f.pass === true ? 'pass' : f.pass === false ? 'FAIL, kept' : 'sealing now'}`; });
  HOUSE.bindScroll(S.crystal, 0.9);
}
HOUSE.reveal(document);
HOUSE.light(document);
window.__buildcurve = { derive, render };
