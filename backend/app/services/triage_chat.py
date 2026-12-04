"""SSE streaming incident triage chat service with Ollama + deterministic template fallback."""

import json
import logging
from collections.abc import Iterator

from sqlalchemy.orm import Session

from app.domain.triage import DEFAULT_CONFIDENCE_THRESHOLD, TriageClassifier
from app.services.emergency_contacts import VerifiedContact, list_emergency_contacts
from app.services.guided_flows import get_guided_flow
from app.services.input_guard import (
    detect_prompt_injection,
    injection_refusal_message,
    sanitize_user_input,
)
from app.services.ollama_client import OllamaClient, OllamaError
from app.services.retrieval import KbRetriever, RetrievedChunk
from app.services.triage_classifier import (
    OllamaTriageClassifier,
    build_triage_classifier,
    detect_language,
)

logger = logging.getLogger(__name__)

_LANGUAGE_NAMES = {
    "en": "English",
    "rw": "Kinyarwanda",
    "fr": "French",
}


def _sse_event(event: str, payload: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _build_chat_messages(
    *,
    safe_message: str,
    language: str,
    category: str,
    flow_title: str | None,
    flow_summary: str | None,
    step_titles: list[str],
    kb_hits: list[RetrievedChunk],
    contacts: list[VerifiedContact],
    history: list[dict[str, str]] | None = None,
) -> list[dict[str, str]]:
    lang_name = _LANGUAGE_NAMES.get(language, "English")
    context_lines = [f"Incident category: {category}."]
    if flow_title and flow_summary:
        steps_text = "; ".join(f"{i + 1}. {title}" for i, title in enumerate(step_titles))
        context_lines.append(f"Guided flow: {flow_title} — {flow_summary}")
        if steps_text:
            context_lines.append(f"Key action steps: {steps_text}")
    if kb_hits:
        kb_summary = "; ".join(f"{h.title}: {h.snippet}" for h in kb_hits[:3])
        context_lines.append(f"Knowledge base references: {kb_summary}")
    if contacts:
        contacts_summary = "; ".join(f"{c.name} ({c.phone})" for c in contacts[:3])
        context_lines.append(f"Verified official contacts: {contacts_summary}")
    if not flow_title and not kb_hits:
        context_lines.append(
            "No local database entry matched directly. Use your general cybersecurity and outside-world knowledge to give a helpful, accurate answer."
        )

    target_lang = "simple, clear English" if language == "rw" else lang_name
    system_prompt = (
        "You are Be Cyber Smart, a helpful, intelligent cybersecurity assistant for Rwanda. "
        f"Reason carefully and respond naturally in {target_lang}. "
        "You may use both the verified local context below AND your broader real-world cybersecurity and technical knowledge to answer clearly and practically. "
        "Give immediate protective advice first when an incident is described. "
        "NEVER ask for real PINs, OTP codes, passwords, or bank card numbers. "
        "When citing local emergency hotlines, only use verified numbers from the context.\n\n"
        + "\n".join(context_lines)
    )

    messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
    if history:
        for turn in history[-6:]:
            role = turn.get("role")
            content = str(turn.get("content", "")).strip()
            if role not in ("user", "assistant") or not content:
                continue
            sanitized_turn = sanitize_user_input(content, language=language).sanitized_text
            if role == "user" and detect_prompt_injection(sanitized_turn):
                continue
            messages.append({"role": role, "content": sanitized_turn})
    messages.append({"role": "user", "content": safe_message})
    return messages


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
    history: list[dict[str, str]] | None = None,
    classifier: TriageClassifier | None = None,
    retriever: KbRetriever | None = None,
    ollama_client: OllamaClient | None = None,
) -> Iterator[str]:
    clf: TriageClassifier = classifier or build_triage_classifier()
    ret = retriever or KbRetriever()
    active_client = ollama_client
    if active_client is None and isinstance(clf, OllamaTriageClassifier):
        active_client = clf.client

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

    emitted_any = False
    # When the user writes in Kinyarwanda and we have verified Kinyarwanda guidance (flow or KB match),
    # stream the fluent, verified Kinyarwanda response directly instead of letting a small LLM mangle RW grammar.
    has_verified_rw = result.language == "rw" and (
        (flow_title is not None and not result.needs_clarification) or len(kb_hits) > 0
    )

    if has_verified_rw:
        if flow_title and flow_summary:
            rw_reply = _compose_reply_text(
                category=result.category,
                needs_clarification=result.needs_clarification,
                fallback_message=result.fallback_message,
                language="rw",
                flow_title=flow_title,
                flow_summary=flow_summary,
                step_titles=step_titles,
            )
        else:
            top = kb_hits[0]
            rw_reply = f"{top.title}: {top.snippet}"
        for i, word in enumerate(rw_reply.split(" ")):
            chunk = word if i == len(rw_reply.split(" ")) - 1 else word + " "
            emitted_any = True
            yield _sse_event("token", {"text": chunk})

    if (
        not has_verified_rw
        and active_client is not None
        and active_client.is_configured
    ):
        if result.language == "rw":
            rw_note = (
                "Ntabwo mfite Kinyarwanda ihagije kuri iki kibazo cyihariye; "
                "dore igisubizo cyoroshye mu Cyongereza:\n\n"
            )
            yield _sse_event("token", {"text": rw_note})

        messages = _build_chat_messages(
            safe_message=safe_message,
            language=result.language,
            category=result.category,
            flow_title=flow_title,
            flow_summary=flow_summary,
            step_titles=step_titles,
            kb_hits=kb_hits,
            contacts=contacts,
            history=history,
        )
        try:
            for chunk in active_client.stream_chat(messages):
                if chunk:
                    emitted_any = True
                    yield _sse_event("token", {"text": chunk})
        except OllamaError as exc:
            logger.warning("Ollama streaming chat unavailable, using template fallback: %s", exc)

    if not emitted_any:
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
