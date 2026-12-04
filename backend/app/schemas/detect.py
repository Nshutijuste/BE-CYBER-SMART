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
    redacted_secrets: list[str] = []
    privacy_warning: str | None = None
