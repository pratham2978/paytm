# SMS spam baseline

Almeida, T. & Hidalgo, J. (2011). [SMS Spam Collection](https://doi.org/10.24432/C5CC84), UCI Machine Learning Repository. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The training script downloads the original archive and verifies its SHA-256 digest. The file contains 4,827 ham and 747 spam records. Sources include UK spam complaints and Singapore student messages. The corpus predates modern UPI scams. Its labels describe spam, with no verified fraud outcomes, Indian financial domain coverage guarantee or Hinglish benchmark.

## Reproduce from the project root

Use Python 3.12 and Node 24. The existing preview uses port 4173. Run the three server commands in separate terminals with the configured local ports free.

```powershell
uv venv ai/.venv --python 3.12
uv pip install --python ai/.venv/Scripts/python.exe -r ai/requirements.txt
ai/.venv/Scripts/python.exe ai/train.py

$mlPort = node -p "require('./api/sms.cjs').mlPort"
ai/.venv/Scripts/python.exe -m uvicorn service:app --app-dir ai --host 127.0.0.1 --port $mlPort --no-access-log

node api/server.cjs

node preview.cjs
```

The Node adapter reads PORT, AI_SERVICE_URL and AI_SERVICE_TIMEOUT_MS from api/.env. The text route uses the local model directly, independently of the generic AI stub setting. No secret is needed by Python. The preview proxies POST /api/scam/text to Node, which sends only the text to POST /predict. Example body `{"text":"Are we meeting tomorrow?"}`. The API accepts 1–4,096 characters. Run `node test-sms.cjs` with playwright-core and Chrome installed for API comparisons, malformed inputs, mobile and desktop UI checks, offline fallback and diagnostic probes.

## Evaluation

Before splitting, case-fold, collapse digit runs and normalize punctuation and spacing to identify duplicate templates. Drop empty keys and conflicting labels and keep one original message per key. Variations with changed wording can remain. Split the 5,099 retained messages once with label stratification and seed 42. Fit the unigram/bigram TF-IDF vocabulary, IDF weights and balanced logistic regression exclusively on 4,079 training messages. The saved sms.joblib contains that fitted pipeline. Load only trusted local artifacts.

metrics.json reports the binary classifier at its default 0.5 boundary on 1,020 held-out messages, including 120 spam. Spam precision was 91.06%, recall 93.33% and F1 92.18%.

| Actual / predicted | Ham | Spam |
|---|---:|---:|
| Ham | 889 | 11 |
| Spam | 8 | 112 |

The UI uses a separate conservative policy. Scores at or below 0.25 indicate weak spam signal and scores at or above 0.75 indicate likely spam. Intermediate scores, fewer than three matching features, or less than half of tokens recognized yield uncertainty. No matching features yields a null score. These heuristic boundaries are uncalibrated. The benchmark above does not measure the three-way policy or fraud detection. Phrase rules remain separate and can raise warnings even for a low score.

## Indian diagnostic probes

probes.json contains handwritten examples and live endpoint outputs. These were excluded from fitting and scoring the UCI benchmark. At the binary boundary the classifier flagged two of three Indian banking scams and two of three legitimate-style notices. It missed all three Hinglish scams. One Hinglish notice had a low score and the other had no vocabulary overlap. The service abstained on all eleven. These small synthetic groups demonstrate domain mismatch and cannot establish deployment accuracy. A weak signal cannot establish safety.
