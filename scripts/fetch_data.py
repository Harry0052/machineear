#!/usr/bin/env python3
"""Fetch the real MIMII pump clips used by the live demo and cut them into engine-sized segments.

Default mode reads the committed selection (data/mimii_pump_selection.csv), fetches exactly those
clips from the pinned GitHub mirror, verifies every SHA-256, and writes one 2.0 s mono 16-bit
segment per clip and microphone channel under data/segments/. Nothing large is committed.

    python scripts/fetch_data.py            # reproduce data/ from the committed selection
    python scripts/fetch_data.py --select   # maintainers only: re-derive the selection (seeded)

The canonical source (Zenodo 10.5281/zenodo.3384388) is not reachable from every network and the
mirror renumbers files, so the mirror is the only fetch path; the pinned commit and per-file SHA-256
make it reproducible.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
SELECTION = DATA / "mimii_pump_selection.csv"
MIRROR_URL = "https://github.com/Senaca/MIMII-Pump-Sound-Dataset"
MIRROR_COMMIT = "7353c625043698c4dda6bcc1df61dadfb6272139"
SEED = 20261204
SAMPLE_RATE = 16_000
CHANNELS = 8
SEG_START_S, SEG_LEN_S = 4.0, 2.0
# role -> (label, number of clips)
PLAN = {
    "source_fit": ("normal", 70),
    "source_validation": ("normal", 20),
    "source_calibration": ("normal", 50),
    "target_calibration": ("normal", 40),
    "target_test_normal": ("normal", 70),
    "target_test_anomaly": ("anomaly", 50),
}
FIELDS = ["file_id", "label", "role", "git_blob", "sha256", "bytes"]


def run(*cmd: str, cwd: Path | None = None) -> str:
    return subprocess.run(cmd, cwd=cwd, check=True, capture_output=True, text=True).stdout


def mirror(raw: Path) -> Path:
    repo = raw / "mirror"
    if not (repo / ".git").exists():
        raw.mkdir(parents=True, exist_ok=True)
        run("git", "clone", "-q", "--filter=blob:none", "--no-checkout", MIRROR_URL, str(repo))
    return repo


def checkout(repo: Path, paths: list[str]) -> None:
    for i in range(0, len(paths), 100):
        run("git", "checkout", MIRROR_COMMIT, "--", *paths[i : i + 100], cwd=repo)


def tree(repo: Path) -> dict[str, list[tuple[str, str]]]:
    out = run("git", "ls-tree", "-r", MIRROR_COMMIT, cwd=repo)
    groups: dict[str, list[tuple[str, str]]] = {"normal": [], "abnormal": []}
    for line in out.splitlines():
        meta, name = line.split("\t")
        folder, _, base = name.partition("/")
        if folder in groups and base.endswith(".wav"):
            groups[folder].append((name, meta.split()[2]))
    return {k: sorted(v) for k, v in groups.items()}


def select(repo: Path) -> None:
    groups = tree(repo)
    rng = np.random.default_rng(SEED)
    order = {
        "normal": rng.permutation(len(groups["normal"])),
        "abnormal": rng.permutation(len(groups["abnormal"])),
    }
    cursor = {"normal": 0, "abnormal": 0}
    rows = []
    for role, (label, count) in PLAN.items():
        folder = "normal" if label == "normal" else "abnormal"
        for _ in range(count):
            name, blob = groups[folder][int(order[folder][cursor[folder]])]
            cursor[folder] += 1
            rows.append(
                {
                    "file_id": name.replace("/", "-").removesuffix(".wav"),
                    "label": label,
                    "role": role,
                    "git_blob": blob,
                    "sha256": "",
                    "bytes": 0,
                    "_path": name,
                }
            )
    checkout(repo, [r["_path"] for r in rows])
    for r in rows:
        blob = (repo / r.pop("_path")).read_bytes()
        r["sha256"], r["bytes"] = hashlib.sha256(blob).hexdigest(), len(blob)
    DATA.mkdir(exist_ok=True)
    with SELECTION.open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDS, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print(f"wrote {SELECTION} ({len(rows)} clips)")


def segment(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as w:
        if (w.getnchannels(), w.getframerate(), w.getsampwidth()) != (CHANNELS, SAMPLE_RATE, 2):
            raise SystemExit(f"{path.name}: expected 8 ch / 16 kHz / int16")
        w.setpos(int(SEG_START_S * SAMPLE_RATE))
        raw = w.readframes(int(SEG_LEN_S * SAMPLE_RATE))
    return np.frombuffer(raw, dtype="<i2").reshape(-1, CHANNELS)


def write_mono(path: Path, samples: np.ndarray) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(np.ascontiguousarray(samples, dtype="<i2").tobytes())


def fetch(raw: Path, out: Path) -> None:
    rows = list(csv.DictReader(SELECTION.open()))
    repo = mirror(raw)
    for r in rows:
        r["_path"] = ("normal" if r["label"] == "normal" else "abnormal") + "/" + r["file_id"].split("-", 1)[1] + ".wav"
    checkout(repo, [r["_path"] for r in rows])
    for r in rows:
        src = repo / r["_path"]
        digest = hashlib.sha256(src.read_bytes()).hexdigest()
        if digest != r["sha256"]:
            raise SystemExit(f"SHA-256 mismatch for {r['file_id']}: {digest} != {r['sha256']}")
        pcm = segment(src)
        for ch in range(CHANNELS):
            write_mono(out / f"ch{ch}" / f"{r['file_id']}.wav", pcm[:, ch])
    print(f"verified {len(rows)} clips; wrote {len(rows) * CHANNELS} segments to {out}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--select", action="store_true", help="re-derive the committed selection")
    parser.add_argument("--raw", type=Path, default=DATA / "raw")
    parser.add_argument("--out", type=Path, default=DATA / "segments")
    args = parser.parse_args()
    if args.select:
        select(mirror(args.raw))
    else:
        fetch(args.raw, args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
