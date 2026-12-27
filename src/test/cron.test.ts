import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  describeCron,
  extractCronExpressions,
  nextRuns,
  parseCron,
  toICalendar,
} from "../cron";

test("parses steps, ranges and lists", () => {
  const s = parseCron("*/15 9-17 * * MON-FRI");
  assert.deepEqual(s.minute, [0, 15, 30, 45]);
  assert.deepEqual(s.hour, [9, 10, 11, 12, 13, 14, 15, 16, 17]);
  assert.deepEqual(s.dayOfWeek, [1, 2, 3, 4, 5]);
});

test("normalizes day-of-week 7 to Sunday and resolves aliases", () => {
  assert.deepEqual(parseCron("0 0 * * 7").dayOfWeek, [0]);
  assert.deepEqual(parseCron("@daily").hour, [0]);
  assert.deepEqual(parseCron("@weekly").dayOfWeek, [0]);
});

test("rejects invalid expressions", () => {
  assert.throws(() => parseCron("* * * *"));
  assert.throws(() => parseCron("61 * * * *"));
  assert.throws(() => parseCron("* * * FOO *"));
  assert.throws(() => parseCron("* * * * 5-2"));
});

test("describes schedules in plain English", () => {
  assert.match(describeCron(parseCron("*/15 9-17 * * MON-FRI")), /Every 15 minutes/);
  assert.match(describeCron(parseCron("*/15 9-17 * * MON-FRI")), /Monday through Fridays/);
  assert.match(describeCron(parseCron("30 4 1 JAN *")), /At minute 30 past hour 4/);
  assert.match(describeCron(parseCron("30 4 1 JAN *")), /in January/);
});

test("nextRuns finds the next weekday 9:00 after a Friday", () => {
  // 2026-12-25 is a Friday. Next 9:00 weekday run should be Monday 2026-12-28.
  const schedule = parseCron("0 9 * * MON-FRI");
  const runs = nextRuns(schedule, new Date(2026, 11, 25, 10, 0), 3);
  assert.equal(runs.length, 3);
  assert.equal(runs[0].getDate(), 28);
  assert.equal(runs[0].getHours(), 9);
  assert.equal(runs[0].getMinutes(), 0);
  assert.equal(runs[0].getDay(), 1);
});

test("nextRuns handles_dom_dow_or_semantics", () => {
  // dom=13 and dow=Friday: Friday the 13th pattern plus every Friday / 13th.
  const schedule = parseCron("0 0 13 * FRI");
  const runs = nextRuns(schedule, new Date(2026, 0, 1, 0, 0), 5);
  assert.ok(runs.length > 0);
  assert.ok(runs.every((d) => d.getDate() === 13 || d.getDay() === 5));
});

test("extracts cron lines with commands from crontab text", () => {
  const text = [
    "# nightly jobs",
    "0 2 * * * /usr/local/bin/backup.sh",
    "not a cron line",
    "@daily /usr/local/bin/cleanup",
    "*/5 * * * * echo hi",
  ].join("\n");
  const found = extractCronExpressions(text);
  assert.equal(found.length, 3);
  assert.equal(found[0].line, 2);
  assert.equal(found[0].command, "/usr/local/bin/backup.sh");
  assert.equal(found[1].expression, "@daily");
});

test("builds an iCalendar document from upcoming runs", () => {
  const schedule = parseCron("0 9 * * MON");
  const runs = nextRuns(schedule, new Date(2026, 11, 25), 2);
  const ics = toICalendar(schedule, runs);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /BEGIN:VEVENT/);
  assert.match(ics, /SUMMARY:0 9 \* \* MON/);
});
