const DICT = {
  en: {
    site: "Current Site",
    quick: "Quick Link & Official Sender Check",
    deepScan: "Deep Threat-Intel Scan →",
    scanning: "Scanning…",
    check: "Check →",
    settings: "Settings ⚙",
    safe: "Protected",
    warn: "Caution",
    danger: "Harmful",
    placeholder: "URL or sender (e.g. bk.rw, MTN MoMo)",
    tabShield: "Site Shield",
    tabCheck: "Quick Check",
    tabDev: "Dev & Audit",
    protTitle: "Real-Time Browser Shield",
    protSub: "Phishing, e-skimming, downloads & HTTP guard",
  },
  rw: {
    site: "Urubuga Uriho",
    quick: "Suzuma Umurongo Cyangwa Uwohereza",
    deepScan: "Suzuma Birambuye →",
    scanning: "Birasuzumwa…",
    check: "Suzuma →",
    settings: "Igenamiterere ⚙",
    safe: "Birarinzwe",
    warn: "Witonde",
    danger: "Akaga",
    placeholder: "Umurongo cyangwa izina (urugero: bk.rw)",
    tabShield: "Uburinzi",
    tabCheck: "Suzuma",
    tabDev: "Dev & Audit",
    protTitle: "Uburinzi bwa Murandasi",
    protSub: "Uburinzi bw'imirongo mibi, dosiye na HTTP",
  },
  fr: {
    site: "Site Actuel",
    quick: "Vérifier Lien ou Expéditeur Officiel",
    deepScan: "Analyse Threat-Intel →",
    scanning: "Analyse…",
    check: "Vérifier →",
    settings: "Paramètres ⚙",
    safe: "Protégé",
    warn: "Prudence",
    danger: "Dangereux",
    placeholder: "URL ou expéditeur (ex. bk.rw, MTN MoMo)",
    tabShield: "Bouclier",
    tabCheck: "Vérifier",
    tabDev: "Dev & Audit",
    protTitle: "Protection en Temps Réel",
    protSub: "Phishing, e-skimming, téléchargements & HTTP",
  },
};

const hostEl = document.getElementById("current-host");
const noteEl = document.getElementById("site-note");
const pillEl = document.getElementById("status-pill");
const orbEl = document.getElementById("hero-orb");
const orbGlyph = document.getElementById("orb-glyph");
const lblSite = document.getElementById("lbl-site");
const lblQuick = document.getElementById("lbl-quick");
const lblProtTitle = document.getElementById("lbl-prot-title");
const lblProtSub = document.getElementById("lbl-prot-sub");
const tabShieldBtn = document.getElementById("tab-shield");
const tabCheckBtn = document.getElementById("tab-check");
const tabDevBtn = document.getElementById("tab-dev");
const deepScanBtn = document.getElementById("deep-scan-btn");
const quickInput = document.getElementById("quick-input");
const quickCheckBtn = document.getElementById("quick-check-btn");
const quickResult = document.getElementById("quick-result");
const toggleBtn = document.getElementById("toggle-protection");
const optionsBtn = document.getElementById("open-options");
const themeBtn = document.getElementById("theme-toggle");
const langBtns = Array.from(document.querySelectorAll(".lang-btn"));
const tabBtns = Array.from(document.querySelectorAll(".tab-btn"));
const panels = {
  shield: document.getElementById("panel-shield"),
  check: document.getElementById("panel-check"),
  dev: document.getElementById("panel-dev"),
};
const sampleChips = Array.from(document.querySelectorAll(".sample-chip"));
const devScoreEl = document.getElementById("dev-score");
const devSummaryEl = document.getElementById("dev-summary");
const exportDevBtn = document.getElementById("export-dev-btn");
const auditExtBtn = document.getElementById("audit-ext-btn");
const auditResultEl = document.getElementById("audit-result");

let currentLang = "en";
let currentTheme = "dark";
let apiBaseUrl = "http://127.0.0.1:8001/api/v1";
let currentTabUrl = "";
let currentDevAdvisory = null;

