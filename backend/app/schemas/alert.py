from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class CreateCommunityAlertRequest(BaseModel):
    title: str = Field(min_length=5, max_length=180)
    category: Literal[
        "mobile_money_scam",
        "account_hijack",
        "phishing_link",
        "extortion_or_impersonation",
        "other",
    ] = "mobile_money_scam"
    severity: Literal["high", "medium", "low"] = "high"
    language: Literal["en", "rw", "fr"] = "en"
    summary: str = Field(min_length=10, max_length=2000)
    indicators: list[str] = Field(default_factory=list, max_length=10)


class CommunityAlertOut(BaseModel):
    id: str
    title: str
    category: str
    severity: Literal["high", "medium", "low"]
    language: Literal["en", "rw", "fr"]
    summary: str
    indicators: list[str]
    created_at: datetime
