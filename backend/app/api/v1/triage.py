from fastapi import APIRouter, HTTPException, Query

from app.schemas.triage import (
    FlowStepOut,
    GuidedFlowListOut,
    GuidedFlowOut,
    TriageClassifyRequest,
    TriageClassifyResponse,
)
from app.services.guided_flows import GuidedFlow, get_guided_flow, list_guided_flows
from app.services.triage_classifier import KeywordTriageClassifier

router = APIRouter(prefix="/triage", tags=["triage"])
_classifier = KeywordTriageClassifier()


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
