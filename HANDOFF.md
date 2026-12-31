# SuperMoc — Complete Project Handoff Guide (Device Switch)

> **Created:** `2026-12-31`  
> **Repo:** `https://github.com/ridoytech/SuperMoc.git` (`main`, 170 commits: `99139ca` → `c8973d6`)  
> **Live Frontend:** `https://supermoc.vercel.app`  
> **Live Backend API:** `https://supermoc-api.onrender.com`  
> **Security Rule:** No passwords, API keys, DB connection passwords, or tokens are written in this file. Copy real secret values securely from your existing `backend/.env` or the Render / Vercel / TiDB Cloud / Cloudinary dashboards.

---

## 1. Accounts & Cloud Services (Why We Logged In)

| Service | Account / URL / Identifier | Purpose & Why We Logged In | Auto-Deploy Trigger |
| :--- | :--- | :--- | :--- |
| **GitHub** | `ridoytech` (`ridoy101090@gmail.com`)<br>Repo: `https://github.com/ridoytech/SuperMoc.git`<br>Branch: `main` | Main source code repository. Every verified code/config change is committed and pushed directly to `origin main` (per `AGENTS.md`). | Source of truth for Vercel, Render & GitHub Actions. |
| **Vercel (Frontend)** | Project: `supermoc`<br>URL: `https://supermoc.vercel.app`<br>Root Directory: `frontend` (Free Hobby) | Logged in to import/link `ridoytech/SuperMoc`, set `NEXT_PUBLIC_API_URL` and `INTERNAL_API_URL`, and inspect/verify live deployments. | Auto-deploys on every `git push origin main` touching `frontend/`. |
| **Render (Backend — Active)** | URL: `https://supermoc-api.onrender.com`<br>Root Directory: `backend` | Logged in to host the live 24/7 NestJS API, set cloud Environment Variables (`DATABASE_URL`, multi-key AI pools `GROQ_API_KEYS` / `GEMINI_API_KEYS` / `MISTRAL_API_KEYS` / `OPENROUTER_API_KEYS`, `CLOUDINARY_*`, `FRONTEND_URL`), inspect logs, and trigger **Manual Deploy**. | GitHub Action [`.github/workflows/deploy-render.yml`](.github/workflows/deploy-render.yml) fires when `backend/**` changes **if** `RENDER_DEPLOY_HOOK` secret is set in GitHub Actions. |
| **Hugging Face Spaces (Backup Option)** | Workflow: [`.github/workflows/deploy-hf.yml`](.github/workflows/deploy-hf.yml)<br>Guide: [`DEPLOY.md`](DEPLOY.md) | Alternative free 16 GB RAM Docker backend + Linux Piper TTS setup (port `7860`). Only runs if GitHub Actions `HF_SPACE` variable and `HF_TOKEN` secret are set. | Optional / inactive while Render is primary. |
| **TiDB Cloud Serverless (MySQL DB)** | Host: `gateway01.ap-southeast-1.prod.aws.tidbcloud.com:4000`<br>Database: `supermoc` (`?sslaccept=strict`) | Cloud 24/7 MySQL database used by both Render and local scripts (`prisma`). All 174 `MockTest` rows, 10MS lectures, vocab decks, users, routines, and Whisper segments live here. | Managed database (copy `DATABASE_URL` from `backend/.env` or TiDB dashboard). |
| **Cloudinary (Cloud Uploads)** | Configured via `CLOUDINARY_*` env vars | Permanent storage for uploaded `.md`, `.mp3`/`.wav`, PDF page images, and writing charts so container restarts never wipe files. | Runtime API storage. |
| **Google Cloud / AI Providers** | Groq, Google Gemini AI Studio, Mistral, OpenRouter | Used for Nikolas AI chat/vision, Daily Routine PDF generation, sentence suggestions, Whisper listening timestamps, and mistake analysis with auto key rotation + 429 cooldown. | Configured in Render / `backend/.env`. |

### ⚠️ Important Pending Action on Render
Several backend commits (`4bdacbc`, `0fe1956`, `e119f5a`, `fedabb7`, `c8973d6`) were pushed to `origin main`, and **frontend workarounds** are already live on Vercel so the app keeps working. Still, on your new device, log into **Render → `supermoc-api` → Manual Deploy → Deploy latest commit** so the backend natively runs `c8973d6`!

