# Abuse-Prevention Rules for SME Scans & Phishing Simulations

BeCyberSmart enforces strict technical and procedural safeguards so SME security scans and phishing simulations can **never** be abused against third-party targets.

## 1. SME Security Scans (`/api/v1/institutions/{id}/security-scan`)
- **Domain Ownership Proof Required**: The target domain must publish a unique `bcs-verify-<token>` DNS TXT record on `_becybersmart-verify.<domain>`.
- **Manual Internal Approval Required**: `approval_status` must be `approved` by an internal `system_admin` (`Permission.MANAGE_USERS`).
- **SSRF & IP Blocklist**: Private IPs (`10.0.0.0/8`, `127.0.0.0/8`, `169.254.169.254`, `192.168.0.0/16`), `.local`, `.internal`, and non-web schemes are rejected.
- **Passive Posture Only**: Scans only inspect public DNS TXT (SPF, DMARC) and passive HTTPS security headers (`HEAD` without following redirects)—never intrusive port scanning or exploitation.

## 2. Staff Phishing Simulations (`/api/v1/institutions/{id}/phishing-simulations`)
- **Explicit Consent Gate**: `consent_confirmed` must be `true`; requests without explicit executive authorization and staff awareness consent are rejected with HTTP `422`.
- **Verified & Approved Scope Only**: Unverified or unapproved institutions are blocked with HTTP `403`.
- **RBAC Enforcement**: Only authenticated `institution_admin` users with `Permission.MANAGE_INSTITUTION` and verified MFA can launch or view campaigns.
