from fastapi import APIRouter

from app.schemas.detect import DetectedSignalOut, DetectTextRequest, DetectTextResponse
from app.services.input_guard import sanitize_user_input
from app.services.scam_analyzer import analyze_scam_text
from app.services.triage_classifier import detect_language

router = APIRouter(prefix="/detect", tags=["detect"])


@router.post("/text", response_model=DetectTextResponse)
def detect_scam_text(body: DetectTextRequest) -> DetectTextResponse:
    """Analyze a suspicious SMS, WhatsApp, or email text and return scored risk signals."""
    lang = detect_language(body.text, body.language)
    guard = sanitize_user_input(body.text, language=lang)
    res = analyze_scam_text(guard.sanitized_text, language=body.language)
    return DetectTextResponse(
        risk_score=res.risk_score,
        risk_level=res.risk_level,  # type: ignore[arg-type]
        language=res.language,  # type: ignore[arg-type]
        summary=res.summary,
        signals=[
            DetectedSignalOut(
                id=s.id,
                label=s.label,
                weight=s.weight,
                matched_excerpt=s.matched_excerpt,
                explanation=s.explanation,
            )
            for s in res.signals
        ],
        redacted_secrets=list(guard.detected_types),
        privacy_warning=guard.warning_message,
    )