Also verify these **GitHub Repository Secrets** (`Settings → Secrets and variables → Actions`):
- `RENDER_DEPLOY_HOOK` — so future pushes touching `backend/` auto-trigger Render without manual clicks.
- *(Optional)* `HF_TOKEN` (secret) and `HF_SPACE` (variable) if you ever switch to Hugging Face Spaces.

---

## 2. Tech Stack & Architecture

- **Monorepo Root:** `package.json` (`concurrently` runs API + WEB together via `npm run dev`)
- **Backend (`backend/`, local port `4000`):**
  - NestJS 11 + Prisma 6 + MySQL (TiDB Cloud Serverless in production)
  - Modules (`backend/src/`): `admin`, `ai`, `attempts`, `auth`, `books`, `coach`, `practice`, `prisma`, `storage`, `tests`, `translate`, `voice`
  - TTS: `node-edge-tts` (`bn-BD` native Bangladeshi neural voices + English neural voices) + local Piper TTS fallback (`backend/piper/`, gitignored)
  - Build/Start: `npm run build` (`nest build`) → `node dist/src/main`
- **Frontend (`frontend/`, local port `3000`):**
  - Next.js 15 App Router + React 19 + Framer Motion + Lucide React + `pdfjs-dist`
  - **No Tailwind CSS** — uses custom CSS (`frontend/src/app/globals.css` and `frontend/src/app/landing.css`)
  - Fonts: `Sora` (English landing headings), `HeadlineBangla.ttf` (`frontend/public/fonts/`), `Hind Siliguri` (Bangla body)
  - API proxy in `frontend/next.config.ts`: rewrites `/api/*` and `/uploads/*` to `INTERNAL_API_URL` (default `http://127.0.0.1:4000`)
- **Prisma Schema Models (`backend/prisma/schema.prisma`):**
  - `User`, `Admin`, `TrafficEvent`, `Book`, `MockTest`, `AudioTrack`, `TestAsset`, `TestAttempt`, `PracticeDeck`, `PracticeItem`, `UserPracticeProgress`, `NikolasMessage`, `UserBookState`
- **Frontend App Routes (`frontend/src/app/`):**
  - `/` (Landing page), `/login`, `/dashboard`, `/hub`, `/admin`, `/settings`, `/study-time`
  - `/exam/[id]`, `/custom`, `/library/new`, `/modules/[module]`, `/ten-minute`
  - `/attempts`, `/attempts/[id]`, `/attempts/[id]/mistakes`, `/coach`
  - `/books`, `/books/[slug]`
  - `/vocabulary`, `/paraphrase`, `/routine`, `/nikolas`, `/voice`

### Public Static Assets Committed in Git (`frontend/public/`)
- `fonts/HeadlineBangla.ttf`
- `hero-posters/`: `ai-mistake-fix.png`, `ai-routine.png`, `cambridge-11-19.png`, `custom-mock.png`, `live-voice-bd.png`
- `maps/`: `lecture6-1.png` → `lecture6-5.png` (enhanced scans + crisp vector redraws of Maps 3 & 4), `lecture8-1.png` → `lecture8-5.png` (vector flowcharts)
- `audio/lecture8/`: `l8_p1.mp3` → `l8_p5.mp3` (QR-decoded & compressed, 7.8 MB total)
- Logos/avatars: `supermoc-logo.jpg`, `nikolas-avatar.jpg`, `10ms-logo.webp`, `10ms-logo-dark.jpg`

---

## 3. Environment Variables Reference (Names Only — No Secrets)

### Backend (`backend/.env` locally & Render Environment Variables)
- `DATABASE_URL` — MySQL / TiDB Cloud connection string (include `?sslaccept=strict` for TiDB TLS)
- `PORT` — `4000` locally (Render sets automatically)
- `FRONTEND_URL` — `http://localhost:3000` locally / `https://supermoc.vercel.app` in prod
- `ALLOW_VERCEL_PREVIEWS` — `true`
- `GOOGLE_CLIENT_ID` — (if Google Sign-In enabled)
- **AI Multi-Key Rotation Pools** (comma-separated keys work 24/7 on Render even when PC is off):
  - `GROQ_API_KEY` / `GROQ_API_KEYS`
  - `GROQ_MODELS` (e.g. `openai/gpt-oss-120b,openai/gpt-oss-20b,qwen/qwen3.8-27b`)
  - `GEMINI_API_KEY` / `GEMINI_API_KEYS`
  - `MISTRAL_API_KEY` / `MISTRAL_API_KEYS`
  - `OPENROUTER_API_KEY` / `OPENROUTER_API_KEYS`
  - `AI_TEXT_MODELS`, `AI_VISION_MODELS`
