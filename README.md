# SignBridge — AI Sign Language Recognition & Translation (MERN + ML)

Real-time **ASL fingerspelling → text → speech** in the browser.
Webcam → MediaPipe hand landmarks → engineered features → neural network → temporal smoothing → sentence + text-to-speech.
Users can save history (MongoDB), practise letters, and correct mistakes. Corrections flow back into training data.

```
signbridge/
├── ml/                     Data science (Python)
│   ├── src/
│   │   ├── hand_model.py        kinematic hand model (synthetic data generator)
│   │   ├── generate_dataset.py  builds the raw dataset (with realistic "dirt")
│   │   ├── extract_landmarks.py real images (e.g. Kaggle ASL Alphabet) -> same CSV schema
│   │   ├── collect_data.py      record your own signers from a webcam
│   │   ├── features.py          88-feature engineering (shared contract with JS)
│   │   ├── eda.py               cleaning + 7 EDA charts
│   │   └── train.py             model comparison, tuning, evaluation, export
│   ├── notebooks/SignBridge_DataScience.ipynb   the whole story, step by step
│   ├── reports/                 figures, metrics.json, eda_summary.json
│   ├── models/                  model.json (JS), sign_mlp.joblib (Python)
│   └── service/app.py           optional FastAPI inference service
├── server/                 Express + MongoDB (Mongoose) API, JWT auth, Node inference
├── client/                 React (Vite) UI — Home, Translate, Learn, History, Insights, Auth
├── tests/parity_test.mjs   proves the JS model == scikit-learn model
├── Dockerfile, docker-compose.yml
```

## 1. Data science pipeline

| Step | What happens |
|---|---|
| **Data** | Each row = one frame: `signer_id, label, handedness, detection_confidence, x0..z20` (21 MediaPipe landmarks). 42,736 raw rows, 30 signers, 24 static letters (J and Z need motion). |
| **Cleaning** | Drops 171 rows with missing landmarks, 127 duplicates, 191 low-confidence detections → **42,247 clean rows**. |
| **EDA** | Class balance, data quality, signer/handedness split, average skeleton per letter, t-SNE map, thumb-position analysis, feature correlation. |
| **Features** | Wrist-centred, scale-normalised, left hands mirrored → 63 coordinates + 10 fingertip distances + 15 joint angles = **88 features**. |
| **Validation** | **Split by signer** (GroupKFold / GroupShuffleSplit) so the test set has 6 people the model never saw. Splitting by row would leak and inflate accuracy. |
| **Models** | Logistic Regression, k-NN, Random Forest, SVM-RBF, MLP compared on accuracy and macro-F1; small hyper-parameter search for the MLP. |
| **Result** | Production MLP (88→256→128→64→24): **95.5 % accuracy, 95.6 % macro-F1, 99.98 % top-3** on unseen signers. Main confusions: S↔T, R→U, M↔N. |
| **Deployment** | Weights exported to JSON (600 KB). A JS port runs in **~0.1 ms/frame** in the browser and Node; `tests/parity_test.mjs` checks 200/200 predictions match Python. |

> **Important — about the data.** The default dataset is **synthetic**: it is generated from a kinematic hand model with signer-specific bone lengths, angle biases, rotation, noise, left-handed signers and dirty rows, so the whole project runs offline. The numbers above describe *that* dataset. For real-world accuracy, run the same pipeline on real landmarks:
> ```bash
> # Kaggle "ASL Alphabet" (folders A..Z) or your own <signer>/<letter>/*.jpg tree
> python src/extract_landmarks.py --images /path/to/asl_alphabet_train --out data/raw/real.csv
> # or record people live (press a letter key to start/stop recording it)
> python src/collect_data.py --signer S31
> python src/eda.py --raw data/raw/real.csv && python src/train.py
> ```
> Record many different signers, both hands, different lighting. Expect lower accuracy than on synthetic data at first.

Run it:
```bash
cd ml
pip install -r requirements.txt
python src/generate_dataset.py      # -> data/raw/asl_landmarks_raw.csv
python src/eda.py                   # -> data/processed/*, reports/figures/fig01-07
python src/train.py                 # -> models/model.json, reports/metrics.json, fig08-11
cd .. && npm run ml:sync            # copy model + reports into server/ and client/
node tests/parity_test.mjs          # JS == Python check
```
Or open `ml/notebooks/SignBridge_DataScience.ipynb` and run all cells.

## 2. MERN app

**Prerequisites:** Node 18+, MongoDB (local or Atlas).

```bash
npm run install:all
cp server/.env.example server/.env        # set MONGO_URI and JWT_SECRET
npm run dev:server                         # http://localhost:5000
npm run dev:client                         # http://localhost:5173  (proxies /api)
```
Production: `npm run build && npm start` or `docker compose up --build` → http://localhost:5000

### API

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | JWT auth (bcrypt hashed passwords) |
| GET / PATCH | `/api/auth/me`, `/api/auth/me/preferences` | profile + recognition/speech settings |
| GET / POST | `/api/translations` | history (paged, text search, starred filter) |
| GET | `/api/translations/stats` | personal analytics (aggregation pipeline) |
| PATCH / DELETE | `/api/translations/:id` | star, edit, delete |
| POST | `/api/predict` | server-side inference, 1 frame or batch of up to 64 |
| GET | `/api/model`, `/api/model/weights` | model card + metrics; weights for the browser (hot-swappable) |
| POST | `/api/feedback` | user correction + landmarks (human-in-the-loop) |
| GET | `/api/feedback/export.csv` | corrections in training-CSV schema → retrain |

### MongoDB collections
`users` (profile, hashed password, preferences) · `translations` (text, per-letter confidence + timing, model version) · `feedback` (predicted vs corrected letter + 21 landmarks).

## 3. UI / UX decisions
* **Privacy first:** hand tracking and classification run on-device; only text is saved.
* **Stable output:** a letter is committed only when 7 of the last 10 frames agree, confidence ≥ threshold, and it is held for ~0.9 s (a ring fills up). Double letters (LL) need a longer hold. Dropping your hand adds a space.
* **Recovering from errors:** top-3 "did you mean" chips fix the last letter with one tap, and the correction is sent as training data.
* **Learn mode:** every letter shows the average hand shape learned from the data, plus a live match meter.
* **Accessible:** keyboard shortcuts, `aria-live` readouts, 44 px touch targets, reduced-motion support, responsive down to 360 px.
* **Design system:** warm paper + ink with one signal colour (ember) for live moments; Bricolage Grotesque / IBM Plex.

## 4. Roadmap
J and Z (motion) with a sequence model (LSTM/Transformer on 30-frame windows), word-level signs (WLASL), Indian Sign Language (ISL) dataset, two-hand signs, PWA offline mode, retraining job triggered by feedback volume.
