const DICT = {
  en: {
    site: "Current Site",
    quick: "Quick Link & Official Sender Check",
    deepScan: "Deep Threat-Intel Scan",
    scanning: "Scanning…",
    check: "Check",
    protOn: "Protection: ON",
    protOff: "Protection: OFF",
    settings: "Settings",
    safe: "Protected",
    warn: "Caution",
    danger: "High Risk",
    placeholder: "URL or sender (e.g. bk.rw, MTN MoMo)",
  },
  rw: {
    site: "Urubuga Uriho",
    quick: "Suzuma Umurongo Cyangwa Uwohereza",
    deepScan: "Suzuma Birambuye",
    scanning: "Birasuzumwa…",
    check: "Suzuma",
    protOn: "Uburinzi: BURAHO",
    protOff: "Uburinzi: BWAHAGAZE",
    settings: "Igenamiterere",
    safe: "Birarinzwe",
    warn: "Witonde",
    danger: "Akaga Gakomeye",
    placeholder: "Umurongo cyangwa izina (urugero: bk.rw)",
  },
  fr: {
    site: "Site Actuel",
    quick: "Vérifier Lien ou Expéditeur Officiel",
    deepScan: "Analyse Threat-Intel",
    scanning: "Analyse…",
    check: "Vérifier",
    protOn: "Protection : ON",
    protOff: "Protection : OFF",
    settings: "Paramètres",
    safe: "Protégé",
    warn: "Prudence",
    danger: "Risque Élevé",
    placeholder: "URL ou expéditeur (ex. bk.rw, MTN MoMo)",
  },
};

const hostEl = document.getElementById("current-host");
const noteEl = document.getElementById("site-note");
const pillEl = document.getElementById("status-pill");
const lblSite = document.getElementById("lbl-site");
const lblQuick = document.getElementById("lbl-quick");
const deepScanBtn = document.getElementById("deep-scan-btn");
const quickInput = document.getElementById("quick-input");
const quickCheckBtn = document.getElementById("quick-check-btn");
const quickResult = document.getElementById("quick-result");
const toggleBtn = document.getElementById("toggle-protection");
const optionsBtn = document.getElementById("open-options");
const langBtns = Array.from(document.querySelectorAll(".lang-btn"));
const devScoreEl = document.getElementById("dev-score");
const devSummaryEl = document.getElementById("dev-summary");
const exportDevBtn = document.getElementById("export-dev-btn");
const auditExtBtn = document.getElementById("audit-ext-btn");
const auditResultEl = document.getElementById("audit-result");

let currentLang = "en";
let apiBaseUrl = "http://127.0.0.1:8001/api/v1";
let currentTabUrl = "";
let currentDevAdvisory = null;

function applyLang(lang) {
  currentLang = DICT[lang] ? lang : "en";
  const t = DICT[currentLang];
  lblSite.textContent = t.site;
  lblQuick.textContent = t.quick;
  deepScanBtn.textContent = t.deepScan;
  quickCheckBtn.textContent = t.check;
  quickInput.placeholder = t.placeholder;
  optionsBtn.textContent = t.settings;
  langBtns.forEach((b) => b.classList.toggle("active", b.dataset.lang === currentLang));
}

function setPill(level) {
  const t = DICT[currentLang];
  if (level === "danger" || level === "malicious" || level === "high") {
    pillEl.textContent = t.danger;
    pillEl.className = "pill pill-danger";
  } else if (level === "warn" || level === "suspicious" || level === "medium") {
    pillEl.textContent = t.warn;
    pillEl.className = "pill pill-warn";
  } else {
    pillEl.textContent = t.safe;
    pillEl.className = "pill pill-safe";
  }
}