function applyTheme(mode) {
  currentTheme = mode === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", currentTheme);
  themeBtn.textContent = currentTheme === "dark" ? "☀" : "☾";
}

function applyLang(lang) {
  currentLang = DICT[lang] ? lang : "en";
  const t = DICT[currentLang];
  lblSite.textContent = t.site;
  lblQuick.textContent = t.quick;
  lblProtTitle.textContent = t.protTitle;
  lblProtSub.textContent = t.protSub;
  tabShieldBtn.textContent = t.tabShield;
  tabCheckBtn.textContent = t.tabCheck;
  tabDevBtn.textContent = t.tabDev;
  deepScanBtn.textContent = t.deepScan;
  quickCheckBtn.textContent = t.check;
  quickInput.placeholder = t.placeholder;
  optionsBtn.textContent = t.settings;
  langBtns.forEach((b) => b.classList.toggle("active", b.dataset.lang === currentLang));
}

function setStatusVisual(level) {
  const t = DICT[currentLang];
  if (level === "danger" || level === "malicious" || level === "high") {
    pillEl.textContent = t.danger;
    pillEl.className = "pill pill-danger";
    orbEl.className = "orb orb-danger";
    orbGlyph.textContent = "!";
  } else if (level === "warn" || level === "suspicious" || level === "medium") {
    pillEl.textContent = t.warn;
    pillEl.className = "pill pill-warn";
    orbEl.className = "orb orb-warn";
    orbGlyph.textContent = "⚠";
  } else {
    pillEl.textContent = t.safe;
    pillEl.className = "pill pill-safe";
    orbEl.className = "orb orb-safe";
    orbGlyph.textContent = "✓";
  }
}

function switchTab(tabId) {
  tabBtns.forEach((b) => b.classList.toggle("active", b.dataset.tab === tabId));
  Object.entries(panels).forEach(([id, el]) => {
    if (el) el.classList.toggle("hidden", id !== tabId);
  });
}

async function init() {
  const stored = await chrome.storage.local.get([
    "protectionEnabled",
    "language",
    "apiBaseUrl",
    "theme",
  ]);
  const enabled = stored.protectionEnabled !== false;
  apiBaseUrl = stored.apiBaseUrl || "http://127.0.0.1:8001/api/v1";
  const systemLight = window.matchMedia?.("(prefers-color-scheme: light)")?.matches;
  applyTheme(stored.theme || (systemLight ? "light" : "dark"));
  applyLang(stored.language || "en");

  toggleBtn.textContent = enabled ? "ON" : "OFF";
  toggleBtn.className = `toggle-pill ${enabled ? "on" : "off"}`;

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
      setStatusVisual(resp.report.level);
      noteEl.textContent =
        resp.report.reasons?.length > 0
          ? resp.report.reasons.join(" ")
          : "Encrypted HTTPS & signed blocklist guard active.";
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

tabBtns.forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab || "shield"));
});

themeBtn.addEventListener("click", async () => {
  const next = currentTheme === "dark" ? "light" : "dark";
  await chrome.storage.local.set({ theme: next });
  applyTheme(next);
});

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
    setStatusVisual(data.verdict);
    noteEl.textContent = `Score ${data.risk_score}/100 (${data.verdict.toUpperCase()}): ${(data.reasons || []).join(" ")}`;
  } catch {
    noteEl.textContent = "Could not reach BeCyberSmart Threat Proxy API.";
  } finally {
    deepScanBtn.textContent = t.deepScan;
    deepScanBtn.disabled = false;
  }
});

async function runQuickCheck(raw) {
  const q = raw.trim();
  if (q.length < 2) return;
  quickInput.value = q;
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
}

quickCheckBtn.addEventListener("click", () => void runQuickCheck(quickInput.value));
sampleChips.forEach((chip) => {
  chip.addEventListener("click", () => void runQuickCheck(chip.dataset.sample || ""));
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
