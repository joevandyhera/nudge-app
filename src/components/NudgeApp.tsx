"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarBlank,
  Check,
  CheckCircle,
  CheckSquare,
  Copy,
  Lightning,
  ListBullets,
  Microphone,
  Moon,
  PaperPlaneRight,
  Sparkle,
  Stop,
  Sun,
  Trash,
  Wallet,
} from "@phosphor-icons/react";
import { formatRupiah, type ExpenseEntry, type NudgeLang } from "@/lib/smart-parser";

type TabFilter = "all" | "schedules" | "tasks" | "expenses";
type ThemeMode = "light" | "dark";

interface StoredSchedule {
  id: string;
  title: string;
  when: string;
  done: boolean;
}

interface StoredTask {
  id: string;
  title: string;
  priority: "normal" | "high";
  done: boolean;
}

interface StoredExpense {
  id: string;
  title: string;
  amount: number;
  category: ExpenseEntry["category"];
}

interface SpeechRecognitionAlternative {
  transcript: string;
}
interface SpeechRecognitionResult {
  isFinal: boolean;
  0: SpeechRecognitionAlternative;
}
interface SpeechRecognitionEvent {
  results: ArrayLike<SpeechRecognitionResult>;
}
interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const STORAGE_KEY = "nudge_daily_state_v1";
const PREFS_KEY = "nudge_prefs_v1";

const SAMPLES = {
  id: [
    "Besok jam 10 bimbingan skripsi, beli galon, makan siang 25rb",
    "Rapat tim jam 14.30, kirim revisi desain penting, tadi kopi 18 ribu",
    "Jumat pagi olahraga, bayar parkir 5rb, belanja sabun 32 ribu",
  ],
  en: [
    "Tomorrow at 10am team standup, buy water refill, lunch 35k",
    "Meeting at 2pm, finish urgent pitch slides, coffee 22 thousand",
    "Tonight at 7pm gym session, call mom, grab ride 28k",
  ],
} as const;

