from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class InstitutionSignupRequest(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    domain: str = Field(min_length=3, max_length=160)
    contact_email: str = Field(min_length=5, max_length=255)


class InstitutionOut(BaseModel):
    id: str
    name: str
    domain: str
    contact_email: str
    verification_token: str
    dns_record_host: str
    domain_verified: bool
    approval_status: str
    created_at: datetime


class DomainVerifyResponse(BaseModel):
    institution_id: str
    domain: str
    domain_verified: bool
    message: str


class SenderCreateRequest(BaseModel):
    kind: Literal["sms_sender", "domain", "phone", "ussd"]
    value: str = Field(min_length=2, max_length=160)
    label: str = Field(default="", max_length=160)


class SenderOut(BaseModel):
    id: str
    institution_id: str
    institution_name: str
    kind: str
    value: str
    label: str
    is_active: bool
    created_at: datetime


class SenderLookupResponse(BaseModel):
    query: str
    verified: bool
    matches: list[SenderOut]
    message: str


class ImpersonationAlertCreateRequest(BaseModel):
    suspected_indicator: str = Field(min_length=3, max_length=255)
    channel: Literal["sms", "whatsapp", "web", "email", "call", "other"] = "web"
    notes: str = Field(default="", max_length=1000)


class ImpersonationAlertOut(BaseModel):
    id: str
    institution_id: str
    suspected_indicator: str
    channel: str
    notes: str
    status: str
    created_at: datetime


class InstitutionApprovalRequest(BaseModel):
    approval_status: Literal["approved", "rejected"]
