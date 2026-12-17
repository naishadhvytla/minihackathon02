# How to rerun UC04 (KLU&Path3 · Team004)

## Organiser input
| File | Expected location |
|---|---|
| `UC04_Agriculture.zip` (contains `UC04_Agriculture_Unclean_500k.json` and `UC04_Use_Case.pdf`) | `Support/input/UC04_Agriculture.zip` |

You can also place the extracted `UC04_Agriculture_Unclean_500k.json` in `Support/input/`. If neither is present, the notebook downloads the same zip from the team repository (https://github.com/naishadhvytla/minihackathon02).

## Option A — local
```bash
pip install -r Support/requirements.txt
cd Code
jupyter nbconvert --to notebook --execute UC04_Crop_Stress_Yield_Risk.ipynb --inplace
```
Runtime is about 4–5 minutes on a 2-core CPU. Results go to `Outputs/` and `Dashboard/data/`.

## Option B — Google Colab
Open `Code/UC04_Crop_Stress_Yield_Risk.ipynb` in Colab and choose **Runtime → Run all**. Results go to `/content/Outputs/`.

## Dashboard
* Live: https://uc04-crop-stress-minihackathon02.netlify.app
* Offline: from the package root run `python -m http.server 8000 --directory Dashboard`, then open http://localhost:8000. Without Supabase it shows the bundled snapshot in `Dashboard/data/`.
* Supabase schema: `Dashboard/supabase_schema.sql`. Settings: `Dashboard/config.js`.
