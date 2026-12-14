export type Lang = "en" | "rw" | "fr";

export const TRANSLATIONS: Record<
  Lang,
  {
    appTitle: string;
    subtitle: string;
    tabGuard: string;
    tabReport: string;
    tabAlerts: string;
    smsTitle: string;
    smsPlaceholder: string;
    analyzeBtn: string;
    linkTitle: string;
    linkPlaceholder: string;
    checkLinkBtn: string;
    ussdTitle: string;
    ussdPlaceholder: string;
    checkUssdBtn: string;
    reportTitle: string;
    reportSub: string;
    reportCategory: string;
    reportTarget: string;
    reportDesc: string;
    submitReport: string;
    reportSuccess: string;
    alertsTitle: string;
    refreshAlerts: string;
    noAlerts: string;
    emergencyTitle: string;
    emergencyNote: string;
  }
> = {
  en: {
    appTitle: "BeCyberSmart Mobile",
    subtitle: "MoMo Scam, VirusTotal Link & USSD Shield",
    tabGuard: "Safeguard",
    tabReport: "Report Scam",
    tabAlerts: "Alerts & Help",
    smsTitle: "Check Suspicious SMS / WhatsApp Message",
    smsPlaceholder: "Paste suspicious MoMo, bank, or link message…",
    analyzeBtn: "Analyze Offline (<5ms)",
    linkTitle: "Live URL & Official Sender Check (VirusTotal)",
    linkPlaceholder: "https://... or sender (e.g. bk.rw, MTN MoMo)",
    checkLinkBtn: "Verify Live",
    ussdTitle: "USSD Code Safety Guard",
    ussdPlaceholder: "Enter USSD code (e.g. *182# or *21*...#)",
    checkUssdBtn: "Check USSD",
    reportTitle: "Report a Scam (Encrypted)",
    reportSub: "Submitted anonymously to BeCyberSmart analysts & encrypted with AES-256-GCM.",
    reportCategory: "Scam Type",
    reportTarget: "Suspect phone number, URL, or sender name",
    reportDesc: "Describe what happened (never include your PIN or password)…",
    submitReport: "Submit Encrypted Report",
    reportSuccess: "Report submitted safely! Thank you for protecting others.",
    alertsTitle: "Live Verified Community Alerts",
    refreshAlerts: "Refresh",
    noAlerts: "No active community alerts right now.",
    emergencyTitle: "Rwanda Cyber Emergency Contacts (Tap to Call)",
    emergencyNote: "Never share your MoMo PIN, OTP, or banking password with anyone.",
  },
  rw: {
    appTitle: "BeCyberSmart Telefone",
    subtitle: "Uburinzi bwa MoMo, Imirongo na USSD",
    tabGuard: "Uburinzi",
    tabReport: "Tanga Raporo",
    tabAlerts: "Impuruza",
    smsTitle: "Suzuma Ubutumwa bwa SMS / WhatsApp",
    smsPlaceholder: "Shyiramo ubutumwa ukeka ko ari uburiganya…",
    analyzeBtn: "Suzuma Ako Kanya",
    linkTitle: "Suzuma Umurongo Cyangwa Uwohereza",
    linkPlaceholder: "https://... cyangwa izina (urugero: bk.rw)",
    checkLinkBtn: "Suzuma Kuri Murandasi",
    ussdTitle: "Uburinzi bw'Imibare ya USSD",
    ussdPlaceholder: "Andika USSD (urugero: *182# cyangwa *21*...#)",
    checkUssdBtn: "Suzuma USSD",
    reportTitle: "Tanga Raporo y'Uburiganya",
    reportSub: "Yoherezwa mu ibanga kandi ibikwa irinzwe na AES-256-GCM.",
    reportCategory: "Ubwoko bw'Uburiganya",
    reportTarget: "Nimero, umurongo, cyangwa izina ry'uwakwandikiye",
    reportDesc: "Sobanura ibyabaye (ntushyiremo PIN cyangwa ijambobanga)…",
    submitReport: "Ohereza Raporo",
    reportSuccess: "Raporo yakiriwe neza! Urakoze gufasha abandi kwirinda.",
    alertsTitle: "Impuruza Zemejwe mu Banyarwanda",
    refreshAlerts: "Vugurura",
    noAlerts: "Nta mpuruza nshya zihari ubu.",
    emergencyTitle: "Nimero z'Ubutabazi mu Rwanda (Kanda uhamagare)",
    emergencyNote: "Ntukigera uha undi muntu PIN ya MoMo cyangwa OTP.",
  },
  fr: {
    appTitle: "BeCyberSmart Mobile",
    subtitle: "Protection MoMo, Liens VirusTotal & USSD",
    tabGuard: "Protection",
    tabReport: "Signaler",
    tabAlerts: "Alertes & Aide",
    smsTitle: "Analyser un SMS / Message WhatsApp Suspect",
    smsPlaceholder: "Collez le message MoMo, bancaire ou le lien suspect…",
    analyzeBtn: "Analyser Hors-Ligne",
    linkTitle: "Vérification Lien & Expéditeur (VirusTotal)",
    linkPlaceholder: "https://... ou expéditeur (ex. bk.rw, MTN MoMo)",
    checkLinkBtn: "Vérifier en Direct",
    ussdTitle: "Garde de Sécurité USSD",
    ussdPlaceholder: "Entrez le code USSD (ex. *182# ou *21*...#)",
    checkUssdBtn: "Vérifier USSD",
    reportTitle: "Signaler une Arnaque (Chiffré)",
    reportSub: "Envoyé anonymement aux analystes BeCyberSmart et chiffré en AES-256-GCM.",
    reportCategory: "Type d'Arnaque",
    reportTarget: "Numéro suspect, URL ou nom de l'expéditeur",
    reportDesc: "Décrivez ce qui s'est passé (n'incluez jamais votre PIN)…",
    submitReport: "Envoyer le Signalement",
    reportSuccess: "Signalement envoyé ! Merci de protéger la communauté.",
    alertsTitle: "Alertes Communautaires Vérifiées",
    refreshAlerts: "Actualiser",
    noAlerts: "Aucune alerte active pour le moment.",
    emergencyTitle: "Contacts d'Urgence Cyber au Rwanda (Appuyer pour appeler)",
    emergencyNote: "Ne partagez jamais votre code PIN MoMo, OTP ou mot de passe bancaire.",
  },
};
