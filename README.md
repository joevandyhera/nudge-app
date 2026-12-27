# Nudge — Voice-to-Action Daily Organizer PWA

**Nudge** turns casual spoken thoughts into structured **Schedules**, **Tasks (To-Do)**, and **Expense Logs** — built mobile-first for one-handed use on iPhone.

## Planned Architecture (Sprint Days 4–6)
- **Framework:** Next.js App Router + Tailwind CSS (Mobile-First PWA)
- **Design System:** Flat Design (`Plus Jakarta Sans`, Teal `#0D9488` + Action Orange `#EA580C`) — see `design-system/nudge/MASTER.md`
- **Voice & AI:** iOS Web Speech API / Hugging Face `openai/whisper-large-v3-turbo` + `Qwen/Qwen2.5-7B-Instruct`
- **Testing on iPhone:** Deployed over HTTPS via Vercel → Safari → **Add to Home Screen**

## 7-Day Automation
Automated sprint progress tracking runs daily via GitHub Actions (`.github/workflows/daily-progress.yml`) until **2027-01-03**.
