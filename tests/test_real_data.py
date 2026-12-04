"""Checks on the committed real-data selection and, when data/segments exists, the engine on real MIMII clips."""

import csv
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
SELECTION = ROOT / "data" / "mimii_pump_selection.csv"
SEGMENTS = ROOT / "data" / "segments"


def _rows() -> list[dict[str, str]]:
    return list(csv.DictReader(SELECTION.open(encoding="utf-8")))


def test_selection_is_disjoint_pinned_and_sized() -> None:
    rows = _rows()
    assert len(rows) == 300
    assert len({r["file_id"] for r in rows}) == 300, "a clip appears in two roles"
    assert all(len(r["sha256"]) == 64 and len(r["git_blob"]) == 40 for r in rows)
    counts: dict[str, int] = {}
    for row in rows:
        counts[row["role"]] = counts.get(row["role"], 0) + 1
    assert counts == {
        "source_fit": 70,
        "source_validation": 20,
        "source_calibration": 50,
        "target_calibration": 40,
        "target_test_normal": 70,
        "target_test_anomaly": 50,
    }
    assert {r["label"] for r in rows if r["role"] == "target_test_anomaly"} == {"anomaly"}


@pytest.mark.skipif(not SEGMENTS.exists(), reason="run scripts/fetch_data.py first")
def test_engine_on_real_clips_pins_the_microphone_0_to_5_result() -> None:
    import build_demo_data as build
    from machineear.pipeline import analyze_manifest

    manifest = SEGMENTS / "_pytest_pair.csv"
    try:
        build.write_manifest(manifest, _rows(), 0, 5)
        result = analyze_manifest(manifest, domain="mic-ch5")
    finally:
        manifest.unlink(missing_ok=True)
    metrics = result["metrics"]
    assert result["status"] == "calibration_unsuccessful"
    assert metrics["source_threshold"]["target_normal_false_alerts"]["alerts"] == 28
    assert metrics["proposed_threshold"]["target_normal_false_alerts"]["alerts"] == 7
    assert metrics["source_threshold"]["target_anomaly_recall"]["alerts"] == 37
    assert metrics["proposed_threshold"]["target_anomaly_recall"]["alerts"] == 18
    assert metrics["alert_rate_shift"]["flag"] == "review"
    assert result["splits"]["target_test"] == 120
