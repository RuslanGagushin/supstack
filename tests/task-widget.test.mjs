import assert from "node:assert/strict";
import { test } from "node:test";
import { odn } from "../web/src/js/core/org.js";
import { taskEntry } from "../web/src/js/core/tasks.js";
import { widgetDays } from "../web/src/js/core/task-widget.js";
import { ev, openNativeApp } from "./harness.mjs";

const task = (id, fields) => ({ id, title: id, state: " ", ...fields });
const tasks = [
  task("late-and-due", { sched: "<2026-11-27 Fri>", dead: "<2026-11-28 Sat>" }),
  task("due", { dead: "<2026-11-28 Sat>" }),
  task("timed", { sched: "<2026-11-28 Sat 09:00-10:30>", pri: "A", note: "n-report" }),
  task("repeat", { sched: "<2026-11-28 Sat +1d>" }),
  task("closed", { state: "x", dead: "<2026-11-28 Sat>" }),
  task("event", { state: null, when: "<2026-11-28 Sat 12:00>" }),
  task("soon", { dead: "<2026-12-03 Thu -7d>" }),
  task("undated", {}),
  { id: "markup", title: "Call [[People/Bob|Bob]] **now** #work", state: " ", dead: "<2026-11-29 Sun>" },
];
const ids = (rows) => rows.map(({ id }) => id);

test("widget projects two weeks and deduplicates open tasks", () => {
  const notes = { "n-report": "Report" };
  const days = widgetDays(tasks.map((record) => taskEntry(record)), odn(2026, 11, 28), (e) => notes[e.noteId] ?? null);
  assert.equal(Object.keys(days).length, 14);
  // a row carries its time, priority and note when it has them, and nothing for what it lacks
  assert.deepEqual(days["2026-11-28"].today[2], { id: "timed", title: "timed", time: 540, end: 630, pri: "A", note: "Report" });
  assert.deepEqual(days["2026-11-28"].today[0], { id: "due", title: "due" });
  assert.deepEqual(ids(days["2026-11-28"].overdue), ["late-and-due"]);
  // as in the agenda: what has no time first (for the whole day), then by time
  assert.deepEqual(ids(days["2026-11-28"].today), ["due", "repeat", "timed"]);
  assert.deepEqual(ids(days["2026-11-29"].today), ["markup", "repeat"]);
  assert.equal(days["2026-11-29"].today[0].title, "Call Bob now");
  assert.deepEqual(ids(days["2026-12-04"].overdue), ["late-and-due", "due", "soon", "markup", "timed"]);
});

test("Android publishes a committed snapshot and opens the exact task or quick capture", async () => {
  const page = await openNativeApp({
    viewport: { width: 400, height: 800 },
    clock: "2026-11-28T12:00:00",
    expose: true,
    userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36",
    notes: {
      ".supstack/tasks.jsonl": tasks.map((record) => JSON.stringify(record)).join("\n"),
      "Report.md": "---\nid: n-report\n---\nThe quarterly report",
    },
  });
  await page.waitForFunction(() => window.__taskWidget?.days);
  assert.equal(await ev(() => window.__taskWidget.root), "/vault");
  assert.equal(await ev(() => window.__taskWidget.version), 2);
  assert.equal(await ev(() => window.__taskWidget.days["2026-11-28"].today.find(({ id }) => id === "timed").note), "Report");
  async function act(action) {
    await ev((target) => {
      window.__widgetAction = target;
      window.dispatchEvent(new Event("supstack-task-widget"));
    }, action);
  }
  await act({ action: "task", root: "/vault", id: "timed" });
  await page.waitForSelector('.ag-row.is-selected[data-id="timed"]');
  // the widget opens one day without making it the agenda's saved span
  assert.equal(await ev(() => JSON.parse(localStorage.getItem("sn-agenda") || "{}").span ?? "week"), "week");
  await page.click('.ag-row[data-id="timed"] [data-act="tick"]');
  await page.waitForFunction(() => !window.__taskWidget.days["2026-11-28"].today.some(({ id }) => id === "timed"));
  await ev(async (record) => {
    window.__vaultFiles[".supstack/tasks.jsonl"].text += JSON.stringify(record) + "\n";
    await pollChanges({ force: true });
  }, task("synced", { dead: "<2026-11-28 Sat>" }));
  await page.waitForFunction(() => window.__taskWidget.days["2026-11-28"].today.some(({ id }) => id === "synced"));
  await act({ action: "task", root: "/old", id: "due" });
  await page.waitForFunction(() => !document.querySelector(".ag-row.is-selected"));
  await page.waitForFunction(() => /another vault/.test(document.querySelector("#toast")?.textContent));
  // a row from an older copy whose task is no longer due today: a note, not a rename prompt
  await act({ action: "task", root: "/vault", id: "undated" });
  await page.waitForFunction(() => /no longer due today/.test(document.querySelector("#toast")?.textContent));
  assert.equal(await ev(() => !!document.querySelector(".modal, .sn-modal")), false);
  // an Upcoming row opens its own day, and the header opens the week
  await act({ action: "task", root: "/vault", id: "markup", date: "2026-11-29", view: "upcoming" });
  await page.waitForSelector('.ag-row.is-selected[data-id="markup"]');
  await act({ action: "open", view: "upcoming" });
  await page.waitForFunction(() => /23–29/.test(document.querySelector(".ag-title")?.textContent) && !document.querySelector(".ag-row.is-selected"));
  assert.equal(await ev(() => JSON.parse(localStorage.getItem("sn-agenda") || "{}").span ?? "week"), "week");
  await act({ action: "add" });
  await page.waitForSelector(".ag-cap.is-quick");
});
