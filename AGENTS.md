# SuperMoc Repository Rules

- **Auto-Push Policy**: Whenever code or configuration changes are made and verified in this workspace (`d:\HTML\SuperMoc`), automatically stage, commit with a concise descriptive message, and `git push origin main` immediately after verification passes (never leave verified changes unpushed).
- **Secrets & Large Assets**: Never commit `.env`, `backend/.env`, `node_modules/`, `.next/`, `dist/`, `backend/uploads/`, or `backend/piper/` binaries. Keep `.gitignore` intact.
- **Tech Stack Notes**:
  - Backend: NestJS + Prisma + MySQL (`backend/`, port `4000`) + local Piper TTS (`backend/piper/`).
  - Frontend: Next.js App Router (`frontend/`, port `3000`) without Tailwind CSS (uses `frontend/src/app/globals.css`).
