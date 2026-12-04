[![Live demo](https://img.shields.io/badge/live%20demo-open-1f5fd1)](https://harry0052.github.io/machineear/)
[![CI](https://github.com/Harry0052/machineear/actions/workflows/ci.yml/badge.svg)](https://github.com/Harry0052/machineear/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Release](https://img.shields.io/github/v/release/Harry0052/machineear?include_prereleases)](https://github.com/Harry0052/machineear/releases)
[![Coverage](https://img.shields.io/endpoint?url=https://harry0052.github.io/machineear/badges/coverage.json)](https://github.com/Harry0052/machineear/actions/workflows/deploy-demo.yml)

# MachineEar

**Measure how microphone and background changes distort an acoustic anomaly score, and when its threshold needs review.** [Open the live demo](https://harry0052.github.io/machineear/).

[![Demo screenshot](docs/assets/demo.png)](https://harry0052.github.io/machineear/)

MachineEar compares a frozen anomaly scorer for one machine across a reference and a shifted recording setup. It flags when the apparent alert rate moves beyond a stored tolerance and shows the before-and-after false-alert rate and anomaly recall on reviewed normal clips. "Anomaly" means unusual relative to the recorded source baseline. It is not a fault diagnosis, a live alarm, or a factory control. Research software, not advice.

## Features

- Bounded WAV loading, frame log-spectral features, a frozen normal-reference model, threshold calibration and shift diagnostics, HTML/CSV/JSON reports.
- Alert-rate shift flag (tolerance 0.10) and recall gate (a new threshold is rejected when held-out anomaly recall drops by more than 0.25).
- Leakage guard: a session in two splits is rejected before fitting. Silent, clipped, truncated or unsupported WAVs get a diagnostic and no anomaly status.
- Live demo on real MIMII pump recordings: 64 source/target microphone pairs, adjustable quantile and tolerances. Everything shown is real audio; nothing is simulated.
- Observability: `--log-json` emits structured logs with a run id and writes `metrics.json`.

```mermaid
flowchart LR
  A[MIMII pump WAVs<br/>pinned, SHA-256] --> B[wavio] --> C[log-spectrum] --> D[frozen reference] --> E[calibration + shift flag] --> F[report / demo JSON] --> G[static demo]
```

Full diagram: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Quickstart

```bash
make install      # venv + pinned dependencies (needs Python 3.11 or 3.12; tested on 3.12)
make demo         # fetch the real data, run the engine, build and serve the demo
```

Without the real data: `machineear demo --output demo-out` runs the packaged synthetic fixtures. Expected result for the showcase, microphone domain `mic-b`: status `ok`, target-normal false alerts 10/10 with the source threshold and 2/10 with the proposed one, anomaly recall 8/8 both times (drop 0.00, inside the 0.25 tolerance). Split sizes: source_fit 8, source_validation 4, source_calibration 10, target_calibration 10, target_test 18. Those clips are seeded synthetic tones used for tests, never shown in the live demo.

## Usage

```bash
machineear demo --output demo-out --case recall-loss    # proposal rejected: recall 8/8 -> 4/8
machineear analyze --manifest src/machineear/fixtures/showcase/manifest.csv --output out --domain mic-b --log-json
machineear validate --manifest src/machineear/fixtures/invalid/manifest.csv   # exit 2, diagnostics, no anomaly status
```

Cases: `showcase`, `recall-loss`, `insufficient`, `missing`, `overlap`, `invalid`. Outputs: `summary.html`, `result.json`, `scores.csv`, `summary.txt`, `metrics.json`. `--json` prints `result.json` on stdout.

Sample structured log (`--log-json`, stderr):

```json
{"clips": 50, "command": "demo", "elapsed_ms": 53.8, "event": "done", "issues": 0, "run_id": "7520b4bd136c4942", "status": "ok", "ts": "2026-12-04T00:27:22Z"}
```

### Real data

`python scripts/fetch_data.py` downloads exactly the 300 MIMII pump clips listed in `data/mimii_pump_selection.csv` from a pinned GitHub mirror, verifies each SHA-256 and cuts 2 s mono segments for each of the 8 microphone channels (about 150 MB, git-ignored). `python scripts/build_demo_data.py` runs the engine on all 64 channel pairs. Sources and licenses: [docs/data-sources.md](docs/data-sources.md) (MIMII is CC BY-SA 4.0).

Finding on this data (details and limits in [docs/validation.md](docs/validation.md)): with the frozen source threshold, target normals alert at a mean 38.6% across the 56 different-microphone pairs versus 23.2% for the 8 same-microphone controls (nominal 10%); recalibrating on target normals alone lowered mean anomaly recall from 0.79 to 0.58, and 22 of 56 proposals were rejected by the recall gate.

## Tests

```bash
make lint                      # ruff check + format check
make test                      # pytest with coverage (needs data/segments for the real-data test)
make e2e                       # Playwright against the built demo (BASE_URL=<url> tests a deployed site)
```

The e2e suite asserts specific engine numbers (for example microphone 0 to 5: 28/70 false alerts, recall 37/50 to 18/50, proposal rejected), no console errors, no third-party requests, and no horizontal overflow at phone width.

## Tech stack

Python 3.11 or 3.12, NumPy 1.26.4, SciPy 1.14.1, scikit-learn 1.5.2, pytest; demo in Vite + TypeScript with Playwright. All dependencies and licenses: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Why these and what was rejected: [docs/foundation.md](docs/foundation.md). Model card and drift note: [docs/model-card.md](docs/model-card.md).

## What the score is

Each clip becomes a mean log-spectrum at 16 kHz (FFT 512, hop 256, Hann). A `StandardScaler` is fit on source-fit normals only and then frozen (per-bin scale floored at max of the 10th percentile and `1e-3`). The score is the Euclidean distance to the centroid of the standardized source-fit vectors; a clip alerts when its score is strictly greater than the threshold. The source threshold is the empirical 0.90 quantile of disjoint source-calibration normals; the proposed threshold (`target-empirical-q90-v1`) applies the same rule to operator-approved target normals. Hand checks and pinned counts: [docs/oracle.md](docs/oracle.md).

## Limits and roadmap

A new microphone and a real fault can move the same score; unlabeled clips stay uncertain. The real-data shift is between microphone channels of one array, one pump, one noise condition. Not shipped: simulated microphone/room changes (no real cross-device ground truth to validate against), classical computer vision (not applicable to this audio tool), live alarms, autonomous calibration. Roadmap: more MIMII machine types and SNR conditions, a swapped-microphone dataset, confidence intervals on the rates, mel features.

## Contributing, security, license

See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Code: MIT ([LICENSE](LICENSE)). Data: MIMII, CC BY-SA 4.0. Changes: [CHANGELOG.md](CHANGELOG.md). Early build notes: [docs/history/](docs/history/).
