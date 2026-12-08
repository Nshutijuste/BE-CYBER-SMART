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
    confirm_consent: bool = False


class SmeCheckItemOut(BaseModel):
    id: str
    label: str
    passed: bool
    detail: str
    recommendation: str


class DnsEvidenceOut(BaseModel):
    domain: str
    resolved_ips: list[str] = Field(default_factory=list)
    mx_records: list[str] = Field(default_factory=list)
    root_txt_records: list[str]
    dmarc_txt_records: list[str]
    spf_present: bool
    dmarc_present: bool
    email_spoofing_verdict: str


class HttpEvidenceOut(BaseModel):
    url: str
    reachable: bool
    http_status: int | None = None
    page_title: str = ""
    meta_description: str = ""
    captured_headers: dict[str, str]
    missing_security_headers: list[str]


class OrganizationProfileOut(BaseModel):
    detected_sector: str
    system_purpose_note: str
    executive_plain_summary: str
    plain_english_findings: list[str] = Field(default_factory=list)


class DatabaseTableSnapshot(BaseModel):
    table_name: str
    row_count: int
    contents_summary: str


class ExposedUserRecord(BaseModel):
    id: str
    email: str | None
    phone: str | None
    role: str
    is_active: bool
    mfa_enabled: bool
    password_status: str
    created_at: datetime


class DefensiveVerifierLink(BaseModel):
    name: str
    purpose: str
    url: str
    recommended_now: bool = False


class ProofOfImpactOut(BaseModel):
    generated_at: datetime
    consent_verified: bool
    organization_profile: OrganizationProfileOut
    blast_radius_summary: str
    dns_evidence: DnsEvidenceOut
    http_evidence: HttpEvidenceOut
    tables_summary: list[DatabaseTableSnapshot]
    exposed_users: list[ExposedUserRecord]
    remediation_steps: list[str]
    recommended_verifiers: list[DefensiveVerifierLink] = Field(default_factory=list)


class SmeScanResponse(BaseModel):
    institution_id: str
    domain: str
    score: int
    grade: str
    checks: list[SmeCheckItemOut]
    proof_of_impact: ProofOfImpactOut | None = None


class PhishingSimCreateRequest(BaseModel):
    campaign_name: str = Field(min_length=3, max_length=160)
    target_department: str = Field(min_length=2, max_length=120)
    consent_confirmed: bool
    template_type: Literal["momo_invoice", "password_reset", "hr_policy"] = "password_reset"


class PhishingSimOut(BaseModel):
    id: str
    institution_id: str
    campaign_name: str
    target_department: str
    template_type: str
    consent_confirmed: bool
    status: str
    total_staff: int
    reported_count: int
    clicked_count: int
    completion_rate: float
    created_at: datetime
