/**
 * BeCyberSmart Safeguard — Signature Preventive Hold Overlay & Force-Logout (w15-4)
 *
 * Uses isolated Shadow DOM + pure DOM APIs (zero innerHTML) so hostile page scripts/CSS
 * cannot spoof, hide, or style-inject into the warning. Supports EN / RW / FR.
 */

(() => {
  const ns = (globalThis.__BCS_GUARDS__ = globalThis.__BCS_GUARDS__ || {});
  const OVERLAY_ID = "bcs-safeguard-hold-overlay-host";

  const COPY = {
    en: {
      brand: "BeCyberSmart Safeguard",
      badge: "CRITICAL THREAT INTERCEPTED",
      title: "Are you aware? This page shows high-risk attack signals.",
      sub: "Entering your MoMo PIN, OTP, card details, or password here could compromise your account.",
      leave: "Leave Safely (Recommended) →",
      logout: "Force-Logout & Wipe Local Session",
      proceed: "I understand the risk — continue anyway",
      cleared: "Local session storage & cookies wiped. Redirecting to safety…",
    },
    rw: {
      brand: "BeCyberSmart Safeguard",
      badge: "AKAGA GAKOMEYE KAHAGARITSWE",
      title: "Wari ubizi? Uru rubuga rufite ibimenyetso by'igitero.",
      sub: "Gushyiramo PIN ya MoMo, OTP, cyangwa ijambobanga hano bishobora gutuma wibwa konti yawe.",
      leave: "Sohoka Mu Mutekano (Birasabwa) →",
      logout: "Funga Konti & Siba Amakuru Yose",
      proceed: "Ndabyumva — komeza nubwo hari akaga",
      cleared: "Amakuru y'uru rubuga yasibwe. Uri kujyanwa mu mutekano…",
    },
    fr: {
      brand: "BeCyberSmart Safeguard",
      badge: "MENACE CRITIQUE INTERCEPTÉE",
      title: "Le saviez-vous ? Cette page présente des signaux d'attaque.",
      sub: "Saisir votre code PIN MoMo, OTP ou mot de passe ici risque de compromettre votre compte.",
      leave: "Quitter en Sécurité (Recommandé) →",
      logout: "Déconnexion Forcée & Effacement",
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
      @keyframes bcsPulse {
        0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(229, 57, 53, 0.55); }
        50% { transform: scale(1.06); box-shadow: 0 0 0 14px rgba(229, 57, 53, 0); }
      }
      * { box-sizing: border-box; }
      .backdrop {
        position: fixed; inset: 0;
        background: radial-gradient(circle at top center, rgba(127, 29, 29, 0.45), rgba(2, 8, 23, 0.96) 65%);
        backdrop-filter: blur(10px);
        display: flex; align-items: center; justify-content: center;
        padding: 20px;
        font-family: Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
        color: #f8fafc;
      }
      .card {
        width: 100%; max-width: 540px;
        background: linear-gradient(160deg, #081736 0%, #030b1c 100%);
        border: 1px solid rgba(239, 68, 68, 0.5);
        border-radius: 16px;
        overflow: hidden;
        box-shadow: 0 28px 70px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(56, 139, 253, 0.2);
      }
      .topbar {
        display: flex; align-items: center; justify-content: space-between;
        padding: 14px 20px;
        background: linear-gradient(90deg, #030b1c, #071b44);
        border-bottom: 1px solid rgba(56, 139, 253, 0.22);
      }
      .brand-wrap { display: flex; align-items: center; gap: 10px; }
      .brand-logo {
        width: 30px; height: 30px; border-radius: 8px;
        background: #ffffff; padding: 3px; object-fit: contain;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
      }
      .brand { font-size: 14px; font-weight: 800; letter-spacing: -0.01em; color: #f8fafc; }
      .brand-be { color: #22c55e; font-style: italic; font-size: 12px; margin-right: 1px; }
      .brand-smart { color: #22c55e; }
      .badge {
        background: rgba(229, 57, 53, 0.18);
        border: 1px solid #ef4444;
        color: #fca5a5;
        font-size: 10px; font-weight: 800; letter-spacing: 0.06em;
        padding: 4px 10px; border-radius: 99px;
      }
      .body { padding: 22px 22px 20px 22px; }
      .hero { display: flex; align-items: center; gap: 14px; margin-bottom: 14px; }
      .orb {
        flex: none; width: 52px; height: 52px; border-radius: 14px;
        background: linear-gradient(135deg, #b91c1c, #ef4444);
        display: flex; align-items: center; justify-content: center;
        font-size: 24px; font-weight: 900; color: #fff;
        animation: bcsPulse 2s infinite;
      }
      h2 { margin: 0 0 4px 0; font-size: 17px; line-height: 1.3; color: #ffffff; }
      .sub { margin: 0; font-size: 12.5px; color: #94a3b8; line-height: 1.45; }
      .url-pill {
        background: #020817;
        border: 1px solid rgba(239, 68, 68, 0.35);
        border-radius: 10px;
        padding: 9px 12px;
        font-family: ui-monospace, SFMono-Regular, monospace;
        font-size: 11.5px;
        color: #fca5a5;
        word-break: break-all;
        margin-bottom: 14px;
      }
      .evidence-list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 18px; }
      .evidence-item {
        background: rgba(15, 23, 42, 0.8);
        border: 1px solid rgba(148, 163, 184, 0.18);
        border-left: 3px solid #ef4444;
        border-radius: 8px;
        padding: 9px 12px;
        font-size: 12.5px;
        color: #e2e8f0;
        line-height: 1.4;
      }
      .actions { display: flex; flex-direction: column; gap: 9px; }
      button {
        border: 0; border-radius: 10px; padding: 12px 16px;
        font-size: 13.5px; font-weight: 700; cursor: pointer;
        transition: opacity 0.15s ease, transform 0.1s ease;
      }
      button:hover { opacity: 0.94; }
      .btn-safe {
        background: linear-gradient(90deg, #00357a, #0066ff);
        color: #ffffff;
        box-shadow: 0 8px 20px rgba(0, 102, 255, 0.35);
      }
      .btn-logout {
        background: linear-gradient(90deg, #991b1b, #e53935);
        color: #ffffff;
      }
      .btn-proceed {
        background: transparent;
        color: #94a3b8;
        font-size: 12px;
        font-weight: 600;
        border: 1px solid rgba(148, 163, 184, 0.25);
        padding: 9px 12px;
      }
    `;

    const backdrop = document.createElement("div");
    backdrop.className = "backdrop";

    const card = document.createElement("div");
    card.className = "card";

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
    orb.textContent = "!";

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

    const actions = document.createElement("div");
    actions.className = "actions";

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

    const proceedBtn = document.createElement("button");
    proceedBtn.type = "button";
    proceedBtn.className = "btn-proceed";
    proceedBtn.textContent = t.proceed;
    proceedBtn.addEventListener("click", () => {
      host.remove();
    });

    actions.append(leaveBtn, logoutBtn, proceedBtn);
    body.append(hero, urlPill, evidenceList, actions);
    card.append(topbar, body);
    backdrop.appendChild(card);
    shadow.append(style, backdrop);
    document.documentElement.appendChild(host);
  }

  ns.showPreventiveHoldOverlay = showPreventiveHoldOverlay;
  ns.wipeOriginClientState = wipeOriginClientState;
})();
