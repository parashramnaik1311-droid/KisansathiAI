import { getTranslation } from "@/data/translations";

export interface WeatherHourlyPoint {
  time: string;
  temperature: number | null;
  humidity: number | null;
  rainProb: number | null;
  precipitation: number | null;
  windSpeed: number | null;
  soilMoisture: number | null;
  et0: number | null;
}

export interface WeatherDailyPoint {
  date: string;
  tempMax: number | null;
  tempMin: number | null;
  rainProb: number | null;
  rainSum: number | null;
  et0: number | null;
  weatherCode: number | null;
}

export interface WeatherData {
  temperature: number;
  humidity: number;
  windSpeed: number;
  precipitation: number;
  weatherCode: number;
  rainProbability: number;
  tempMax: number;
  tempMin: number;
  soilMoisture: number | null;
  et0Today: number | null;
  hourly: WeatherHourlyPoint[];
  daily: WeatherDailyPoint[];
  source: string;
  updatedAtIso: string;
  updatedAt: string;
  isCached?: boolean;
}

const CONDITION_LABELS: Record<string, Record<string, string>> = {
  sun: {
    mr: "स्वच्छ व निरभ्र आकाश",
    en: "Clear & Sunny Sky",
    hi: "साफ और खुला आसमान",
    kn: "ಸ್ಪಷ್ಟ ಮತ್ತು ಬಿಸಿಲು",
    bn: "পরিষ্কার আকাশ",
    te: "నిర్మలమైన ఆకాశం",
    ta: "தெளிவான வானம்",
    gu: "સ્વચ્છ અને ખુલ્લું આકાશ",
  },
  cloud: {
    mr: "अंशतः ढगाळ हवामान",
    en: "Partly Cloudy",
    hi: "आंशिक बादल",
    kn: "ಭಾಗಶಃ ಮೋಡ",
    bn: "আংশিক মেঘলা",
    te: "పాక్షికంగా మేఘావృతం",
    ta: "பகுதி மேகமூட்டம்",
    gu: "આંશિક વાદળછાયું",
  },
  rain: {
    mr: "पावसाची शक्यता / रिमझिम",
    en: "Rain / Showers Expected",
    hi: "बारिश की संभावना",
    kn: "ಮಳೆ ಸಾಧ್ಯತೆ",
    bn: "বৃষ্টির সম্ভাবনা",
    te: "వర్షం అవకాశం",
    ta: "மழை வாய்ப்பு",
    gu: "વરસાદની શક્યતા",
  },
  storm: {
    mr: "वादळी वारा व मेघगर्जना",
    en: "Thunderstorm Alert",
    hi: "आंधी और गरज",
    kn: "ಗುಡುಗು ಸಹಿತ ಮಳೆ",
    bn: "ঝড় ও বজ্রপাত",
    te: "ఉరుములతో కూడిన వర్షం",
    ta: "இடி மின்னல் மழை",
    gu: "તોફાની પવન અને ગાજવીજ",
  },
};

export function getWeatherCondition(code: number, lang = "mr"): {
  label: string;
  iconType: "sun" | "cloud" | "rain" | "storm";
} {
  let iconType: "sun" | "cloud" | "rain" | "storm" = "cloud";
  if (code === 0 || code === 1) iconType = "sun";
  else if (code === 2 || code === 3 || code === 45 || code === 48) iconType = "cloud";
  else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) iconType = "rain";
  else if (code >= 95) iconType = "storm";

  const labels = CONDITION_LABELS[iconType];
  return {
    label: labels[lang] || labels.en,
    iconType,
  };
}

export function getIrrigationAdvice(
  weather: WeatherData | null,
  lang = "mr"
): {
  headline: string;
  sprayAlert: string;
  tone: "rain" | "hot" | "wind" | "optimal";
} {
  const t = getTranslation(lang);
  if (!weather) {
    return {
      headline: t.selectVillageSub,
      sprayAlert: t.useGps,
      tone: "optimal",
    };
  }

  if (weather.precipitation > 0.2 || weather.rainProbability >= 50 || weather.weatherCode >= 51) {
    return {
      headline: t.adviceRainHeadline,
      sprayAlert: t.adviceRainAlert,
      tone: "rain",
    };
  }
  if (weather.windSpeed >= 15) {
    return {
      headline: `${t.adviceWindHeadline} (${Math.round(weather.windSpeed)} km/h)`,
      sprayAlert: t.adviceWindAlert,
      tone: "wind",
    };
  }
  if (weather.temperature >= 33 || weather.humidity < 40) {
    return {
      headline: t.adviceHotHeadline,
      sprayAlert: t.adviceHotAlert,
      tone: "hot",
    };
  }
  return {
    headline: t.adviceOptHeadline,
    sprayAlert: t.adviceOptAlert,
    tone: "optimal",
  };
}
