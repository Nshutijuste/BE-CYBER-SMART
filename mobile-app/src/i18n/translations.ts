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
    shieldsProtected: string;
    shieldsAttention: string;
    shieldsThreat: string;
    runFullScan: string;
    fixTo100: string;
    fixed100Msg: string;
    scheduleTitle: string;
    autoScanTitle: string;
    downloadGuardTitle: string;
    downloadGuardSub: string;
    nextScheduled: string;
    paused: string;
    lockdownTitle: string;
    lockdownSub: string;
    lockAllBtn: string;
    openSettingsBtn: string;
    downloadsTitle: string;
    downloadsSub: string;
    scanFolderBtn: string;
    inspectFileBtn: string;
    postureTitle: string;
    surfNetwork: string;
    surfFiles: string;
    surfCamera: string;
    surfMic: string;
    surfClipboard: string;
    surfUnknownApps: string;
    locked: string;
    review: string;
  }
> = {
  en: {
    appTitle: "CyberSmart SafeGuard",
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
    shieldsProtected: "Fully Protected",
    shieldsAttention: "Attention Needed",
    shieldsThreat: "Threat Detected",
    runFullScan: "Run Full Phone Scan",
    fixTo100: "Fix All & Lock to 100/100",
    fixed100Msg: "All 6 attack surfaces locked, clipboard wiped, and device hardened to 100/100.",
    scheduleTitle: "Auto-Scan Schedule (3× / Week)",
    autoScanTitle: "Automatic 3×/Week Phone Scan",
    downloadGuardTitle: "Malicious APK & Download Guard",
    downloadGuardSub: "Flags sideloaded .apk, .exe & disguised .pdf.exe lures",
    nextScheduled: "Next scheduled",
    paused: "Paused",
    lockdownTitle: "Attack Surface Lockdown (6 Shields)",
    lockdownSub: "Lock network, files, camera, mic, clipboard & installs. Tap Settings to revoke rogue Android app permissions.",
    lockAllBtn: "Lock All 6 Surfaces & Wipe Clipboard",
    openSettingsBtn: "Android Privacy Settings",
    downloadsTitle: "Whole Phone Downloads & APK Audit",
    downloadsSub: "Scan your entire Android Downloads folder for malicious APKs/files, or inspect any single file with local SHA-256.",
    scanFolderBtn: "Scan Downloads Folder",
    inspectFileBtn: "Inspect File / APK",
    postureTitle: "Live Security Posture Breakdown",
    surfNetwork: "Network & Wi-Fi",
    surfFiles: "Files Read / Write",
    surfCamera: "Camera Access",
    surfMic: "Microphone Access",
    surfClipboard: "Clipboard & OTP",
    surfUnknownApps: "Unknown Installs",
    locked: "LOCKED",
    review: "REVIEW",
  },
  rw: {
    appTitle: "CyberSmart SafeGuard",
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
    shieldsProtected: "Irinda Neza 100%",
    shieldsAttention: "Birasaba Kwitonda",
    shieldsThreat: "Habonetse Akaga",
    runFullScan: "Suzuma Telefone Yose",
    fixTo100: "Kosora Byose → Gira 100/100",
    fixed100Msg: "Inzira 6 zose zirafunzwe, clipboard yasibwe, telefone irinzwe 100/100.",
    scheduleTitle: "Gahunda yo Gusuzuma (3× / Icyumweru)",
    autoScanTitle: "Gusuzuma Telefone 3× Mu Cyumweru",
    downloadGuardTitle: "Uburinzi bwa APK & Dosiye Zishyirwaho",
    downloadGuardSub: "Bimenyekanisha .apk, .exe na .pdf.exe ziteje akaga",
    nextScheduled: "Isuzuma ritaha",
    paused: "Byahagaze",
    lockdownTitle: "Gufunga Inzira z'Ibitero (Inzira 6)",
    lockdownSub: "Funga murandasi, dosiye, kamera, mikoro, clipboard na APK. Kanda Igenamiterere ngo uhagarike porogaramu zikekwa.",
    lockAllBtn: "Funga Inzira 6 Zose & Siba Clipboard",
    openSettingsBtn: "Igenamiterere rya Android",
    downloadsTitle: "Suzuma Dosiye za Downloads & APK",
    downloadsSub: "Suzuma ububiko bwa Downloads bwose cyangwa dosiye imwe ukoresheje SHA-256.",
    scanFolderBtn: "Suzuma Downloads Yose",
    inspectFileBtn: "Suzuma Dosiye / APK",
    postureTitle: "Incamaake y'Umutekano wa Telefone",
    surfNetwork: "Murandasi & Wi-Fi",
    surfFiles: "Gusoma / Kwandika Dosiye",
    surfCamera: "Uburenganzira bwa Kamera",
    surfMic: "Mikoro (Microphone)",
    surfClipboard: "Clipboard & OTP",
    surfUnknownApps: "Porogaramu Zitazwi",
    locked: "BIFUNZWE",
    review: "SUZUMA",
  },
  fr: {
    appTitle: "CyberSmart SafeGuard",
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
    shieldsProtected: "Appareil Protégé",
    shieldsAttention: "Attention Requise",
    shieldsThreat: "Menace Détectée",
    runFullScan: "Lancer l'Analyse Complète",
    fixTo100: "Tout Corriger → 100/100",
    fixed100Msg: "Les 6 surfaces sont verrouillées, le presse-papiers effacé et le score est à 100/100.",
    scheduleTitle: "Analyse Automatique (3× / Semaine)",
    autoScanTitle: "Analyse Auto 3× / Semaine",
    downloadGuardTitle: "Garde APK & Téléchargements Malveillants",
    downloadGuardSub: "Détecte les .apk, .exe et leurres .pdf.exe",
    nextScheduled: "Prochaine analyse",
    paused: "En pause",
    lockdownTitle: "Verrouillage des Surfaces d'Attaque (6)",
    lockdownSub: "Verrouillez réseau, fichiers, caméra, micro, presse-papiers & installations. Ouvrez Paramètres pour révoquer des accès.",
    lockAllBtn: "Tout Verrouiller & Effacer Presse-Papiers",
    openSettingsBtn: "Paramètres Confidentialité Android",
    downloadsTitle: "Audit Téléchargements & APK",
    downloadsSub: "Analysez tout votre dossier Téléchargements ou un fichier précis via SHA-256 local.",
    scanFolderBtn: "Scanner Téléchargements",
    inspectFileBtn: "Analyser Fichier / APK",
    postureTitle: "Détail de la Posture de Sécurité",
    surfNetwork: "Réseau & Wi-Fi",
    surfFiles: "Lecture / Écriture Fichiers",
    surfCamera: "Accès Caméra",
    surfMic: "Accès Microphone",
    surfClipboard: "Presse-Papiers & OTP",
    surfUnknownApps: "Sources Inconnues",
    locked: "VERROUILLÉ",
    review: "VÉRIFIER",
  },
};
