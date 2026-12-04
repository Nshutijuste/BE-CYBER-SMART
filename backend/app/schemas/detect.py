from typing import Literal

from pydantic import BaseModel, Field, field_validator


class DetectTextRequest(BaseModel):
    text: str = Field(min_length=5, max_length=4000)
    language: Literal["en", "rw", "fr"] | None = None

    @field_validator("text")
    @classmethod
    def clean_text(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 5:
            raise ValueError("Text must contain at least 5 non-space characters.")
        return cleaned


class DetectedSignalOut(BaseModel):
    id: str
    label: str
    weight: int
    matched_excerpt: str
    explanation: str


class DetectTextResponse(BaseModel):
    risk_score: int
    risk_level: Literal["low", "medium", "high"]
    language: Literal["en", "rw", "fr"]
    summary: str
    signals: list[DetectedSignalOut]
    ai_risk_score: int = 0
    ai_risk_level: Literal["low", "medium", "high"] = "low"
    ai_indicators: list[DetectedSignalOut] = []
    ai_disclaimer: str = ""
    anomaly_score: float | None = None
    score_breakdown: list[str] = []
    redacted_secrets: list[str] = []
    privacy_warning: str | None = None


class LookalikeExampleOut(BaseModel):
    id: str
    language: str
    lookalike_target: str | None = None
    lookalike_technique: str | None = None
    url: str | None = None
    text: str


class DatasetSummaryResponse(BaseModel):
    total: int
    by_category: dict[str, int]
    by_language: dict[str, int]
    by_split: dict[str, int]
    by_lookalike_technique: dict[str, int]
    lookalike_examples: list[LookalikeExampleOut]


class ModelStatusResponse(BaseModel):
    isolation_forest_trees: int
    sample_size: int
    threshold: float
    trained_benign_count: int
    feature_names: list[str]
    rules_baseline_threshold: int = 25


class ModelEvalEntryOut(BaseModel):
    model_name: str
    total_test: int
    tp: int
    fp: int
    tn: int
    fn: int
    precision: float
    recall: float
    f1: float
    false_positive_rate: float
    lookalike_recall: float


class ModelEvalResponse(BaseModel):
    recorded_at: str
    test_split_size: int
    models: list[ModelEvalEntryOut]


class DetectBreachRequest(BaseModel):
    kind: Literal["password", "email"]
    value: str = Field(min_length=4, max_length=256)
    language: Literal["en", "rw", "fr"] | None = None


class DetectBreachResponse(BaseModel):
    kind: Literal["password", "email"]
    breached: bool
    exposure_count: int
    risk_level: Literal["low", "medium", "high"]
    source: str
    data_stored: bool
    masked_target: str
    k_anonymity_prefix: str | None = None
    summary: str
    recommendations: list[str]
    hibp_url: str


class DetectLinkRequest(BaseModel):
    url: str = Field(min_length=4, max_length=2048)
    language: Literal["en", "rw", "fr"] | None = None

    @field_validator("url")
    @classmethod
    def clean_url(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 4:
            raise ValueError("URL must contain at least 4 characters.")
        return cleaned


class VirusTotalOut(BaseModel):
    status: str
    gui_url: str
    malicious: int = 0
    suspicious: int = 0
    harmless: int = 0
    undetected: int = 0
    note: str | None = None


class DetectLinkResponse(BaseModel):
    normalized_url: str
    hostname: str
    ssrf_blocked: bool
    blocked_reason: str | None = None
    risk_score: int
    risk_level: Literal["low", "medium", "high"]
    language: Literal["en", "rw", "fr"]
    summary: str
    signals: list[DetectedSignalOut]
    score_breakdown: list[str] = []
    virustotal: VirusTotalOut


class DetectNumberRequest(BaseModel):
    number: str = Field(min_length=3, max_length=64)
    context: str = Field(default="", max_length=500)
    language: Literal["en", "rw", "fr"] | None = None

    @field_validator("number")
    @classmethod
    def clean_number(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("Number must contain at least 3 characters.")
        return cleaned


class DetectNumberResponse(BaseModel):
    normalized_number: str
    number_type: str
    carrier_or_region: str
    risk_score: int
    risk_level: Literal["low", "medium", "high"]
    language: Literal["en", "rw", "fr"]
    summary: str
    signals: list[DetectedSignalOut]
    score_breakdown: list[str] = []
    guidance: list[str]
    redacted_secrets: list[str] = []
    privacy_warning: str | None = None


class LookalikeExampleOut(BaseModel):
    id: str
    language: str
    lookalike_target: str | None = None
    lookalike_technique: str | None = None
    url: str | None = None
    text: str


class DatasetSummaryResponse(BaseModel):
    total: int
    by_category: dict[str, int]
    by_language: dict[str, int]
    by_split: dict[str, int]
    by_lookalike_technique: dict[str, int]
    lookalike_examples: list[LookalikeExampleOut]


class ModelStatusResponse(BaseModel):
    isolation_forest_trees: int
    sample_size: int
    threshold: float
    trained_benign_count: int
    feature_names: list[str]
    rules_baseline_threshold: int = 25


class ModelEvalEntryOut(BaseModel):
    model_name: str
    total_test: int
    tp: int
    fp: int
    tn: int
    fn: int
    precision: float
    recall: float
    f1: float
    false_positive_rate: float
    lookalike_recall: float


class ModelEvalResponse(BaseModel):
    recorded_at: str
    test_split_size: int
    models: list[ModelEvalEntryOut]


class DetectBreachRequest(BaseModel):
    kind: Literal["password", "email"]
    value: str = Field(min_length=4, max_length=256)
    language: Literal["en", "rw", "fr"] | None = None


class DetectBreachResponse(BaseModel):
    kind: Literal["password", "email"]
    breached: bool
    exposure_count: int
    risk_level: Literal["low", "medium", "high"]
    source: str
    data_stored: bool
    masked_target: str
    k_anonymity_prefix: str | None = None
    summary: str
    recommendations: list[str]
    hibp_url: str
