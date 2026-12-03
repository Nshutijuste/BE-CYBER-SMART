from fastapi import APIRouter

from app.schemas.triage import TriageClassifyRequest, TriageClassifyResponse
from app.services.triage_classifier import KeywordTriageClassifier

router = APIRouter(prefix="/triage", tags=["triage"])
_classifier = KeywordTriageClassifier()


@router.post("/classify", response_model=TriageClassifyResponse)
def classify_incident(body: TriageClassifyRequest) -> TriageClassifyResponse:
    """Classify a user's incident description into one of 5 triage categories."""
    result = _classifier.classify(body.message, language=body.language)
    return TriageClassifyResponse(
        category=result.category,  # type: ignore[arg-type]
        confidence=result.confidence,
        needs_clarification=result.needs_clarification,
        language=result.language,  # type: ignore[arg-type]
        matched_signals=list(result.matched_signals),
    )
