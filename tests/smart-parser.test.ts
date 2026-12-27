import assert from "node:assert/strict";
import test from "node:test";
import {
  extractScheduleWhen,
  parseRupiahAmount,
  parseVoiceNoteLocally,
} from "../src/lib/smart-parser.ts";

test("parseRupiahAmount parses Indonesian shorthand amounts accurately", () => {
  assert.equal(parseRupiahAmount("makan siang 25rb"), 25_000);
  assert.equal(parseRupiahAmount("kopi 18 ribu"), 18_000);
  assert.equal(parseRupiahAmount("bayar kos 1,5 juta"), 1_500_000);
  assert.equal(parseRupiahAmount("belanja Rp 45.000"), 45_000);
});

test("extractScheduleWhen detects Indonesian and English time markers", () => {
  assert.equal(extractScheduleWhen("Besok jam 10 bimbingan skripsi", "id"), "Besok jam 10");
  assert.equal(extractScheduleWhen("Tomorrow at 9am team standup", "en"), "Tomorrow at 9am");
});

test("parseVoiceNoteLocally splits multi-intent speech into schedules, tasks, and expenses", () => {
  const parsed = parseVoiceNoteLocally(
    "Besok jam 10 bimbingan skripsi, beli galon penting, tadi makan siang 25rb, kopi 18 ribu",
    "id"
  );

  assert.equal(parsed.schedules.length, 1);
  assert.match(parsed.schedules[0].title, /bimbingan skripsi/i);

  assert.equal(parsed.tasks.length, 1);
  assert.match(parsed.tasks[0].title, /beli galon/i);
  assert.equal(parsed.tasks[0].priority, "high");

  assert.equal(parsed.expenses.length, 2);
  assert.equal(parsed.expenses[0].amount + parsed.expenses[1].amount, 43_000);
});
