/**
 * BeCyberSmart Safeguard — Always-On Site Safety Pill (Green = Safe, Amber = Caution, Red = Harmful)
 *
 * Isolated Shadow DOM widget (zero innerHTML, pure DOM APIs) with automatic Light/Dark mode
 * and EN / RW / FR labels. Compact, non-intrusive bottom-right pill with 1-click details & dismiss.
 */

(() => {
  const ns = (globalThis.__BCS_GUARDS__ = globalThis.__BCS_GUARDS__ || {});
  const PILL_HOST_ID = "bcs-safeguard-status-pill-host";

  const LABELS = {
    en: {
      safe: "Site Safe",
      warn: "Caution",
      danger: "Harmful Site",
      safeDetail: "Encrypted HTTPS & BeCyberSmart threat checks passed.",
    },
    rw: {
      safe: "Urubuga Rurarinzwe",
      warn: "Witonde",
      danger: "Urubuga Rufite Akaga",
      safeDetail: "HTTPS n'uburinzi bwa BeCyberSmart bimeze neza.",
    },
    fr: {
      safe: "Site Sûr",
      warn: "Prudence",
      danger: "Site Dangereux",
      safeDetail: "Connexion HTTPS & vérifications BeCyberSmart validées.",
    },
  };

  function showSiteStatusPill(level = "safe", reasons = [], lang = "en") {
    const existing = document.getElementById(PILL_HOST_ID);
    if (existing) existing.remove();

    const cleanLevel = level === "danger" ? "danger" : level === "warn" ? "warn" : "safe";
    const t = LABELS[lang] || LABELS.en;

    const host = document.createElement("div");
    host.id = PILL_HOST_ID;
    host.style.position = "fixed";
    host.style.right = "16px";
    host.style.bottom = "16px";
    host.style.zIndex = "2147483646";

    const shadow = host.attachShadow({ mode: "open" });

    const colorMap = {
      safe: { bg: "#16a34a", border: "#22c55e", softDark: "rgba(5, 46, 22, 0.94)", softLight: "#ecfdf5", txtLight: "#14532d" },
      warn: { bg: "#f5820d", border: "#fb923c", softDark: "rgba(67, 20, 7, 0.94)", softLight: "#fff7ed", txtLight: "#7c2d12" },
      danger: { bg: "#e53935", border: "#f87171", softDark: "rgba(69, 10, 10, 0.96)", softLight: "#fef2f2", txtLight: "#7f1d1d" },
    }[cleanLevel];

    const style = document.createElement("style");
    style.textContent = `
      :host {
        --pill-bg: ${colorMap.softDark};
        --pill-border: ${colorMap.border};
        --pill-text: #ffffff;
        --detail-bg: #081736;
        --detail-text: #e2e8f0;
        --detail-border: rgba(96, 165, 250, 0.35);
      }
      @media (prefers-color-scheme: light) {
        :host {
          --pill-bg: ${colorMap.softLight};
          --pill-border: ${colorMap.bg};
          --pill-text: ${colorMap.txtLight};
          --detail-bg: #ffffff;
          --detail-text: #0f172a;
          --detail-border: #cbd5e1;
        }
      }
      * { box-sizing: border-box; }
      .wrap {
        font-family: Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
        display: flex; flex-direction: column; align-items: flex-end; gap: 6px;
      }
      .pill {
        display: flex; align-items: center; gap: 8px;
        background: var(--pill-bg);
        border: 1.5px solid var(--pill-border);
        color: var(--pill-text);
        border-radius: 999px;
        padding: 6px 11px 6px 8px;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
        cursor: pointer;
        user-select: none;
        backdrop-filter: blur(8px);
        transition: transform 0.12s ease;
      }
      .pill:hover { transform: translateY(-1px); }
      .logo { width: 18px; height: 18px; object-fit: contain; }
      .dot {
        width: 9px; height: 9px; border-radius: 50%;
        background: ${colorMap.bg};
        box-shadow: 0 0 0 3px ${colorMap.bg}33;
      }
      .label { font-size: 12px; font-weight: 800; letter-spacing: 0.01em; }
      .close {
        border: 0; background: transparent; color: var(--pill-text);
        opacity: 0.7; font-size: 14px; font-weight: 700; cursor: pointer;
        padding: 0 2px 0 4px; line-height: 1;
      }
      .close:hover { opacity: 1; }
      .detail {
        display: none;
        max-width: 280px;
        background: var(--detail-bg);
        border: 1px solid var(--detail-border);
        border-left: 4px solid ${colorMap.bg};
        color: var(--detail-text);
        border-radius: 10px;
        padding: 10px 12px;
        font-size: 12px;
        line-height: 1.45;
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.35);
      }
      .detail.open { display: block; }
    `;

    const wrap = document.createElement("div");
    wrap.className = "wrap";

    const detail = document.createElement("div");
    detail.className = "detail";
    detail.textContent =
      reasons && reasons.length > 0 ? reasons.join(" ") : t.safeDetail;

    const pill = document.createElement("div");
    pill.className = "pill";

    try {
      const logo = document.createElement("img");
      logo.className = "logo";
      logo.src = chrome.runtime.getURL("icons/icon-128.png");
      logo.alt = "BeCyberSmart";
      pill.appendChild(logo);
    } catch {
      // ignore
    }

    const dot = document.createElement("span");
    dot.className = "dot";

    const label = document.createElement("span");
    label.className = "label";
    label.textContent = t[cleanLevel];

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "close";
    closeBtn.setAttribute("aria-label", "Hide badge");
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      host.remove();
    });

    pill.addEventListener("click", () => {
      detail.classList.toggle("open");
    });

    pill.append(dot, label, closeBtn);
    wrap.append(detail, pill);
    shadow.append(style, wrap);
    document.documentElement.appendChild(host);
  }

  ns.showSiteStatusPill = showSiteStatusPill;
})();
