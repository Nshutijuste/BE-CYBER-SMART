//! BeCyberSmart Cross-OS Desktop Guard — CLI / Tauri Bridge Entrypoint (Wave 6).

use std::env;
use std::fs;

use bcs_desktop_guard::guards::file_guard::inspect_file_bytes;
use bcs_desktop_guard::guards::network_guard::inspect_host_and_port;
use bcs_desktop_guard::guards::process_guard::audit_command_line;

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() >= 3 && args[1] == "--scan-file" {
        let path = &args[2];
        match fs::read(path) {
            Ok(bytes) => {
                let v = inspect_file_bytes(path, &bytes);
                println!(
                    "{{\"kind\":\"file\",\"risk_level\":\"{}\",\"risk_score\":{},\"quarantine\":{},\"sha256\":\"{}\"}}",
                    v.risk_level, v.risk_score, v.quarantine_recommended, v.sha256
                );
            }
            Err(err) => {
                eprintln!("Failed to read file '{path}': {err}");
                std::process::exit(1);
            }
        }
        return;
    }

    if args.len() >= 3 && args[1] == "--scan-host" {
        let port = args.get(3).and_then(|p| p.parse::<u16>().ok());
        let v = inspect_host_and_port(&args[2], port);
        println!(
            "{{\"kind\":\"network\",\"host\":\"{}\",\"risk_level\":\"{}\",\"risk_score\":{}}}",
            v.host, v.risk_level, v.risk_score
        );
        return;
    }

    if args.len() >= 3 && args[1] == "--audit-cmd" {
        let v = audit_command_line(&args[2]);
        println!(
            "{{\"kind\":\"process\",\"risk_level\":\"{}\",\"risk_score\":{}}}",
            v.risk_level, v.risk_score
        );
        return;
    }

    println!("BeCyberSmart Desktop Guard v1.0.0 — Usage: --scan-file <path> | --scan-host <host> [port] | --audit-cmd <cmd>");
}
