from pathlib import Path

import joblib
from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
model = joblib.load(Path(__file__).with_name("sms.joblib"))
vectorizer = model.named_steps["tfidf"]
classifier = model.named_steps["classifier"]
spam_index = list(classifier.classes_).index("spam")


class Message(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    text: str = Field(min_length=1, max_length=4096)


@app.exception_handler(RequestValidationError)
async def invalid_message(request, exc):
    return JSONResponse({"error": "Invalid message"}, status_code=422)


@app.post("/predict")
def predict(message: Message):
    features = vectorizer.transform([message.text])
    score = float(classifier.predict_proba(features)[0, spam_index])
    # Abstain on sparse evidence or an intermediate score.
    tokens = vectorizer.build_tokenizer()(message.text.lower())
    known = sum(t in vectorizer.vocabulary_ for t in tokens)
    label = "uncertain"
    if features.nnz >= 3 and known >= len(tokens) / 2:
        if score >= 0.75:
            label = "likely_spam"
        elif score <= 0.25:
            label = "low_spam_signal"
    return {"label": label, "spam_score": round(score, 5) if features.nnz else None}
