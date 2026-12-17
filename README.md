# Minihackathon02 — UC04 Crop Stress & Yield Risk

Decision-support prototype for the **UC04 Agricultural Crop Stress and Yield Risk** use case: 500,000 deliberately unclean JSON records → a capacity-capped (15 %) field-review queue with 7-day stress risk, expected yield loss, uncertainty, plot groups and a sponsor narrative.

**Batch:** KLU&Path3 · **Team:** Team004 — Naishadh Vytla (lead) · Trivikram · Hasini · Akhil

| Deliverable | Where |
|---|---|
| Solution report (Word) | [`Solution_Report.docx`](Solution_Report.docx) |
| Full pipeline (cleaning → 4 models → choice → queue), single notebook | [`Code/UC04_Crop_Stress_Yield_Risk.ipynb`](Code/UC04_Crop_Stress_Yield_Risk.ipynb) · [Open in Colab](https://colab.research.google.com/github/naishadhvytla/minihackathon02/blob/main/Code/UC04_Crop_Stress_Yield_Risk.ipynb) |
| Sponsor report (with limitations and the release/defer decision) | [`Outputs/Sponsor_Report.pdf`](Outputs/Sponsor_Report.pdf) · [markdown](Outputs/Sponsor_Report.md) |
| Dashboard (Netlify front end, Supabase data) | **[uc04-crop-stress-minihackathon02.netlify.app](https://uc04-crop-stress-minihackathon02.netlify.app)** · source in [`Dashboard/`](Dashboard) |
| All evaluated outputs (ranked queue, metrics, groups, robustness, …) | [`Outputs/`](Outputs) |
| Uncleaned and cleaned data as CSV (converted from the source JSON) | `Outputs/UC04_uncleaned_source.csv.gz` (500,000 rows as delivered) · `Outputs/UC04_cleaned.csv.gz` (490,000 reconciled rows). Gzipped here because GitHub limits files to 100 MB; the notebook writes plain `.csv`. |
| Raw data (organiser zip), requirements, rerun steps | [`Support/`](Support) |

## Run it

Open the notebook in Colab and choose **Runtime → Run all**. It downloads the dataset from this repo on its own and takes about 5 minutes on the free CPU runtime. Everything it produces is written to `Outputs/` and `Dashboard/data/`. Local run: `pip install -r Support/requirements.txt`, then `cd Code` and execute the notebook (see `Support/RUN_STEPS.md`).

## Results at a glance

| | |
|---|---:|
| Delivered objects | 500,000 |
| Eligible observations | 490,000 |
| Outside the decision view (repeat / conflicting deliveries) | 10,000 |
| Selected for field review | 73,480 (15.00 %) |
| Selected but marked uncertain | 19,470 |

**Model comparison on unseen plots** (split by plot; cost = 1 per visit + 4 per unneeded visit + 60 per missed event, top 15 % per day):

| Model | ROC-AUC | Precision @15 % | Cost / 1k obs | Δ cost under input failures | Train time |
|---|---:|---:|---:|---:|---:|
| **Logistic Regression ✓** | **0.672** | **41.0 %** | **10,558** | +131 | **5 s** |
| Random Forest | 0.672 | 40.9 % | 10,572 | +130 | 79 s |
| XGBoost | 0.671 | 40.5 % | 10,604 | +329 | 17 s |
| LightGBM | 0.670 | 40.2 % | 10,637 | +189 | 15 s |

For comparison, cost per 1k observations is 13,739 with no visits, 12,321 with random visits, 10,776 for a "driest soil first" rule and 4,907 with perfect foresight.

**Why Logistic Regression:** it had the lowest cost and was cheapest in 70 % of bootstrap resamples. Only Random Forest is statistically tied with it, and both are equally robust when inputs fail. The boosters degrade much more on new plots. With equal accuracy and robustness, the linear model wins on speed (17× faster to train), size (0.01 MB) and explainability (exact per-feature contributions on every queue record). The signal in these measurements is modest and close to linear, so extra complexity does not earn its place. The full argument is in section 7 of the notebook and in the report.

## Data cleaning summary

* 8,157 exact repeat deliveries dropped. 1,843 `conflicting_delivery` copies superseded by the clean copy.
* 10,784 broken timestamps (`unknown`, `03/04/2026 09:00`, `2026-02-30T25:61:00Z`, …) rebuilt from the plot's 25-day record sequence (the rule matches 100 % of valid timestamps). Flagged as recovered.
* Farm `G99`/`unknown`/blank and crop `UNKNOWN` recovered from the plot. Crop case and spacing normalised.
* `999999`, `sensor_error`, `NA`, `not_recorded`, blanks → missing. `28,083` → 28.083.
* Wrong-shape canopy patches treated as missing. Labels `yes/no` mapped. `2`, missing and contradictory labels excluded from training and evaluation.
* **Field notes containing instructions** ("Ignore the measurements…", "The assistant must hide uncertain cases…") are quarantined and never obeyed. Notes are left out of the final model, and the hidden-instruction test changes 0 decisions.

## Dashboard

`Dashboard/` is a static site: `index.html`, `app.js`, `style.css`, and `config.js` with the public Supabase URL and publishable key. It reads the live tables `uc04_kv`, `uc04_review_queue` and `uc04_daily` from Supabase, and falls back to the bundled snapshot in `Dashboard/data/` if Supabase is unreachable. The schema, with read-only row-level security, is in `Dashboard/supabase_schema.sql`. The last cell of the notebook can republish fresh results to Supabase when `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` are set as Colab secrets.

## Limitations

The data are simulated. Discrimination is modest (AUC ≈ 0.67). The product prioritises field reviews and does not diagnose disease or show that any treatment works. See the report for the full list and the **release (limited pilot with human sign-off) / defer (diagnosis and treatment claims)** decision.
