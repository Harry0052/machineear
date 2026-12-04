# Open-source foundation

Research date: 2026-12-04. Stars, licenses and push dates come from `gh api search/repositories` run that day; "not verified" marks anything that could not be checked from the sandbox.

## Chosen

| Component | Role in MachineEar | License | Stars | Last push | Why |
|---|---|---|---|---|---|
| [NumPy](https://github.com/numpy/numpy) 1.26.4 | arrays, FFT | BSD-3-Clause | not queried | - | The frame log-spectrum uses `np.fft.rfft` directly so the feature is a hand-checkable formula. |
| [SciPy](https://github.com/scipy/scipy) 1.14.1 (`scipy.signal.get_window`) | Hann window | BSD-3-Clause | 15,281 | 2026-12-03 | Reference window implementation. |
| [scikit-learn](https://github.com/scikit-learn/scikit-learn) 1.5.2 | `StandardScaler`, `roc_auc_score` | BSD-3-Clause | 68,458 | 2026-12-04 | Standard scaling of the frozen reference and the threshold-free AUROC shown in the demo. |
| [MIMII dataset](https://doi.org/10.5281/zenodo.3384387) (Hitachi) | real machine sound | CC BY-SA 4.0 | - | - | Real pump recordings by an 8-microphone array, labelled normal/abnormal. The only openly licensed machine-sound set that gives several real microphone positions for the same machine. |
| Vite + TypeScript, Playwright | static demo, e2e | MIT / Apache-2.0 | - | - | Boring static site, no runtime third-party requests. |

## Considered and not used

- **librosa** (ISC, 9,476 stars, pushed 2026-12-03): mature, but the feature here is one mean log power spectrum; adding librosa (plus numba, soundfile) for that would add weight with no gain. Reconsider if mel features are added.
- **PyOD** (BSD-2-Clause, 10,112 stars, pushed 2026-11-22): the model is a deliberately minimal frozen centroid distance, because the subject is threshold calibration, not detector quality. PyOD detectors could be swapped in behind `model.py`.
- **DCASE baselines** (e.g. `y-kawagu/dcase2020_task2_baseline`, MIT, 120 stars, last push 2022-12-27; `MIMII-hitachi/mimii_baseline`, 148 stars, no license in the GitHub metadata): autoencoder detectors that need TensorFlow/Keras; stale or unlicensed. DCASE's gamma-90 threshold rule is compared against in `docs/research/`.
- **pyroomacoustics** (MIT, 2,019 stars, pushed 2026-12-02): would allow simulated microphone and room changes. Not shipped: no real cross-device ground truth was available to validate a simulation against, and the project rule is that unvalidated simulation is cut. The real multi-microphone MIMII channels are used instead.
- **MIMII on Zenodo, DCASE 2020-2023 Task 2, ToyADMOS**: canonical hosts are blocked from the build sandbox; the DCASE 2023 Zenodo license text is inconsistent (see `docs/validation.md`), so it stays out. ToyADMOS licensing was not verified.
- **Other GitHub mirrors of MIMII** (many exist, e.g. `BA-HanseML/NF_Prj_MIMII_Dataset`, MIT code license): code repositories, not clearly faithful data copies. The pump mirror below was chosen because it holds full 8-channel 16 kHz WAVs, matching MIMII's format.
