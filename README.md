# Kisan AI (Kisan OS) — Real-Data Production PWA

Mobile-first 8-language Indian Farmer PWA powered by Next.js 15, Supabase (PostgreSQL + Auth + RLS), Google Gemini, Open-Meteo, Agmarknet (`data.gov.in`), and OpenStreetMap Overpass.

Zero hardcoded mock prices, ratings, distances, or fake confidence scores: every displayed metric shows its **Source** and **Last Updated** timestamp (or an honest empty/offline-cached state).

---

## 1. Prerequisites & API Keys

1. **Google Gemini API Key (Free tier):**
   - Go to [Google AI Studio](https://aistudio.google.com/apikey) and create an API key.
   - Set `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-3.5-flash-lite`.
2. **Agmarknet Mandi API Key (`data.gov.in`):**
   - Register free on [data.gov.in](https://data.gov.in/), open your profile / API key section, and generate a personal API key.
   - Dataset resource ID used: `9ef84268-d588-465a-a308-a864a43d0070` (*Current daily price of various commodities from various markets*).
   - Set `DATA_GOV_API_KEY`.
3. **Supabase Project (Database, Auth, RLS):**
   - Create a project on [Supabase](https://supabase.com/dashboard).
   - Open **SQL Editor** and run the full migration file: [supabase/migrations/001_kisan_schema.sql](./supabase/migrations/001_kisan_schema.sql).
   - Enable **Phone OTP** and/or **Google OAuth** under **Authentication → Providers**.
   - Copy Project URL, Anon Key, and Service Role Key into `.env.local`.

---

## 2. Local Setup

```bash
cp .env.local.example .env.local
# Fill GEMINI_API_KEY, DATA_GOV_API_KEY, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY

npm install
npm run dev
```

Verify health endpoint:
```bash
curl http://localhost:3000/api/analyze-leaf/health
```

---

## 3. Vercel Deployment & Daily Mandi Sync Cron

1. Push repository to GitHub/GitLab and import into [Vercel](https://vercel.com/).
2. Add all variables from `.env.local.example` under **Project Settings → Environment Variables**.
3. `vercel.json` automatically configures a daily Vercel Cron job (`/api/cron/sync-mandi` at `0 2 * * *`) to cache Agmarknet prices into Supabase `mandi_prices` so 14–90 day historical trends accumulate automatically.

---

## 4. API Routes Overview

- `GET /api/analyze-leaf/health` — Live Gemini key & model connectivity check.
- `POST /api/analyze-leaf` — 1–3 leaf photos crop & disease Vision diagnosis.
- `POST /api/weather-advice` — Real Open-Meteo hourly/soil/ET₀ + 7-day forecast analyzed by Gemini.
- `GET /api/mandi` — Live Agmarknet rates from `data.gov.in` with Supabase fallback cache.
- `GET /api/cron/sync-mandi` — Daily Vercel cron sync into Supabase `mandi_prices`.
- `POST /api/mandi-predict` — Trend/moving-average stats on 30–90 day Supabase history + Gemini advisory (`>=14` days required).
- `GET / POST /api/shops` — Nearby Krushi Seva Kendras (Supabase `agro_shops` + Haversine distance + OpenStreetMap Overpass unverified listings).
- `GET / POST /api/shop-products` — Shopkeeper per-shop pricing & stock management (blocks India-banned pesticides).
- `POST /api/shop-reviews` — Verified farmer reviews tied to real orders/contacts.
- `GET / POST / PATCH /api/orders` — Medicine orders in Supabase `orders` with status workflow.
- `GET / POST / PATCH /api/providers` & `/api/bookings` — Real machinery & labor listings and booking workflow.
- `POST /api/grade-produce` — 1–3 harvest photos produce quality grading + Supabase certificate (`grade_certificates`).
- `POST /api/ask-ai` — Multi-turn farmer agronomist chat with injected live weather, crop, scan, and mandi context.
