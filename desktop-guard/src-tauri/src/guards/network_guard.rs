//! Passive Desktop Network & Domain Guard (Wave 6).

const BASELINE_BLOCKED: &[&str] = &[
    "mtn-momo-verify.xyz",
    "irembo-gov-rw.top",
    "rra-refund.xyz",
    "bk-rw-secure-login.top",
    "airtel-momo-bonus.xyz",
];

const RISKY_TLDS: &[&str] = &[".xyz", ".top", ".click", ".gq", ".tk", ".ml", ".cf", ".buzz"];
const RW_BRANDS: &[&str] = &["mtn", "momo", "irembo", "rra", "bk-rw", "airtel", "equity", "bpr"];
const SUSPICIOUS_PORTS: &[u16] = &[23, 445, 1337, 4444, 5555, 6667, 31337];

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NetworkGuardVerdict {
    pub host: String,
    pub port: Option<u16>,
    pub risk_score: u8,
    pub risk_level: &'static str,
    pub reasons: Vec<String>,
}

pub fn inspect_host_and_port(host: &str, port: Option<u16>) -> NetworkGuardVerdict {
    let low = host.trim().to_ascii_lowercase();
    let mut score: u8 = 0;
    let mut reasons = Vec::new();

    if BASELINE_BLOCKED
        .iter()
        .any(|d| low == *d || low.ends_with(&format!(".{d}")))
    {
        score = score.saturating_add(90);
        reasons.push(format!("Host '{low}' matches BeCyberSmart phishing blocklist."));
    }

    if low.contains("xn--") {
        score = score.saturating_add(45);
        reasons.push("Punycode/IDN homograph domain detected.".to_string());
    }

    if RISKY_TLDS.iter().any(|t| low.ends_with(t)) && RW_BRANDS.iter().any(|b| low.contains(b)) {
        score = score.saturating_add(60);
        reasons.push("High-risk TLD paired with Rwandan financial/public-service brand.".to_string());
    }

    if let Some(p) = port {
        if SUSPICIOUS_PORTS.contains(&p) {
            score = score.saturating_add(50);
            reasons.push(format!("Outbound connection targets high-risk/unencrypted port {p}."));
        }
    }

    let capped = score.min(100);
    let risk_level = if capped >= 70 {
        "high"
    } else if capped >= 35 {
        "medium"
    } else {
        "low"
    };

    if reasons.is_empty() {
        reasons.push("No suspicious domain or port indicators detected.".to_string());
    }

    NetworkGuardVerdict {
        host: low,
        port,
        risk_score: capped,
        risk_level,
        reasons,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_known_phishing_domain() {
        let v = inspect_host_and_port("mtn-momo-verify.xyz", Some(443));
        assert_eq!(v.risk_level, "high");
        assert!(v.risk_score >= 90);
    }

    #[test]
    fn flags_suspicious_outbound_port() {
        let v = inspect_host_and_port("example.com", Some(4444));
        assert_eq!(v.risk_level, "medium");
    }

    #[test]
    fn allows_clean_official_domain() {
        let v = inspect_host_and_port("irembo.gov.rw", Some(443));
        assert_eq!(v.risk_level, "low");
    }
}
