export type NudgeLang = "id" | "en";

export interface ScheduleEntry {
  title: string;
  when: string;
}

export interface TaskEntry {
  title: string;
  priority: "normal" | "high";
}

export interface ExpenseEntry {
  title: string;
  amount: number;
  category: "Food" | "Transport" | "Shopping" | "Bills" | "Other";
}

export interface ParsedNudgePayload {
  schedules: ScheduleEntry[];
  tasks: TaskEntry[];
  expenses: ExpenseEntry[];
}

export function splitVoiceClauses(rawText: string): string[] {
  return rawText
    .replace(/\r\n/g, "\n")
    .split(/(?:[,;\n]|(?:\.(?=\s|$))|\b(?:lalu|terus|kemudian|sekalian|dan juga|sama tadi|and then|also)\b)/gi)
    .map((part) => part.trim())
    .filter((part) => part.length >= 2);
}

export function parseRupiahAmount(clause: string): number | null {
  const normalized = clause.toLowerCase().trim();

  // Match patterns like "1,5 juta", "1.5 jt", "25 ribu", "25rb", "25k", "$12"
  const unitRegex =
    /(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(juta|jt|ribu|rb|k|m|million|thousand)\b/i;
  const unitMatch = normalized.match(unitRegex);
  if (unitMatch) {
    const num = parseFloat(unitMatch[1].replace(",", "."));
    const unit = unitMatch[2].toLowerCase();
    if (!Number.isNaN(num)) {
      if (unit === "juta" || unit === "jt" || unit === "m" || unit === "million") {
        return Math.round(num * 1_000_000);
      }
      return Math.round(num * 1_000);
    }
  }

  // Match explicit Rp formatted numbers like "Rp 45.000" or "Rp125,000" or standalone >= 1000
  const rpRegex = /rp\.?\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,9})\b/i;
  const rpMatch = normalized.match(rpRegex);
  if (rpMatch) {
    const digits = parseInt(rpMatch[1].replace(/[.,]/g, ""), 10);
    if (!Number.isNaN(digits) && digits > 0) return digits;
  }

  // Match expense keywords followed by plain numbers >= 1000 (e.g. "habis 35000", "spent 50000")
  if (/\b(habis|bayar|beli|harga|ongkos|biaya|kopi|makan|bensin|parkir|spent|paid|cost|bought)\b/i.test(normalized)) {
    const plainMatch = normalized.match(/\b(\d{1,3}(?:\.\d{3})+|\d{4,8})\b/);
    if (plainMatch) {
      const digits = parseInt(plainMatch[1].replace(/\./g, ""), 10);
      if (!Number.isNaN(digits) && digits >= 500) return digits;
    }
  }

  return null;
}

function classifyExpenseCategory(clause: string): ExpenseEntry["category"] {
  const lower = clause.toLowerCase();
  if (/\b(makan|kopi|minum|lunch|dinner|sarapan|jajan|coffee|food|snack|ayam|nasi)\b/.test(lower)) {
    return "Food";
  }
  if (/\b(bensin|grab|gojek|parkir|tol|kereta|mrt|bus|uber|taxi|fuel|transport)\b/.test(lower)) {
    return "Transport";
  }
  if (/\b(listrik|air|kos|sewa|kuota|wifi|internet|pulsa|token|bill|rent)\b/.test(lower)) {
    return "Bills";
  }
  if (/\b(beli|belanja|galon|sabun|buku|baju|shop|buy)\b/.test(lower)) {
    return "Shopping";
  }
  return "Other";
}

function cleanExpenseTitle(clause: string, lang: NudgeLang): string {
  const cleaned = clause
    .replace(/(?:rp\.?\s*)?\d+(?:[.,]\d+)?\s*(?:juta|jt|ribu|rb|k|m|million|thousand)?/gi, "")
    .replace(/\b(tadi|barusan|habis|sebesar|senilai|keluar uang|uang|buat|untuk|sama|dan|spent|paid|for|on)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) {
    return lang === "id" ? "Pengeluaran Harian" : "Daily Expense";
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function extractScheduleWhen(clause: string, lang: NudgeLang): string | null {
  const lower = clause.toLowerCase();

  // Avoid misclassifying pure currency clauses as schedules
  if (parseRupiahAmount(clause) !== null) return null;

  const patterns = [
    /\b((?:besok|lusa|hari ini|malam ini|nanti)\s*(?:pagi|siang|sore|malam)?\s*(?:(?:jam|pukul)\s*\d{1,2}(?:[:.]\d{2})?(?:\s*(?:pagi|siang|sore|malam|wib))?)?)/i,
    /\b((?:senin|selasa|rabu|kamis|jumat|sabtu|minggu)\s*(?:pagi|siang|sore|malam)?\s*(?:(?:jam|pukul)\s*\d{1,2}(?:[:.]\d{2})?)?)/i,
    /\b((?:jam|pukul)\s*\d{1,2}(?:[:.]\d{2})?\s*(?:pagi|siang|sore|malam|wib)?)/i,
    /\b((?:tomorrow|today|tonight)\s*(?:morning|afternoon|evening)?\s*(?:at\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)?)?)/i,
    /\b(at\s*\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i,
  ];

  for (const regex of patterns) {
    const match = clause.match(regex);
    if (match && match[1].trim().length > 2) {
      const text = match[1].trim();
      return text.charAt(0).toUpperCase() + text.slice(1);
    }
  }

  if (/\b(bimbingan|rapat|meeting|kelas|kuliah|jadwal|ketemu|appointment|call|presentasi|interview)\b/i.test(lower)) {
    return lang === "id" ? "Hari Ini" : "Today";
  }

  return null;
}

function cleanScheduleTitle(clause: string, whenText: string, lang: NudgeLang): string {
  const escaped = whenText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const cleaned = clause
    .replace(new RegExp(escaped, "i"), " ")
    .replace(/\b(ada|mau|akan|jangan lupa|ingat|harus|dan|sama|need to|have a)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) {
    return lang === "id" ? "Agenda Terjadwal" : "Scheduled Event";
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function parseVoiceNoteLocally(
  transcript: string,
  lang: NudgeLang = "id"
): ParsedNudgePayload {
  const clauses = splitVoiceClauses(transcript);
  const schedules: ScheduleEntry[] = [];
  const tasks: TaskEntry[] = [];
  const expenses: ExpenseEntry[] = [];

  for (const clause of clauses) {
    // 1. Check if clause describes an expense (or split "sama kopi 18rb" inside a compound clause)
    const amount = parseRupiahAmount(clause);
    if (amount !== null) {
      expenses.push({
        title: cleanExpenseTitle(clause, lang),
        amount,
        category: classifyExpenseCategory(clause),
      });
      continue;
    }

    // 2. Check if clause describes a timed schedule/event
    const when = extractScheduleWhen(clause, lang);
    if (when !== null) {
      schedules.push({
        title: cleanScheduleTitle(clause, when, lang),
        when,
      });
      continue;
    }

    // 3. Otherwise classify as an actionable to-do task
    const cleanedTask = clause
      .replace(/^(?:tolong|jangan lupa|ingat|harus|mau|dan|sama|please|remember to|don't forget to)\s+/i, "")
      .trim();

    if (cleanedTask.length >= 2) {
      const isHigh = /\b(penting|urgent|segera|deadline|wajib|asap|important)\b/i.test(cleanedTask);
      tasks.push({
        title: cleanedTask.charAt(0).toUpperCase() + cleanedTask.slice(1),
        priority: isHigh ? "high" : "normal",
      });
    }
  }

  return { schedules, tasks, expenses };
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}
