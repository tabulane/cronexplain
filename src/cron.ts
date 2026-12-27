export interface CronSchedule {
  /** Original expression as entered (aliases kept as-is). */
  expression: string;
  minute: number[];
  hour: number[];
  dayOfMonth: number[];
  month: number[];
  /** 0 = Sunday .. 6 = Saturday (7 is normalized to 0). */
  dayOfWeek: number[];
}

export interface ExtractedCron {
  /** 1-based line number. */
  line: number;
  expression: string;
  command: string;
}

const MONTH_NAMES = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const MONTH_FULL = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DOW_NAMES = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const DOW_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const ALIASES: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

interface FieldSpec {
  label: string;
  min: number;
  max: number;
  names?: string[];
  isDayOfWeek?: boolean;
}

const SPECS: Record<keyof Omit<CronSchedule, "expression">, FieldSpec> = {
  minute: { label: "minute", min: 0, max: 59 },
  hour: { label: "hour", min: 0, max: 23 },
  dayOfMonth: { label: "day-of-month", min: 1, max: 31 },
  month: { label: "month", min: 1, max: 12, names: MONTH_NAMES },
  dayOfWeek: { label: "day-of-week", min: 0, max: 7, names: DOW_NAMES, isDayOfWeek: true },
};

function parseValue(token: string, spec: FieldSpec): number {
  const upper = token.toUpperCase();
  if (spec.names) {
    const idx = spec.names.indexOf(upper);
    if (idx !== -1) return spec.isDayOfWeek ? idx : idx + 1;
  }
  if (!/^\d+$/.test(token)) {
    throw new Error(`Invalid value "${token}" for ${spec.label}`);
  }
  const v = Number(token);
  if (v < spec.min || v > spec.max) {
    throw new Error(`Value ${v} out of range for ${spec.label} (${spec.min}-${spec.max})`);
  }
  return v;
}

export function parseField(text: string, spec: FieldSpec): number[] {
  const values = new Set<number>();
  const normalize = (v: number) => (spec.isDayOfWeek && v === 7 ? 0 : v);
  for (const part of text.split(",")) {
    if (part === "") throw new Error(`Empty list item in ${spec.label} field`);
    const [base, stepText] = part.split("/");
    let step = 1;
    if (stepText !== undefined) {
      if (!/^\d+$/.test(stepText) || Number(stepText) < 1) {
        throw new Error(`Invalid step "${stepText}" in ${spec.label} field`);
      }
      step = Number(stepText);
    }
    let lo: number;
    let hi: number;
    if (base === "*") {
      lo = spec.min;
      hi = spec.max;
    } else if (base.includes("-")) {
      const [a, b] = base.split("-");
      lo = parseValue(a, spec);
      hi = parseValue(b, spec);
      if (lo > hi) throw new Error(`Invalid range "${base}" in ${spec.label} field`);
    } else {
      const v = parseValue(base, spec);
      lo = v;
      hi = stepText !== undefined ? spec.max : v;
    }
    for (let v = lo; v <= hi; v += step) values.add(normalize(v));
  }
  return [...values].sort((a, b) => a - b);
}

export function parseCron(expression: string): CronSchedule {
  const trimmed = expression.trim();
  const aliased = ALIASES[trimmed.toLowerCase()] ?? trimmed;
  const fields = aliased.split(/\s+/).filter(Boolean);
  if (fields.length !== 5) {
    throw new Error(
      `Cron expression must have exactly 5 fields (minute hour day-of-month month day-of-week), got ${fields.length}: "${expression}"`
    );
  }
  return {
    expression: trimmed,
    minute: parseField(fields[0], SPECS.minute),
    hour: parseField(fields[1], SPECS.hour),
    dayOfMonth: parseField(fields[2], SPECS.dayOfMonth),
    month: parseField(fields[3], SPECS.month),
    dayOfWeek: parseField(fields[4], SPECS.dayOfWeek),
  };
}

export function nextRuns(schedule: CronSchedule, from: Date, count = 10): Date[] {
  const results: Date[] = [];
  const cursor = new Date(from);
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);
  const maxIterations = 4 * 366 * 24 * 60 + 60;
  for (let i = 0; i < maxIterations && results.length < count; i++) {
    if (
      schedule.minute.includes(cursor.getMinutes()) &&
      schedule.hour.includes(cursor.getHours()) &&
      schedule.month.includes(cursor.getMonth() + 1) &&
      dayMatches(schedule, cursor)
    ) {
      results.push(new Date(cursor));
    }
    cursor.setMinutes(cursor.getMinutes() + 1);
  }
  return results;
}

function dayMatches(schedule: CronSchedule, date: Date): boolean {
  const domRestricted = schedule.dayOfMonth.length < 31;
  const dowRestricted = schedule.dayOfWeek.length < 7;
  const domOk = schedule.dayOfMonth.includes(date.getDate());
  const dowOk = schedule.dayOfWeek.includes(date.getDay());
  // Standard cron: when both are restricted, either match is enough.
  if (domRestricted && dowRestricted) return domOk || dowOk;
  return domOk && dowOk;
}