async function init() {
  const stored = await chrome.storage.local.get(["protectionEnabled", "language", "apiBaseUrl"]);
  const enabled = stored.protectionEnabled !== false;
  apiBaseUrl = stored.apiBaseUrl || "http://127.0.0.1:8001/api/v1";
  applyLang(stored.language || "en");

  const t = DICT[currentLang];
  toggleBtn.textContent = enabled ? t.protOn : t.protOff;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.url) {
    currentTabUrl = tab.url;
    try {
      const parsed = new URL(tab.url);
      hostEl.textContent = parsed.hostname || parsed.protocol;
    } catch {
      hostEl.textContent = "Browser internal page";
    }
    const resp = await chrome.runtime.sendMessage({ type: "BCS_GET_TAB_REPORT", tabId: tab.id });
    if (resp?.report) {
      setPill(resp.report.level);
      noteEl.textContent =
        resp.report.reasons?.length > 0
          ? resp.report.reasons.join(" ")
          : "Encrypted connection & signed blocklist guard active.";
    }
    const devResp = await chrome.runtime.sendMessage({ type: "BCS_GET_DEV_ADVISORY", tabId: tab.id });
    if (devResp?.advisory) {
      currentDevAdvisory = devResp.advisory;
      devScoreEl.textContent = `${devResp.advisory.score}/100`;
      devScoreEl.className =
        devResp.advisory.score >= 80
          ? "pill pill-safe"
          : devResp.advisory.score >= 55
            ? "pill pill-warn"
            : "pill pill-danger";
      devSummaryEl.textContent =
        devResp.advisory.findingsCount === 0
          ? "No passive client-side issues detected."
          : `${devResp.advisory.findingsCount} passive finding(s): ${devResp.advisory.findings
              .map((f) => f.title)
              .slice(0, 2)
              .join("; ")}`;
    }
  }
}

langBtns.forEach((btn) => {
  btn.addEventListener("click", async () => {
    const lang = btn.dataset.lang || "en";
    await chrome.storage.local.set({ language: lang });
    applyLang(lang);
    await init();
  });
});

deepScanBtn.addEventListener("click", async () => {
  if (!currentTabUrl.startsWith("http")) return;
  const t = DICT[currentLang];
  deepScanBtn.textContent = t.scanning;
  deepScanBtn.disabled = true;
  try {
    const res = await fetch(`${apiBaseUrl}/extension/check-url`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: currentTabUrl }),
    });
    const data = await res.json();
    setPill(data.verdict);
    noteEl.textContent = `Score ${data.risk_score}/100 (${data.verdict.toUpperCase()}): ${(data.reasons || []).join(" ")}`;
  } catch {
    noteEl.textContent = "Could not reach BeCyberSmart Threat Proxy API.";
  } finally {
    deepScanBtn.textContent = t.deepScan;
    deepScanBtn.disabled = false;
  }
});

quickCheckBtn.addEventListener("click", async () => {
  const q = quickInput.value.trim();
  if (q.length < 2) return;
  quickResult.classList.remove("hidden");
  quickResult.textContent = DICT[currentLang].scanning;
  try {
    if (q.startsWith("http://") || q.startsWith("https://")) {
      const res = await fetch(`${apiBaseUrl}/extension/check-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: q }),
      });
      const data = await res.json();
      quickResult.textContent = `URL Verdict: ${data.verdict.toUpperCase()} (${data.risk_score}/100) — ${(data.reasons || []).join(" ")}`;
    } else {
      const res = await fetch(`${apiBaseUrl}/institutions/lookup/sender?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      quickResult.textContent = data.verified
        ? `✓ VERIFIED: ${data.message}`
        : `⚠ UNVERIFIED: ${data.message}`;
    }
  } catch {
    quickResult.textContent = "API unavailable. Check Settings -> API Base URL.";
  }
});

toggleBtn.addEventListener("click", async () => {
  const stored = await chrome.storage.local.get(["protectionEnabled"]);
  await chrome.storage.local.set({ protectionEnabled: stored.protectionEnabled === false });
  await init();
});

optionsBtn.addEventListener("click", () => chrome.runtime.openOptionsPage());

exportDevBtn.addEventListener("click", () => {
  if (!currentDevAdvisory) {
    auditResultEl.classList.remove("hidden");
    auditResultEl.textContent = "Reload the active web page to capture a Dev Advisor report.";
    return;
  }
  const blob = new Blob([JSON.stringify(currentDevAdvisory, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `becybersmart-dev-advisory-${currentDevAdvisory.hostname || "site"}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

auditExtBtn.addEventListener("click", async () => {
  auditResultEl.classList.remove("hidden");
  auditResultEl.textContent = "Auditing installed browser extensions…";
  const res = await chrome.runtime.sendMessage({ type: "BCS_AUDIT_EXTENSIONS" });
  if (!res?.ok) {
    auditResultEl.textContent = "Extension audit unavailable in this browser context.";
    return;
  }
  if (!res.risky || res.risky.length === 0) {
    auditResultEl.textContent = `✓ Audited ${res.audited} active extension(s): no risky permission combos found.`;
  } else {
    const names = res.risky.map((r) => `${r.name} (${r.riskLevel})`).join(", ");
    auditResultEl.textContent = `⚠ ${res.risky.length} risky extension(s) out of ${res.audited}: ${names}`;
  }
});

void init();
