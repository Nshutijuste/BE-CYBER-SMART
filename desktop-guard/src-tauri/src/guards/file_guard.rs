//! Desktop File & Download Quarantine Guard (Wave 6).

use crate::sha256::sha256_hex;

const EICAR_SHA256: &str = "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f";

const HIGH_RISK_EXTS: &[&str] = &[
    ".apk", ".exe", ".msi", ".bat", ".cmd", ".scr", ".ps1", ".vbs", ".hta", ".jar", ".dmg",
];

const DOC_PREFIX_EXTS: &[&str] = &[".pdf", ".doc", ".docx", ".xls", ".xlsx", ".jpg", ".png", ".txt"];

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FileGuardVerdict {
    pub filename: String,
    pub sha256: String,
    pub risk_score: u8,
    pub risk_level: &'static str,
    pub quarantine_recommended: bool,
    pub reasons: Vec<String>,
}

pub fn inspect_file_bytes(filename: &str, bytes: &[u8]) -> FileGuardVerdict {
    let hash = sha256_hex(bytes);
    inspect_file_metadata(filename, &hash)
}

pub fn inspect_file_metadata(filename: &str, sha256: &str) -> FileGuardVerdict {
    let lower = filename.trim().to_ascii_lowercase();
    let clean_hash = sha256.trim().to_ascii_lowercase();
    let mut score: u8 = 0;
    let mut reasons = Vec::new();

    if clean_hash == EICAR_SHA256 {
        score = 100;
        reasons.push("Matched EICAR standard antivirus test signature.".to_string());
    }

    let is_high_risk = HIGH_RISK_EXTS.iter().any(|ext| lower.ends_with(ext));
    let is_double_ext = is_high_risk
        && DOC_PREFIX_EXTS.iter().any(|doc| {
            HIGH_RISK_EXTS
                .iter()
                .any(|exe| lower.ends_with(&format!("{doc}{exe}")))
        });

    if is_double_ext {
        score = score.max(92);
        reasons.push(
            "Double-extension malware lure detected (document icon disguised as executable)."
                .to_string(),
        );
    } else if is_high_risk {
        score = score.max(55);
        reasons.push(
            "High-risk executable/installer extension requires explicit user confirmation."
                .to_string(),
        );
    }

    let (risk_level, quarantine_recommended) = if score >= 80 {
        ("high", true)
    } else if score >= 45 {
        ("medium", false)
    } else {
        ("low", false)
    };

    if reasons.is_empty() {
        reasons.push("No malicious signature or high-risk file pattern detected.".to_string());
    }

    FileGuardVerdict {
        filename: filename.trim().to_string(),
        sha256: clean_hash,
        risk_score: score,
        risk_level,
        quarantine_recommended,
        reasons,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn flags_double_extension_lure() {
        let v = inspect_file_bytes("RRA_Tax_Receipt.pdf.exe", b"dummy");
        assert_eq!(v.risk_level, "high");
        assert!(v.quarantine_recommended);
        assert!(v.risk_score >= 90);
    }

    #[test]
    fn flags_eicar_signature() {
        let eicar = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
        let v = inspect_file_bytes("test.txt", eicar);
        assert_eq!(v.risk_level, "high");
        assert!(v.quarantine_recommended);
        assert_eq!(v.risk_score, 100);
    }

    #[test]
    fn allows_clean_pdf() {
        let v = inspect_file_bytes("statement.pdf", b"%PDF-1.7 clean");
        assert_eq!(v.risk_level, "low");
        assert!(!v.quarantine_recommended);
    }
}
