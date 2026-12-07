# IELTS Mock Studio (NestJS + Next.js + MySQL)

Full-stack IELTS Mock Test platform supporting **Listening**, **Reading**, and **Writing** with two workflows:
1. **Ready Library Dashboard (`/`)**: Pre-uploaded books/tests (`.md` / `.pdf`, audio tracks, charts/maps, answer keys) ready for instant testing.
2. **Custom Mock Studio (`/custom`)**: Upload or paste your own `.md` / `.pdf` + audio files on the fly (with optional saving to Library).

---

## Folder Structure
- `backend/` — NestJS API + Prisma ORM + MySQL + OpenRouter AI service + local `/uploads` storage
- `frontend/` — Next.js App Router (Light Theme UI)
- `IELTS Mock Studio (2).html` — Standalone single-file offline HTML version (preserved)

---

## Setup & Run (Local PC)

1. **Start MySQL** (e.g. XAMPP / Laragon / MySQL Server) and check `backend/.env`:
   ```env
   DATABASE_URL="mysql://root:@localhost:3306/supermoc"
   ```
   *(Update username, password, or port if your local MySQL uses different credentials.)*

2. **Push MySQL Schema & Seed Starter Demo Pack**:
   ```bash
   npm run db:push
   npm run db:seed
   ```

3. **Start Both Backend & Frontend**:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:3000`
   - Backend API: `http://localhost:4000/api`
