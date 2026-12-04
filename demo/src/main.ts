import './style.css';
import { DEFAULTS, evaluate, histogram, type Outcome, type Params, type Scores } from './engine';
import { cssVar, fetchJson, fmtNum, fmtPct, h, mountShell, seriesColors } from './ui';

type Pair = { status: string; target_auroc: number | null; splits: Record<string, number>; scores: Scores };
type Results = {
  meta: { engine_version: string; commit: string; built_at: string; channels: number; n_clips: number };
  pairs: Record<string, Pair>;
};

const REPO = 'Harry0052/machineear';
const app = mountShell({
  title: 'MachineEar',
  pitch:
    'Does a microphone change break a frozen acoustic anomaly score? Pick a source and a target microphone, ' +
    'and see how the false-alert rate and anomaly recall move, and when the threshold needs review.',
  repo: REPO,
  datasets: [
    {
      name: 'MIMII pump sounds (Hitachi, via GitHub mirror Senaca/MIMII-Pump-Sound-Dataset)',
      license: 'CC BY-SA 4.0',
      url: 'https://doi.org/10.5281/zenodo.3384387',
    },
  ],
  notice:
    'Research software, not advice. An alert means unusual relative to the recorded source baseline; it is not a fault diagnosis, ' +
    'a live alarm, or a factory control. All clips are real recordings; nothing on this page is simulated.',
});

const params: Params = { ...DEFAULTS };
let source = 0;
let target = 5;
let data: Results;

const svgNs = 'http://www.w3.org/2000/svg';
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, text?: string) {
  const element = document.createElementNS(svgNs, tag);
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, String(value));
  if (text !== undefined) element.textContent = text;
  return element;
}

function select(id: string, label: string, onChange: (value: number) => void): HTMLLabelElement {
  const control = h('select', { id });
  for (let i = 0; i < 8; i += 1) control.append(h('option', { value: i }, `Channel ${i}`));
  control.addEventListener('change', () => onChange(Number(control.value)));
  return h('label', {}, label, control);
}

function slider(id: string, label: string, min: number, max: number, step: number, value: number, onInput: (v: number) => void) {
  const out = h('output', { id: `${id}-out`, class: 'mono' }, fmtNum(value));
  const input = h('input', { id, type: 'range', min, max, step, value });
  input.addEventListener('input', () => {
    out.textContent = fmtNum(Number(input.value));
    onInput(Number(input.value));
  });
  return h('label', {}, label, ' ', out, input);
}

const result = h('div', { id: 'result', 'aria-live': 'polite' });
const matrix = h('div', { class: 'table-scroll', id: 'matrix' });

app.append(
  h(
    'section',
    { class: 'card' },
    h('h2', {}, 'Choose the microphone change'),
    h(
      'p',
      { class: 'sub' },
      'The frozen scorer and its source threshold use the source microphone. The target microphone is a different channel of the ' +
        'same 8-microphone array recording the same pump. Choose the same channel twice for a no-shift control.',
    ),
    h(
      'div',
      { class: 'controls' },
      select('source', 'Source microphone', (v) => {
        source = v;
        render();
      }),
      select('target', 'Target microphone', (v) => {
        target = v;
        render();
      }),
      slider('quantile', 'Threshold quantile', 0.8, 0.99, 0.01, DEFAULTS.quantile, (v) => {
        params.quantile = v;
        render();
      }),
      slider('recall-tol', 'Recall-drop tolerance', 0.05, 0.5, 0.01, DEFAULTS.recallTolerance, (v) => {
        params.recallTolerance = v;
        render();
      }),
      slider('rate-tol', 'Alert-rate tolerance', 0.02, 0.4, 0.01, DEFAULTS.alertRateTolerance, (v) => {
        params.alertRateTolerance = v;
        render();
      }),
      h('button', { type: 'button', id: 'reset', onclick: () => reset() }, 'Reset'),
    ),
  ),
  result,
  h(
    'section',
    { class: 'card' },
    h('h2', {}, 'All 64 microphone pairs'),
    h(
      'p',
      { class: 'sub' },
      'False-alert rate of the frozen source threshold on target-normal clips (nominal 10% at quantile 0.90). Select a cell to load that pair. ' +
        'Diagonal cells are same-microphone controls.',
    ),
    matrix,
  ),
  h(
    'section',
    { class: 'card' },
    h('h2', {}, 'What is real here'),
    h(
      'p',
      {},
      'Every score is computed by the repository’s Python engine from real MIMII pump recordings (300 clips, SHA-256 pinned, 2.0 s segments). ',
      'Source and target microphones are eight positions of one array, so the change is a real microphone and placement change, not a simulated one. ',
      'Background noise level was not varied (one recording condition). Splits are clip-disjoint: source fit 70, source validation 20, source calibration 50, ',
      'target calibration 40, target test 70 normal + 50 anomalous. Details: ',
      h('a', { href: `https://github.com/${REPO}/blob/main/docs/validation.md` }, 'docs/validation.md'),
      '.',
    ),
  ),
);

