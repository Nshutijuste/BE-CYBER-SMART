from typing import Literal

from pydantic import BaseModel, Field, field_validator


class TriageClassifyRequest(BaseModel):
    message: str = Field(min_length=3, max_length=2000)
    language: Literal["en", "rw", "fr"] | None = None

    @field_validator("message")
    @classmethod
    def strip_message(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("Message must contain at least 3 non-space characters.")
        return cleaned


class TriageClassifyResponse(BaseModel):
    category: Literal[
        "mobile_money_scam",
        "account_hijack",
        "phishing_link",
        "extortion_or_impersonation",
        "safe_or_general",
    ]
    confidence: float
    needs_clarification: bool
    threshold_used: float
    language: Literal["en", "rw", "fr"]
    matched_signals: list[str]
    fallback_message: str | None = None
    clarifying_questions: list[str] = []
    redacted_secrets: list[str] = []
    privacy_warning: str | None = None
    prompt_injection_blocked: bool = False


class FlowStepOut(BaseModel):
    id: str
    title: str
    instruction: str
    warning: str


class GuidedFlowOut(BaseModel):
    category: str
    language: Literal["en", "rw", "fr"]
    urgency: str
    title: str
    summary: str
    steps: list[FlowStepOut]
    learn_links: list[str]


class GuidedFlowListOut(BaseModel):
    count: int
    flows: list[GuidedFlowOut]


class KbMatchOut(BaseModel):
    source_kind: str
    source_slug: str
    language: Literal["en", "rw", "fr"]
    title: str
    snippet: str
    score: float
    href: str


class KbSearchResponse(BaseModel):
    query: str
    language: Literal["en", "rw", "fr"]
    count: int
    below_threshold: bool
    fallback_message: str | None = None
    results: list[KbMatchOut]


class ChatMessageIn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)


class TriageChatRequest(BaseModel):
    message: str = Field(min_length=3, max_length=2000)
    language: Literal["en", "rw", "fr"] | None = None
    history: list[ChatMessageIn] = Field(default_factory=list, max_length=10)

    @field_validator("message")
    @classmethod
    def strip_message(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("Message must contain at least 3 non-space characters.")
        return cleaned


class VerifiedContactOut(BaseModel):
    id: str
    name: str
    phone: str
    tel_href: str
    official_url: str
    role: str
    when_to_call: str


class VerifiedContactsResponse(BaseModel):
    language: Literal["en", "rw", "fr"]
    count: int
    contacts: list[VerifiedContactOut]
