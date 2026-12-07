"""Who may do what. Anything not listed here is denied."""

from enum import StrEnum


class Permission(StrEnum):
    READ_OWN_PROFILE = "read_own_profile"
    MANAGE_OWN_REPORTS = "manage_own_reports"
    MANAGE_INSTITUTION = "manage_institution"
    REVIEW_CASES = "review_cases"
    PUBLISH_ALERTS = "publish_alerts"
    MANAGE_USERS = "manage_users"
    MANAGE_CONTENT = "manage_content"
    READ_AUDIT = "read_audit"
    READ_ASSETS = "read_assets"
    MANAGE_ASSETS = "manage_assets"


_EVERYONE = {Permission.READ_OWN_PROFILE}

ROLE_PERMISSIONS: dict[str, frozenset[Permission]] = {
    "subscriber": frozenset(_EVERYONE | {Permission.MANAGE_OWN_REPORTS}),
    "institution_admin": frozenset(
        _EVERYONE | {Permission.MANAGE_INSTITUTION, Permission.READ_ASSETS}
    ),
    "analyst": frozenset(
        _EVERYONE | {Permission.REVIEW_CASES, Permission.PUBLISH_ALERTS, Permission.READ_ASSETS}
    ),
    "system_admin": frozenset(
        _EVERYONE
        | {
            Permission.MANAGE_USERS,
            Permission.MANAGE_CONTENT,
            Permission.READ_ASSETS,
            Permission.MANAGE_ASSETS,
        }
    ),
    "auditor": frozenset(_EVERYONE | {Permission.READ_AUDIT, Permission.READ_ASSETS}),
}

# FR-AUTH-5: staff and institution admins must use a second step.
MFA_REQUIRED_ROLES = frozenset({"institution_admin", "analyst", "system_admin", "auditor"})


def permissions_for(role: str) -> frozenset[Permission]:
    return ROLE_PERMISSIONS.get(role, frozenset())  # unknown role: nothing
