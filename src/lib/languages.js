export const LANGUAGE_NAMES = {
  mr: "Marathi (मराठी)",
  en: "English",
  hi: "Hindi (हिंदी)",
  kn: "Kannada (ಕನ್ನಡ)",
  bn: "Bengali (বাংলা)",
  te: "Telugu (తెలుగు)",
  ta: "Tamil (தமிழ்)",
  gu: "Gujarati (ગુજરાતી)",
};

export function getLanguageLabel(code) {
  return LANGUAGE_NAMES[code] || LANGUAGE_NAMES.en;
}
