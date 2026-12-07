export type NavLink = {
  href: string;
  label: string;
};

export function navLinksForRole(role: string | null, publicLinks: NavLink[]): NavLink[] {
  switch (role) {
    case "system_admin":
      return [
        { href: "/command-center", label: "Command Center" },
        { href: "/analyst", label: "Analyst" },
        { href: "/institutions", label: "Institutions" },
        { href: "/dashboard", label: "Dashboard" },
        { href: "/alerts", label: "Alerts" },
      ];
    case "institution_admin":
      return [
        { href: "/institutions", label: "Institutions" },
        { href: "/command-center", label: "Command Center" },
        { href: "/detect", label: "Detect" },
        { href: "/alerts", label: "Alerts" },
      ];
    case "analyst":
      return [
        { href: "/analyst", label: "Analyst" },
        { href: "/command-center", label: "Command Center" },
        { href: "/detect", label: "Detect" },
        { href: "/alerts", label: "Alerts" },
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
