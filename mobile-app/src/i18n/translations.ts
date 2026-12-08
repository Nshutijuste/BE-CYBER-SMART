export type Lang = "en" | "rw" | "fr";

export const TRANSLATIONS: Record<
  Lang,
  {
    appTitle: string;
    subtitle: string;
    tabGuard: string;
    tabEmergency: string;
    smsTitle: string;
    smsPlaceholder: string;
    analyzeBtn: string;
    ussdTitle: string;
    ussdPlaceholder: string;
    checkUssdBtn: string;
    emergencyTitle: string;
    emergencyNote: string;
  }
> = {
  en: {
    appTitle: "BeCyberSmart Mobile",
    subtitle: "Offline MoMo Scam, Link & USSD Shield",
    tabGuard: "Safeguard",
    tabEmergency: "Emergency & Report",
    smsTitle: "Check Suspicious SMS / WhatsApp Message",
    smsPlaceholder: "Paste suspicious MoMo, bank, or link message…",
    analyzeBtn: "Analyze Message",
    ussdTitle: "USSD Code Safety Guard",
    ussdPlaceholder: "Enter USSD code (e.g. *182# or *21*...#)",
    checkUssdBtn: "Check USSD",
    emergencyTitle: "Rwanda Cyber Emergency Contacts",
    emergencyNote: "Never share your MoMo PIN, OTP, or banking password with anyone.",
  },
  rw: {
    appTitle: "BeCyberSmart Telefone",
    subtitle: "Uburinzi bw'Ubutumwa bwa MoMo, Imirongo na USSD",
    tabGuard: "Uburinzi",
    tabEmergency: "Ubutabazi & Raporo",
    smsTitle: "Suzuma Ubutumwa bwa SMS / WhatsApp",
    smsPlaceholder: "Shyiramo ubutumwa ukeka ko ari uburiganya…",
    analyzeBtn: "Suzuma Ubutumwa",
    ussdTitle: "Uburinzi bw'Imibare ya USSD",
    ussdPlaceholder: "Andika USSD (urugero: *182# cyangwa *21*...#)",
    checkUssdBtn: "Suzuma USSD",
    emergencyTitle: "Nimero z'Ubutabazi mu Rwanda",
    emergencyNote: "Ntukigera uha undi muntu PIN ya MoMo cyangwa OTP.",
  },
  fr: {
    appTitle: "BeCyberSmart Mobile",
    subtitle: "Protection Hors-Ligne MoMo, Liens & USSD",
    tabGuard: "Protection",
    tabEmergency: "Urgence & Signalement",
    smsTitle: "Analyser un SMS / Message WhatsApp Suspect",
    smsPlaceholder: "Collez le message MoMo, bancaire ou le lien suspect…",
    analyzeBtn: "Analyser le Message",
    ussdTitle: "Garde de Sécurité USSD",
    ussdPlaceholder: "Entrez le code USSD (ex. *182# ou *21*...#)",
    checkUssdBtn: "Vérifier USSD",
    emergencyTitle: "Contacts d'Urgence Cyber au Rwanda",
    emergencyNote: "Ne partagez jamais votre code PIN MoMo, OTP ou mot de passe bancaire.",
  },
};
