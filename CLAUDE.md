# MachineEar - agent notes

Offline audit of a frozen machine-audio anomaly threshold under microphone/background shift. Python engine in `src/machineear/`, static demo in `demo/`.

## Commands
- Install: `make install` (venv + `pip install -e ".[test]"`)
- Lint: `make lint` (ruff check + ruff format --check)
- Test: `make test` (pytest + coverage; real-data test is skipped unless `data/segments` exists)
- Fetch real data: `python scripts/fetch_data.py` (SHA-256 verified; `--select` re-derives the selection, maintainers only)
- Demo data: `python scripts/build_demo_data.py` (writes `demo/public/data/results.json`, git-ignored)
- Demo build: `make demo-build`; serve: `make demo`; e2e: `make e2e`; screenshot: `make screenshot`
- Package: `make build`; third-party notices: `python scripts/gen_third_party.py`
- Always `export DEMO_PORT=<port>` on a shared machine; Playwright must stay at 1.63.0 locally.

## Conventions
- Data: only real, licensed recordings in the demo; synthetic tones are test fixtures only. Never commit raw audio or `data/segments`; record source, license and SHA-256 in `docs/data-sources.md`.
- No simulation without validation against real ground truth (`docs/validation.md`).
- The demo must not load anything from third-party hosts at runtime.
- `demo/src/engine.ts` mirrors `calibrate.py`; change both together and keep the e2e numbers in sync with the engine.
- Pinned dependency versions in `pyproject.toml`; actions pinned to commit SHAs.
- Commits: Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `ci:`, `chore:`). Never push to `main` directly.
- Anomaly means unusual relative to the recorded baseline; keep wording free of fault-diagnosis claims.
