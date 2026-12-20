from pathlib import Path
import hashlib
import json
import re
import zipfile
from urllib.request import urlretrieve

import joblib

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix, precision_recall_fscore_support
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

ROOT = Path(__file__).resolve().parent
URL = "https://archive.ics.uci.edu/static/public/228/sms+spam+collection.zip"
SHA = "1587ea43e58e82b14ff1f5425c88e17f8496bfcdb67a583dbff9eefaf9963ce3"


def load_sms():
    archive = ROOT / "sms.zip"
    if not archive.exists():
        urlretrieve(URL, archive)
    if hashlib.sha256(archive.read_bytes()).hexdigest() != SHA:
        raise ValueError("Unexpected UCI archive checksum")
    with zipfile.ZipFile(archive) as z:
        rows = z.read("SMSSpamCollection").decode("utf-8").split("\n")
    # Keep one example per normalized template before allocating either split.
    templates = {}
    conflicts = set()
    for line in rows:
        if not line.strip():
            continue
        label, text = line.strip().split("\t", 1)
        if label not in ("spam", "ham"):
            raise ValueError("Unknown SMS label")
        key = re.sub(r"\d+", "0", text.casefold())
        key = " ".join(re.findall(r"\w+", key))
        if key and templates.setdefault(key, (text, label))[1] != label:
            conflicts.add(key)
    return [pair for key, pair in templates.items() if key not in conflicts]


def train():
    texts, labels = zip(*load_sms())
    train_x, test_x, train_y, test_y = train_test_split(
        texts, labels, test_size=0.2, stratify=labels, random_state=42
    )
    pipe = Pipeline([
        ("tfidf", TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True)),
        ("classifier", LogisticRegression(class_weight="balanced", max_iter=1000, random_state=42)),
    ])
    pipe.fit(train_x, train_y)
    pred = pipe.predict(test_x)
    p, r, f, _ = precision_recall_fscore_support(test_y, pred, average="binary", pos_label="spam")
    metrics = dict(train=len(train_y), test=len(test_y), train_spam=train_y.count("spam"),
                   test_spam=test_y.count("spam"), precision=float(p), recall=float(r), f1=float(f),
                   labels=["ham", "spam"], confusion_matrix=confusion_matrix(
                       test_y, pred, labels=["ham", "spam"]).tolist())
    joblib.dump(pipe, ROOT / "sms.joblib", compress=3)
    report = json.dumps(metrics, indent=2)
    (ROOT / "metrics.json").write_text(report + "\n")
    print(report)


if __name__ == "__main__":
    train()

