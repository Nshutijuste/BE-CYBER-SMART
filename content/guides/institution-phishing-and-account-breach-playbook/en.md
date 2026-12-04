---
title: "Phishing & staff account breach playbook"
summary: "Incident response checklist when a staff email, social page, or admin account is targeted or compromised."
status: published
---
## 1. Isolate & Reset (Immediate)
- Revoke active sessions and refresh tokens for the affected account.
- Reset passwords and rotate API/webhook secrets immediately.

## 2. Audit & Scope
- Check login audit logs, forwarding rules, and newly created API keys.
- Verify whether any customer data was exposed.

## 3. Recover & Harden
- Enforce phishing-resistant MFA on all staff and admin accounts.