function isFullRange(values: number[], size: number): boolean {
  return values.length >= size;
}

function steppedFromMin(values: number[], min: number): number | null {
  if (values.length < 3 || values[0] !== min) return null;
  const step = values[1] - values[0];
  if (step <= 1) return null;
  for (let i = 0; i < values.length; i++) {
    if (values[i] !== min + i * step) return null;
  }
  return step;
}

function describeValues(values: number[], names?: string[], offset = 0): string {
  const label = (v: number) => (names ? names[v - offset] : String(v));
  const contiguous =
    values.length > 1 && values.every((v, i) => i === 0 || v === values[i - 1] + 1);
  if (contiguous) {
    return `${label(values[0])} through ${label(values[values.length - 1])}`;
  }
  return values.map(label).join(", ");
}

export function describeCron(schedule: CronSchedule): string {
  const clauses: string[] = [];

  const minuteStep = steppedFromMin(schedule.minute, 0);
  if (isFullRange(schedule.minute, 60)) {
    clauses.push("Every minute");
  } else if (minuteStep) {
    clauses.push(`Every ${minuteStep} minutes`);
  } else if (schedule.minute.length === 1) {
    clauses.push(`At minute ${schedule.minute[0]}`);
  } else {
    clauses.push(`At minutes ${describeValues(schedule.minute)}`);
  }

  const hourStep = steppedFromMin(schedule.hour, 0);
  if (isFullRange(schedule.hour, 24)) {
    if (!isFullRange(schedule.minute, 60) && !minuteStep) clauses.push("of every hour");
  } else if (hourStep) {
    clauses.push(`every ${hourStep} hours`);
  } else if (schedule.hour.length === 1) {
    clauses.push(`past hour ${schedule.hour[0]}`);
  } else {
    clauses.push(`past hours ${describeValues(schedule.hour)}`);
  }

  if (!isFullRange(schedule.dayOfMonth, 31)) {
    clauses.push(
      schedule.dayOfMonth.length === 1
        ? `on day ${schedule.dayOfMonth[0]} of the month`
        : `on days ${describeValues(schedule.dayOfMonth)} of the month`
    );
  }
  if (!isFullRange(schedule.month, 12)) {
    clauses.push(
      schedule.month.length === 1
        ? `in ${MONTH_FULL[schedule.month[0] - 1]}`
        : `in ${describeValues(schedule.month, MONTH_FULL, 1)}`
    );
  }
  if (!isFullRange(schedule.dayOfWeek, 7)) {
    clauses.push(
      schedule.dayOfWeek.length === 1
        ? `on ${DOW_FULL[schedule.dayOfWeek[0]]}s`
        : `on ${describeValues(schedule.dayOfWeek, DOW_FULL)}s`
    );
  }

  let sentence = clauses.join(", ").replace(/, past hour/, " past hour");
  sentence = sentence.charAt(0).toUpperCase() + sentence.slice(1) + ".";

  const domRestricted = !isFullRange(schedule.dayOfMonth, 31);
  const dowRestricted = !isFullRange(schedule.dayOfWeek, 7);
  if (domRestricted && dowRestricted) {
    sentence += " (Day-of-month and day-of-week are both restricted, so the job runs when either matches.)";
  }
  return sentence;
}

/** Find cron-looking lines (expression + command) in crontab-style text. */
export function extractCronExpressions(text: string): ExtractedCron[] {
  const out: ExtractedCron[] = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (trimmed === "" || trimmed.startsWith("#")) return;
    const tokens = trimmed.split(/\s+/);
    const alias = ALIASES[tokens[0].toLowerCase()];
    if (alias) {
      out.push({ line: idx + 1, expression: tokens[0], command: tokens.slice(1).join(" ") });
      return;
    }
    if (tokens.length < 5) return;
    const head = tokens.slice(0, 5);
    if (!head.every((t) => /^[\d\*\/,\-A-Za-z]+$/.test(t))) return;
    try {
      parseCron(head.join(" "));
    } catch {
      return;
    }
    out.push({
      line: idx + 1,
      expression: head.join(" "),
      command: tokens.slice(5).join(" "),
    });
  });
  return out;
}

export function formatDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())} (${DOW_FULL[date.getDay()]})`
  );
}

export function toICalendar(schedule: CronSchedule, runs: Date[]): string {
  const stamp = (d: Date) =>
    d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const events = runs
    .map((d, i) =>
      [
        "BEGIN:VEVENT",
        `UID:cron-${i + 1}@tabulane`,
        `DTSTAMP:${stamp(new Date())}`,
        `DTSTART:${stamp(d)}`,
        `DTEND:${stamp(new Date(d.getTime() + 60_000))}`,
        `SUMMARY:${schedule.expression.replace(/,/g, "\\,")}`,
        "END:VEVENT",
      ].join("\r\n")
    )
    .join("\r\n");
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Tabulane//CronExplain//EN",
      events,
      "END:VCALENDAR",
      "",
    ].join("\r\n") || ""
  );
}