function reset(): void {
  Object.assign(params, DEFAULTS);
  source = 0;
  target = 5;
  for (const [id, value] of [['quantile', DEFAULTS.quantile], ['recall-tol', DEFAULTS.recallTolerance], ['rate-tol', DEFAULTS.alertRateTolerance]] as const) {
    (document.getElementById(id) as HTMLInputElement).value = String(value);
    (document.getElementById(`${id}-out`) as HTMLElement).textContent = fmtNum(value);
  }
  render();
}

const pairOf = (s: number, t: number): Pair => {
  const pair = data.pairs[`${s}-${t}`];
  if (!pair) throw new Error(`missing pair ${s}-${t}`);
  return pair;
};

function stat(label: string, value: string, note: string, id: string): HTMLElement {
  return h('div', { class: 'stat', id }, h('div', { class: 'label' }, label), h('div', { class: 'value' }, value), h('div', { class: 'note' }, note));
}

function chart(pair: Pair, outcome: Outcome): SVGElement {
  const [c1 = '#257de0', c2 = '#f47230'] = seriesColors();
  const all = [...pair.scores.target_test_normal, ...pair.scores.target_test_anomaly, outcome.sourceThreshold, outcome.proposedThreshold];
  const hi = Math.ceil(Math.max(...all) / 5) * 5;
  const bins = 30;
  const series = [
    { name: 'Normal clips (target test)', color: c1, counts: histogram(pair.scores.target_test_normal, 0, hi, bins) },
    { name: 'Anomalous clips (target test)', color: c2, counts: histogram(pair.scores.target_test_anomaly, 0, hi, bins) },
  ];
  const width = 720;
  const height = 280;
  const m = { l: 44, r: 12, t: 16, b: 40 };
  const maxCount = Math.max(...series.flatMap((s) => s.counts), 1);
  const x = (v: number): number => m.l + (v / hi) * (width - m.l - m.r);
  const y = (c: number): number => height - m.b - (c / maxCount) * (height - m.t - m.b);
  const text = cssVar('--text-2');
  const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', class: 'chart', 'aria-label': 'Histogram of anomaly scores with source and proposed thresholds' });
  root.style.width = '100%';
  root.style.height = 'auto';
  for (let c = 0; c <= maxCount; c += Math.max(1, Math.ceil(maxCount / 4))) {
    root.append(svg('line', { x1: m.l, x2: width - m.r, y1: y(c), y2: y(c), stroke: cssVar('--grid'), 'stroke-width': 1 }), svg('text', { x: m.l - 6, y: y(c) + 4, 'text-anchor': 'end', fill: text, 'font-size': 11 }, String(c)));
  }
  root.append(svg('line', { x1: m.l, x2: width - m.r, y1: y(0), y2: y(0), stroke: cssVar('--axis'), 'stroke-width': 1 }));
  for (let v = 0; v <= hi; v += hi / 5) root.append(svg('text', { x: x(v), y: height - m.b + 16, 'text-anchor': 'middle', fill: text, 'font-size': 11 }, String(Math.round(v))));
  root.append(svg('text', { x: (width + m.l) / 2, y: height - 6, 'text-anchor': 'middle', fill: text, 'font-size': 12 }, 'Anomaly score (distance to frozen normal reference)'));
  for (const s of series) {
    const points = s.counts.flatMap((count, i) => [`${x((i / bins) * hi)},${y(count)}`, `${x(((i + 1) / bins) * hi)},${y(count)}`]);
    const line = svg('polyline', { points: points.join(' '), fill: 'none', stroke: s.color, 'stroke-width': 2 });
    root.append(line);
    s.counts.forEach((count, i) => {
      if (count === 0) return;
      const hit = svg('rect', { x: x((i / bins) * hi), y: y(count), width: (width - m.l - m.r) / bins, height: y(0) - y(count), fill: s.color, 'fill-opacity': 0.12 });
      hit.append(svg('title', {}, `${s.name}: ${count} clip(s) with score ${fmtNum((i / bins) * hi, 1)} to ${fmtNum(((i + 1) / bins) * hi, 1)}`));
      root.append(hit);
    });
  }
  // The lower threshold is labelled on its left and the higher one on its right, so neither label crosses the other line.
  const mark = (value: number, label: string, dash: string, row: number, preferLeft: boolean): void => {
    root.append(svg('line', { x1: x(value), x2: x(value), y1: m.t, y2: y(0), stroke: cssVar('--text'), 'stroke-width': 2, 'stroke-dasharray': dash }));
    const roomLeft = x(value) > m.l + 150;
    const roomRight = x(value) < width - 170;
    const side = (preferLeft && roomLeft) || !roomRight ? -6 : 6;
    root.append(svg('text', { x: x(value) + side, y: m.t + 12 + row * 14, 'text-anchor': side < 0 ? 'end' : 'start', fill: cssVar('--text'), stroke: cssVar('--surface') || '#fff', 'stroke-width': 3, 'paint-order': 'stroke', 'font-size': 11 }, `${label} ${fmtNum(value, 1)}`));
  };
  const sourceIsLower = outcome.sourceThreshold <= outcome.proposedThreshold;
  mark(outcome.sourceThreshold, 'Source threshold', '6 4', 0, sourceIsLower);
  mark(outcome.proposedThreshold, 'Proposed threshold', '2 3', 1, !sourceIsLower);
  return root;
}

