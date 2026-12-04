PY ?= .venv/bin/python
export DEMO_PORT ?= 4173

.PHONY: install lint test build fetch-data demo-data demo-build demo e2e screenshot
install:
	python3 -m venv .venv && $(PY) -m pip install -e ".[test]" || (uv venv .venv && uv pip install --python $(PY) -e ".[test]")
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
