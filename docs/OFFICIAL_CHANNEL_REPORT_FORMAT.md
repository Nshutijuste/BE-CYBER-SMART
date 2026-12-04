# Official Channel Escalation Report Format

Standardized evidence package format for sharing scam and phishing cases with **RIB (`166`)**, **RNP (`112`)**, **NCSA / RURA**, or telco fraud teams (MTN `100` / Airtel `155`), matching the BeCyberSmart PDF export (`/api/v1/reports/{reference_code}/pdf`).

## 1. Case Header (Non-PII)
- **Reference Code**: `BCS-XXXXXXXX`
- **Created / Updated Timestamp (UTC)**: ISO-8601
- **Status**: `submitted` | `triaged` | `investigating` | `resolved` | `closed`
- **Submission Mode**: `Anonymous` or `Named` (contact details stored encrypted with AES-256-GCM + AAD bound to `reference_code`)

## 2. Incident Classification
- **Category**: `mobile_money_scam` | `account_hijack` | `phishing_link` | `extortion_or_impersonation` | `other`
- **Channel**: `sms` | `whatsapp` | `call` | `website` | `app` | `other`
- **Reported Loss (RWF)**: Integer or `N/A`

## 3. Redacted Indicators & Summary
- **Suspect Identifier**: Phone number, SMS sender ID, or defanged phishing URL
- **Incident Summary**: Automatically scrubbed of accidental PINs, OTPs, passwords, or card numbers
- **Attachments / Evidence Checklist**: Transaction IDs, timestamps, screenshots preserved by reporter
