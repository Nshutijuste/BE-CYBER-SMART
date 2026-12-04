from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class CreateReportRequest(BaseModel):
    is_anonymous: bool = True
    reporter_name: str | None = Field(default=None, max_length=120)
    reporter_contact: str | None = Field(default=None, max_length=200)
    category: Literal[
        "mobile_money_scam",
        "account_hijack",
        "phishing_link",
        "extortion_or_impersonation",
        "other",
    ]
    channel: Literal["sms", "whatsapp", "call", "website", "app", "other"] = "other"
    suspect_identifier: str | None = Field(default=None, max_length=200)
    amount_lost_rwf: int | None = Field(default=None, ge=0, le=1_000_000_000)
    summary: str = Field(min_length=10, max_length=4000)

    @field_validator("summary")
    @classmethod
    def clean_summary(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 10:
            raise ValueError("Summary must be at least 10 characters.")
        return cleaned


class CreateReportResponse(BaseModel):
    reference_code: str
    is_anonymous: bool
    category: str
    channel: str
    status: str
    redacted_secrets: list[str] = []
    privacy_warning: str | None = None
    created_at: datetime


class CaseStageOut(BaseModel):
    id: str
    label: str
    state: Literal["completed", "current", "upcoming"]


class ReportStatusResponse(BaseModel):
    reference_code: str
    is_anonymous: bool
    category: str
    channel: str
    status: str
    status_label: str
    status_description: str
    stages: list[CaseStageOut]
    pdf_url: str
    created_at: datetime
    updated_at: datetime


class AnalystCaseOut(BaseModel):
    reference_code: str
    is_anonymous: bool
    category: str
    channel: str
    status: str
    amount_lost_rwf: int | None = None
    suspect_identifier: str | None = None
    summary: str
    pdf_url: str
    created_at: datetime
    updated_at: datetime


class UpdateCaseStatusRequest(BaseModel):
    status: Literal["submitted", "triaged", "investigating", "resolved", "closed"]
