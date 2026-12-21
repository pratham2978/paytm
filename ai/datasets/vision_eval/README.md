# Vision Evaluation Dataset (`vision_eval`)

Expected structure for the 40-photo Vision Trust Engine evaluation set:

| Category | Directory | Expected Count | Expected Decision |
| :--- | :--- | ---: | :--- |
| Clear | `clear/` | 10 | `ACCEPT_FOR_VERIFICATION` |
| Blurry | `blurry/` | 10 | `RETAKE` |
| Dark | `dark/` | 10 | `RETAKE` |
| Wrong plate | `wrong_plate/` | 10 | `HUMAN_REVIEW` |
| **Total** | | **40** | |

## Current Status

**REAL DATASET EVALUATION: BLOCKED** — No real labelled vehicle photos are currently stored in `clear/`, `blurry/`, `dark/`, `wrong_plate/`, or `data/photos/`.

`manifest.csv` is a **template** marking all 40 entries as `real_pending`. Replace `source_type` with `real` once you place your own rights-cleared photographs in the corresponding subdirectories and update `expected_vehicle_number` to match each claim plate.

## Rules

- Do **not** label synthetic fixtures as real evaluation data.
- Do **not** commit copyrighted or restricted datasets without checking usage rights.
- Run the evaluation from any working directory:
  ```powershell
  python ai/scripts/eval_vision.py
  ```
- Real evaluation reports are written to `eval/results/vision_eval_report.json`.
