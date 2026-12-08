/**
 * BeCyberSmart Safeguard — "Are You Aware?" Preventive Hold Overlay & Force-Logout (w15-4)
 *
 * Uses closed/isolated Shadow DOM + pure DOM APIs (zero innerHTML) so hostile page
 * scripts/CSS cannot spoof or hide the warning. Supports EN / RW / FR.
 */

(() => {
  const ns = (globalThis.__BCS_GUARDS__ = globalThis.__BCS_GUARDS__ || {});
  const OVERLAY_ID = "bcs-safeguard-hold-overlay-host";

  const COPY = {
    en: {
      badge: "BeCyberSmart Preventive Hold",
      title: "Are you aware? This page shows high-risk security signals.",
      leave: "Leave Safely (Recommended)",
      logout: "Force-Logout & Wipe Session",
      proceed: "I Understand — Proceed Anyway",
      cleared: "Local session storage & cookies wiped. Redirecting to safety…",
    },
    rw: {
      badge: "Uburinzi bwa BeCyberSmart",
      title: "Wari ubizi? Uru rubuga rufite ibimenyetso by'akaga gakomeye.",
      leave: "Sohoka Mu Mutekano (Birasabwa)",
      logout: "Funga Konti & Siba Amakuru",
      proceed: "Ndabyumva — Komeza",
      cleared: "Amakuru y'uru rubuga yasibwe. Uri kujyanwa aho ufite umutekano…",
    },
    fr: {
      badge: "Protection Préventive BeCyberSmart",
      title: "Le saviez-vous ? Cette page présente des signaux de risque élevé.",
      leave: "Quitter en Sécurité (Recommandé)",
      logout: "Déconnexion Forcée & Effacement",
      proceed: "Je Comprends — Continuer",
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
      .backdrop {
        position: fixed; inset: 0;
        background: rgba(3, 11, 28, 0.92);
        display: flex; align-items: center; justify-content: center;
        padding: 20px; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
        color: #f8fafc;
      }
      .card {
        width: 100%; max-width: 520px;
        background: #081736; border: 1px solid #1e3a8a;
        border-radius: 8px; padding: 24px;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
      }
      .badge {
        display: inline-block; background: #e53935; color: #fff;
        font-size: 11px; font-weight: 700; letter-spacing: 0.05em;
        text-transform: uppercase; padding: 4px 10px; border-radius: 6px;
        margin-bottom: 12px;
      }
      h2 { margin: 0 0 10px 0; font-size: 18px; line-height: 1.35; }
      .host { font-family: ui-monospace, monospace; font-size: 12px; color: #93c5fd; margin-bottom: 14px; }
      ul { margin: 0 0 18px 0; padding-left: 18px; color: #e2e8f0; font-size: 13px; line-height: 1.5; }
      li { margin-bottom: 6px; }
      .actions { display: flex; flex-direction: column; gap: 8px; }
      button {
        border: 0; border-radius: 8px; padding: 11px 14px;
        font-size: 13px; font-weight: 600; cursor: pointer;
      }
      .btn-safe { background: linear-gradient(90deg, #00357a, #0066ff); color: #fff; }
      .btn-logout { background: #e53935; color: #fff; }
      .btn-proceed { background: transparent; color: #94a3b8; border: 1px solid #334155; }
    `;

    const backdrop = document.createElement("div");
    backdrop.className = "backdrop";

    const card = document.createElement("div");
    card.className = "card";

    const badge = document.createElement("div");
    badge.className = "badge";
    badge.textContent = t.badge;

    const title = document.createElement("h2");
    title.textContent = t.title;

    const hostLine = document.createElement("div");
    hostLine.className = "host";
    hostLine.textContent = window.location.href;

    const list = document.createElement("ul");
    const items = reasons.length > 0 ? reasons : ["High-risk phishing or client-side tampering detected."];
    for (const reason of items.slice(0, 6)) {
      const li = document.createElement("li");
      li.textContent = String(reason);
      list.appendChild(li);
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
    card.append(badge, title, hostLine, list, actions);
    backdrop.appendChild(card);
    shadow.append(style, backdrop);
    document.documentElement.appendChild(host);
  }

  ns.showPreventiveHoldOverlay = showPreventiveHoldOverlay;
  ns.wipeOriginClientState = wipeOriginClientState;
})();
