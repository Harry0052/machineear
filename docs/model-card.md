# Model card: frozen normal-reference scorer

- **Model**: per-bin standardization (scikit-learn `StandardScaler`, scale floored at max(10th percentile, 1e-3)) of the mean log power spectrum (512-point Hann frames, hop 256, 16 kHz), score = Euclidean distance to the centroid of source-fit normals. No gradient training; "frozen" means fitted once on source-fit clips and never refitted on target data.
- **Intended use**: offline audit of whether a threshold stays calibrated after a microphone or background change for one machine. Not for fault diagnosis, live alarms or factory control.
- **Data**: MIMII pump clips (CC BY-SA 4.0), see `docs/data-sources.md`. One machine, one recording condition.
- **Splits (no leakage)**: source fit, source validation (reserved), source calibration, target calibration, target test are disjoint at clip level; the engine rejects a session present in two splits before fitting. Thresholds use only calibration splits; metrics use only target test.
- **Evaluation**: false-alert rate on target normals and anomaly recall at the source and proposed thresholds, plus threshold-free AUROC (`docs/validation.md`). Calibration here means the observed alert rate versus the nominal 1 - q.
- **Known limits**: shift measured between microphone channels of one array; control false-alert rate exceeds nominal; 70 normals and 50 anomalies per test split give coarse rates; labels are MIMII's.

## Drift / MLOps note

The alert-rate shift flag is a drift monitor: the frozen source threshold is the q-quantile of source-calibration normals, so about 1 - q of normal clips should alert. When the observed rate on reviewed target normals leaves the stored tolerance (`ALERT_RATE_TOLERANCE`, 0.10) the run reports "review". Thresholds are versioned (`source-empirical-q90-v1`, `target-empirical-q90-v1`); a new threshold needs a reviewed normal calibration set and independent check data, and is rejected when held-out anomaly recall drops by more than 0.25. `result.json` carries the config hash and manifest SHA-256; `--log-json` adds a run id and structured logs.
