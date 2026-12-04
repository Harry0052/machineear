// Browser port of machineear.calibrate (empirical quantile, strict ">" alert rule, recall gate,
// alert-rate shift flag). Scores come from the Python engine (data/results.json); only the
// threshold arithmetic is repeated here so the quantile and tolerances can be explored live.

export type Scores = {
  source_calibration: number[];
  target_calibration: number[];
  target_test_normal: number[];
  target_test_anomaly: number[];
};

export type Params = { quantile: number; recallTolerance: number; alertRateTolerance: number };
export const DEFAULTS: Params = { quantile: 0.9, recallTolerance: 0.25, alertRateTolerance: 0.1 };

export const MIN_TARGET_CALIBRATION = 8;

export function empiricalQuantile(values: number[], quantile: number): number {
  const ordered = [...values].sort((a, b) => a - b);
  const need = Math.max(1, Math.min(ordered.length, Math.ceil(quantile * ordered.length - 1e-12)));
  return ordered[need - 1] ?? Number.NaN;
}

const countAbove = (values: number[], threshold: number): number =>
  values.reduce((total, value) => total + (value > threshold ? 1 : 0), 0);

export type Rates = { falseAlerts: number; normals: number; hits: number; anomalies: number };
export type Outcome = {
  sourceThreshold: number;
  proposedThreshold: number;
  source: Rates;
  proposed: Rates;
  nominalRate: number;
  observedRate: number;
  shiftGap: number;
  shiftFlag: 'review' | 'within_tolerance';
  recallDrop: number;
  decision: 'accepted' | 'rejected_recall_loss' | 'insufficient_normals';
};

export function evaluate(scores: Scores, params: Params): Outcome {
  const sourceThreshold = empiricalQuantile(scores.source_calibration, params.quantile);
  const proposedThreshold = empiricalQuantile(scores.target_calibration, params.quantile);
  const normals = scores.target_test_normal;
  const anomalies = scores.target_test_anomaly;
  const at = (threshold: number): Rates => ({
    falseAlerts: countAbove(normals, threshold),
    normals: normals.length,
    hits: countAbove(anomalies, threshold),
    anomalies: anomalies.length,
  });
  const source = at(sourceThreshold);
  const proposed = at(proposedThreshold);
  const nominalRate = 1 - params.quantile;
  const observedRate = source.falseAlerts / source.normals;
  const shiftGap = observedRate - nominalRate;
  const recallDrop = source.hits / source.anomalies - proposed.hits / proposed.anomalies;
  const decision =
    scores.target_calibration.length < MIN_TARGET_CALIBRATION
      ? 'insufficient_normals'
      : recallDrop > params.recallTolerance
        ? 'rejected_recall_loss'
        : 'accepted';
  return {
    sourceThreshold,
    proposedThreshold,
    source,
    proposed,
    nominalRate,
    observedRate,
    shiftGap,
    shiftFlag: Math.abs(shiftGap) > params.alertRateTolerance + 1e-12 ? 'review' : 'within_tolerance',
    recallDrop,
    decision,
  };
}

/** Histogram counts of `values` in `bins` equal bins over [lo, hi]; values above hi go in the last bin. */
export function histogram(values: number[], lo: number, hi: number, bins: number): number[] {
  const counts = new Array<number>(bins).fill(0);
  for (const value of values) {
    const index = Math.min(bins - 1, Math.max(0, Math.floor(((value - lo) / (hi - lo)) * bins)));
    counts[index] = (counts[index] ?? 0) + 1;
  }
  return counts;
}
