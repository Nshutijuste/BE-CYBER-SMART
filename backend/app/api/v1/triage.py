from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import StreamingResponse

from app.api.deps import DbSession
from app.domain.triage import DEFAULT_CONFIDENCE_THRESHOLD, DEFAULT_RETRIEVAL_MIN_SCORE
from app.schemas.triage import (
    FlowStepOut,
    GuidedFlowListOut,
    GuidedFlowOut,
    KbMatchOut,
    KbSearchResponse,
    TriageChatRequest,
    TriageClassifyRequest,
    TriageClassifyResponse,
    VerifiedContactOut,
    VerifiedContactsResponse,
)
from app.services.emergency_contacts import list_emergency_contacts
from app.services.guided_flows import GuidedFlow, get_guided_flow, list_guided_flows
from app.services.input_guard import (
    detect_prompt_injection,
    injection_refusal_message,
    sanitize_user_input,
)
from app.services.retrieval import KbRetriever
from app.services.triage_chat import stream_triage_chat
from app.services.triage_classifier import build_triage_classifier, detect_language
from app.services.triage_rate_limit import triage_rate_limiter

router = APIRouter(prefix="/triage", tags=["triage"])
_retriever = KbRetriever()


def _to_flow_out(flow: GuidedFlow) -> GuidedFlowOut:
    return GuidedFlowOut(
        category=flow.category,
        language=flow.language,  # type: ignore[arg-type]
        urgency=flow.urgency,
        title=flow.title,
        summary=flow.summary,
        steps=[
            FlowStepOut(id=s.id, title=s.title, instruction=s.instruction, warning=s.warning)
            for s in flow.steps
        ],
        learn_links=list(flow.learn_links),
    )


@router.post("/classify", response_model=TriageClassifyResponse)
def classify_incident(body: TriageClassifyRequest, request: Request) -> TriageClassifyResponse:
    """Classify a user's incident description into one of 5 triage categories."""
    triage_rate_limiter.enforce_request_limit(triage_rate_limiter.client_key(request))
    lang = detect_language(body.message, body.language)
    guard = sanitize_user_input(body.message, language=lang)
    if detect_prompt_injection(guard.sanitized_text):
        return TriageClassifyResponse(
            category="safe_or_general",
            confidence=0.0,
            needs_clarification=True,
            threshold_used=DEFAULT_CONFIDENCE_THRESHOLD,
            language=lang,  # type: ignore[arg-type]
            matched_signals=[],
            fallback_message=injection_refusal_message(lang),
            clarifying_questions=[],
            redacted_secrets=list(guard.detected_types),
            privacy_warning=guard.warning_message,
            prompt_injection_blocked=True,
        )
    classifier = build_triage_classifier()
    result = classifier.classify(guard.sanitized_text, language=body.language)
    return TriageClassifyResponse(
        category=result.category,  # type: ignore[arg-type]
        confidence=result.confidence,
        needs_clarification=result.needs_clarification,
        threshold_used=result.threshold_used,
        language=result.language,  # type: ignore[arg-type]
        matched_signals=list(result.matched_signals),
        fallback_message=result.fallback_message,
        clarifying_questions=list(result.clarifying_questions),
        redacted_secrets=list(guard.detected_types),
        privacy_warning=guard.warning_message,
    )


@router.get("/flows", response_model=GuidedFlowListOut)
def get_all_flows(lang: str = Query(default="en")) -> GuidedFlowListOut:
    """Return all four guided response flows in the requested language."""
    flows = [_to_flow_out(f) for f in list_guided_flows(language=lang)]
    return GuidedFlowListOut(count=len(flows), flows=flows)


@router.get("/flows/{category}", response_model=GuidedFlowOut)
def get_flow_for_category(category: str, lang: str = Query(default="en")) -> GuidedFlowOut:
    """Return the guided response flow for one incident category."""
    flow = get_guided_flow(category, language=lang)
    if flow is None:
        raise HTTPException(status_code=404, detail="Guided flow not found")
    return _to_flow_out(flow)


_SEARCH_FALLBACK = {
    "en": "I'm not sure I found a strong match in the knowledge base. Try adding a few more details.",
    "rw": "Simbonye ibisubizo bihagije mu bubiko bw'amakuru. Gerageza kongeraho amagambo make asobanura ikibazo.",
    "fr": "Je n'ai pas trouvé de correspondance fiable dans la base de connaissances. Essayez d'ajouter quelques détails.",
}


@router.get("/search", response_model=KbSearchResponse)
def search_kb(
    db: DbSession,
    q: str = Query(min_length=2, max_length=500),
    lang: str = Query(default="en"),
    limit: int = Query(default=5, ge=1, le=10),
    min_score: float = Query(default=DEFAULT_RETRIEVAL_MIN_SCORE, ge=0.0, le=1.0),
) -> KbSearchResponse:
    """Retrieve relevant bilingual knowledge-base chunks via vector similarity."""
    clean_lang = lang if lang in ("en", "rw", "fr") else "en"
    guard = sanitize_user_input(q, language=clean_lang)
    hits = _retriever.search(
        db, guard.sanitized_text, language=clean_lang, limit=limit, min_score=min_score
    )
    below_threshold = len(hits) == 0
    return KbSearchResponse(
        query=q,
        language=clean_lang,  # type: ignore[arg-type]
        count=len(hits),
        below_threshold=below_threshold,
        fallback_message=_SEARCH_FALLBACK[clean_lang] if below_threshold else None,
        results=[
            KbMatchOut(
                source_kind=h.source_kind,
                source_slug=h.source_slug,
                language=h.language,  # type: ignore[arg-type]
                title=h.title,
                snippet=h.snippet,
                score=h.score,
                href=h.href,
            )
            for h in hits
        ],
    )


@router.post("/chat/stream")
def chat_stream(
    body: TriageChatRequest,
    db: DbSession,
    request: Request,
) -> StreamingResponse:
    """Stream incident triage metadata, grounded guidance tokens, and completion via SSE."""
    client_key = triage_rate_limiter.client_key(request)
    triage_rate_limiter.enforce_request_limit(client_key)
    triage_rate_limiter.acquire_stream_slot(client_key)
    classifier = build_triage_classifier()
    history = [{"role": m.role, "content": m.content} for m in body.history]
    try:
        raw_stream = stream_triage_chat(
            db,
            message=body.message,
            language=body.language,
            history=history,
            classifier=classifier,
            retriever=_retriever,
            ollama_client=classifier.client,
        )
    except Exception:
        triage_rate_limiter.release_stream_slot(client_key)
        raise
    return StreamingResponse(
        triage_rate_limiter.wrap_stream(client_key, raw_stream),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/contacts", response_model=VerifiedContactsResponse)
def get_verified_contacts(
    category: str | None = Query(default=None),
    lang: str = Query(default="en"),
) -> VerifiedContactsResponse:
    """Return verified official emergency and telco support contacts."""
    clean_lang = lang if lang in ("en", "rw", "fr") else "en"
    contacts = list_emergency_contacts(category=category, language=clean_lang)
    return VerifiedContactsResponse(
        language=clean_lang,  # type: ignore[arg-type]
        count=len(contacts),
        contacts=[
            VerifiedContactOut(
                id=c.id,
                name=c.name,
                phone=c.phone,
                tel_href=c.tel_href,
                official_url=c.official_url,
                role=c.role,
                when_to_call=c.when_to_call,
            )
            for c in contacts
        ],
    )
