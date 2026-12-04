"""AES-256-GCM encryption/decryption helpers for sensitive ScamReport fields."""

from app.core.crypto import FieldCipher
from app.db.models.report import ScamReport


def encrypt_optional(cipher: FieldCipher, value: str | None, *, reference_code: str) -> str | None:
    if not value:
        return None
    return cipher.encrypt(value, aad=reference_code.encode("utf-8"))


def decrypt_optional(cipher: FieldCipher, token: str | None, *, reference_code: str) -> str | None:
    if not token:
        return None
    if not token.startswith(f"{cipher.VERSION}."):
        return token
    return cipher.decrypt(token, aad=reference_code.encode("utf-8"))


def decrypt_report_fields(report: ScamReport, cipher: FieldCipher) -> dict[str, str | None]:
    ref = report.reference_code
    return {
        "reporter_name": decrypt_optional(cipher, report.reporter_name, reference_code=ref),
        "reporter_contact": decrypt_optional(cipher, report.reporter_contact, reference_code=ref),
        "suspect_identifier": decrypt_optional(cipher, report.suspect_identifier, reference_code=ref),
        "summary": decrypt_optional(cipher, report.summary, reference_code=ref),
    }
