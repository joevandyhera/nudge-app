import { NextResponse } from "next/server";
import {
  parseVoiceNoteLocally,
  type NudgeLang,
  type ParsedNudgePayload,
} from "@/lib/smart-parser";

interface ParseRequestBody {
  transcript?: string;
  language?: NudgeLang;
}

const DEFAULT_LLM = process.env.HF_LLM_MODEL || "Qwen/Qwen2.5-7B-Instruct";

function sanitizePayload(raw: unknown, fallback: ParsedNudgePayload): ParsedNudgePayload {
  if (!raw || typeof raw !== "object") return fallback;
  const obj = raw as Record<string, unknown>;

  const schedules = Array.isArray(obj.schedules)
    ? obj.schedules
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
        .map((s) => ({
          title: String(s.title || "").trim(),
          when: String(s.when || "Hari Ini").trim(),
        }))
        .filter((s) => s.title.length > 0)
    : [];

  const tasks = Array.isArray(obj.tasks)
    ? obj.tasks
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === "object"))
        .map((t) => ({
          title: String(t.title || "").trim(),
          priority: (t.priority === "high" ? "high" : "normal") as "high" | "normal",
        }))
        .filter((t) => t.title.length > 0)
    : [];

  const expenses = Array.isArray(obj.expenses)
    ? obj.expenses
        .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === "object"))
        .map((e) => {
          const cat = String(e.category || "Other");
          const validCat = (
            ["Food", "Transport", "Shopping", "Bills", "Other"].includes(cat)
              ? cat
              : "Other"
          ) as "Food" | "Transport" | "Shopping" | "Bills" | "Other";
          return {
            title: String(e.title || "").trim(),
            amount: Math.max(0, Math.round(Number(e.amount) || 0)),
            category: validCat,
          };
        })
        .filter((e) => e.title.length > 0 && e.amount > 0)
    : [];

  if (schedules.length === 0 && tasks.length === 0 && expenses.length === 0) {
    return fallback;
  }

  return { schedules, tasks, expenses };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ParseRequestBody;
    const transcript = body.transcript?.trim() || "";
    const language: NudgeLang = body.language === "en" ? "en" : "id";

    if (transcript.length < 2) {
      return NextResponse.json(
        { error: language === "id" ? "Teks suara kosong." : "Empty voice note." },
        { status: 400 }
      );
    }

    const localParsed = parseVoiceNoteLocally(transcript, language);
    const token = process.env.HF_TOKEN?.trim();

    if (!token) {
      return NextResponse.json({
        ...localParsed,
        source: "smart-local",
        model: "nudge-deterministic-v1",
      });
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);

      const systemPrompt = `You extract structured daily items from casual spoken notes (Indonesian or English).
Return ONLY valid JSON matching this exact shape:
{
  "schedules": [{ "title": "string", "when": "string" }],
  "tasks": [{ "title": "string", "priority": "normal" | "high" }],
  "expenses": [{ "title": "string", "amount": number, "category": "Food" | "Transport" | "Shopping" | "Bills" | "Other" }]
}
Convert Indonesian currency shorthand ("25rb" = 25000, "25 ribu" = 25000, "1,5 juta" = 1500000) into integer IDR amounts.`;

      const hfRes = await fetch("https://router.huggingface.co/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: DEFAULT_LLM,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: transcript },
          ],
          max_tokens: 350,
          temperature: 0.1,
          response_format: { type: "json_object" },
        }),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (hfRes.ok) {
        const data = (await hfRes.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = data.choices?.[0]?.message?.content?.trim();
        if (content) {
          const jsonMatch = content.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]) as unknown;
            return NextResponse.json({
              ...sanitizePayload(parsed, localParsed),
              source: "huggingface-llm",
              model: DEFAULT_LLM,
            });
          }
        }
      }
    } catch {
      // Fall back smoothly to local deterministic parser
    }

    return NextResponse.json({
      ...localParsed,
      source: "smart-local",
      model: "nudge-deterministic-v1",
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to parse voice note." },
      { status: 500 }
    );
  }
}
