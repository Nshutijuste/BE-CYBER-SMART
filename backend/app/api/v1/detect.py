from fastapi import APIRouter, HTTPException

from app.schemas.detect import (
    DatasetSummaryResponse,
    DetectBreachRequest,
    DetectBreachResponse,
    DetectedSignalOut,
    DetectLinkRequest,
    DetectLinkResponse,
    DetectNumberRequest,
    DetectNumberResponse,
    DetectTextRequest,
    DetectTextResponse,
    ModelEvalResponse,
    ModelStatusResponse,
    VirusTotalOut,
)
from app.services.breach_checker import check_email_breach, check_password_breach
from app.services.input_guard import sanitize_user_input
from app.services.link_number_checker import check_link_safety, check_phone_number
from app.services.scam_analyzer import analyze_scam_text
from app.services.scam_eval import evaluate_detection_models
from app.services.scam_model import FEATURE_NAMES, load_or_train_isolation_forest
from app.services.synthetic_dataset import (
    extract_sample_features,
    generate_synthetic_dataset,
    summarize_dataset,
)
from app.services.triage_classifier import detect_language

router = APIRouter(prefix="/detect", tags=["detect"])


def _to_signal_out(signals: list) -> list[DetectedSignalOut]:
    return [
        DetectedSignalOut(
            id=s.id,
            label=s.label,
            weight=s.weight,
            matched_excerpt=s.matched_excerpt,
            explanation=s.explanation,
        )
        for s in signals
    ]


def _build_score_breakdown(signals: list, *, total_score: int, extra: str | None = None) -> list[str]:
    if not signals:
        items = [f"0 points from rule signals (total {total_score}/100)"]
    else:
        items = [f"+{s.weight} pts — {s.label} ({s.matched_excerpt})" for s in signals]
        items.append(f"Capped total: {total_score}/100")
    if extra:
        items.append(extra)
    return items


@router.post("/text", response_model=DetectTextResponse)
def detect_scam_text(body: DetectTextRequest) -> DetectTextResponse:
    """Analyze a suspicious SMS, WhatsApp, or email text and return scored risk signals."""
    lang = detect_language(body.text, body.language)
    guard = sanitize_user_input(body.text, language=lang)
    res = analyze_scam_text(guard.sanitized_text, language=body.language)
    if_model = load_or_train_isolation_forest()
    _, anomaly_score = if_model.predict(extract_sample_features(guard.sanitized_text))
    breakdown = _build_score_breakdown(
        list(res.signals),
        total_score=res.risk_score,
        extra=f"Isolation Forest anomaly score: {anomaly_score:.2f} (threshold {if_model.threshold:.2f})",
    )
    return DetectTextResponse(
        risk_score=res.risk_score,
        risk_level=res.risk_level,  # type: ignore[arg-type]
        language=res.language,  # type: ignore[arg-type]
        summary=res.summary,
        signals=_to_signal_out(res.signals),
        ai_risk_score=res.ai_risk_score,
        ai_risk_level=res.ai_risk_level,  # type: ignore[arg-type]
        ai_indicators=_to_signal_out(res.ai_indicators),
        ai_disclaimer=res.ai_disclaimer,
        anomaly_score=anomaly_score,
        score_breakdown=breakdown,
        redacted_secrets=list(guard.detected_types),
        privacy_warning=guard.warning_message,
    )


