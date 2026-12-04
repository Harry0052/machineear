PY ?= .venv/bin/python
export DEMO_PORT ?= 4173

.PHONY: install lint test build fetch-data demo-data demo-build demo e2e screenshot
install:
	@if command -v python3.12 >/dev/null 2>&1; then python3.12 -m venv .venv; \
	elif command -v python3.11 >/dev/null 2>&1; then python3.11 -m venv .venv; \
	elif command -v uv >/dev/null 2>&1; then uv venv --python 3.12 --seed .venv; \
	else echo "MachineEar needs Python 3.11 or 3.12 (the pinned NumPy 1.26.4 has no wheels for 3.13). Install one of them, or install uv."; exit 1; fi
	$(PY) -m pip install -e ".[test]"
lint:
	$(PY) -m ruff check src tests scripts && $(PY) -m ruff format --check src tests scripts
test:
	$(PY) -m pytest --cov=machineear --cov-report=term --cov-report=xml
build:
	$(PY) -m build
fetch-data:
	$(PY) scripts/fetch_data.py
demo-data: fetch-data
	$(PY) scripts/build_demo_data.py
demo-build: demo-data
	cd demo && npm ci && npm run build
demo: demo-build
	cd demo && npm run preview
e2e: demo-build
	cd demo && npm run e2e -- --trace off
screenshot: demo-build
	cd demo && npm run screenshot