function legend(): HTMLElement {
  const [c1 = '#257de0', c2 = '#f47230'] = seriesColors();
  const item = (color: string, label: string): HTMLElement =>
    h('span', { class: 'legend-item' }, h('span', { class: 'swatch', style: `background:${color}` }), label);
  return h('p', { class: 'legend' }, item(c1, 'Normal clips'), ' ', item(c2, 'Anomalous clips'), ' ', 'Dashed lines: thresholds (alert when score is strictly greater).');
}

function renderResult(): void {
  const pair = pairOf(source, target);
  const outcome = evaluate(pair.scores, params);
  const n = outcome.source.normals;
  const a = outcome.source.anomalies;
  const flagged = outcome.shiftFlag === 'review';
  const decisionText =
    outcome.decision === 'accepted'
      ? 'Proposed threshold accepted'
      : outcome.decision === 'rejected_recall_loss'
        ? 'Proposal rejected: recall loss'
        : 'Not enough normal calibration clips';
  const decisionClass = outcome.decision === 'accepted' ? 'good' : 'bad';
  const decisionIcon = outcome.decision === 'accepted' ? '✓' : '✕';
  result.replaceChildren(
    h(
      'section',
      { class: 'card' },
      h('h2', {}, `Microphone ${source} → microphone ${target}`),
      h(
        'p',
        {},
        h('span', { class: `pill ${flagged ? 'warn' : 'good'}`, id: 'shift-flag' }, flagged ? '! Alert-rate shift: recalibration needs review' : '✓ Alert rate within tolerance'),
        ' ',
        h('span', { class: `pill ${decisionClass}`, id: 'decision' }, `${decisionIcon} ${decisionText}`),
        source === target ? ' ' : '',
        source === target ? h('span', { class: 'pill' }, 'Same-microphone control') : '',
      ),
      h(
        'div',
        { class: 'stats' },
        stat('False alerts, frozen source threshold', `${outcome.source.falseAlerts}/${n} (${fmtPct(outcome.observedRate)})`, `nominal ${fmtPct(outcome.nominalRate, 0)}, gap ${outcome.shiftGap >= 0 ? '+' : ''}${fmtPct(outcome.shiftGap)}`, 'stat-far-source'),
        stat('False alerts, proposed threshold', `${outcome.proposed.falseAlerts}/${n} (${fmtPct(outcome.proposed.falseAlerts / n)})`, 'target calibration normals, same quantile', 'stat-far-proposed'),
        stat('Anomaly recall, source threshold', `${outcome.source.hits}/${a} (${fmtPct(outcome.source.hits / a)})`, 'target-test anomalies', 'stat-recall-source'),
        stat('Anomaly recall, proposed threshold', `${outcome.proposed.hits}/${a} (${fmtPct(outcome.proposed.hits / a)})`, `drop ${fmtPct(outcome.recallDrop)} vs tolerance ${fmtPct(params.recallTolerance, 0)}`, 'stat-recall-proposed'),
        stat('Score ranking (AUROC)', pair.target_auroc === null ? '—' : fmtNum(pair.target_auroc, 3), 'target test, threshold-free', 'stat-auroc'),
      ),
      h('div', { class: 'chart-wrap' }, chart(pair, outcome), legend()),
      h(
        'div',
        { class: 'table-scroll' },
        h(
          'table',
          { class: 'data' },
          h('caption', {}, 'Same numbers as the chart and cards'),
          h('thead', {}, h('tr', {}, h('th', {}, 'Split'), h('th', { class: 'num' }, 'Clips'), h('th', { class: 'num' }, 'Threshold'))),
          h(
            'tbody',
            {},
            h('tr', {}, h('td', {}, 'Source calibration (normal)'), h('td', { class: 'num' }, pair.scores.source_calibration.length), h('td', { class: 'num' }, fmtNum(outcome.sourceThreshold))),
            h('tr', {}, h('td', {}, 'Target calibration (reviewed normal)'), h('td', { class: 'num' }, pair.scores.target_calibration.length), h('td', { class: 'num' }, fmtNum(outcome.proposedThreshold))),
            h('tr', {}, h('td', {}, 'Target test (normal)'), h('td', { class: 'num' }, n), h('td', { class: 'num' }, '—')),
            h('tr', {}, h('td', {}, 'Target test (anomalous)'), h('td', { class: 'num' }, a), h('td', { class: 'num' }, '—')),
          ),
        ),
      ),
    ),
  );
}