@router.post("/link", response_model=DetectLinkResponse)
def detect_suspicious_link(body: DetectLinkRequest) -> DetectLinkResponse:
    """Check a URL for SSRF safety, lookalike phishing indicators, and optional VirusTotal status."""
    lang = body.language or "en"
    res = check_link_safety(body.url, language=lang)
    vt = res.virustotal
    return DetectLinkResponse(
        normalized_url=res.normalized_url,
        hostname=res.hostname,
        ssrf_blocked=res.ssrf_blocked,
        blocked_reason=res.blocked_reason,
        risk_score=res.risk_score,
        risk_level=res.risk_level,  # type: ignore[arg-type]
        language=res.language,  # type: ignore[arg-type]
        summary=res.summary,
        signals=_to_signal_out(res.signals),
        score_breakdown=_build_score_breakdown(
            res.signals,
            total_score=res.risk_score,
            extra=f"VirusTotal status: {vt.status}" if vt else None,
        ),
        virustotal=VirusTotalOut(
            status=vt.status if vt else "not_configured",
            gui_url=vt.gui_url if vt else "https://www.virustotal.com/gui/home/url",
            malicious=vt.malicious if vt else 0,
            suspicious=vt.suspicious if vt else 0,
            harmless=vt.harmless if vt else 0,
            undetected=vt.undetected if vt else 0,
            note=vt.note if vt else None,
        ),
    )


@router.post("/number", response_model=DetectNumberResponse)
def detect_suspicious_number(body: DetectNumberRequest) -> DetectNumberResponse:
    """Analyze a phone number, Rwanda shortcode, or USSD code with optional caller context."""
    lang = detect_language(body.context or body.number, body.language)
    guard = sanitize_user_input(body.context, language=lang) if body.context else None
    res = check_phone_number(
        body.number,
        context=guard.sanitized_text if guard else "",
        language=lang,
    )
    return DetectNumberResponse(
        normalized_number=res.normalized_number,
        number_type=res.number_type,
        carrier_or_region=res.carrier_or_region,
        risk_score=res.risk_score,
        risk_level=res.risk_level,  # type: ignore[arg-type]
        language=res.language,  # type: ignore[arg-type]
        summary=res.summary,
        signals=_to_signal_out(res.signals),
        score_breakdown=_build_score_breakdown(
            res.signals,
            total_score=res.risk_score,
            extra=f"Number classification: {res.carrier_or_region}",
        ),
        guidance=res.guidance,
        redacted_secrets=list(guard.detected_types) if guard else [],
        privacy_warning=guard.warning_message if guard else None,
    )


@router.get("/dataset/summary", response_model=DatasetSummaryResponse)
def get_synthetic_dataset_summary() -> DatasetSummaryResponse:
    """Return summary counts and lookalike examples from the synthetic evaluation dataset."""
    records = generate_synthetic_dataset()
    summary = summarize_dataset(records)
    return DatasetSummaryResponse(**summary)


@router.get("/models/status", response_model=ModelStatusResponse)
def get_detection_models_status() -> ModelStatusResponse:
    """Return metadata for the trained Isolation Forest model and rules-only baseline."""
    model = load_or_train_isolation_forest()
    return ModelStatusResponse(
        isolation_forest_trees=model.n_trees,
        sample_size=model.sample_size,
        threshold=model.threshold,
        trained_benign_count=model.trained_benign_count,
        feature_names=list(FEATURE_NAMES),
        rules_baseline_threshold=25,
    )


@router.get("/models/eval", response_model=ModelEvalResponse)
def get_detection_models_eval() -> ModelEvalResponse:
    """Return recorded precision, recall, and false-positive metrics on the held-out test split."""
    return ModelEvalResponse(**evaluate_detection_models())


@router.post("/breach", response_model=DetectBreachResponse)
def detect_breach_status(body: DetectBreachRequest) -> DetectBreachResponse:
    """Check password k-anonymity or email breach hygiene without storing or logging input."""
    lang = body.language or "en"
    if body.kind == "password":
        res = check_password_breach(body.value, language=lang)
    else:
        try:
            res = check_email_breach(body.value, language=lang)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    return DetectBreachResponse(
        kind=res.kind,  # type: ignore[arg-type]
        breached=res.breached,
        exposure_count=res.exposure_count,
        risk_level=res.risk_level,  # type: ignore[arg-type]
        source=res.source,
        data_stored=res.data_stored,
        masked_target=res.masked_target,
        k_anonymity_prefix=res.k_anonymity_prefix,
        summary=res.summary,
        recommendations=res.recommendations,
        hibp_url=res.hibp_url,
    )