const COPY = {
  id: {
    subtitle: "Suara jadi Jadwal, Tugas & Pengeluaran",
    tabs: {
      all: "Semua",
      schedules: "Jadwal",
      tasks: "Tugas",
      expenses: "Biaya",
    },
    stats: {
      schedules: "Agenda",
      tasks: "Tugas Aktif",
      expenses: "Total Biaya",
    },
    trySample: "Coba kalimat cepat (1-ketuk):",
    inputPlaceholder: "Ketik atau tekan ikon mic keyboard iPhone...",
    speakBtn: "Bicara Sekarang",
    stopBtn: "Selesai Bicara — Proses",
    processing: "Memilah catatanmu...",
    copySummary: "Salin Ringkasan",
    copied: "Tersalin!",
    emptyTitle: "Belum ada catatan hari ini",
    emptyHint:
      "Tekan tombol oranye untuk bicara, pakai mic dikte keyboard iPhone, atau ketuk contoh kalimat di atas.",
    clearAll: "Bersihkan Semua",
    urgent: "Penting",
    speechUnsupported:
      "Browser ini membatasi live Web Speech. Gunakan kolom input di bawah dengan tombol mikrofon dikte di keyboard iPhone!",
    lastCaptured: "Terakhir ditangkap:",
  },
  en: {
    subtitle: "Voice to Schedule, Tasks & Expenses",
    tabs: {
      all: "All",
      schedules: "Schedule",
      tasks: "Tasks",
      expenses: "Expenses",
    },
    stats: {
      schedules: "Events",
      tasks: "Open Tasks",
      expenses: "Total Spent",
    },
    trySample: "Try a 1-tap voice sample:",
    inputPlaceholder: "Type or use iPhone keyboard dictation mic...",
    speakBtn: "Speak Note Now",
    stopBtn: "Finish & Organize",
    processing: "Organizing your note...",
    copySummary: "Copy Summary",
    copied: "Copied!",
    emptyTitle: "Your day is clear",
    emptyHint:
      "Tap the orange voice button, use iPhone keyboard dictation, or tap a sample phrase above.",
    clearAll: "Clear All",
    urgent: "High",
    speechUnsupported:
      "Live Web Speech is restricted in this view. Use the input bar below with your iPhone keyboard's built-in dictation mic!",
    lastCaptured: "Last captured:",
  },
} as const;

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export default function NudgeApp() {
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const liveTranscriptRef = useRef<string>("");

  const [language, setLanguage] = useState<NudgeLang>("id");
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [activeTab, setActiveTab] = useState<TabFilter>("all");

  const [schedules, setSchedules] = useState<StoredSchedule[]>([]);
  const [tasks, setTasks] = useState<StoredTask[]>([]);
  const [expenses, setExpenses] = useState<StoredExpense[]>([]);

  const [quickText, setQuickText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [lastTranscript, setLastTranscript] = useState("");
  const [lastSource, setLastSource] = useState<"huggingface-llm" | "smart-local" | null>(
    null
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const t = COPY[language];

  // Hydrate saved state
  useEffect(() => {
    try {
      const savedPrefs = localStorage.getItem(PREFS_KEY);
      if (savedPrefs) {
        const parsed = JSON.parse(savedPrefs) as {
          language?: NudgeLang;
          theme?: ThemeMode;
        };
        if (parsed.language) setLanguage(parsed.language);
        if (parsed.theme) setTheme(parsed.theme);
      }

      const savedData = localStorage.getItem(STORAGE_KEY);
      if (savedData) {
        const parsed = JSON.parse(savedData) as {
          schedules?: StoredSchedule[];
          tasks?: StoredTask[];
          expenses?: StoredExpense[];
        };
        if (Array.isArray(parsed.schedules)) setSchedules(parsed.schedules);
        if (Array.isArray(parsed.tasks)) setTasks(parsed.tasks);
        if (Array.isArray(parsed.expenses)) setExpenses(parsed.expenses);
      }
    } catch {
      // Ignore private mode restrictions
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.lang = language;
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ language, theme }));
    } catch {
      // Ignore
    }
  }, [language, theme]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ schedules, tasks, expenses })
      );
    } catch {
      // Ignore
    }
  }, [schedules, tasks, expenses]);

  const totalExpenses = useMemo(
    () => expenses.reduce((acc, item) => acc + item.amount, 0),
    [expenses]
  );

  const openTaskCount = useMemo(
    () => tasks.filter((item) => !item.done).length,
    [tasks]
  );

  const submitTranscript = useCallback(
    async (rawInput: string) => {
      const cleaned = rawInput.trim();
      if (!cleaned || isProcessing) return;

      setIsProcessing(true);
      setStatusNotice(null);
      setLastTranscript(cleaned);

      try {
        const res = await fetch("/api/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transcript: cleaned, language }),
        });

        const data = (await res.json()) as {
          schedules?: Array<{ title: string; when: string }>;
          tasks?: Array<{ title: string; priority: "normal" | "high" }>;
          expenses?: Array<{
            title: string;
            amount: number;
            category: ExpenseEntry["category"];
          }>;
          source?: "huggingface-llm" | "smart-local";
        };

        if (Array.isArray(data.schedules) && data.schedules.length > 0) {
          const added = data.schedules.map((s) => ({
            id: makeId("sch"),
            title: s.title,
            when: s.when,
            done: false,
          }));
          setSchedules((prev) => [...added, ...prev]);
        }

        if (Array.isArray(data.tasks) && data.tasks.length > 0) {
          const added = data.tasks.map((task) => ({
            id: makeId("tsk"),
            title: task.title,
            priority: task.priority,
            done: false,
          }));
          setTasks((prev) => [...added, ...prev]);
        }

        if (Array.isArray(data.expenses) && data.expenses.length > 0) {
          const added = data.expenses.map((exp) => ({
            id: makeId("exp"),
            title: exp.title,
            amount: exp.amount,
            category: exp.category,
          }));
          setExpenses((prev) => [...added, ...prev]);
        }

        setLastSource(data.source || "smart-local");
        setQuickText("");
      } catch {
        setStatusNotice(
          language === "id"
            ? "Gagal memproses catatan. Coba lagi sebentar."
            : "Could not organize note. Please try again."
        );
      } finally {
        setIsProcessing(false);
      }
    },
    [isProcessing, language]
  );

  const toggleVoiceCapture = useCallback(() => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    setStatusNotice(null);
    const SpeechRecCtor =
      typeof window !== "undefined"
        ? ((
            window as unknown as {
              SpeechRecognition?: new () => BrowserSpeechRecognition;
              webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
            }
          ).SpeechRecognition ||
          (
            window as unknown as {
              webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
            }
          ).webkitSpeechRecognition)
        : undefined;

    if (!SpeechRecCtor) {
      setStatusNotice(COPY[language].speechUnsupported);
      return;
    }

    try {
      const recognition = new SpeechRecCtor();
      recognition.lang = language === "id" ? "id-ID" : "en-US";
      recognition.interimResults = true;
      recognition.continuous = false;

      liveTranscriptRef.current = "";
      setLiveTranscript("");

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        let combined = "";
        for (let i = 0; i < event.results.length; i += 1) {
          combined += `${event.results[i][0].transcript} `;
        }
        const trimmed = combined.trim();
        liveTranscriptRef.current = trimmed;
        setLiveTranscript(trimmed);
      };

      recognition.onerror = () => {
        setIsListening(false);
        setStatusNotice(COPY[language].speechUnsupported);
      };

      recognition.onend = () => {
        setIsListening(false);
        const finalNote = liveTranscriptRef.current.trim();
        setLiveTranscript("");
        if (finalNote.length >= 2) {
          void submitTranscript(finalNote);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setStatusNotice(COPY[language].speechUnsupported);
    }
  }, [isListening, language, submitTranscript]);

  const copySummaryToClipboard = async () => {
    const lines: string[] = [
      language === "id" ? "Ringkasan Harian Nudge" : "Nudge Daily Summary",
      "------------------------",
    ];

    if (schedules.length > 0) {
      lines.push(language === "id" ? "\nJadwal:" : "\nSchedule:");
      schedules.forEach((s) =>
        lines.push(`- [${s.when}] ${s.title}${s.done ? " (Selesai)" : ""}`)
      );
    }

    if (tasks.length > 0) {
      lines.push(language === "id" ? "\nTugas:" : "\nTasks:");
      tasks.forEach((item) =>
        lines.push(`- [${item.done ? "x" : " "}] ${item.title}`)
      );
    }

    if (expenses.length > 0) {
      lines.push(
        `\n${language === "id" ? "Pengeluaran" : "Expenses"} (${formatRupiah(totalExpenses)}):`
      );
      expenses.forEach((e) =>
        lines.push(`- ${e.title}: ${formatRupiah(e.amount)} (${e.category})`)
      );
    }

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const totalCount = schedules.length + tasks.length + expenses.length;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col bg-[var(--color-background)] text-[var(--color-foreground)]">
      {/* Top Bar */}
      <header className="safe-top sticky top-0 z-20 border-b-2 border-[var(--color-border)] bg-[var(--color-background)]/95 px-4 pb-3 backdrop-blur-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              aria-hidden="true"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary)] text-[var(--color-on-primary)]"
            >
              <Lightning size={22} weight="fill" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight leading-none">Nudge</h1>
              <p className="mt-0.5 text-xs font-medium text-[var(--color-muted-foreground)]">
                {t.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLanguage((l) => (l === "id" ? "en" : "id"))}
              className="flex h-11 min-w-11 items-center justify-center rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-card)] px-3 text-xs font-bold transition-colors hover:border-[var(--color-primary)]"
              aria-label={
                language === "id" ? "Switch to English" : "Ganti ke Bahasa Indonesia"
              }
            >
              {language.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={() => setTheme((m) => (m === "light" ? "dark" : "light"))}
              className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[var(--color-border)] bg-[var(--color-card)] transition-colors hover:border-[var(--color-primary)]"
              aria-label={
                theme === "light" ? "Switch to dark mode" : "Switch to light mode"
              }
            >
              {theme === "light" ? (
                <Moon size={20} weight="bold" aria-hidden="true" />
              ) : (
                <Sun size={20} weight="bold" aria-hidden="true" />
              )}
            </button>

            {totalCount > 0 && (
              <button
                type="button"
                onClick={copySummaryToClipboard}
                className="flex h-11 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-3.5 text-xs font-bold text-[var(--color-on-primary)] transition-opacity hover:opacity-90"
                aria-label={t.copySummary}
              >
                {copied ? (
                  <CheckCircle size={18} weight="fill" aria-hidden="true" />
                ) : (
                  <Copy size={18} weight="bold" aria-hidden="true" />
                )}
                <span>{copied ? t.copied : t.copySummary}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <main className="flex flex-1 flex-col gap-4 px-4 py-4">
        {/* Daily Snapshot Cards */}
        <section
          aria-label="Daily overview"
          className="grid grid-cols-3 gap-2.5"
        >
          <div className="rounded-2xl border-2 border-[var(--color-border)] bg-[var(--color-card)] p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-muted-foreground)]">
              <CalendarBlank size={16} weight="bold" aria-hidden="true" />
              <span>{t.stats.schedules}</span>
            </div>
            <p className="mt-1 text-2xl font-bold">{schedules.length}</p>
          </div>

          <div className="rounded-2xl border-2 border-[var(--color-border)] bg-[var(--color-card)] p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-muted-foreground)]">
              <CheckSquare size={16} weight="bold" aria-hidden="true" />
              <span>{t.stats.tasks}</span>
            </div>
            <p className="mt-1 text-2xl font-bold">{openTaskCount}</p>
          </div>

          <div className="rounded-2xl border-2 border-[var(--color-border)] bg-[var(--color-card)] p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-muted-foreground)]">
              <Wallet size={16} weight="bold" aria-hidden="true" />
              <span>{t.stats.expenses}</span>
            </div>
            <p className="mt-1 truncate text-base font-bold">
              {formatRupiah(totalExpenses)}
            </p>
          </div>
        </section>

        {/* 1-Tap Demo Voice Prompts */}
        <section aria-label={t.trySample} className="flex flex-col gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--color-muted-foreground)]">
            {t.trySample}
          </p>
          <div className="flex flex-col gap-2">
            {SAMPLES[language].map((sample) => (
              <button
                key={sample}
                type="button"
                disabled={isProcessing}
                onClick={() => void submitTranscript(sample)}
                className="flex min-h-11 items-center justify-between gap-2 rounded-2xl border-2 border-[var(--color-border)] bg-[var(--color-card)] px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--color-foreground)] transition-colors hover:border-[var(--color-primary)] disabled:opacity-60"
              >
                <span className="line-clamp-2">&ldquo;{sample}&rdquo;</span>
                <Sparkle
                  size={16}
                  weight="fill"
                  aria-hidden="true"
                  className="shrink-0 text-[var(--color-accent)]"
                />
              </button>
            ))}
          </div>
        </section>

        {/* Last Captured Transcript Banner */}
        {lastTranscript && (
          <div
            aria-live="polite"
            className="rounded-2xl border-2 border-[var(--color-border)] bg-[var(--color-muted)] px-3.5 py-2.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2 font-bold">
              <span>{t.lastCaptured}</span>
              {lastSource && (
                <span className="rounded-full bg-[var(--color-card)] px-2 py-0.5 text-[11px]">
                  {lastSource === "huggingface-llm" ? "Qwen2.5 AI" : "Instant Engine"}
                </span>
              )}
            </div>
            <p className="mt-1 font-medium text-[var(--color-foreground)]">
              &ldquo;{lastTranscript}&rdquo;
            </p>
          </div>
        )}

        {statusNotice && (
          <div
            role="status"
            className="rounded-2xl border-2 border-[var(--color-accent)] bg-[var(--color-card)] px-3.5 py-2.5 text-xs font-semibold text-[var(--color-foreground)]"
          >
            {statusNotice}
          </div>
        )}

        {/* Filter Tabs */}
        <nav
          aria-label="Category filter"
          className="grid grid-cols-4 gap-2"
        >
          {(
            [
              { id: "all", Icon: ListBullets, count: totalCount },
              { id: "schedules", Icon: CalendarBlank, count: schedules.length },
              { id: "tasks", Icon: CheckSquare, count: tasks.length },
              { id: "expenses", Icon: Wallet, count: expenses.length },
            ] as const
          ).map(({ id, Icon, count }) => {
            const selected = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={selected}
                onClick={() => setActiveTab(id)}
                className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 px-2 py-2 text-xs font-bold transition-colors ${
                  selected
                    ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-on-primary)]"
                    : "border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)]"
                }`}
              >
                <div className="flex items-center gap-1">
                  <Icon size={15} weight={selected ? "fill" : "bold"} aria-hidden="true" />
                  <span>{count}</span>
                </div>
                <span className="truncate">{t.tabs[id]}</span>
              </button>
            );
          })}
        </nav>

        {/* Organized Lists */}
        {totalCount === 0 ? (
          <section className="flex flex-1 flex-col items-center justify-center rounded-3xl border-2 border-dashed border-[var(--color-border)] bg-[var(--color-card)] p-6 text-center">
            <Microphone
              size={36}
              weight="duotone"
              aria-hidden="true"
              className="mb-2 text-[var(--color-primary)]"
            />
            <h2 className="text-base font-bold">{t.emptyTitle}</h2>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {t.emptyHint}
            </p>
          </section>
        ) : (
          <div className="flex flex-col gap-4 pb-2">
            {/* Schedules */}
            {(activeTab === "all" || activeTab === "schedules") &&
              schedules.length > 0 && (
                <section aria-label={t.tabs.schedules} className="flex flex-col gap-2">
                  <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                    <CalendarBlank size={16} weight="bold" aria-hidden="true" />
                    <span>{t.tabs.schedules}</span>
                  </h2>
                  <ul className="flex flex-col gap-2">
                    {schedules.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[var(--color-border)] bg-[var(--color-card)] p-3"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setSchedules((prev) =>
                              prev.map((s) =>
                                s.id === item.id ? { ...s, done: !s.done } : s
                              )
                            )
                          }
                          className="flex min-h-11 flex-1 items-center gap-3 text-left"
                        >
                          <span
                            aria-hidden="true"
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 ${
                              item.done
                                ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-on-primary)]"
                                : "border-[var(--color-border)]"
                            }`}
                          >
                            {item.done && <Check size={14} weight="bold" />}
                          </span>
                          <div>
                            <span className="inline-block rounded-lg bg-[var(--color-muted)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
                              {item.when}
                            </span>
                            <p
                              className={`mt-0.5 text-sm font-semibold ${
                                item.done ? "line-through opacity-60" : ""
                              }`}
                            >
                              {item.title}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSchedules((prev) => prev.filter((s) => s.id !== item.id))
                          }
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--color-muted-foreground)] hover:text-[var(--color-destructive)]"
                          aria-label={`Delete ${item.title}`}
                        >
                          <Trash size={18} weight="bold" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

            {/* Tasks */}
            {(activeTab === "all" || activeTab === "tasks") && tasks.length > 0 && (
              <section aria-label={t.tabs.tasks} className="flex flex-col gap-2">
                <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                  <CheckSquare size={16} weight="bold" aria-hidden="true" />
                  <span>{t.tabs.tasks}</span>
                </h2>
                <ul className="flex flex-col gap-2">
                  {tasks.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[var(--color-border)] bg-[var(--color-card)] p-3"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setTasks((prev) =>
                            prev.map((tsk) =>
                              tsk.id === item.id ? { ...tsk, done: !tsk.done } : tsk
                            )
                          )
                        }
                        className="flex min-h-11 flex-1 items-center gap-3 text-left"
                      >
                        <span
                          aria-hidden="true"
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 ${
                            item.done
                              ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-[var(--color-on-primary)]"
                              : "border-[var(--color-border)]"
                          }`}
                        >
                          {item.done && <Check size={14} weight="bold" />}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              item.done ? "line-through opacity-60" : ""
                            }`}
                          >
                            {item.title}
                          </span>
                          {item.priority === "high" && (
                            <span className="rounded-md bg-[var(--color-accent)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-on-accent)]">
                              {t.urgent}
                            </span>
                          )}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTasks((prev) => prev.filter((tsk) => tsk.id !== item.id))
                        }
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--color-muted-foreground)] hover:text-[var(--color-destructive)]"
                        aria-label={`Delete ${item.title}`}
                      >
                        <Trash size={18} weight="bold" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Expenses */}
            {(activeTab === "all" || activeTab === "expenses") &&
              expenses.length > 0 && (
                <section aria-label={t.tabs.expenses} className="flex flex-col gap-2">
                  <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-muted-foreground)]">
                    <Wallet size={16} weight="bold" aria-hidden="true" />
                    <span>{t.tabs.expenses}</span>
                  </h2>
                  <ul className="flex flex-col gap-2">
                    {expenses.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[var(--color-border)] bg-[var(--color-card)] p-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="rounded-lg bg-[var(--color-muted)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-primary)]">
                              {item.category}
                            </span>
                            <p className="truncate text-sm font-semibold">{item.title}</p>
                          </div>
                          <p className="mt-1 text-base font-bold text-[var(--color-foreground)]">
                            {formatRupiah(item.amount)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setExpenses((prev) => prev.filter((e) => e.id !== item.id))
                          }
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--color-muted-foreground)] hover:text-[var(--color-destructive)]"
                          aria-label={`Delete ${item.title}`}
                        >
                          <Trash size={18} weight="bold" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

            <button
              type="button"
              onClick={() => {
                setSchedules([]);
                setTasks([]);
                setExpenses([]);
                setLastTranscript("");
              }}
              className="mx-auto mt-1 flex min-h-11 items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-[var(--color-muted-foreground)] hover:text-[var(--color-destructive)]"
            >
              <Trash size={16} weight="bold" aria-hidden="true" />
              <span>{t.clearAll}</span>
            </button>
          </div>
        )}
      </main>

      {/* Bottom One-Handed Thumb-Zone Voice & Quick Input Dock */}
      <footer className="safe-bottom sticky bottom-0 z-20 border-t-2 border-[var(--color-border)] bg-[var(--color-background)]/95 px-4 pt-3 backdrop-blur-sm">
        {isListening && (
          <div
            aria-live="assertive"
            className="mb-2.5 rounded-2xl border-2 border-[var(--color-accent)] bg-[var(--color-card)] px-3.5 py-2 text-xs font-semibold"
          >
            {liveTranscript ||
              (language === "id" ? "Mendengarkan suaramu..." : "Listening...")}
          </div>
        )}

        {/* Quick Text / iPhone Native Keyboard Dictation Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitTranscript(quickText);
          }}
          className="mb-2.5 flex items-center gap-2"
        >
          <input
            type="text"
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            placeholder={t.inputPlaceholder}
            aria-label={t.inputPlaceholder}
            className="h-12 flex-1 rounded-2xl border-2 border-[var(--color-border)] bg-[var(--color-card)] px-4 text-sm font-medium text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)]"
          />
          <button
            type="submit"
            disabled={!quickText.trim() || isProcessing}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-primary)] text-[var(--color-on-primary)] transition-opacity disabled:opacity-50"
            aria-label={language === "id" ? "Proses catatan" : "Submit note"}
          >
            <PaperPlaneRight size={20} weight="fill" aria-hidden="true" />
          </button>
        </form>

        {/* Primary Full-Width Voice Capture CTA */}
        <button
          type="button"
          disabled={isProcessing}
          onClick={toggleVoiceCapture}
          className={`flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-2xl px-6 py-3.5 text-base font-bold transition-opacity active:opacity-85 disabled:opacity-60 ${
            isListening
              ? "bg-[var(--color-destructive)] text-[var(--color-on-destructive)]"
              : "bg-[var(--color-accent)] text-[var(--color-on-accent)]"
          }`}
        >
          {isListening ? (
            <Stop size={24} weight="fill" aria-hidden="true" />
          ) : (
            <Microphone size={24} weight="fill" aria-hidden="true" />
          )}
          <span>
            {isProcessing
              ? t.processing
              : isListening
                ? t.stopBtn
                : t.speakBtn}
          </span>
        </button>
      </footer>
    </div>
  );
}