function renderMatrix(): void {
  const head = h('tr', {}, h('th', {}, 'Source \\ target'));
  for (let t = 0; t < data.meta.channels; t += 1) head.append(h('th', { class: 'num' }, `Ch ${t}`));
  const body = h('tbody', {});
  for (let s = 0; s < data.meta.channels; s += 1) {
    const row = h('tr', {}, h('th', { scope: 'row' }, `Ch ${s}`));
    for (let t = 0; t < data.meta.channels; t += 1) {
      const outcome = evaluate(pairOf(s, t).scores, params);
      const mark = outcome.decision !== 'accepted' ? '✕' : outcome.shiftFlag === 'review' ? '!' : '✓';
      const selected = s === source && t === target;
      const button = h(
        'button',
        { type: 'button', class: `cell ${outcome.decision !== 'accepted' ? 'bad' : outcome.shiftFlag === 'review' ? 'warn' : 'good'}`, 'aria-pressed': selected, 'data-pair': `${s}-${t}`, title: `Source ${s}, target ${t}: ${fmtPct(outcome.observedRate)} false alerts` },
        `${mark} ${fmtNum(outcome.observedRate * 100, 0)}%`,
      );
      button.addEventListener('click', () => {
        source = s;
        target = t;
        render();
      });
      row.append(h('td', { class: 'num' }, button));
    }
    body.append(row);
  }
  matrix.replaceChildren(
    h('table', { class: 'data' }, h('thead', {}, head), body),
    h('p', { class: 'sub' }, '✓ within tolerance and proposal accepted · ! alert-rate shift needs review · ✕ proposal rejected for recall loss'),
  );
}

function render(): void {
  (document.getElementById('source') as HTMLSelectElement).value = String(source);
  (document.getElementById('target') as HTMLSelectElement).value = String(target);
  renderResult();
  renderMatrix();
}

window.addEventListener('themechange', render);
fetchJson<Results>('./data/results.json')
  .then((loaded) => {
    data = loaded;
    render();
  })
  .catch((error: unknown) => {
    result.replaceChildren(h('p', { class: 'callout', role: 'alert' }, `Could not load the precomputed results: ${String(error)}`));
  });
