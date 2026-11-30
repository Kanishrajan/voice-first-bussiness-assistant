# VoiceFirst — AI-Powered Micro-Commerce Intelligence

**Speak Once. Build Your Business.**

VoiceFirst is a full-stack SaaS platform built for Indian artisans, street vendors, home-based entrepreneurs, and local manufacturers using a **Traditional White Brutalist** design system, **Supabase** (Auth, PostgreSQL, Row-Level Security, Private Storage), **Drizzle ORM**, and **Google Gemini AI**.

---

## 1. Environment Variables

Copy `.env.example` to `.env` (never commit `.env` to Git) or configure these secrets in AI Studio **Settings > Secrets**:

| Variable | Visibility | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public Browser + Server | Your Supabase Project URL (`https://<ref>.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public Browser + Server | Your Supabase Publishable (`sb_publishable_...`) key |
| `SUPABASE_SECRET_KEY` | **Server-Only** | Privileged Supabase Secret (`sb_secret_...`) key for server JWT verification & signed Storage URLs |
| `DATABASE_URL` | **Server-Only** | PostgreSQL connection string (`postgresql://postgres.pmjyhbyuswuikuolumgs:[YOUR-DATABASE-PASSWORD]@aws-1-ap-northeast-1.pooler.supabase.com:6543/postgres`) |
| `GEMINI_API_KEY` | **Server-Only** | Google Gemini API key for conversational voice, transcription, TTS, and marketing copy |
| `APP_URL` / `NEXT_PUBLIC_APP_URL` / `NEXT_PUBLIC_SITE_URL` | Public | Production app URL (`https://voice-first-bussiness-assistant.vercel.app`; `http://localhost:3000` in local `.env` only) |
| `MAPBOX_ACCESS_TOKEN` | **Server-Only** (Optional) | Optional maps integration token |
| `SENTRY_DSN` | **Server-Only** (Optional) | Optional error monitoring DSN |

> **Security Note:** `SUPABASE_SECRET_KEY`, `DATABASE_URL`, and `GEMINI_API_KEY` are strictly server-only and are never exposed in Vite browser bundles.

---

## 2. Database Setup & Migrations (Supabase PostgreSQL + Drizzle ORM)

Version-controlled SQL migrations live in `src/db/migrations/`:

1. `0000_initial_voicefirst_schema.sql` — All 21 normalized tables (`profiles`, `businesses`, `business_members`, `suppliers`, `inventory`, `supplier_materials`, `material_prices`, `products`, `product_images`, `product_materials`, `cost_records`, `pricing_recommendations`, `sales_records`, `conversations`, `conversation_messages`, `voice_transcripts`, `marketing_contents`, `catalogues`, `catalogue_products`, `notifications`, `audit_logs`).
2. `0001_rls_and_storage.sql` — Enables **Row-Level Security (RLS)** on all 21 tables, creates `handle_new_user()` auth profile trigger, creates private Supabase Storage buckets (`product-images` and `business-documents`), and applies business-scoped `storage.objects` policies.
3. `0002_ensure_profiles_schema.sql` — Non-destructive idempotent alignment of `public.profiles` columns, defaults, primary key, RLS policies, and `handle_new_user()` trigger.

### How to Apply Migrations

1. Set `DATABASE_URL` in your environment with your actual Supabase database password:
   ```bash
   export DATABASE_URL="postgresql://postgres.pmjyhbyuswuikuolumgs:YOUR_ACTUAL_PASSWORD@aws-1-ap-northeast-1.pooler.supabase.com:6543/postgres"
   ```
2. Apply all migrations in order using Drizzle:
   ```bash
   npm run db:migrate
   ```
   *(Alternatively, paste `0000_initial_voicefirst_schema.sql`, `0001_rls_and_storage.sql`, and `0002_ensure_profiles_schema.sql` in order into the Supabase SQL Editor and run them.)*

3. Seed the clearly-labelled demonstration business (**Madurai Handcraft Works**):
   ```bash
   npm run db:seed
   ```

4. If you later edit `src/db/schema.ts`, generate a new migration with:
   ```bash
   npm run db:generate
   ```

---

## 3. Supabase Authentication & Storage Setup

1. In your Supabase Dashboard → **Authentication → URL Configuration**:
   - **Site URL**: `https://voice-first-bussiness-assistant.vercel.app`
   - **Redirect URLs**:
     - `https://voice-first-bussiness-assistant.vercel.app/auth/callback`
     - `https://voice-first-bussiness-assistant.vercel.app/reset-password`
     - Local development only: `http://localhost:3000/auth/callback` and `http://localhost:3000/reset-password`
2. Enable **Email** provider (with PKCE / email confirmation enabled) and **Google** OAuth provider under **Authentication → Providers**.
3. Storage buckets `product-images` (5 MB max; JPEG/PNG/WEBP) and `business-documents` (10 MB max; PDF/JPEG/PNG) are provisioned as **private (`public = false`)** by `0001_rls_and_storage.sql` and accessed strictly via server-generated signed URLs.

---

## 4. Development, Testing & Build

```bash
# Install dependencies
npm install

# Run full-stack Express + Vite dev server on port 3000
npm run dev

# Run TypeScript check
npm run lint

# Run Vitest unit & authorization tests
npm test

# Build production frontend bundle
npm run build

# Start production server
npm run start
```

---

## 5. GitHub & Vercel Deployment

1. **Connect GitHub in Google AI Studio**: Click the GitHub integration button in AI Studio, create or link your repository, and sync generated files (`.env*` is excluded via `.gitignore`).
2. **Pull / Push Locally**:
   ```bash
   git clone <your-repo-url>
   cd <your-repo>
   npm install
   cp .env.example .env
   ```
3. **Configure Vercel Environment Variables** (`Project Settings → Environment Variables`):
   - `NEXT_PUBLIC_APP_URL` = `https://voice-first-bussiness-assistant.vercel.app`
   - `NEXT_PUBLIC_SITE_URL` = `https://voice-first-bussiness-assistant.vercel.app`
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://pmjyhbyuswuikuolumgs.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = `sb_publishable_...`
   - `SUPABASE_SECRET_KEY` = `sb_secret_...` *(Server-only)*
   - `DATABASE_URL` = `postgresql://postgres.pmjyhbyuswuikuolumgs:[YOUR-DATABASE-PASSWORD]@aws-1-ap-northeast-1.pooler.supabase.com:6543/postgres` *(Server-only)*
   - `GEMINI_API_KEY` = `...` *(Server-only)*
4. **Deploy**: Run `npm run db:migrate` once against your Supabase PostgreSQL instance, and deploy on Vercel (`vercel.json` handles client-side route rewrites including `/auth/callback` and `/reset-password`).
