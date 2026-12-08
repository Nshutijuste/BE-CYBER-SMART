const API_BASE = "http://127.0.0.1:8001/api/v1";

const DICT = {
  en: {
    status: "Endpoint Protection Status",
    file: "File SHA-256 & Double-Extension Check",
    url: "Real-Time URL & Official Sender Verification",
    heartbeat: "Send Zero-PII Heartbeat",
    inspect: "Inspect File",
    check: "Check",
  },
  rw: {
    status: "Uko Uburinzi Bwa Mudasobwa Buhagaze",
    file: "Suzuma Dosiye (SHA-256)",
    url: "Suzuma Umurongo Cyangwa Uwohereza",
    heartbeat: "Ohereza Ikimenyetso (Zero-PII)",
    inspect: "Suzuma Dosiye",
    check: "Suzuma",
  },
  fr: {
    status: "État de Protection du Poste",
    file: "Vérification SHA-256 & Double-Extension",
    url: "Vérification URL & Expéditeur Officiel",
    heartbeat: "Envoyer Heartbeat Zero-PII",
    inspect: "Analyser le Fichier",
    check: "Vérifier",
  },
};

const lblStatus = document.getElementById("lbl-status");
const lblFile = document.getElementById("lbl-file");
const lblUrl = document.getElementById("lbl-url");
const heartbeatBtn = document.getElementById("heartbeat-btn");
const heartbeatOut = document.getElementById("heartbeat-out");
const fileInput = document.getElementById("file-input");
const scanFileBtn = document.getElementById("scan-file-btn");
const fileOut = document.getElementById("file-out");
const urlInput = document.getElementById("url-input");
const scanUrlBtn = document.getElementById("scan-url-btn");
const urlOut = document.getElementById("url-out");
const langBtns = Array.from(document.querySelectorAll(".lang-btn"));

async function sha256Hex(buffer) {
  const hashBuf = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

langBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const lang = btn.dataset.lang || "en";
    const t = DICT[lang] || DICT.en;
    lblStatus.textContent = t.status;
    lblFile.textContent = t.file;
    lblUrl.textContent = t.url;
    heartbeatBtn.textContent = t.heartbeat;
    scanFileBtn.textContent = t.inspect;
    scanUrlBtn.textContent = t.check;
    langBtns.forEach((b) => b.classList.toggle("active", b === btn));
  });
});

heartbeatBtn.addEventListener("click", async () => {
  heartbeatOut.classList.remove("hidden");
  heartbeatOut.textContent = "Sending zero-PII heartbeat…";
  try {
    const deviceHash = await sha256Hex(new TextEncoder().encode("bcs-desktop-local-device"));
    const res = await fetch(`${API_BASE}/clients/heartbeat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        device_hash: deviceHash,
        platform: "desktop_guard",
        os_family: "linux",
        app_version: "1.0.0",
        protection_enabled: true,
        blocked_today: 0,
      }),
    });
    const data = await res.json();
    heartbeatOut.textContent = `✓ Heartbeat accepted (${data.platform}) at ${data.last_seen}`;
  } catch {
    heartbeatOut.textContent = "Could not reach BeCyberSmart API at 127.0.0.1:8001.";
  }
});

scanFileBtn.addEventListener("click", async () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  fileOut.classList.remove("hidden");
  fileOut.textContent = "Computing local SHA-256 (file never leaves your device)…";
  try {
    const hash = await sha256Hex(await file.arrayBuffer());
    const res = await fetch(`${API_BASE}/clients/file-hash-check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sha256: hash, filename: file.name, size_bytes: file.size }),
    });
    const data = await res.json();
    fileOut.textContent = `Verdict: ${data.verdict.toUpperCase()} (${data.risk_score}/100)\nSHA-256: ${data.sha256}\n${(data.reasons || []).join(" ")}`;
  } catch {
    fileOut.textContent = "API unavailable for remote hash reputation lookup.";
  }
});

scanUrlBtn.addEventListener("click", async () => {
  const q = urlInput.value.trim();
  if (q.length < 2) return;
  urlOut.classList.remove("hidden");
  urlOut.textContent = "Checking…";
  try {
    if (q.startsWith("http://") || q.startsWith("https://")) {
      const res = await fetch(`${API_BASE}/extension/check-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: q }),
      });
      const data = await res.json();
      urlOut.textContent = `Verdict: ${data.verdict.toUpperCase()} (${data.risk_score}/100) — ${(data.reasons || []).join(" ")}`;
    } else {
      const res = await fetch(`${API_BASE}/institutions/lookup/sender?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      urlOut.textContent = data.verified ? `✓ VERIFIED: ${data.message}` : `⚠ UNVERIFIED: ${data.message}`;
    }
  } catch {
    urlOut.textContent = "API unavailable.";
  }
});
