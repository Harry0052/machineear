# Changelog

## 0.2.0 - 2026-12-04

- Live demo (GitHub Pages) on real MIMII pump recordings: 64 microphone-channel pairs, adjustable quantile and tolerances, Playwright e2e that pins engine numbers.
- Real-data path: `scripts/fetch_data.py` (pinned mirror commit, SHA-256 per clip) and `scripts/build_demo_data.py`; `docs/data-sources.md`, `docs/validation.md` (real-data results with same-microphone controls).
- Alert-rate shift flag with a stored tolerance (`alert_rate_shift` in `result.json`).
- Observability: `--log-json` structured logs with run ids, `metrics.json`.
- Model card and drift note, foundation research, architecture doc, third-party notices generator.
- CI: lint, tests with coverage, build, demo build and e2e; deploy-demo and release workflows; Dependabot; issue/PR templates; code of conduct; pre-commit config; Makefile.
- Moved early build notes to `docs/history/`.

## 0.1.0

- Offline audit of a frozen log-spectrum centroid for one synthetic motor family.
- Source and reviewed target empirical 0.90 thresholds, with a recall-drop gate of 0.25.
- CSV manifest, bounded WAV loading, HTML and CSV reports, and a `machineear demo` command.
- Seeded fixtures for the showcase, a recall-loss rejection, insufficient normals, missing metadata, session overlap, and invalid WAV files.