- **Cloudinary Storage:**
  - `CLOUDINARY_CLOUD_NAME`
  - `CLOUDINARY_API_KEY`
  - `CLOUDINARY_API_SECRET`
- **Optional Local Piper TTS:**
  - `PIPER_BIN`, `PIPER_VOICES_DIR`, `LD_LIBRARY_PATH`

### Frontend (`frontend/.env.local` locally & Vercel Environment Variables)
- `NEXT_PUBLIC_API_URL` — `https://supermoc-api.onrender.com` (in Vercel; leave empty locally to use Next.js rewrite proxy)
- `INTERNAL_API_URL` — `https://supermoc-api.onrender.com` (in Vercel; defaults to `http://127.0.0.1:4000` locally)
- `NEXT_PUBLIC_GOOGLE_CLIENT_ID` — (if Google Sign-In enabled)

---

## 4. What Has Been Built & Fixed (Full History Summary)

### Latest Pushes (`origin/main` through `c8973d6`)
1. **Vocab Quiz (`পড়া ধরা`) Voice Fix (`c8973d6`, 2026-12-30)**
   - Smart `bn-BD` ↔ `en-US` auto mic switching in `Mixed`, `Word → Meaning`, `Bangla → Word` modes.
   - Auto-restarts `SpeechRecognition` when target language changes, adds `Mic: Auto | বাংলা | EN` toggle + live badge, faster capture (380ms commit / 160ms echo tail), `maxAlternatives: 3`, and stricter full-question prompt rules.
2. **Vocabulary Practice Box Upgrades (`fedabb7`, `7f923f0`, `496f7c1`, 2026-12-30)**
   - Made sentence writing **optional** (both frontend + backend, with fallback before Render redeploy).
   - Auto-focuses the typed word input field (`preventScroll: true`) when moving to the next word.
3. **10MS Lecture 8 Flowchart Completion (`e119f5a`, `79edec6`, 2026-12-30)**
   - Decoded QR codes from `lecture08`, downloaded & compressed 5 Practice MP3s (`frontend/public/audio/lecture8/`), rendered 5 vector flowcharts (`frontend/public/maps/lecture8-*.png`).
   - Seeded TiDB Book `10ms-lecture-8` (`id=240007`), Tests `300016–300020`, `AudioTrack`s, `TestAsset`s, and Vocab Deck `IELTS Vocabulary - With H` (`id=270006`, 24 words). Samples 1–3 intentionally skipped.
   - Added auto-discovery fallback in `/ten-minute` so Lecture 8 (and future `10ms-lecture-*` books) appear even before Render redeploys.
4. **Exam Split-View Visual Sticky Pane (`a7a0c92`, `1b7a8c5`, 2026-12-30)**
   - Left visual/map/flowchart/passage pane stays sticky while scrolling questions on desktop, scrollbar hidden, image fitted to viewport height (`calc(100vh - 280px)`).
5. **Manual `Mark correct / Mark wrong` Setting (`1a07fa9`, 2026-12-30)**
   - Restored manual answer override on `/attempts/[id]`, gated behind Settings toggle **Allow manual answer correction** (`allowManualAnswerOverride`, default `false`).

