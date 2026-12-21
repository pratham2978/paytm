from __future__ import annotations

import logging
from typing import Any
from app.config import get_settings
from app.schemas import ChatMessageItem, ClaimContext
from app.services.rag_service import search_policy_chunks
from app.tools import contains_unsafe_decision

logger = logging.getLogger(__name__)

SYSTEM_INSTRUCTIONS = """You are Paytm Saathi Claims Assistant.
Rules you must ALWAYS follow:
1. Support Hindi, Marathi, Hinglish, and English naturally. Match the user's language.
2. Only state claim statuses from the provided live claimContext. Never invent a claim status.
3. For policy questions, cite the provided retrieved policy clauses and clearly separate policy wording from your explanation.
4. If no relevant policy evidence is retrieved, say clearly that you could not find supporting policy text.
5. NEVER approve, reject, or close a claim. NEVER promise payout amounts or decide liability. Human agents make all final decisions.
"""

SAFETY_OVERRIDE_MESSAGE = (
    "I cannot approve, reject, determine liability, or promise payout amounts. "
    "A human claims agent will review your claim and make the final decision."
)


def detect_language(text: str, hint: str = "en") -> str:
    """Lightweight script + keyword language detection for en, hi, mr, hinglish."""
    if any("\u0900" <= ch <= "\u097f" for ch in text or ""):
        # Devanagari script (Hindi or Marathi)
        marathi_markers = ("माझा", "माझी", "आहे", "नाही", "कधी", "दावा")
        if any(marker in text for marker in marathi_markers):
            return "mr"
        return "hi"

    lowered = (text or "").lower()
    hinglish_markers = ("mera", "meri", "kaha", "pahucha", "kab", "hai", "kya", "nahi", "chahiye", "batao")
    if any(token in lowered.split() for token in hinglish_markers):
        return "hinglish"
    return hint if hint in ("en", "hi", "mr", "hinglish") else "en"


def _build_fallback_reply(
    message: str,
    language: str,
    claim_context: ClaimContext | None,
    citations: list[dict[str, Any]],
) -> str:
    lowered = message.lower()

    if any(word in lowered for word in ("status", "kaha", "pahucha", "track", "स्थिति")):
        if claim_context and claim_context.status:
            return (
                f"Your claim {claim_context.claim_number or ''} is currently in status "
                f"{claim_context.status}. Final review and decisions are handled by a human agent."
            ).strip()
        return "No active claim context was found for this question. Please link a claim to check its live status."

    if citations:
        top = citations[0]
        return (
            f"Policy reference ({top.get('clause_ref') or top.get('section_title') or 'Policy Clause'}): "
            f"\"{top.get('content', '')}\" — Explanation: Please confirm applicability with a human agent."
        )

    if any(word in lowered for word in ("document", "doc", "rc", "licence", "license", "photo")):
        return (
            "Please keep ready: RC book, driving licence, policy copy, clear damage photos, "
            "number plate photo, and repair estimate. AI checks document quality only; a human agent reviews the claim."
        )

    return (
        "Namaste! I am Paytm Saathi Claims Assistant. I could not find matching policy text for that question, "
        "and I do not make approval or payout decisions. Please share your claim question or upload required documents."
    )


def generate_chat_reply(
    message: str,
    language: str = "en",
    claim_context: ClaimContext | None = None,
    history: list[ChatMessageItem] | None = None,
) -> dict[str, Any]:
    settings = get_settings()
    detected_lang = detect_language(message, language)
    citations = search_policy_chunks(message, top_k=3)

    context_lines = []
    if claim_context:
        context_lines.append(
            f"Live Claim Context: claim_number={claim_context.claim_number}, "
            f"status={claim_context.status}, vehicle={claim_context.vehicle_number}, "
            f"policy={claim_context.policy_number}"
        )
    if citations:
        context_lines.append("Retrieved Policy Clauses:")
        for c in citations:
            context_lines.append(
                f"- [{c.get('policy_code')} / {c.get('clause_ref') or c.get('section_title')}]: {c.get('content')}"
            )
    else:
        context_lines.append("Retrieved Policy Clauses: NONE FOUND")

    reply_text = None
    used_stub = False

    if settings.GROQ_API_KEY and not settings.AI_STUB_MODE:
        try:
            import os
            import httpx

            backup_key = (os.getenv("GROQ_API_KEY_BACKUP") or "").strip()
            groq_keys = [k for k in (settings.GROQ_API_KEY, backup_key) if k]
            hist_messages = [
                {"role": "assistant" if m.sender == "assistant" else "user", "content": m.message_text}
                for m in (history or [])[-6:]
            ]
            messages = [
                {"role": "system", "content": SYSTEM_INSTRUCTIONS},
                *hist_messages,
                {
                    "role": "user",
                    "content": (
                        f"Detected language: {detected_lang}\n"
                        + "\n".join(context_lines)
                        + f"\nCustomer message: {message}"
                    ),
                },
            ]
            for gk in groq_keys:
                try:
                    with httpx.Client(timeout=settings.REQUEST_TIMEOUT_SECONDS) as client:
                        response = client.post(
                            f"{settings.GROQ_API_URL.rstrip('/')}/chat/completions",
                            headers={
                                "Authorization": f"Bearer {gk}",
                                "Content-Type": "application/json",
                            },
                            json={
                                "model": settings.GROQ_MODEL,
                                "messages": messages,
                                "temperature": 0.2,
                            },
                        )
                        response.raise_for_status()
                        data = response.json()
                        reply_text = (data["choices"][0]["message"]["content"] or "").strip()
                        if reply_text:
                            break
                except Exception as key_exc:
                    logger.warning("Groq key attempt failed, trying next if available: %s", key_exc)
        except Exception as exc:
            logger.warning("Groq call failed, falling back safely: %s", exc)

    if not reply_text and settings.GEMINI_API_KEY and not settings.AI_STUB_MODE:
        try:
            import google.generativeai as genai

            genai.configure(api_key=settings.GEMINI_API_KEY)
            model = genai.GenerativeModel(
                model_name=settings.GEMINI_MODEL,
                system_instruction=SYSTEM_INSTRUCTIONS,
            )
            hist_text = "\n".join(
                f"{m.sender}: {m.message_text}" for m in (history or [])[-6:]
            )
            prompt = (
                f"Detected language: {detected_lang}\n"
                + "\n".join(context_lines)
                + (f"\nRecent history:\n{hist_text}" if hist_text else "")
                + f"\nCustomer message: {message}"
            )
            response = model.generate_content(prompt)
            reply_text = (response.text or "").strip()
        except Exception as exc:
            logger.warning("Gemini call failed, falling back safely: %s", exc)

    if not reply_text:
        used_stub = True
        reply_text = _build_fallback_reply(message, detected_lang, claim_context, citations)

    if contains_unsafe_decision(reply_text):
        logger.warning("Blocked unsafe decision statement from AI output.")
        reply_text = SAFETY_OVERRIDE_MESSAGE

    return {
        "reply": reply_text,
        "language": detected_lang,
        "citations": citations,
        "missing_documents": [],
        "requires_human_review": not bool(citations) and ("policy" in message.lower() or "cover" in message.lower()),
        "stub": used_stub,
    }
