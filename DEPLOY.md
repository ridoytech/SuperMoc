# SuperMoc — 100% Free 24/7 Cloud Hosting Guide

No credit card or custom domain is needed. Once configured, pushing to `main` automatically deploys both **Vercel (Frontend + `/admin`)** and **Hugging Face Spaces (Backend + Linux Piper TTS)**!

---

## 1. Database — TiDB Cloud Serverless (Free 5 GiB MySQL)
1. Go to [https://tidbcloud.com](https://tidbcloud.com) and create a **Serverless (Free)** cluster (`supermoc`).
2. Copy the MySQL connection string (`mysql://USERNAME:PASSWORD@HOST:4000/supermoc?sslaccept=strict`).
   - Add `?sslaccept=strict` if not already present so Prisma connects over TLS cleanly.

## 2. File Storage — Cloudinary (Free 25 GB Credits, No Card)
1. Sign up at [https://cloudinary.com](https://cloudinary.com).
2. From the Dashboard, copy:
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
3. Every `.md`, audio (`.mp3`/`.wav`), PDF page image, and writing chart uploaded in `/admin` will be permanently stored in Cloudinary (`supermoc/...`), so container restarts never wipe your files.

## 3. Backend + Voice — Hugging Face Spaces (Free 16 GB RAM Docker)
1. Create a Space at [https://huggingface.co/new-space](https://huggingface.co/new-space):
   - **SDK**: `Docker` (Blank)
   - **Hardware**: `CPU basic · 2 vCPU · 16 GB` (Free)
   - **Visibility**: `Public` (recommended so Vercel can reach API endpoints; private secrets stay safely in Space Variables & Secrets!).
2. In your Space **Settings → Variables and secrets**, add:
   - **Secret** `DATABASE_URL` = your TiDB Cloud MySQL URL
   - **Secret** `OPENROUTER_API_KEY` = your OpenRouter API key
   - **Secret** `CLOUDINARY_CLOUD_NAME` = your Cloudinary cloud name
   - **Secret** `CLOUDINARY_API_KEY` = your Cloudinary API key
   - **Secret** `CLOUDINARY_API_SECRET` = your Cloudinary API secret
   - **Variable** `FRONTEND_URL` = your Vercel URL (e.g. `https://supermoc.vercel.app`)
   - **Variable** `ALLOW_VERCEL_PREVIEWS` = `true`
3. Your Space URL will look like: `https://<username>-<space-name>.hf.space` (for Docker Space direct API host: `https://<username>-<space-name>.hf.space`).

## 4. Enable Auto-Deploy from GitHub to Hugging Face
1. Create an Access Token with **Write** permission at Hugging Face (`Settings → Access Tokens`).
2. In your GitHub repository (`ridoytech/SuperMoc`) → **Settings → Secrets and variables → Actions**:
   - Under **Secrets**, add `HF_TOKEN` = your Hugging Face write token.
   - Under **Variables**, add `HF_SPACE` = `<your-hf-username>/<your-space-name>` (example: `ridoytech/supermoc-api`).
3. Run the **Deploy Backend to Hugging Face Space** action once (or any future push to `main` touching `backend/` runs it automatically!).
   - On first container boot, it runs `prisma db push`, seeds default Admin (`admin` / `admin123` — change this immediately in `/admin` → Admins!), downloads Linux Piper + all 3 voices, and starts on port `7860`.

## 5. Frontend + Admin Panel — Vercel (Free Hobby Plan)
1. Sign up at [https://vercel.com](https://vercel.com) with GitHub and import `ridoytech/SuperMoc`.
2. Set **Root Directory** to `frontend`.
3. Add Environment Variable:
   - `NEXT_PUBLIC_API_URL` = `https://<your-hf-username>-<your-space-name>.hf.space`
   - `INTERNAL_API_URL` = `https://<your-hf-username>-<your-space-name>.hf.space`
4. Click **Deploy**!
   - Every future `git push origin main` will automatically redeploy Vercel (`frontend/`) and Hugging Face Spaces (`backend/`)!
