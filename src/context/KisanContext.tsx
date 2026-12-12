"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useCallback,
  useRef,
} from "react";
import type { User, Session } from "@supabase/supabase-js";
import { getTranslation } from "@/data/translations";
import { WeatherData } from "@/lib/weatherUtils";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import {
  CURRENT_KISAN_APP_VERSION,
  type ClientAppEvaluation,
} from "@/lib/appConfig";

export interface LocationItem {
  id: string;
  name: string;
  localName?: string;
  district: string;
  state?: string;
  lat: number;
  lon: number;
  source: "gps" | "geocoding";
}

export interface ScanRecord {
  id: string;
  cropName?: string;
  scannedPart?: string;
  diseaseName: string;
  diseaseEnglish?: string;
  severity: string;
  confidenceLevel: string;
  thumbnail?: string;
  isOfflineFallback?: boolean;
  date: string;
  engine: string;
  fullReport?: Record<string, unknown>;
}

export interface GradeCertificate {
  certificate_code: string;
  crop: string;
  grade: "A" | "B" | "C";
  size_uniformity: string;
  color_uniformity: string;
  defects: string[];
  reason: string;
  confidence: "high" | "medium" | "low";
  disclaimer: string;
  village: string;
  created_at: string;
}

export interface MandiRecordSummary {
  commodity: string;
  market: string;
  district: string;
  state: string;
  modal_price: number;
  min_price: number;
  max_price: number;
  arrival_date: string;
  source: string;
}

export interface LiveNotificationItem {
  id: string;
  kind: "enquiry" | "booking" | "order" | "buyer_update";
  title: string;
  body: string;
  href: string;
  createdAt: string;
  read: boolean;
  badge?: string;
  ctaLabel?: string;
  isAdminPush?: boolean;
}

interface KisanContextValue {
  language: string;
  setLanguage: (lang: string) => void;
  t: ReturnType<typeof getTranslation>;
  darkMode: boolean;
  toggleDarkMode: () => void;
  location: LocationItem | null;
  setLocation: (loc: LocationItem) => void;
  detectGpsLocation: () => void;
  gpsLoading: boolean;
  gpsError: string | null;
  weather: WeatherData | null;
  weatherLoading: boolean;
  weatherError: string | null;
  refreshWeather: (force?: boolean) => void;
  scanHistory: ScanRecord[];
  addScanRecord: (record: Omit<ScanRecord, "id" | "date">) => void;
  certificates: GradeCertificate[];
  addCertificate: (cert: GradeCertificate) => void;
  latestMandi: MandiRecordSummary[];
  setLatestMandi: (rows: MandiRecordSummary[]) => void;
  favorites: string[];
  toggleFavorite: (id: string) => void;
  farmerName: string;
  customFarmerName: string;
  setFarmerName: (name: string) => void;
  farmerPhone: string;
  setFarmerPhone: (phone: string) => void;
  authLoading: boolean;
  onboardingCompleted: boolean;
  saveFarmerOnboarding: (payload: {
    name: string;
    phone: string;
    loc: LocationItem;
  }) => Promise<void>;
  supabaseUser: User | null;
  accessToken: string | null;
  supabaseConfigured: boolean;
  signOutSupabase: () => Promise<void>;
  isSeller: boolean;
  appMode: "buyer" | "seller";
  setAppMode: (mode: "buyer" | "seller") => void;
  refreshSellerStatus: (autoSwitchToSeller?: boolean) => Promise<boolean>;
  notificationPermission: NotificationPermission | "unsupported";
  notificationsEnabled: boolean;
  toggleNotificationsEnabled: () => Promise<void>;
  requestNotificationPermission: () => Promise<NotificationPermission | "unsupported">;
  triggerNotificationSync: () => Promise<void>;
  liveNotifications: LiveNotificationItem[];
  unreadNotificationCount: number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  appConfigStatus: ClientAppEvaluation | null;
  refreshAppConfig: () => Promise<void>;
  toastAlert: {
    id: string;
    title: string;
    body: string;
    href: string;
    badge?: string;
    ctaLabel?: string;
    isAdminPush?: boolean;
  } | null;
  dismissToastAlert: () => void;
}

const WEATHER_CACHE_TTL_MS = 30 * 60 * 1000;
const WEATHER_CACHE_KEY = "kisan_weather_cache_v2";

const KisanContext = createContext<KisanContextValue | undefined>(undefined);