### Previous Major Milestones (`2026-12-07` → `2026-12-29`)
- **Landing Page Overhaul (`4d0693d` → `1c8dfe7`, `054d1da`):** Moved auth to `/login` and dashboard to `/dashboard`. Built new `/` landing page with **SuperMoc orange/white theme**, sticky navbar, BN/EN toggle, `Sora` English heading font, `Headline Bangla` + `Hind Siliguri` Bangla fonts, 5 custom `heroPoster` cards, and interactive 60fps **spring-physics clothesline drag & bounce** (`PhysicsClothesline.tsx`).
- **Custom Books & Inline Bangla Translation (`4bdacbc`, `0342371`, `afc012d` → `638812f`, `2f2367e`, `11f6edb`):** Upload custom PDF books, corner 3D page-peel animation with paper flip sound, highlight/underline + working Eraser tool, and instant inline Bangla translation right above selected text.
- **Nikolas AI & Daily Routine (`0fe1956`, `4bdacbc`, `10aafa6`, `c5392cd`, `e8f87e4`, `7aa8c0f`):** Daily Routine made public for all signed-in users (no admin approval needed), Apple-style modal task entry with custom hours, Weekly Report, upcoming 14-day English weekday strip, embedded Study Clock. Nikolas upgraded with image vision, routine table PDF generation, and auto-sync to `/routine`.
- **Mistake Coach & Audio Clips (`1ee6ad5`, `292db82` → `bda9a21`, `58496a5`, `29c2e77`, `c2cad30`):** Per-question Whisper audio clips extracted & persisted in TiDB, dedicated `/attempts/[id]/mistakes` page with Pie/Bar charts, Part 1–4 breakdown, proper MCQ/matching/table formatting, Band 7+ roadmap, and return-to-origin back link.
- **AI Multi-Key Rotation & Live Voice (`fc72854`, `4f0cc48`, `9c37334`, `1dc5ff4`, `5ff4dad`, `4ab2b56` → `d406fe3`):** Auto key rotation + 429 cooldown across Groq, Gemini, Mistral, OpenRouter; serialized Edge TTS with native Bangladeshi `bn-BD` neural voices; echo-shielded Vocab Quiz mode.
- **10MS Lectures 2–7 + Lecture 6 Enhanced Maps (`c8a028f`, `9cd9b3e`, `4080856`, `d271528`):** Added Lecture 6 (Map & Diagram, with PDF-scan enhanced maps 1, 2, 5 and crisp vector redraws for 3 *Independent Learning Centre* & 4 *King's Cross Station*) and Lecture 7 (Matching Information).
- **Study Timer Persistence (`83ecf45`):** Timer continues accurately across page refreshes while auto-pausing on tab close.
- **Initial Commit (`99139ca`, 2026-12-07):** SuperMoc IELTS Studio + Live Voice Tutor.

### Database-Only Fixes Applied Directly in TiDB (Not in Git Commits)
> **⚠️ CRITICAL PRISMA RULE:** `MockTest.partsJson` is a Prisma `Json` column. When updating via Prisma scripts, **ALWAYS pass a native JS array (`data: { partsJson: nextParts }`), NEVER `JSON.stringify(nextParts)`**, or it double-encodes and breaks the frontend into empty inputs!

1. **Cambridge 11–19 Full Audit & Cleanup (40 tests / 42 groups + 1 duplicate deleted):**
   - Fixed MCQs (`60024` P3 + 9 others), 17 Matching groups, 3 Wordlist Summaries (`90018` `H unique`/`I innovative`), 1 TFNG (`60049`), 9 List of Headings missing `i`/`iv`/`vi`/`viii`, `60017` P2 diagram OCR, 3 footer specks, `IELTSXpress.com` watermarks stripped, and all double-encoded `partsJson` rows unwrapped to native JSON arrays.
2. **Misplaced Blanks & OCR Repair (2026-12-30, 43 tests updated in TiDB):**
   - **Fixed `60017` (`Cambridge 11 · Test 1 · Reading`, *Indoor farming*, Q1–7):** Restored `{{2}}`–`{{7}}` into exact PDF positions (removed OCR smudges + fixed `10 • hectares` → **`10⁹ hectares`**).
   - **Fixed misplaced `{{N}}` blanks at line starts:** `60021`, `60025`, `60027`, `60031`, `60039` (*Cutty Sark* Q9–13 + Q14–17), `60043`, `60067`, `60069`, `60073`, `90018`, `90020` (Q8–13 + Q18–22).
   - **Fixed broken questions/tables/order & Answer Key:** `60016` (Q11–14 split cleanly), `60018` (P1 `17, {{2}} Street` + P4 Q39/Q40), `60054` (P4 Q37 restored), `60074` (C18 T2 L P1 rebuilt as native `table`, `£23,000`), `60076` (C18 T3 L P1 rebuilt as native `table`), `60078` (P1 Q6 restored under `Requirements`), `60045` (C14 T3 R Q25–26 Answer Key fixed from `"B"`/`"D"` → **`habitats`**, **`antibiotics`**).
   - **OCR noise cleaned** across `60024`, `60026`, `60030`, `60032`, `60035`, `60038`, `60041`, `60049`, `60050`, `60056`, `60061`, `60063` (`Çevlik`), `60064`, `60065` (`Arles`), `60066`, `60068`, `60071`, `60072`, `60075`, `60077`, `90017`, `90019`, `90021`, `90022`.
   - **Verification:** Re-audit across all 138 L+R tests went from **39 suspicious groups → 5 legitimate sentence-start blanks**. All **174/174** `partsJson` rows confirmed native JSON arrays (`0 non-array`), live API `HTTP 200` confirmed.
3. **Seeded Data in TiDB (Already Live):**
   - `TestAsset` IDs `240001–240005` point to `https://supermoc.vercel.app/maps/lecture6-{1..5}.png`.
   - Book `10ms-lecture-8` (`id=240007`), Tests `300016–300020`, Vocab Deck `IELTS Vocabulary - With H` (`id=270006`, 24 words), plus Cambridge 10–18 Reading Vocabulary PDF deck.

---

## 5. Files NOT in Git (Back Up Manually Before Switching Devices!)

These are ignored by `.gitignore` or untracked — copy them via USB / Google Drive if you want them on the new PC:
- `backend/.env` *(critical — contains real DB URL & API keys)*
- `frontend/.env.local` *(if created locally)*
- `backend/piper/` *(local Piper TTS Windows binary & voice models)*
- `backend/uploads/` *(any local-only uploaded files)*
- `Cambridge-Books-MD/`, `Cambridge-Books-PDF/`, `Cambridge-listening-Audio/`
- `10 min school/` (`lecture02` – `lecture08` source files)
- `Books/` (5 source PDFs: *Animal Farm*, *Sherlock Holmes*, *Tom Sawyer*, *Time Machine*, *Sep-Dec'26 First Version*)
- `IELTS Mock Studio (2).html` *(standalone offline HTML)*
- `heroPoster/` *(untracked originals — already copied & committed inside `frontend/public/hero-posters/`)*

---

## 6. New Device Setup Checklist

1. **Install prerequisites:** Node.js (v20/22+ LTS), Git, VS Code / Antigravity.
2. **Clone repo & configure Git identity:**
   ```bash
   git clone https://github.com/ridoytech/SuperMoc.git
   cd SuperMoc
   git config user.name "ridoytech"
   git config user.email "ridoy101090@gmail.com"
   ```
3. **Install dependencies (root + backend + frontend):**
   ```bash
   npm install
   npm --prefix backend install
   npm --prefix frontend install
   ```
4. **Restore `backend/.env`:**
   - Copy your backed-up `backend/.env` (or copy from `backend/.env.example` and paste real values from TiDB Cloud / Render / Cloudinary / AI provider dashboards).
   - Generate Prisma client:
     ```bash
     npm --prefix backend run prisma:generate
     ```
   - *(Do NOT run `prisma:seed` on the live TiDB DB — it is already populated! Only run `db:push` when `schema.prisma` changes.)*
5. **Run locally:**
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:3000`
   - Backend API: `http://localhost:4000/api`
6. **Log in to cloud dashboards on the new device:**
   - **GitHub** (`ridoytech`) — push access to `ridoytech/SuperMoc`
   - **Vercel** — project `supermoc` (`https://supermoc.vercel.app`)
   - **Render** — service `supermoc-api` (`https://supermoc-api.onrender.com`) → click **Manual Deploy → Deploy latest commit**
   - **TiDB Cloud** — cluster `supermoc` (free MySQL)
   - **Cloudinary** — media storage
7. **Quick Health Checks After Setup:**
   - `GET https://supermoc-api.onrender.com/api/tests/60017` returns `200` with `10⁹ hectares` & Q1–7 inline blanks.
   - `https://supermoc.vercel.app/ten-minute` lists **Lecture 2–8**.
   - `npm --prefix backend run build && npm --prefix frontend run build` exits `0`.
   - Remember `AGENTS.md`: **Always stage, commit, and `git push origin main` after verified changes** (never commit `.env`, `node_modules/`, `.next/`, `dist/`, `backend/uploads/`, or `backend/piper/`).
