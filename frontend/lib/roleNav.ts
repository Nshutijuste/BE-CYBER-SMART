export type NavLink = {
  href: string;
  label: string;
};

let _cachedRole: string | null | undefined = undefined;

export function getCachedRole(): string | null | undefined {
  return _cachedRole;
}

export function setCachedRole(role: string | null): void {
  _cachedRole = role;
}

const ROLE_BADGE_LABELS: Record<string, string> = {
  system_admin: "System Admin",
  institution_admin: "Institution Admin",
  analyst: "SOC Analyst",
  auditor: "Auditor",
  subscriber: "Subscriber",
};

export function roleLabel(role: string | null, fallback: string): string {
  if (!role) return fallback;
  return ROLE_BADGE_LABELS[role] ?? role.replace(/_/g, " ");
}

export function navLinksForRole(role: string | null, publicLinks: NavLink[]): NavLink[] {
  switch (role) {
    case "system_admin":
      return [
        { href: "/command-center", label: "Command Center" },
        { href: "/analyst", label: "Analyst" },
        { href: "/institutions", label: "Institutions" },
        { href: "/dashboard", label: "Dashboard" },
        { href: "/alerts", label: "Alerts" },
        { href: "/learn", label: "Learn" },
      ];
    case "institution_admin":
      return [
        { href: "/institutions", label: "Institutions" },
        { href: "/command-center", label: "Command Center" },
        { href: "/dashboard", label: "Dashboard" },
        { href: "/alerts", label: "Alerts" },
        { href: "/learn", label: "Learn" },
      ];
    case "analyst":
      return [
        { href: "/analyst", label: "Analyst" },
        { href: "/command-center", label: "Command Center" },
        { href: "/dashboard", label: "Dashboard" },
        { href: "/alerts", label: "Alerts" },
        { href: "/learn", label: "Learn" },
      ];
    case "auditor":
      return [
        { href: "/command-center", label: "Command Center" },
        { href: "/alerts", label: "Alerts" },
        { href: "/learn", label: "Learn" },
      ];
    case "subscriber":
      return [
        { href: "/dashboard", label: "Dashboard" },
        { href: "/detect", label: "Detect" },
        { href: "/report", label: "Report" },
        { href: "/alerts", label: "Alerts" },
        { href: "/learn", label: "Learn" },
      ];
    default:
      return publicLinks;
  }
}
