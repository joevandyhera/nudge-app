# Nudge — Voice-to-Action Daily Organizer PWA

![Nudge Social Preview Banner](./public/banner.svg)

**Nudge** turns casual spoken thoughts into structured **Schedules**, **Tasks (To-Do)**, and **Rupiah Expense Logs** — built mobile-first for one-handed use on iPhone.

- **Live App (iPhone PWA):** https://nudge-app-joevandyhera.vercel.app
- **Interactive Showcase Deck:** https://nudge-app-joevandyhera.vercel.app/showcase.html

## Key Features
- **Speak Once, Organize Everything:** Say *"Besok jam 10 bimbingan skripsi, beli galon, makan siang 25rb"* and Nudge splits it into **Schedule**, **Tasks**, and **Expenses** automatically.
- **One-Handed iPhone Ergonomics:**
  - Bottom thumb-zone voice capture button + quick input bar supporting iPhone's native keyboard dictation microphone.
  - Flat 2D Design (`Plus Jakarta Sans`, Teal `#0D9488` + Action Orange `#EA580C`) with Light & Dark modes and iPhone safe-area support.
- **Hybrid AI + Sub-100ms Local Engine:**
  - Uses Hugging Face `Qwen/Qwen2.5-7B-Instruct` (`/api/parse`) & `openai/whisper-large-v3-turbo` (`/api/transcribe`) when `HF_TOKEN` is set, backed by an instant deterministic Indonesian/English parser (`src/lib/smart-parser.ts`).
- **1-Tap Daily Summary Export:** Copy formatted daily schedules, tasks, and total Rupiah expenses straight to WhatsApp or Apple Notes.

## Try on iPhone (PWA)
1. Open **https://nudge-app-joevandyhera.vercel.app** in **Safari on iPhone**.
2. Tap **Share** → **Add to Home Screen**.
3. Open **Nudge** and tap the orange **Speak** button, use your iPhone keyboard dictation mic, or tap a 1-click sample phrase!

## Quality & Testing
```bash
npm test
npm run build
```

## 7-Day Sprint Automation
Automated sprint progress tracking runs daily via GitHub Actions (`.github/workflows/daily-progress.yml`) until **2027-01-03**.
