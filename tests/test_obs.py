import json

from machineear.cli import main


def test_log_json_emits_run_id_lines_and_metrics_file(tmp_path, capsys) -> None:
    assert main(["demo", "--output", str(tmp_path), "--log-json"]) == 0
    lines = [json.loads(line) for line in capsys.readouterr().err.splitlines() if line.startswith("{")]
    assert [line["event"] for line in lines] == ["start", "done"]
    assert len({line["run_id"] for line in lines}) == 1 and len(lines[0]["run_id"]) == 16
    assert lines[1]["status"] == "ok"
    metrics = json.loads((tmp_path / "metrics.json").read_text())
    assert metrics["run_id"] == lines[0]["run_id"]
    assert metrics["counters"]["clips"] == 50


def test_no_log_lines_by_default(tmp_path, capsys) -> None:
    main(["demo", "--output", str(tmp_path)])
    assert not [line for line in capsys.readouterr().err.splitlines() if line.startswith("{")]
