# Architecture

```mermaid
flowchart LR
  subgraph Fetch["scripts/fetch_data.py"]
    M[GitHub mirror of MIMII pump WAVs\npinned commit] --> V[SHA-256 check\nvs data/mimii_pump_selection.csv] --> S[2 s mono segments\nper microphone channel]
  end
  S --> W[wavio.py\nbounded WAV loading]
  W --> F[features.py\nframe mean log-spectrum]
  F --> R[model.py\nfrozen normal reference]
  R --> C[calibrate.py\nsource/target thresholds,\nrecall gate, alert-rate shift]
  C --> P[pipeline.py\nmanifest -> result]
  P --> O[report.py\nHTML / CSV / JSON]
  P --> B[scripts/build_demo_data.py\n64 channel pairs]
  B --> D[demo/\nVite + TS static page]
  P -. run id, JSON logs .-> L[obs.py]
```

- `manifest.py` validates the CSV manifest (paths stay inside its directory; a session in two splits is rejected before fitting).
- The engine is plain Python and runs without the UI: `machineear analyze --manifest ... --output ...`.
- The demo does not run Python in the browser. `build_demo_data.py` runs the real engine on every channel pair and writes `demo/public/data/results.json` (per-clip scores); `demo/src/engine.ts` repeats only the threshold arithmetic (empirical quantile, strict ">" alert rule, recall gate) so the quantile and tolerances can be changed live. The e2e test pins the page's numbers to the engine's.
- Scores are Euclidean distances in the standardized mean log-spectrum, relative to the source-normal centroid: "unusual relative to the recorded baseline", not a diagnosis.
