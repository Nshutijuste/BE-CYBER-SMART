const hostEl = document.getElementById("current-host");
const noteEl = document.getElementById("site-note");
const pillEl = document.getElementById("status-pill");
const toggleBtn = document.getElementById("toggle-protection");
const optionsBtn = document.getElementById("open-options");

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const stored = await chrome.storage.local.get(["protectionEnabled"]);
  const enabled = stored.protectionEnabled !== false;

  toggleBtn.textContent = enabled ? "Protection: ON" : "Protection: OFF";

  if (tab?.url) {
    try {
      const parsed = new URL(tab.url);
      hostEl.textContent = parsed.hostname || parsed.protocol;
      if (!enabled) {
        pillEl.textContent = "Paused";
        pillEl.className = "pill pill-warn";
        noteEl.textContent = "Protection is paused. Click Protection: OFF to re-enable.";
      } else if (parsed.protocol === "http:" && !["localhost", "127.0.0.1"].includes(parsed.hostname)) {
        pillEl.textContent = "Unencrypted";
        pillEl.className = "pill pill-warn";
        noteEl.textContent = "This page uses unencrypted HTTP. Avoid entering passwords or MoMo PINs.";
      } else {
        pillEl.textContent = "Protected";
        pillEl.className = "pill pill-safe";
        noteEl.textContent = "Encrypted connection & BeCyberSmart MV3 guard active.";
      }
    } catch {
      hostEl.textContent = "Browser internal page";
    }
  }
}

toggleBtn.addEventListener("click", async () => {
  const stored = await chrome.storage.local.get(["protectionEnabled"]);
  const next = stored.protectionEnabled === false;
  await chrome.storage.local.set({ protectionEnabled: next });
  await init();
});

optionsBtn.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

void init();
