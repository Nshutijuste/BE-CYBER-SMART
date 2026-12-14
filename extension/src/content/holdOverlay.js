/**
 * BeCyberSmart Safeguard — Executive Adaptive Light/Dark Preventive Hold Overlay (w15-4)
 *
 * Uses isolated Shadow DOM + pure DOM/SVG APIs (zero innerHTML) so hostile page scripts/CSS
 * cannot spoof or tamper with the warning. Automatically matches system Light or Dark mode
 * (`prefers-color-scheme`) with high-contrast legible typography and supports EN / RW / FR.
 */

(() => {
  const ns = (globalThis.__BCS_GUARDS__ = globalThis.__BCS_GUARDS__ || {});
  const OVERLAY_ID = "bcs-safeguard-hold-overlay-host";
  const SVG_NS = "http://www.w3.org/2000/svg";

  const COPY = {
    en: {
      badge: "HIGH-RISK THREAT BLOCKED",
      title: "Are you aware? This page shows active attack signals.",
      sub: "Entering your MoMo PIN, OTP, card details, or password here could compromise your account.",
      evidenceLabel: "Why BeCyberSmart paused this page",
      leave: "Leave Safely →",
      logout: "Force-Logout & Wipe",
      proceed: "I understand the risk — continue anyway",
      cleared: "Local session & cookies wiped. Redirecting to safety…",
    },
    rw: {
      badge: "IGITERO CYAHAGARITSWE",
      title: "Wari ubizi? Uru rubuga rufite ibimenyetso by'igitero.",
      sub: "Gushyiramo PIN ya MoMo, OTP, cyangwa ijambobanga hano bishobora gutuma wibwa konti yawe.",
      evidenceLabel: "Impamvu BeCyberSmart yahagaritse uru rubuga",
      leave: "Sohoka Mu Mutekano →",
      logout: "Funga Konti & Siba",
      proceed: "Ndabyumva — komeza nubwo hari akaga",
      cleared: "Amakuru y'uru rubuga yasibwe. Uri kujyanwa mu mutekano…",
    },
    fr: {
      badge: "MENACE CRITIQUE BLOQUÉE",
      title: "Le saviez-vous ? Cette page présente des signaux d'attaque.",
      sub: "Saisir votre code PIN MoMo, OTP ou mot de passe ici risque de compromettre votre compte.",
      evidenceLabel: "Pourquoi BeCyberSmart a suspendu cette page",
      leave: "Quitter en Sécurité →",
      logout: "Déconnexion & Effacement",
      proceed: "Je comprends le risque — continuer quand même",
      cleared: "Stockage local et cookies effacés. Redirection sécurisée…",
    },
  };

  function wipeOriginClientState() {
    try {
      window.localStorage.clear();
    } catch {
      // ignore
    }
    try {
      window.sessionStorage.clear();
    } catch {
      // ignore
    }
    try {
      const cookies = document.cookie ? document.cookie.split(";") : [];
      for (const raw of cookies) {
        const name = raw.split("=")[0].trim();
        if (!name) continue;
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/;`;
      }
    } catch {
      // ignore
    }
  }

  function createShieldAlertSvg() {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "26");
    svg.setAttribute("height", "26");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "#ffffff");
    svg.setAttribute("stroke-width", "2.1");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");

    const shield = document.createElementNS(SVG_NS, "path");
    shield.setAttribute("d", "M12 2.5L4 6v5.5c0 5.1 3.4 9.7 8 11 4.6-1.3 8-5.9 8-11V6l-8-3.5z");
    const line = document.createElementNS(SVG_NS, "line");
    line.setAttribute("x1", "12");
    line.setAttribute("y1", "8.2");
    line.setAttribute("x2", "12");
    line.setAttribute("y2", "12.8");
    const dot = document.createElementNS(SVG_NS, "circle");
    dot.setAttribute("cx", "12");
    dot.setAttribute("cy", "16.2");
    dot.setAttribute("r", "0.9");
    dot.setAttribute("fill", "#ffffff");

    svg.append(shield, line, dot);
    return svg;
  }

  function showPreventiveHoldOverlay(reasons = [], lang = "en") {
    if (document.getElementById(OVERLAY_ID)) return;
    const t = COPY[lang] || COPY.en;

    const host = document.createElement("div");
    host.id = OVERLAY_ID;
    host.style.position = "fixed";
    host.style.inset = "0";
    host.style.zIndex = "2147483647";

    const shadow = host.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = `
      :host {
        --bg-backdrop: radial-gradient(circle at top center, rgba(185, 28, 28, 0.32), rgba(2, 8, 23, 0.94) 68%);
        --card-bg: linear-gradient(165deg, #091a3c 0%, #030b1c 100%);
        --card-border: rgba(96, 165, 250, 0.30);
        --topbar-bg: rgba(3, 11, 28, 0.85);
        --topbar-border: rgba(96, 165, 250, 0.22);
        --title-color: #ffffff;
        --sub-color: #dbeafe;
        --label-color: #93c5fd;
        --brand-cyber: #ffffff;
        --brand-smart: #22c55e;
        --url-bg: #020817;
        --url-border: rgba(248, 113, 113, 0.45);
        --url-text: #fecaca;
        --ev-bg: rgba(15, 23, 42, 0.92);
        --ev-border: rgba(148, 163, 184, 0.24);
        --ev-text: #f8fafc;
        --badge-bg: rgba(239, 68, 68, 0.20);
        --badge-border: #f87171;
        --badge-text: #fecaca;
        --proceed-text: #cbd5e1;
        --proceed-border: rgba(148, 163, 184, 0.35);
        --shadow: 0 30px 75px rgba(0, 0, 0, 0.72);
      }

      @media (prefers-color-scheme: light) {
        :host {
          --bg-backdrop: radial-gradient(circle at top center, rgba(220, 38, 38, 0.16), rgba(15, 23, 42, 0.62) 70%);
          --card-bg: linear-gradient(180deg, #ffffff 0%, #f8fbff 100%);
          --card-border: #cbd5e1;
          --topbar-bg: #ffffff;
          --topbar-border: #e2e8f0;
          --title-color: #0b1c3d;
          --sub-color: #334155;
          --label-color: #00357a;
          --brand-cyber: #0f172a;
          --brand-smart: #0066ff;
          --url-bg: #fef2f2;
          --url-border: #fca5a5;
          --url-text: #991b1b;
          --ev-bg: #ffffff;
          --ev-border: #e2e8f0;
          --ev-text: #0f172a;
          --badge-bg: #fef2f2;
          --badge-border: #ef4444;
          --badge-text: #b91c1c;
          --proceed-text: #475569;
          --proceed-border: #cbd5e1;
          --shadow: 0 28px 65px rgba(15, 23, 42, 0.30);
        }
      }

      @keyframes bcsPulse {
        0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(229, 57, 53, 0.48); }
        50% { transform: scale(1.05); box-shadow: 0 0 0 12px rgba(229, 57, 53, 0); }
      }
      * { box-sizing: border-box; }
      .backdrop {
        position: fixed; inset: 0;
        background: var(--bg-backdrop);
        backdrop-filter: blur(12px);
        display: flex; align-items: center; justify-content: center;
        padding: 20px;
        font-family: Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      }
      .card {
        width: 100%; max-width: 560px;
        background: var(--card-bg);
        border: 1px solid var(--card-border);
        border-radius: 18px;
        overflow: hidden;
        box-shadow: var(--shadow);
      }
      .accent-strip {
        height: 4px;
        background: linear-gradient(90deg, #e53935 0%, #f5820d 50%, #0066ff 100%);
      }
      .topbar {
        display: flex; align-items: center; justify-content: space-between; gap: 12px;
        padding: 14px 22px;
        background: var(--topbar-bg);
        border-bottom: 1px solid var(--topbar-border);
      }
      .brand-wrap { display: flex; align-items: center; gap: 9px; }
      .brand-logo { width: 28px; height: 28px; object-fit: contain; }
      .brand { font-size: 15px; font-weight: 800; letter-spacing: -0.02em; }
      .brand-be { color: #16a34a; font-style: italic; font-size: 13px; margin-right: 1px; }
      .brand-cyber { color: var(--brand-cyber); }
      .brand-smart { color: var(--brand-smart); }
      .badge {
        background: var(--badge-bg);
        border: 1px solid var(--badge-border);
        color: var(--badge-text);
        font-size: 10.5px; font-weight: 800; letter-spacing: 0.05em;
        padding: 4px 11px; border-radius: 99px;
      }
      .body { padding: 24px 24px 22px 24px; }
      .hero { display: flex; align-items: flex-start; gap: 15px; margin-bottom: 16px; }
      .orb {
        flex: none; width: 52px; height: 52px; border-radius: 14px;
        background: linear-gradient(135deg, #b91c1c, #ef4444);
        display: flex; align-items: center; justify-content: center;
        animation: bcsPulse 2.2s infinite;
      }
      h2 {
        margin: 0 0 6px 0;
        font-size: 18px; font-weight: 800; line-height: 1.3;
        color: var(--title-color);
      }
      .sub {
        margin: 0;
        font-size: 13px; font-weight: 500; line-height: 1.5;
        color: var(--sub-color);
      }
      .url-pill {
        background: var(--url-bg);
        border: 1px solid var(--url-border);
        border-radius: 10px;
        padding: 10px 13px;
        font-family: ui-monospace, SFMono-Regular, monospace;
        font-size: 12px; font-weight: 600;
        color: var(--url-text);
        word-break: break-all;
        margin-bottom: 16px;
      }
      .ev-label {
        font-size: 11px; font-weight: 800; text-transform: uppercase;
        letter-spacing: 0.06em; color: var(--label-color);
        margin-bottom: 8px;
      }
      .evidence-list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 20px; }
      .evidence-item {
        background: var(--ev-bg);
        border: 1px solid var(--ev-border);
        border-left: 4px solid #e53935;
        border-radius: 9px;
        padding: 11px 13px;
        font-size: 13px; font-weight: 500;
        color: var(--ev-text);
        line-height: 1.45;
      }
      .btn-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px; }
      button {
        border: 0; border-radius: 10px; padding: 13px 16px;
        font-size: 13.5px; font-weight: 700; cursor: pointer;
        transition: opacity 0.15s ease, transform 0.1s ease;
      }
      button:hover { opacity: 0.94; transform: translateY(-1px); }
      .btn-safe {
        background: linear-gradient(90deg, #00357a, #0066ff);
        color: #ffffff;
        box-shadow: 0 8px 20px rgba(0, 102, 255, 0.30);
      }
      .btn-logout {
        background: linear-gradient(90deg, #b91c1c, #ef4444);
        color: #ffffff;
        box-shadow: 0 8px 18px rgba(229, 57, 53, 0.25);
      }
      .btn-proceed {
        width: 100%;
        background: transparent;
        color: var(--proceed-text);
        font-size: 12.5px; font-weight: 600;
        border: 1px solid var(--proceed-border);
        padding: 10px 12px;
      }
    `;

    const backdrop = document.createElement("div");
    backdrop.className = "backdrop";

    const card = document.createElement("div");
    card.className = "card";

    const strip = document.createElement("div");
    strip.className = "accent-strip";

    const topbar = document.createElement("div");
    topbar.className = "topbar";

    const brandWrap = document.createElement("div");
    brandWrap.className = "brand-wrap";

    try {
      const logoImg = document.createElement("img");
      logoImg.className = "brand-logo";
      logoImg.src = chrome.runtime.getURL("icons/icon-128.png");
      logoImg.alt = "BeCyberSmart";
      brandWrap.appendChild(logoImg);
    } catch {
      // ignore if extension context unavailable
    }

    const brand = document.createElement("div");
    brand.className = "brand";
    const sBe = document.createElement("span");
    sBe.className = "brand-be";
    sBe.textContent = "Be";
    const sCyber = document.createElement("span");
    sCyber.className = "brand-cyber";
    sCyber.textContent = "Cyber";
    const sSmart = document.createElement("span");
    sSmart.className = "brand-smart";
    sSmart.textContent = "Smart";
    brand.append(sBe, sCyber, sSmart);
    brandWrap.appendChild(brand);

    const badge = document.createElement("div");
    badge.className = "badge";
    badge.textContent = t.badge;

    topbar.append(brandWrap, badge);

    const body = document.createElement("div");
    body.className = "body";

    const hero = document.createElement("div");
    hero.className = "hero";

    const orb = document.createElement("div");
    orb.className = "orb";
    orb.appendChild(createShieldAlertSvg());

    const heroTxt = document.createElement("div");
    const title = document.createElement("h2");
    title.textContent = t.title;
    const sub = document.createElement("p");
    sub.className = "sub";
    sub.textContent = t.sub;
    heroTxt.append(title, sub);
    hero.append(orb, heroTxt);

    const urlPill = document.createElement("div");
    urlPill.className = "url-pill";
    urlPill.textContent = window.location.href;

    const evLabel = document.createElement("div");
    evLabel.className = "ev-label";
    evLabel.textContent = t.evidenceLabel;

    const evidenceList = document.createElement("div");
    evidenceList.className = "evidence-list";
    const items =
      reasons.length > 0 ? reasons : ["High-risk phishing or client-side tampering detected."];
    for (const reason of items.slice(0, 5)) {
      const row = document.createElement("div");
      row.className = "evidence-item";
      row.textContent = String(reason);
      evidenceList.appendChild(row);
    }

    const btnRow = document.createElement("div");
    btnRow.className = "btn-row";

    const leaveBtn = document.createElement("button");
    leaveBtn.type = "button";
    leaveBtn.className = "btn-safe";
    leaveBtn.textContent = t.leave;
    leaveBtn.addEventListener("click", () => {
      if (window.history.length > 1) {
        window.history.back();
      } else {
        window.location.replace("about:blank");
      }
    });

    const logoutBtn = document.createElement("button");
    logoutBtn.type = "button";
    logoutBtn.className = "btn-logout";
    logoutBtn.textContent = t.logout;
    logoutBtn.addEventListener("click", () => {
      wipeOriginClientState();
      try {
        chrome.runtime.sendMessage({
          type: "BCS_FORCE_LOGOUT",
          origin: window.location.origin,
          hostname: window.location.hostname,
        });
      } catch {
        // ignore if context reloaded
      }
      title.textContent = t.cleared;
      setTimeout(() => {
        window.location.replace("about:blank");
      }, 600);
    });

    btnRow.append(leaveBtn, logoutBtn);

    const proceedBtn = document.createElement("button");
    proceedBtn.type = "button";
    proceedBtn.className = "btn-proceed";
    proceedBtn.textContent = t.proceed;
    proceedBtn.addEventListener("click", () => {
      host.remove();
    });

    body.append(hero, urlPill, evLabel, evidenceList, btnRow, proceedBtn);
    card.append(strip, topbar, body);
    backdrop.appendChild(card);
    shadow.append(style, backdrop);
    document.documentElement.appendChild(host);
  }

  ns.showPreventiveHoldOverlay = showPreventiveHoldOverlay;
  ns.wipeOriginClientState = wipeOriginClientState;
})();