export function KisanProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<string>("mr");
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [location, setLocationState] = useState<LocationItem | null>(null);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [scanHistory, setScanHistory] = useState<ScanRecord[]>([]);
  const [certificates, setCertificates] = useState<GradeCertificate[]>([]);
  const [latestMandi, setLatestMandiState] = useState<MandiRecordSummary[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [customFarmerName, setCustomFarmerName] = useState<string>("");
  const [farmerPhone, setFarmerPhoneState] = useState<string>("");
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [supabaseUser, setSupabaseUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [supabaseConfigured, setSupabaseConfigured] = useState<boolean>(false);
  const [isSeller, setIsSeller] = useState<boolean>(false);
  const [appModeState, setAppModeState] = useState<"buyer" | "seller">("buyer");
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(true);
  const [liveNotifications, setLiveNotifications] = useState<LiveNotificationItem[]>([]);
  const [appConfigStatus, setAppConfigStatus] = useState<ClientAppEvaluation | null>(null);
  const [toastAlert, setToastAlert] = useState<{
    id: string;
    title: string;
    body: string;
    href: string;
    badge?: string;
    ctaLabel?: string;
    isAdminPush?: boolean;
  } | null>(null);

  const setLocation = useCallback((loc: LocationItem) => {
    setLocationState(loc);
    setGpsError(null);
    try {
      localStorage.setItem("kisan_location_v2", JSON.stringify(loc));
    } catch {}
  }, []);

  const detectGpsLocation = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("GPS unsupported on this device. Search your village below.");
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        let placeName = `GPS (${lat.toFixed(3)}, ${lon.toFixed(3)})`;
        let district = "";
        let state = "";

        try {
          const revRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}`,
            { signal: AbortSignal.timeout(4000) }
          );
          if (revRes.ok) {
            const rev = await revRes.json();
            const addr = rev.address || {};
            const village =
              addr.village ||
              addr.town ||
              addr.city ||
              addr.suburb ||
              addr.county;
            district = addr.state_district || addr.county || "";
            state = addr.state || "";
            if (village) {
              placeName = district ? `${village}, ${district}` : village;
            }
          }
        } catch {
          // Reverse geocoding optional; coordinates remain real
        }

        setLocation({
          id: "gps",
          name: placeName,
          district,
          state,
          lat,
          lon,
          source: "gps",
        });
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(
          err.code === 1
            ? "GPS permission denied. Please search your village or district."
            : "Unable to get GPS fix. Please search your village or district."
        );
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }, [setLocation]);

  useEffect(() => {
    let hasSavedLocation = false;
    try {
      const savedLang = localStorage.getItem("kisan_lang");
      if (savedLang) setLanguageState(savedLang);

      const savedTheme = localStorage.getItem("kisan_theme");
      if (savedTheme === "dark") {
        setDarkMode(true);
        document.documentElement.classList.add("dark");
      }

      const savedLoc = localStorage.getItem("kisan_location_v2");
      if (savedLoc) {
        setLocationState(JSON.parse(savedLoc));
        hasSavedLocation = true;
      }

      const cachedWeatherRaw = localStorage.getItem(WEATHER_CACHE_KEY);
      if (cachedWeatherRaw) {
        const parsed = JSON.parse(cachedWeatherRaw);
        if (parsed?.data) {
          setWeather({ ...parsed.data, isCached: true });
        }
      }

      const savedScans = localStorage.getItem("kisan_scans");
      if (savedScans) setScanHistory(JSON.parse(savedScans));

      const savedCerts = localStorage.getItem("kisan_certs_v2");
      if (savedCerts) setCertificates(JSON.parse(savedCerts));

      const savedMandi = localStorage.getItem("kisan_latest_mandi_v2");
      if (savedMandi) setLatestMandiState(JSON.parse(savedMandi));

      const savedFavs = localStorage.getItem("kisan_favs");
      if (savedFavs) setFavorites(JSON.parse(savedFavs));

      const savedName = localStorage.getItem("kisan_farmer_name");
      if (savedName) setCustomFarmerName(savedName);

      const savedPhone = localStorage.getItem("kisan_farmer_phone");
      if (savedPhone) setFarmerPhoneState(savedPhone);

      const savedDone = localStorage.getItem("kisan_onboarding_done");
      if (savedDone === "1") setOnboardingCompleted(true);

      const savedSeller = localStorage.getItem("kisan_is_seller");
      const savedMode = localStorage.getItem("kisan_app_mode");
      if (savedSeller === "1") {
        setIsSeller(true);
        setAppModeState(savedMode === "buyer" ? "buyer" : "seller");
      }

      const savedAlerts = localStorage.getItem("kisan_live_notifs_v1");
      if (savedAlerts) setLiveNotifications(JSON.parse(savedAlerts));

      const savedNotifPref = localStorage.getItem("kisan_notif_enabled");
      if (savedNotifPref === "0") setNotificationsEnabled(false);
    } catch {}

    if (typeof window !== "undefined") {
      if ("Notification" in window) {
        setNotificationPermission(window.Notification.permission);
      } else {
        setNotificationPermission("unsupported");
      }
    }

    if (!hasSavedLocation) {
      detectGpsLocation();
    }

    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {});
    }

    const syncUserOnboarding = (user: User | null) => {
      setSupabaseUser(user);
      if (!user) {
        setOnboardingCompleted(false);
        setFarmerPhoneState("");
        setCustomFarmerName("");
        setIsSeller(false);
        setAppModeState("buyer");
        setLiveNotifications([]);
        setLocationState(null);
        try {
          localStorage.removeItem("kisan_onboarding_done");
          localStorage.removeItem("kisan_farmer_phone");
          localStorage.removeItem("kisan_farmer_name");
          localStorage.removeItem("kisan_is_seller");
          localStorage.removeItem("kisan_app_mode");
          localStorage.removeItem("kisan_location_v2");
          localStorage.removeItem("kisan_live_notifs_v1");
          localStorage.removeItem("kisan_seen_notif_ids_v1");
          localStorage.removeItem("kisan_os_pushed_ids_v1");
        } catch {}
        return;
      }
      const meta = (user.user_metadata || {}) as Record<string, unknown>;
      const metaName =
        typeof meta.full_name === "string"
          ? meta.full_name
          : typeof meta.name === "string"
          ? meta.name
          : "";
      const metaPhone =
        typeof meta.farmer_phone === "string"
          ? meta.farmer_phone
          : typeof meta.phone === "string"
          ? meta.phone
          : user.phone || "";
      const metaVillage =
        typeof meta.farmer_village === "string" ? meta.farmer_village : "";
      const metaDistrict =
        typeof meta.farmer_district === "string" ? meta.farmer_district : "";
      const metaState =
        typeof meta.farmer_state === "string" ? meta.farmer_state : "";
      const metaLat =
        typeof meta.farmer_lat === "number" ? meta.farmer_lat : null;
      const metaLon =
        typeof meta.farmer_lon === "number" ? meta.farmer_lon : null;

      if (metaName) {
        setCustomFarmerName((prev) => {
          if (prev.trim()) return prev;
          try {
            localStorage.setItem("kisan_farmer_name", metaName);
          } catch {}
          return metaName;
        });
      }
      if (metaPhone) {
        setFarmerPhoneState((prev) => {
          if (prev.trim()) return prev;
          try {
            localStorage.setItem("kisan_farmer_phone", metaPhone);
          } catch {}
          return metaPhone;
        });
      }
      if (metaVillage && metaLat !== null && metaLon !== null) {
        let alreadyHasLoc = false;
        try {
          alreadyHasLoc = Boolean(localStorage.getItem("kisan_location_v2"));
        } catch {}
        const metaLocSource = meta.farmer_location_source === "gps" ? "gps" : "geocoding";
        if (!alreadyHasLoc && metaLocSource === "gps") {
          setLocation({
            id: "profile",
            name: metaVillage,
            district: metaDistrict,
            state: metaState,
            lat: metaLat,
            lon: metaLon,
            source: "gps",
          });
        }
      }
      if (meta.onboarding_done === true && metaPhone) {
        setOnboardingCompleted(true);
        try {
          localStorage.setItem("kisan_onboarding_done", "1");
        } catch {}
      }
    };

    const sb = getSupabaseBrowserClient();
    if (sb) {
      setSupabaseConfigured(true);
      sb.auth
        .getSession()
        .then(({ data }: { data: { session: Session | null } }) => {
          if (data?.session?.access_token) {
            syncUserOnboarding(data.session.user || null);
            setAccessToken(data.session.access_token);
            setAuthLoading(false);
            // Verify user token non-blockingly in background for instant <5ms UI unlock
            sb.auth
              .getUser()
              .then(({ data: userCheck, error: userErr }: { data: { user: User | null }; error: { status?: number } | null }) => {
                if (userErr && (userErr.status === 401 || userErr.status === 403)) {
                  void sb.auth.signOut().catch(() => {});
                  syncUserOnboarding(null);
                  setAccessToken(null);
                } else if (userCheck?.user) {
                  syncUserOnboarding(userCheck.user);
                }
              })
              .catch(() => {});
          } else {
            syncUserOnboarding(null);
            setAccessToken(null);
            setAuthLoading(false);
          }
        })
        .catch(() => setAuthLoading(false));
      const { data: authSub } = sb.auth.onAuthStateChange(
        (_evt: string, session: Session | null) => {
          syncUserOnboarding(session?.user || null);
          setAccessToken(session?.access_token || null);
          setAuthLoading(false);
        }
      );
      return () => {
        authSub?.subscription?.unsubscribe();
      };
    } else {
      setAuthLoading(false);
    }
  }, [detectGpsLocation, setLocation]);

  const fetchWeather = useCallback(
    async (lat: number, lon: number, force = false) => {
      try {
        if (!force) {
          const cachedRaw = localStorage.getItem(WEATHER_CACHE_KEY);
          if (cachedRaw) {
            const cached = JSON.parse(cachedRaw);
            const sameSpot =
              Math.abs(Number(cached.lat) - lat) < 0.02 &&
              Math.abs(Number(cached.lon) - lon) < 0.02;
            const fresh = Date.now() - Number(cached.fetchedAt || 0) < WEATHER_CACHE_TTL_MS;
            if (sameSpot && fresh && cached.data) {
              setWeather({ ...cached.data, isCached: false });
              setWeatherError(null);
              return;
            }
          }
        }
      } catch {}

      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        setWeatherError("Network offline. Showing last cached weather if available.");
        return;
      }

      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const url =
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
          `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weather_code` +
          `&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,wind_speed_10m,soil_moisture_0_to_1cm,et0_fao_evapotranspiration` +
          `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,et0_fao_evapotranspiration,weather_code` +
          `&timezone=Asia%2FKolkata&forecast_days=7`;

        const res = await fetch(url);
        if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
        const data = await res.json();

        const current = data.current || {};
        const hourlyRaw = data.hourly || {};
        const dailyRaw = data.daily || {};

        const hourly = (hourlyRaw.time || []).slice(0, 24).map((t: string, i: number) => ({
          time: t,
          temperature: hourlyRaw.temperature_2m?.[i] ?? null,
          humidity: hourlyRaw.relative_humidity_2m?.[i] ?? null,
          rainProb: hourlyRaw.precipitation_probability?.[i] ?? null,
          precipitation: hourlyRaw.precipitation?.[i] ?? null,
          windSpeed: hourlyRaw.wind_speed_10m?.[i] ?? null,
          soilMoisture: hourlyRaw.soil_moisture_0_to_1cm?.[i] ?? null,
          et0: hourlyRaw.et0_fao_evapotranspiration?.[i] ?? null,
        }));

        const daily = (dailyRaw.time || []).map((t: string, i: number) => ({
          date: t,
          tempMax:
            dailyRaw.temperature_2m_max?.[i] !== undefined
              ? Math.round(dailyRaw.temperature_2m_max[i])
              : null,
          tempMin:
            dailyRaw.temperature_2m_min?.[i] !== undefined
              ? Math.round(dailyRaw.temperature_2m_min[i])
              : null,
          rainProb:
            dailyRaw.precipitation_probability_max?.[i] !== undefined
              ? Math.round(dailyRaw.precipitation_probability_max[i])
              : null,
          rainSum: dailyRaw.precipitation_sum?.[i] ?? null,
          et0: dailyRaw.et0_fao_evapotranspiration?.[i] ?? null,
          weatherCode: dailyRaw.weather_code?.[i] ?? null,
        }));

        const nowIso = new Date().toISOString();
        const freshWeather: WeatherData = {
          temperature: Math.round(Number(current.temperature_2m ?? 0)),
          humidity: Math.round(Number(current.relative_humidity_2m ?? 0)),
          windSpeed: Math.round(Number(current.wind_speed_10m ?? 0)),
          precipitation: Number(current.precipitation ?? 0),
          weatherCode: Number(current.weather_code ?? 0),
          rainProbability: Number(daily[0]?.rainProb ?? 0),
          tempMax: Number(daily[0]?.tempMax ?? Math.round(Number(current.temperature_2m ?? 0))),
          tempMin: Number(daily[0]?.tempMin ?? Math.round(Number(current.temperature_2m ?? 0))),
          soilMoisture: hourly[0]?.soilMoisture ?? null,
          et0Today: daily[0]?.et0 ?? hourly[0]?.et0 ?? null,
          hourly,
          daily,
          source: "Open-Meteo",
          updatedAtIso: nowIso,
          updatedAt: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
          isCached: false,
        };

        setWeather(freshWeather);
        try {
          localStorage.setItem(
            WEATHER_CACHE_KEY,
            JSON.stringify({
              lat,
              lon,
              fetchedAt: Date.now(),
              data: freshWeather,
            })
          );
        } catch {}
      } catch (err) {
        setWeatherError(
          err instanceof Error ? err.message : "Failed to fetch Open-Meteo forecast"
        );
        setWeather((prev) => (prev ? { ...prev, isCached: true } : null));
      } finally {
        setWeatherLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (location) {
      fetchWeather(location.lat, location.lon, false);
    }
  }, [location, fetchWeather]);

  const setLanguage = useCallback((lang: string) => {
    setLanguageState(lang);
    try {
      localStorage.setItem("kisan_lang", lang);
    } catch {}
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      if (next) document.documentElement.classList.add("dark");
      else document.documentElement.classList.remove("dark");
      try {
        localStorage.setItem("kisan_theme", next ? "dark" : "light");
      } catch {}
      return next;
    });
  }, []);

  const addScanRecord = useCallback((record: Omit<ScanRecord, "id" | "date">) => {
    const item: ScanRecord = {
      ...record,
      id: `SC-${Date.now()}`,
      date: new Date().toISOString(),
    };
    setScanHistory((prev) => {
      const updated = [item, ...prev].slice(0, 20);
      try {
        localStorage.setItem("kisan_scans", JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }, []);

  const addCertificate = useCallback((cert: GradeCertificate) => {
    setCertificates((prev) => {
      const updated = [cert, ...prev].slice(0, 15);
      try {
        localStorage.setItem("kisan_certs_v2", JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }, []);

  const setLatestMandi = useCallback((rows: MandiRecordSummary[]) => {
    setLatestMandiState(rows);
    try {
      localStorage.setItem("kisan_latest_mandi_v2", JSON.stringify(rows.slice(0, 10)));
    } catch {}
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    setFavorites((prev) => {
      const updated = prev.includes(id)
        ? prev.filter((f) => f !== id)
        : [...prev, id];
      try {
        localStorage.setItem("kisan_favs", JSON.stringify(updated));
      } catch {}
      return updated;
    });
  }, []);

  const setFarmerName = useCallback((name: string) => {
    setCustomFarmerName(name);
    try {
      localStorage.setItem("kisan_farmer_name", name);
    } catch {}
  }, []);

  const setFarmerPhone = useCallback((phone: string) => {
    setFarmerPhoneState(phone);
    try {
      localStorage.setItem("kisan_farmer_phone", phone);
    } catch {}
  }, []);

  const saveFarmerOnboarding = useCallback(
    async ({
      name,
      phone,
      loc,
    }: {
      name: string;
      phone: string;
      loc: LocationItem;
    }) => {
      const cleanName = name.trim();
      const cleanPhone = phone.replace(/\D/g, "").slice(-10);
      setFarmerName(cleanName);
      setFarmerPhone(cleanPhone);
      setLocation(loc);
      setOnboardingCompleted(true);
      try {
        localStorage.setItem("kisan_onboarding_done", "1");
      } catch {}

      const sb = getSupabaseBrowserClient();
      if (sb) {
        await sb.auth
          .updateUser({
            data: {
              full_name: cleanName,
              farmer_phone: cleanPhone,
              farmer_village: loc.name,
              farmer_district: loc.district || "",
              farmer_state: loc.state || "",
              farmer_lat: loc.lat,
              farmer_lon: loc.lon,
              farmer_location_source: loc.source,
              onboarding_done: true,
              app_name: "kisan_os",
            },
          })
          .catch(() => {});
      }
    },
    [setFarmerName, setFarmerPhone, setLocation]
  );

  const signOutSupabase = useCallback(async () => {
    const sb = getSupabaseBrowserClient();
    if (sb) await sb.auth.signOut();
    setOnboardingCompleted(false);
    setFarmerPhoneState("");
    setCustomFarmerName("");
    try {
      localStorage.removeItem("kisan_onboarding_done");
      localStorage.removeItem("kisan_farmer_phone");
      localStorage.removeItem("kisan_farmer_name");
      localStorage.removeItem("kisan_is_seller");
      localStorage.removeItem("kisan_app_mode");
      localStorage.removeItem("kisan_live_notifs_v1");
    } catch {}
    setIsSeller(false);
    setAppModeState("buyer");
    setLiveNotifications([]);
  }, []);

  const isSellerRef = useRef(isSeller);
  const accessTokenRef = useRef<string | null>(accessToken);
  const languageRef = useRef<string>(language);
  const syncInFlightRef = useRef(false);
  useEffect(() => {
    isSellerRef.current = isSeller;
  }, [isSeller]);
  useEffect(() => {
    accessTokenRef.current = accessToken;
  }, [accessToken]);
  useEffect(() => {
    languageRef.current = language;
    if (accessTokenRef.current) {
      void syncLiveEvents(isSellerRef.current, accessTokenRef.current);
    }
  }, [language]);

  const setAppMode = useCallback(
    (mode: "buyer" | "seller") => {
      if (mode === "seller" && !isSellerRef.current && !isSeller) return;
      try {
        localStorage.setItem("kisan_app_mode", mode);
      } catch {}
      setAppModeState(mode);
    },
    [isSeller]
  );

  const playAlertTone = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const playNote = (freq: number, start: number, dur: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(0.001, now + start);
        gain.gain.exponentialRampToValueAtTime(0.09, now + start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      };
      playNote(587.33, 0, 0.14);
      playNote(880, 0.12, 0.2);
      window.setTimeout(() => {
        ctx.close().catch(() => {});
      }, 600);
    } catch {}
  }, []);

  const fireBrowserNotification = useCallback(
    async (title: string, body: string, url = "/seller", tag?: string): Promise<boolean> => {
      if (!notificationsEnabled) return false;
      if (typeof window === "undefined" || !("Notification" in window)) return false;
      if (window.Notification.permission !== "granted") return false;

      const notifTag = tag || `kisan-os-${Date.now()}`;
      let delivered = false;

      try {
        const reg = await navigator.serviceWorker?.getRegistration();
        if (reg && reg.active && "showNotification" in reg) {
          await reg.showNotification(title, {
            body,
            icon: "/brand/icon-192-v3.png",
            badge: "/brand/icon-192-v3.png",
            tag: notifTag,
            data: { url },
          });
          delivered = true;
        }
      } catch {}

      if (!delivered) {
        try {
          const n = new window.Notification(title, {
            body,
            icon: "/brand/icon-192-v3.png",
            tag: notifTag,
          });
          n.onclick = () => {
            try {
              window.focus();
              window.location.assign(url);
              n.close();
            } catch {}
          };
          delivered = true;
        } catch {}
      }

      return delivered;
    },
    [notificationsEnabled]
  );

  const toggleNotificationsEnabled = useCallback(async () => {
    setNotificationsEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("kisan_notif_enabled", next ? "1" : "0");
      } catch {}
      return next;
    });
    if (
      !notificationsEnabled &&
      typeof window !== "undefined" &&
      "Notification" in window &&
      window.Notification.permission === "default"
    ) {
      try {
        const res = await window.Notification.requestPermission();
        setNotificationPermission(res);
      } catch {}
    }
  }, [notificationsEnabled]);

  const markNotificationRead = useCallback((id: string) => {
    setLiveNotifications((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
      try {
        localStorage.setItem("kisan_live_notifs_v1", JSON.stringify(next));
        const prevRead: string[] = JSON.parse(
          localStorage.getItem("kisan_read_notif_ids_v1") || "[]"
        );
        const mergedRead = Array.from(new Set([id, ...prevRead])).slice(0, 250);
        localStorage.setItem("kisan_read_notif_ids_v1", JSON.stringify(mergedRead));
      } catch {}
      return next;
    });

    const token = accessTokenRef.current;
    if (token && id.startsWith("adm:")) {
      void fetch("/api/notifications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "mark_read",
          notificationId: id.slice(4),
          role: isSellerRef.current ? "seller" : "buyer",
        }),
      }).catch(() => {});
    }
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setLiveNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, read: true }));
      try {
        localStorage.setItem("kisan_live_notifs_v1", JSON.stringify(next));
        const prevRead: string[] = JSON.parse(
          localStorage.getItem("kisan_read_notif_ids_v1") || "[]"
        );
        const mergedRead = Array.from(
          new Set([...next.map((n) => n.id), ...prevRead])
        ).slice(0, 250);
        localStorage.setItem("kisan_read_notif_ids_v1", JSON.stringify(mergedRead));
      } catch {}
      return next;
    });

    const token = accessTokenRef.current;
    if (token) {
      void fetch("/api/notifications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "mark_all_read",
          role: isSellerRef.current ? "seller" : "buyer",
        }),
      }).catch(() => {});
    }
  }, []);

  const dismissToastAlert = useCallback(() => setToastAlert(null), []);

  const syncLiveEvents = useCallback(
    async (_sellerFlag: boolean, token: string) => {
      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      try {
        const headers: Record<string, string> = token
          ? { Authorization: `Bearer ${token}` }
          : {};
        const notifRole = token ? (_sellerFlag ? "seller" : "buyer") : "buyer";

        let buyerBk: any[] = [];
        let buyerOrd: any[] = [];
        let buyerEnq: any[] = [];
        let sellerBk: any[] = [];
        let sellerOrd: any[] = [];
        let sellerEnq: any[] = [];
        let adminPushList: any[] = [];

        if (token) {
          const responses = await Promise.all([
            fetch("/api/bookings", { headers, cache: "no-store" }),
            fetch("/api/orders", { headers, cache: "no-store" }),
            fetch("/api/enquiries", { headers, cache: "no-store" }),
            fetch("/api/bookings?scope=seller", { headers, cache: "no-store" }),
            fetch("/api/orders?scope=seller", { headers, cache: "no-store" }),
            fetch("/api/enquiries?scope=seller", { headers, cache: "no-store" }),
            fetch(`/api/notifications?role=${notifRole}`, { headers, cache: "no-store" }),
          ]);
          const jsons = await Promise.all(responses.map((r) => r.json().catch(() => ({}))));

          buyerBk = Array.isArray(jsons[0]?.bookings) ? jsons[0].bookings : [];
          buyerOrd = Array.isArray(jsons[1]?.orders) ? jsons[1].orders : [];
          buyerEnq = Array.isArray(jsons[2]?.enquiries) ? jsons[2].enquiries : [];

          sellerBk = Array.isArray(jsons[3]?.bookings) ? jsons[3].bookings : [];
          sellerOrd = Array.isArray(jsons[4]?.orders) ? jsons[4].orders : [];
          sellerEnq = Array.isArray(jsons[5]?.enquiries) ? jsons[5].enquiries : [];
          adminPushList = Array.isArray(jsons[6]?.notifications) ? jsons[6].notifications : [];
        } else {
          const notifRes = await fetch(`/api/notifications?role=${notifRole}`, {
            cache: "no-store",
          });
          const notifJson = await notifRes.json().catch(() => ({}));
          adminPushList = Array.isArray(notifJson?.notifications) ? notifJson.notifications : [];
        }

        const lang = languageRef.current;
        const isMr = lang === "mr";
        const isHi = lang === "hi";
        const reasonLbl = isMr ? "कारण" : isHi ? "कारण" : "Reason";

        const candidates: LiveNotificationItem[] = [];
        for (const enq of sellerEnq) {
          if (enq.status === "pending") {
            candidates.push({
              id: `se:${enq.id}:${enq.status}`,
              kind: "enquiry",
              title: isMr
                ? `नवीन चौकशी • ${enq.buyer_name}`
                : isHi
                ? `नई पूछताछ • ${enq.buyer_name}`
                : `New Enquiry • ${enq.buyer_name}`,
              body: `${enq.target_name}: "${enq.message}"`,
              href: "/seller",
              createdAt: enq.created_at || new Date().toISOString(),
              read: false,
            });
          }
        }
        for (const bk of sellerBk) {
          if (bk.status === "pending" || bk.status === "cancelled") {
            candidates.push({
              id: `sb:${bk.id}:${bk.status}`,
              kind: "booking",
              title:
                bk.status === "cancelled"
                  ? isMr
                    ? `बुकिंग रद्द • ${bk.farmer_name}`
                    : isHi
                    ? `बुकिंग रद्द • ${bk.farmer_name}`
                    : `Booking Cancelled • ${bk.farmer_name}`
                  : isMr
                  ? `नवीन ऑनलाईन बुकिंग • ${bk.farmer_name}`
                  : isHi
                  ? `नई ऑनलाइन बुकिंग • ${bk.farmer_name}`
                  : `New Online Booking • ${bk.farmer_name}`,
              body: `${bk.providers?.name || bk.booking_code} • ${bk.booking_date} • ₹${bk.estimated_amount}`,
              href: "/",
              createdAt: bk.updated_at || bk.created_at || new Date().toISOString(),
              read: false,
            });
          }
        }
        for (const ord of sellerOrd) {
          const isNewAutoOrder =
            ord.status === "pending" ||
            (ord.status === "accepted" &&
              !ord.delivery_partner_id &&
              (!ord.delivery_status || ord.delivery_status === "ready_for_pickup"));
          if (isNewAutoOrder || ord.status === "cancelled") {
            candidates.push({
              id: `so:${ord.id}:${ord.status === "cancelled" ? "cancelled" : "new"}`,
              kind: "order",
              title:
                ord.status === "cancelled"
                  ? isMr
                    ? `ऑर्डर रद्द • ${ord.farmer_name}`
                    : isHi
                    ? `ऑर्डर रद्द • ${ord.farmer_name}`
                    : `Order Cancelled • ${ord.farmer_name}`
                  : isMr
                  ? `नवीन ऑर्डर • ${ord.farmer_name}`
                  : isHi
                  ? `नया ऑर्डर • ${ord.farmer_name}`
                  : `New Order • ${ord.farmer_name}`,
              body:
                ord.status === "cancelled" && ord.cancel_reason
                  ? `${ord.order_code} • ${reasonLbl}: ${ord.cancel_reason}`
                  : `${ord.agro_shops?.shop_name || ord.order_code} • ₹${ord.total_amount}`,
              href: "/",
              createdAt: ord.updated_at || ord.created_at || new Date().toISOString(),
              read: false,
            });
          } else if (ord.delivery_mode === "delivery" && ord.delivery_status) {
            const ds = ord.delivery_status;
            const pName = ord.delivery_partner?.full_name || "Delivery Partner";
            if (ds === "assigned" || ds === "picked_up" || ds === "out_for_delivery" || ds === "delivered") {
              const titleMap: Record<string, string> = isMr
                ? {
                    assigned: `डिलिव्हरी पार्टनर मिळाला • ${pName}`,
                    picked_up: `पार्टनरने ऑर्डर पिकअप केली • #${ord.order_code}`,
                    out_for_delivery: `ऑर्डर डिलिव्हरीसाठी निघाली • #${ord.order_code}`,
                    delivered: `ऑर्डर डिलिव्हर झाली ✓ • #${ord.order_code}`,
                  }
                : isHi
                ? {
                    assigned: `डिलीवरी पार्टनर मिला • ${pName}`,
                    picked_up: `पार्टनर ने ऑर्डर पिकअप किया • #${ord.order_code}`,
                    out_for_delivery: `ऑर्डर डिलीवरी के लिए निकला • #${ord.order_code}`,
                    delivered: `ऑर्डर डिलीवर हुआ ✓ • #${ord.order_code}`,
                  }
                : {
                    assigned: `Delivery Partner Assigned • ${pName}`,
                    picked_up: `Partner Picked Up Order • #${ord.order_code}`,
                    out_for_delivery: `Out for Delivery • #${ord.order_code}`,
                    delivered: `Order Delivered ✓ • #${ord.order_code}`,
                  };
              candidates.push({
                id: `sod:${ord.id}:${ds}`,
                kind: "order",
                title:
                  titleMap[ds] ||
                  (isMr
                    ? `डिलिव्हरी अपडेट • #${ord.order_code}`
                    : isHi
                    ? `डिलीवरी अपडेट • #${ord.order_code}`
                    : `Delivery Update • #${ord.order_code}`),
                body: `${ord.farmer_name} • ${ord.village} • ₹${ord.total_amount}`,
                href: "/",
                createdAt: ord.updated_at || ord.created_at || new Date().toISOString(),
                read: false,
              });
            }
          }
        }
        for (const bk of buyerBk) {
          if (
            bk.status === "accepted" ||
            bk.status === "done" ||
            bk.status === "rejected" ||
            bk.status === "cancelled"
          ) {
            candidates.push({
              id: `bb:${bk.id}:${bk.status}`,
              kind: "buyer_update",
              title: isMr
                ? `बुकिंग अपडेट #${bk.booking_code}: ${bk.status.toUpperCase()}`
                : isHi
                ? `बुकिंग अपडेट #${bk.booking_code}: ${bk.status.toUpperCase()}`
                : `Booking Update #${bk.booking_code}: ${bk.status.toUpperCase()}`,
              body: `${bk.providers?.name || ""} • ${bk.booking_date}`,
              href: "/bookings",
              createdAt: bk.updated_at || bk.created_at || new Date().toISOString(),
              read: false,
            });
          }
        }
        for (const ord of buyerOrd) {
          const ds = ord.delivery_status;
          const pName = ord.delivery_partner?.full_name || "Delivery Partner";
          if (
            ord.status !== "cancelled" &&
            ord.status !== "rejected" &&
            ord.delivery_mode === "delivery" &&
            (ds === "assigned" || ds === "picked_up" || ds === "out_for_delivery" || ds === "delivered")
          ) {
            const titleMap: Record<string, string> = isMr
              ? {
                  assigned: `डिलिव्हरी पार्टनर निघाले! #${ord.order_code}`,
                  picked_up: `ऑर्डर दुकानातून पिकअप झाली! #${ord.order_code}`,
                  out_for_delivery: `ऑर्डर तुमच्या दारात येत आहे! #${ord.order_code}`,
                  delivered: `ऑर्डर डिलिव्हर झाली ✓ #${ord.order_code}`,
                }
              : isHi
              ? {
                  assigned: `डिलीवरी पार्टनर निकल चुके हैं! #${ord.order_code}`,
                  picked_up: `ऑर्डर दुकान से पिकअप हो गया! #${ord.order_code}`,
                  out_for_delivery: `ऑर्डर आपके दरवाजे पर आ रहा है! #${ord.order_code}`,
                  delivered: `ऑर्डर डिलीवर हो गया ✓ #${ord.order_code}`,
                }
              : {
                  assigned: `Delivery Partner On The Way! #${ord.order_code}`,
                  picked_up: `Order Picked Up from Shop! #${ord.order_code}`,
                  out_for_delivery: `Order Arriving Soon! #${ord.order_code}`,
                  delivered: `Order Delivered ✓ #${ord.order_code}`,
                };
            const otpNote =
              !(isSeller && appModeState === "seller") && ord.delivery_otp && ds !== "delivered"
                ? ` • OTP: ${ord.delivery_otp}`
                : "";
            candidates.push({
              id: `bod:${ord.id}:${ds}`,
              kind: "buyer_update",
              title: titleMap[ds],
              body: `${pName} (${ord.agro_shops?.shop_name || "Shop"})${otpNote}`,
              href: "/orders",
              createdAt: ord.updated_at || ord.created_at || new Date().toISOString(),
              read: false,
            });
          } else if (
            ord.status === "accepted" ||
            ord.status === "delivered" ||
            ord.status === "rejected" ||
            ord.status === "cancelled"
          ) {
            candidates.push({
              id: `bo:${ord.id}:${ord.status}`,
              kind: "buyer_update",
              title:
                ord.status === "accepted"
                  ? isMr
                    ? `दुकानदाराने ऑर्डर स्वीकारली ✓ #${ord.order_code}`
                    : isHi
                    ? `दुकानदार ने ऑर्डर स्वीकार किया ✓ #${ord.order_code}`
                    : `Shop Accepted Order ✓ #${ord.order_code}`
                  : ord.status === "cancelled" || ord.status === "rejected"
                  ? isMr
                    ? `ऑर्डर रद्द #${ord.order_code}`
                    : isHi
                    ? `ऑर्डर रद्द #${ord.order_code}`
                    : `Order Cancelled #${ord.order_code}`
                  : isMr
                  ? `ऑर्डर अपडेट #${ord.order_code}: ${ord.status.toUpperCase()}`
                  : isHi
                  ? `ऑर्डर अपडेट #${ord.order_code}: ${ord.status.toUpperCase()}`
                  : `Order Update #${ord.order_code}: ${ord.status.toUpperCase()}`,
              body:
                (ord.status === "cancelled" || ord.status === "rejected") && ord.cancel_reason
                  ? `${ord.agro_shops?.shop_name || "Shop"} • ${reasonLbl}: ${ord.cancel_reason}`
                  : `${ord.agro_shops?.shop_name || ""} • ₹${ord.total_amount}`,
              href: "/orders",
              createdAt: ord.updated_at || ord.created_at || new Date().toISOString(),
              read: false,
            });
          }
        }
        for (const enq of buyerEnq) {
          if (enq.status === "contacted" || enq.status === "resolved" || enq.status === "closed") {
            candidates.push({
              id: `be:${enq.id}:${enq.status}`,
              kind: "buyer_update",
              title: isMr
                ? `चौकशी अपडेट #${enq.enquiry_code}: ${enq.status.toUpperCase()}`
                : isHi
                ? `पूछताछ अपडेट #${enq.enquiry_code}: ${enq.status.toUpperCase()}`
                : `Enquiry Update #${enq.enquiry_code}: ${enq.status.toUpperCase()}`,
              body: isMr
                ? `${enq.target_name} ने प्रतिसाद दिला आहे.`
                : isHi
                ? `${enq.target_name} ने जवाब दिया है।`
                : `${enq.target_name} has responded.`,
              href: "/bookings",
              createdAt: enq.updated_at || enq.created_at || new Date().toISOString(),
              read: false,
            });
          }
        }

        for (const n of adminPushList) {
          if (!n?.id) continue;
          candidates.push({
            id: `adm:${String(n.id)}`,
            kind:
              n.target_role === "seller" || String(n.badge || "").startsWith("KYC")
                ? "order"
                : "buyer_update",
            title: String(n.title || "Me-Kisan OS"),
            body: String(n.message || ""),
            href: String(n.action_route || (n.target_role === "seller" ? "/seller" : "/")),
            createdAt: String(n.created_at || new Date().toISOString()),
            read: Boolean(n.is_read),
            badge: n.badge ? String(n.badge) : "INFO",
            ctaLabel: n.cta_label ? String(n.cta_label) : "Open Now",
            isAdminPush: true,
          });
        }

        candidates.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );

        let seenIds: string[] = [];
        let pushedIds: string[] = [];
        let readIds: string[] = [];
        try {
          seenIds = JSON.parse(localStorage.getItem("kisan_seen_notif_ids_v1") || "[]");
          pushedIds = JSON.parse(localStorage.getItem("kisan_os_pushed_ids_v1") || "[]");
          readIds = JSON.parse(localStorage.getItem("kisan_read_notif_ids_v1") || "[]");
        } catch {}
        const seenSet = new Set(seenIds);
        const pushedSet = new Set(pushedIds);
        const readSet = new Set(readIds);
        const brandNew = candidates.filter((c) => !seenSet.has(c.id));
        const brandNewAdmin = brandNew.filter((c) => c.isAdminPush);
        const isPageVisible =
          typeof document === "undefined" || document.visibilityState === "visible";

        // Always keep liveNotifications populated with latest recent Seller, Buyer & Zomato Push alerts
        if (candidates.length > 0) {
          setLiveNotifications((prev) => {
            const prevReadIds = new Set(prev.filter((p) => p.read).map((p) => p.id));
            const hydrated = candidates.slice(0, 30).map((c) => ({
              ...c,
              read: Boolean(c.read) || readSet.has(c.id) || prevReadIds.has(c.id),
            }));
            try {
              localStorage.setItem("kisan_live_notifs_v1", JSON.stringify(hydrated));
            } catch {}
            return hydrated;
          });
        }

        // Only mark popup toast seen when page is visible so tab switches never swallow alerts
        if (brandNew.length > 0 && isPageVisible) {
          const firstNew = brandNewAdmin[0] ?? brandNew[0];
          const updatedSeen = [...brandNew.map((b) => b.id), ...seenIds].slice(0, 150);
          try {
            localStorage.setItem("kisan_seen_notif_ids_v1", JSON.stringify(updatedSeen));
          } catch {}

          setToastAlert({
            id: firstNew.id,
            title: firstNew.title,
            body: firstNew.body,
            href: firstNew.href,
            badge: firstNew.badge,
            ctaLabel: firstNew.ctaLabel,
            isAdminPush: firstNew.isAdminPush,
          });
          playAlertTone();
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("kisan-live-sync"));
          }
        }

        if (
          typeof window !== "undefined" &&
          "Notification" in window &&
          window.Notification.permission === "granted"
        ) {
          const toPush = candidates.filter((c) => !pushedSet.has(c.id)).slice(0, 3);
          if (toPush.length > 0) {
            const deliveredIds: string[] = [];
            for (const item of toPush) {
              const ok = await fireBrowserNotification(item.title, item.body, item.href, item.id);
              if (ok) deliveredIds.push(item.id);
            }
            if (deliveredIds.length > 0) {
              const updatedPushed = [...deliveredIds, ...pushedIds].slice(0, 150);
              try {
                localStorage.setItem("kisan_os_pushed_ids_v1", JSON.stringify(updatedPushed));
              } catch {}
            }
          }
        }
      } catch {
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [fireBrowserNotification, playAlertTone]
  );

  const triggerNotificationSync = useCallback(async () => {
    const token = accessTokenRef.current || "";
    await syncLiveEvents(isSellerRef.current, token);
  }, [syncLiveEvents]);

  const requestNotificationPermission = useCallback(async (): Promise<
    NotificationPermission | "unsupported"
  > => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotificationPermission("unsupported");
      return "unsupported";
    }
    try {
      const res = await new Promise<NotificationPermission>((resolve) => {
        try {
          const maybePromise = window.Notification.requestPermission((perm) => resolve(perm));
          if (maybePromise && typeof maybePromise.then === "function") {
            maybePromise.then(resolve).catch(() => resolve(window.Notification.permission));
          }
        } catch {
          resolve(window.Notification.permission);
        }
      });
      setNotificationPermission(res);
      if (res === "granted") {
        const curLang = languageRef.current;
        const enabledBody =
          curLang === "mr"
            ? "नवीन बुकिंग, ऑर्डर आणि चौकशी येताच तुम्हाला येथे नोटिफिकेशन मिळेल."
            : curLang === "hi"
            ? "नई बुकिंग, ऑर्डर और पूछताछ आते ही आपको यहाँ नोटिफिकेशन मिलेगा।"
            : "You will receive instant alerts here for new bookings, orders, and enquiries.";
        await fireBrowserNotification(
          curLang === "mr" ? "MeKisan OS अलर्ट सुरू ✓" : "MeKisan OS Alerts Enabled ✓",
          enabledBody,
          isSellerRef.current ? "/" : "/bookings",
          "mekisan-alerts-enabled"
        );
        playAlertTone();
        setToastAlert({
          id: `perm-${Date.now()}`,
          title: curLang === "mr" ? "Notifications सुरू ✓" : "Notifications Enabled ✓",
          body: enabledBody,
          href: isSellerRef.current ? "/" : "/bookings",
        });
        if (accessTokenRef.current) {
          syncLiveEvents(isSellerRef.current, accessTokenRef.current);
        }
      }
      return res;
    } catch {
      return window.Notification.permission;
    }
  }, [fireBrowserNotification, playAlertTone, syncLiveEvents]);

  const refreshSellerStatus = useCallback(
    async (autoSwitchToSeller = false): Promise<boolean> => {
      if (!accessToken) {
        setIsSeller(false);
        return false;
      }
      try {
        const headers = { Authorization: `Bearer ${accessToken}` };
        const [provRes, shopRes] = await Promise.all([
          fetch("/api/providers?ownerOnly=true", { headers }),
          fetch("/api/shops?ownerOnly=true&includeOsm=false", { headers }),
        ]);
        const [provJ, shopJ] = await Promise.all([
          provRes.json().catch(() => ({})),
          shopRes.json().catch(() => ({})),
        ]);
        const hasProv = Array.isArray(provJ.providers) && provJ.providers.length > 0;
        const hasShop = Array.isArray(shopJ.shops) && shopJ.shops.length > 0;
        let hasBiz = false;
        if (!hasProv && !hasShop) {
          const bizRes = await fetch("/api/market/seller/business", { headers });
          const bizJ = await bizRes.json().catch(() => ({}));
          hasBiz = Boolean(bizJ?.business?.id);
        }
        const sellerFound = hasProv || hasShop || hasBiz;
        isSellerRef.current = sellerFound;
        setIsSeller(sellerFound);
        try {
          localStorage.setItem("kisan_is_seller", sellerFound ? "1" : "0");
          const explicitMode = localStorage.getItem("kisan_app_mode");
          if (sellerFound && (autoSwitchToSeller || !explicitMode)) {
            setAppModeState("seller");
            localStorage.setItem("kisan_app_mode", "seller");
          } else if (!sellerFound) {
            setAppModeState("buyer");
            localStorage.removeItem("kisan_app_mode");
          }
        } catch {}
        await syncLiveEvents(sellerFound, accessToken);
        return sellerFound;
      } catch {
        return false;
      }
    },
    [accessToken, syncLiveEvents]
  );

  useEffect(() => {
    if (!accessToken) return;
    let hasCached = false;
    try {
      hasCached = localStorage.getItem("kisan_is_seller") !== null;
    } catch {}
    if (!hasCached) {
      void refreshSellerStatus(false);
      return;
    }
    const timer = window.setTimeout(() => {
      void refreshSellerStatus(false);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [accessToken, refreshSellerStatus]);

  useEffect(() => {
    const token = accessToken || "";
    const triggerSync = () => syncLiveEvents(isSellerRef.current, token);
    const bootSync = window.setTimeout(triggerSync, 250);

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        triggerSync();
      }
    }, 20000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        triggerSync();
      }
    };
    window.addEventListener("focus", triggerSync);
    document.addEventListener("visibilitychange", onVisibility);

    // Real-time instant notification updates via Supabase Realtime
    const sb = getSupabaseBrowserClient();
    let debounceTimer: number | null = null;
    const scheduleRealtimeSync = () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        triggerSync();
        window.dispatchEvent(new CustomEvent("kisan-live-sync"));
      }, 250);
    };

    const channel = sb
      ? (() => {
          let ch = sb
            .channel(`kisan-live-alerts-${supabaseUser?.id || "guest"}`)
            .on(
              "postgres_changes",
              { event: "INSERT", schema: "public", table: "app_notifications" },
              scheduleRealtimeSync
            );
          if (token) {
            ch = ch
              .on(
                "postgres_changes",
                { event: "*", schema: "public", table: "bookings" },
                scheduleRealtimeSync
              )
              .on(
                "postgres_changes",
                { event: "*", schema: "public", table: "orders" },
                scheduleRealtimeSync
              )
              .on(
                "postgres_changes",
                { event: "*", schema: "public", table: "seller_enquiries" },
                scheduleRealtimeSync
              );
          }
          return ch.subscribe();
        })()
      : null;

    return () => {
      window.clearTimeout(bootSync);
      window.clearInterval(interval);
      if (debounceTimer) window.clearTimeout(debounceTimer);
      window.removeEventListener("focus", triggerSync);
      document.removeEventListener("visibilitychange", onVisibility);
      if (sb && channel) {
        sb.removeChannel(channel);
      }
    };
  }, [accessToken, supabaseUser?.id, syncLiveEvents]);

  const effectiveAppMode: "buyer" | "seller" = isSeller ? appModeState : "buyer";
  const unreadNotificationCount = liveNotifications.filter((n) => !n.read).length;

  const refreshAppConfig = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        app: effectiveAppMode,
        platform: "android",
        version: CURRENT_KISAN_APP_VERSION,
      });
      if (supabaseUser?.id) qs.set("userId", supabaseUser.id);
      if (farmerPhone) qs.set("phone", farmerPhone);
      if (supabaseUser?.email) qs.set("email", supabaseUser.email);

      const res = await fetch(`/api/app-config?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as ClientAppEvaluation;
        setAppConfigStatus(json);
        try {
          sessionStorage.setItem(`kisan_app_cfg_${effectiveAppMode}`, JSON.stringify(json));
        } catch {}
      }
    } catch {}
  }, [effectiveAppMode, farmerPhone, supabaseUser?.email, supabaseUser?.id]);

  useEffect(() => {
    try {
      const cached = sessionStorage.getItem(`kisan_app_cfg_${effectiveAppMode}`);
      if (cached) {
        setAppConfigStatus(JSON.parse(cached) as ClientAppEvaluation);
      }
    } catch {}
    const initTimer = window.setTimeout(() => {
      void refreshAppConfig();
    }, 350);

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshAppConfig();
      }
    }, 60000);

    const onVisOrFocus = () => {
      if (document.visibilityState === "visible") {
        void refreshAppConfig();
      }
    };
    window.addEventListener("focus", onVisOrFocus);
    document.addEventListener("visibilitychange", onVisOrFocus);

    const sb = getSupabaseBrowserClient();
    const channel = sb
      ? sb
          .channel(`kisan-app-config-${effectiveAppMode}`)
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "app_system_settings" },
            () => {
              void refreshAppConfig();
            }
          )
          .subscribe()
      : null;

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
      window.removeEventListener("focus", onVisOrFocus);
      document.removeEventListener("visibilitychange", onVisOrFocus);
      if (sb && channel) {
        sb.removeChannel(channel);
      }
    };
  }, [effectiveAppMode, refreshAppConfig]);

  const t = useMemo(() => getTranslation(language), [language]);
  const farmerName = customFarmerName.trim() ? customFarmerName : t.defaultFarmerName;

  return (
    <KisanContext.Provider
      value={{
        language,
        setLanguage,
        t,
        darkMode,
        toggleDarkMode,
        location,
        setLocation,
        detectGpsLocation,
        gpsLoading,
        gpsError,
        weather,
        weatherLoading,
        weatherError,
        refreshWeather: (force = true) => {
          if (location) fetchWeather(location.lat, location.lon, force);
          else detectGpsLocation();
        },
        scanHistory,
        addScanRecord,
        certificates,
        addCertificate,
        latestMandi,
        setLatestMandi,
        favorites,
        toggleFavorite,
        farmerName,
        customFarmerName,
        setFarmerName,
        farmerPhone,
        setFarmerPhone,
        authLoading,
        onboardingCompleted,
        saveFarmerOnboarding,
        supabaseUser,
        accessToken,
        supabaseConfigured,
        signOutSupabase,
        isSeller,
        appMode: effectiveAppMode,
        setAppMode,
        refreshSellerStatus,
        notificationPermission,
        notificationsEnabled,
        toggleNotificationsEnabled,
        requestNotificationPermission,
        triggerNotificationSync,
        liveNotifications,
        unreadNotificationCount,
        markNotificationRead,
        markAllNotificationsRead,
        appConfigStatus,
        refreshAppConfig,
        toastAlert,
        dismissToastAlert,
      }}
    >
      {children}
    </KisanContext.Provider>
  );
}

export function useKisan() {
  const ctx = useContext(KisanContext);
  if (!ctx) throw new Error("useKisan must be used inside KisanProvider");
  return ctx;
}
