"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import type { User, Session } from "@supabase/supabase-js";
import { getTranslation } from "@/data/translations";
import { WeatherData } from "@/lib/weatherUtils";
import { getSupabaseBrowserClient } from "@/lib/supabase";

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
  diseaseName: string;
  diseaseEnglish?: string;
  severity: string;
  confidenceLevel: string;
  thumbnail?: string;
  isOfflineFallback?: boolean;
  date: string;
  engine: string;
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
  requestNotificationPermission: () => Promise<NotificationPermission | "unsupported">;
  liveNotifications: LiveNotificationItem[];
  unreadNotificationCount: number;
  markAllNotificationsRead: () => void;
  toastAlert: { id: string; title: string; body: string; href: string } | null;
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
  const [liveNotifications, setLiveNotifications] = useState<LiveNotificationItem[]>([]);
  const [toastAlert, setToastAlert] = useState<{
    id: string;
    title: string;
    body: string;
    href: string;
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
        try {
          localStorage.removeItem("kisan_onboarding_done");
          localStorage.removeItem("kisan_farmer_phone");
          localStorage.removeItem("kisan_farmer_name");
          localStorage.removeItem("kisan_is_seller");
          localStorage.removeItem("kisan_app_mode");
          localStorage.removeItem("kisan_live_notifs_v1");
          localStorage.removeItem("kisan_seen_notif_ids_v1");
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
        if (!alreadyHasLoc) {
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
        .then(async ({ data }: { data: { session: Session | null } }) => {
          if (data?.session?.access_token) {
            const { data: userCheck, error: userErr } = await sb.auth.getUser();
            if (userErr || !userCheck?.user) {
              await sb.auth.signOut().catch(() => {});
              syncUserOnboarding(null);
              setAccessToken(null);
              return;
            }
            syncUserOnboarding(userCheck.user);
            setAccessToken(data.session.access_token);
          } else {
            syncUserOnboarding(null);
            setAccessToken(null);
          }
        })
        .finally(() => setAuthLoading(false));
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
  useEffect(() => {
    isSellerRef.current = isSeller;
  }, [isSeller]);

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

  const fireBrowserNotification = useCallback(async (title: string, body: string, url = "/seller") => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (window.Notification.permission !== "granted") return;
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg && "showNotification" in reg) {
        await reg.showNotification(title, {
          body,
          icon: "/brand/icon-192-v2.png",
          badge: "/brand/icon-192-v2.png",
          tag: `kisan-os-${Date.now()}`,
          data: { url },
        });
        return;
      }
    } catch {}
    try {
      new window.Notification(title, {
        body,
        icon: "/brand/icon-192-v2.png",
      });
    } catch {}
  }, []);

  const requestNotificationPermission = useCallback(async (): Promise<
    NotificationPermission | "unsupported"
  > => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotificationPermission("unsupported");
      return "unsupported";
    }
    try {
      const res = await window.Notification.requestPermission();
      setNotificationPermission(res);
      if (res === "granted") {
        await fireBrowserNotification(
          "MeKisan OS Alerts Enabled",
          "नवीन बुकिंग, ऑर्डर आणि चौकशी येताच तुम्हाला येथे नोटिफिकेशन मिळेल.",
          "/seller"
        );
      }
      return res;
    } catch {
      return window.Notification.permission;
    }
  }, [fireBrowserNotification]);

  const markAllNotificationsRead = useCallback(() => {
    setLiveNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, read: true }));
      try {
        localStorage.setItem("kisan_live_notifs_v1", JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const dismissToastAlert = useCallback(() => setToastAlert(null), []);

  const syncLiveEvents = useCallback(
    async (sellerFlag: boolean, token: string) => {
      try {
        const headers = { Authorization: `Bearer ${token}` };
        const reqs: Promise<Response>[] = [
          fetch("/api/bookings", { headers }),
          fetch("/api/orders", { headers }),
          fetch("/api/enquiries", { headers }),
        ];
        if (sellerFlag) {
          reqs.push(
            fetch("/api/bookings?scope=seller", { headers }),
            fetch("/api/orders?scope=seller", { headers }),
            fetch("/api/enquiries?scope=seller", { headers })
          );
        }
        const responses = await Promise.all(reqs);
        const jsons = await Promise.all(responses.map((r) => r.json().catch(() => ({}))));

        const buyerBk = Array.isArray(jsons[0]?.bookings) ? jsons[0].bookings : [];
        const buyerOrd = Array.isArray(jsons[1]?.orders) ? jsons[1].orders : [];
        const buyerEnq = Array.isArray(jsons[2]?.enquiries) ? jsons[2].enquiries : [];

        const sellerBk = sellerFlag && Array.isArray(jsons[3]?.bookings) ? jsons[3].bookings : [];
        const sellerOrd = sellerFlag && Array.isArray(jsons[4]?.orders) ? jsons[4].orders : [];
        const sellerEnq = sellerFlag && Array.isArray(jsons[5]?.enquiries) ? jsons[5].enquiries : [];

        const candidates: LiveNotificationItem[] = [];
        for (const enq of sellerEnq) {
          if (enq.status === "pending") {
            candidates.push({
              id: `se:${enq.id}:${enq.status}`,
              kind: "enquiry",
              title: `नवीन चौकशी • ${enq.buyer_name}`,
              body: `${enq.target_name}: "${enq.message}"`,
              href: "/seller",
              createdAt: enq.created_at || new Date().toISOString(),
              read: false,
            });
          }
        }
        for (const bk of sellerBk) {
          if (bk.status === "pending") {
            candidates.push({
              id: `sb:${bk.id}:${bk.status}`,
              kind: "booking",
              title: `नवीन ऑनलाईन बुकिंग • ${bk.farmer_name}`,
              body: `${bk.providers?.name || bk.booking_code} • ${bk.booking_date} • ₹${bk.estimated_amount}`,
              href: "/seller",
              createdAt: bk.created_at || new Date().toISOString(),
              read: false,
            });
          }
        }
        for (const ord of sellerOrd) {
          if (ord.status === "pending") {
            candidates.push({
              id: `so:${ord.id}:${ord.status}`,
              kind: "order",
              title: `नवीन ऑर्डर • ${ord.farmer_name}`,
              body: `${ord.agro_shops?.shop_name || ord.order_code} • ₹${ord.total_amount}`,
              href: "/seller",
              createdAt: ord.created_at || new Date().toISOString(),
              read: false,
            });
          }
        }
        for (const bk of buyerBk) {
          if (bk.status === "accepted" || bk.status === "done" || bk.status === "rejected") {
            candidates.push({
              id: `bb:${bk.id}:${bk.status}`,
              kind: "buyer_update",
              title: `बुकिंग अपडेट #${bk.booking_code}: ${bk.status.toUpperCase()}`,
              body: `${bk.providers?.name || ""} • ${bk.booking_date}`,
              href: "/bookings",
              createdAt: bk.updated_at || bk.created_at || new Date().toISOString(),
              read: false,
            });
          }
        }
        for (const ord of buyerOrd) {
          if (ord.status === "accepted" || ord.status === "delivered" || ord.status === "rejected") {
            candidates.push({
              id: `bo:${ord.id}:${ord.status}`,
              kind: "buyer_update",
              title: `ऑर्डर अपडेट #${ord.order_code}: ${ord.status.toUpperCase()}`,
              body: `${ord.agro_shops?.shop_name || ""} • ₹${ord.total_amount}`,
              href: "/bookings",
              createdAt: ord.updated_at || ord.created_at || new Date().toISOString(),
              read: false,
            });
          }
        }
        for (const enq of buyerEnq) {
          if (enq.status === "contacted" || enq.status === "resolved") {
            candidates.push({
              id: `be:${enq.id}:${enq.status}`,
              kind: "buyer_update",
              title: `चौकशी अपडेट #${enq.enquiry_code}: ${enq.status.toUpperCase()}`,
              body: `${enq.target_name} ने प्रतिसाद दिला आहे.`,
              href: "/bookings",
              createdAt: enq.created_at || new Date().toISOString(),
              read: false,
            });
          }
        }

        let seenIds: string[] = [];
        try {
          seenIds = JSON.parse(localStorage.getItem("kisan_seen_notif_ids_v1") || "[]");
        } catch {}
        const seenSet = new Set(seenIds);
        const brandNew = candidates.filter((c) => !seenSet.has(c.id));

        if (brandNew.length > 0) {
          const updatedSeen = [...brandNew.map((b) => b.id), ...seenIds].slice(0, 150);
          try {
            localStorage.setItem("kisan_seen_notif_ids_v1", JSON.stringify(updatedSeen));
          } catch {}

          setLiveNotifications((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const merged = [...brandNew.filter((b) => !existingIds.has(b.id)), ...prev].slice(0, 30);
            try {
              localStorage.setItem("kisan_live_notifs_v1", JSON.stringify(merged));
            } catch {}
            return merged;
          });

          const firstNew = brandNew[0];
          setToastAlert({
            id: firstNew.id,
            title: firstNew.title,
            body: firstNew.body,
            href: firstNew.href,
          });
          fireBrowserNotification(firstNew.title, firstNew.body, firstNew.href);
        }
      } catch {}
    },
    [fireBrowserNotification]
  );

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
        const sellerFound = hasProv || hasShop;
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
    refreshSellerStatus(false);
  }, [accessToken, refreshSellerStatus]);

  useEffect(() => {
    if (!accessToken) return;
    const interval = window.setInterval(() => {
      syncLiveEvents(isSellerRef.current, accessToken);
    }, 25000);
    const onFocus = () => syncLiveEvents(isSellerRef.current, accessToken);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [accessToken, syncLiveEvents]);

  const effectiveAppMode: "buyer" | "seller" = isSeller ? appModeState : "buyer";
  const unreadNotificationCount = liveNotifications.filter((n) => !n.read).length;

  const t = getTranslation(language);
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
        requestNotificationPermission,
        liveNotifications,
        unreadNotificationCount,
        markAllNotificationsRead,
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
