export const BANNED_PESTICIDES_INDIA = [
  "monocrotophos",
  "endosulfan",
  "carbofuran",
  "phorate",
  "methyl parathion",
  "dichlorvos",
  "triazophos",
  "phosphamidon",
  "aldicarb",
  "captafol",
  "benomyl",
  "carbaryl",
  "fenitrothion",
  "tridemorph",
  "methoxy ethyl mercury",
  "chlozolinate",
  "aldrin",
  "chlordane",
  "heptachlor",
  "lindane",
  "paraquat dichloride",
];

export const SAFETY_DISCLAIMER = "Follow product label & consult local agronomist.";

export function isBannedPesticide(nameOrTechnical) {
  const lower = String(nameOrTechnical || "").toLowerCase();
  return BANNED_PESTICIDES_INDIA.some((banned) => lower.includes(banned));
}

export function ensureSafetyDisclaimer(text) {
  const clean = String(text || "").trim();
  if (clean.toLowerCase().includes("follow product label")) return clean;
  return clean ? `${clean} (${SAFETY_DISCLAIMER})` : SAFETY_DISCLAIMER;
}
