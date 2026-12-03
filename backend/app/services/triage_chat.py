"""SSE streaming incident triage chat service."""

import json
from collections.abc import Iterator

from sqlalchemy.orm import Session

from app.domain.triage import DEFAULT_CONFIDENCE_THRESHOLD
from app.services.emergency_contacts import list_emergency_contacts
from app.services.guided_flows import get_guided_flow
from app.services.input_guard import (
    detect_prompt_injection,
    injection_refusal_message,
    sanitize_user_input,
)
from app.services.retrieval import KbRetriever
from app.services.triage_classifier import KeywordTriageClassifier, detect_language


def _sse_event(event: str, payload: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _compose_reply_text(
    *,
    category: str,
    needs_clarification: bool,
    fallback_message: str | None,
    language: str,
    flow_title: str | None,
    flow_summary: str | None,
    step_titles: list[str],
) -> str:
    if needs_clarification:
        return fallback_message or (
            "I'm not sure yet which threat this is. Please share a bit more context."
        )

    if category == "safe_or_general":
        if language == "rw":
            return (
                "Iki kibazo kimeze nk'ubujyanama rusange ku mutekano w'ikoranabuhanga. "
                "Reba inyandiko zatoranyijwe hasi cyangwa ukoreshe urutonde rwa buri munsi rwo kurinda umwirondoro."
            )
        if language == "fr":
            return (
                "Cela ressemble à une question générale de sécurité numérique. "
                "Consultez les guides associés ci-dessous ou ouvrez la liste de contrôle quotidienne."
            )
        return (
            "This looks like a general digital safety question. "
            "Check the related Learn Hub guidance below or follow the daily digital identity checklist."
        )

    steps_inline = " ".join(f"{i + 1}. {title}." for i, title in enumerate(step_titles))
    if language == "rw":
        return f"{flow_title}: {flow_summary} Intambwe z'ibanze: {steps_inline}".strip()
    if language == "fr":
        return f"{flow_title} : {flow_summary} Étapes clés : {steps_inline}".strip()
    return f"{flow_title}: {flow_summary} Key steps: {steps_inline}".strip()


def stream_triage_chat(
    db: Session,
    *,
    message: str,
    language: str | None = None,
    classifier: KeywordTriageClassifier | None = None,
    retriever: KbRetriever | None = None,
) -> Iterator[str]:
    clf = classifier or KeywordTriageClassifier()
    ret = retriever or KbRetriever()

    detected_lang = detect_language(message, language)
    guard = sanitize_user_input(message, language=detected_lang)
    safe_message = guard.sanitized_text

    if detect_prompt_injection(safe_message):
        refusal = injection_refusal_message(detected_lang)
        yield _sse_event(
            "meta",
            {
                "category": "safe_or_general",
                "confidence": 0.0,
                "needs_clarification": True,
                "threshold_used": DEFAULT_CONFIDENCE_THRESHOLD,
                "language": detected_lang,
                "matched_signals": [],
                "fallback_message": refusal,
                "clarifying_questions": [],
                "redacted_secrets": list(guard.detected_types),
                "privacy_warning": guard.warning_message,
                "prompt_injection_blocked": True,
                "flow": None,
                "kb_matches": [],
                "emergency_contacts": [],
            },
        )
        for i, word in enumerate(refusal.split(" ")):
            yield _sse_event("token", {"text": word if i == len(refusal.split(" ")) - 1 else word + " "})
        yield _sse_event("done", {"status": "complete"})
        return

    result = clf.classify(safe_message, language=language)
    kb_hits = ret.search(db, safe_message, language=result.language, limit=3)

    flow_payload = None
    step_titles: list[str] = []
    flow_title: str | None = None
    flow_summary: str | None = None

    if result.category != "safe_or_general" and not result.needs_clarification:
        flow = get_guided_flow(result.category, language=result.language)
        if flow is not None:
            flow_title = flow.title
            flow_summary = flow.summary
            step_titles = [s.title for s in flow.steps]
            flow_payload = {
                "category": flow.category,
                "language": flow.language,
                "urgency": flow.urgency,
                "title": flow.title,
                "summary": flow.summary,
                "steps": [
                    {
                        "id": s.id,
                        "title": s.title,
                        "instruction": s.instruction,
                        "warning": s.warning,
                    }
                    for s in flow.steps
                ],
                "learn_links": list(flow.learn_links),
            }

    contacts = list_emergency_contacts(
        category=None if result.needs_clarification else result.category,
        language=result.language,
    )

    meta_payload = {
        "category": result.category,
        "confidence": result.confidence,
        "needs_clarification": result.needs_clarification,
        "threshold_used": result.threshold_used,
        "language": result.language,
        "matched_signals": list(result.matched_signals),
        "fallback_message": result.fallback_message,
        "clarifying_questions": list(result.clarifying_questions),
        "redacted_secrets": list(guard.detected_types),
        "privacy_warning": guard.warning_message,
        "prompt_injection_blocked": False,
        "flow": flow_payload,
        "kb_matches": [
            {
                "source_kind": h.source_kind,
                "source_slug": h.source_slug,
                "language": h.language,
                "title": h.title,
                "snippet": h.snippet,
                "score": h.score,
                "href": h.href,
            }
            for h in kb_hits
        ],
        "emergency_contacts": [
            {
                "id": c.id,
                "name": c.name,
                "phone": c.phone,
                "tel_href": c.tel_href,
                "official_url": c.official_url,
                "role": c.role,
                "when_to_call": c.when_to_call,
            }
            for c in contacts
        ],
    }
    yield _sse_event("meta", meta_payload)

    reply = _compose_reply_text(
        category=result.category,
        needs_clarification=result.needs_clarification,
        fallback_message=result.fallback_message,
        language=result.language,
        flow_title=flow_title,
        flow_summary=flow_summary,
        step_titles=step_titles,
    )

    words = reply.split(" ")
    for i, word in enumerate(words):
        chunk = word if i == len(words) - 1 else word + " "
        yield _sse_event("token", {"text": chunk})

    yield _sse_event("done", {"status": "complete"})
