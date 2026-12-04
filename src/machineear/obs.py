"""Structured JSON logs, trace-style run ids and a metrics summary. Standard library only."""

from __future__ import annotations

import json
import sys
import time
import uuid
from typing import Any


class Run:
    """One CLI invocation: a run id, timestamped JSON log lines on stderr, and counters/timings."""

    def __init__(self, command: str, *, enabled: bool) -> None:
        self.run_id = uuid.uuid4().hex[:16]
        self.command = command
        self.enabled = enabled
        self._start = time.perf_counter()
        self.counters: dict[str, float] = {}

    def log(self, event: str, **fields: Any) -> None:
        if not self.enabled:
            return
        record = {
            "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "run_id": self.run_id,
            "command": self.command,
            "event": event,
            "elapsed_ms": round((time.perf_counter() - self._start) * 1000, 1),
            **fields,
        }
        print(json.dumps(record, sort_keys=True), file=sys.stderr)

    def count(self, name: str, value: float = 1) -> None:
        self.counters[name] = self.counters.get(name, 0) + value

    def metrics(self) -> dict[str, Any]:
        return {
            "run_id": self.run_id,
            "command": self.command,
            "duration_ms": round((time.perf_counter() - self._start) * 1000, 1),
            "counters": dict(sorted(self.counters.items())),
        }
