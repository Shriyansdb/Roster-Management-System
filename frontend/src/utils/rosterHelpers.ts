import type {
  Brand,
  Employee,
  OperatingMode,
  Pod,
  ProcessItem,
  RosterEntry,
  ShiftStatus,
} from "../types";

export const WEEKDAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const STATUS_META: Record<
  ShiftStatus,
  { short: string; label: string; badgeClass: string; cellClass: string }
> = {
  WORKING: {
    short: "W",
    label: "Working",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    cellClass: "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200",
  },
  WEEKLY_OFF: {
    short: "WO",
    label: "Weekly Off",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
    cellClass: "bg-slate-100 text-slate-600 hover:bg-slate-200 border-slate-200",
  },
  PUBLIC_HOLIDAY: {
    short: "PH",
    label: "Public Holiday",
    badgeClass: "bg-sky-100 text-sky-800 border-sky-200",
    cellClass: "bg-sky-50 text-sky-700 hover:bg-sky-100 border-sky-200",
  },
  PLANNED_LEAVE: {
    short: "PL",
    label: "Planned Leave",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    cellClass: "bg-amber-50 text-amber-800 hover:bg-amber-100 border-amber-200",
  },
  COMP_OFF: {
    short: "CO",
    label: "Comp-Off",
    badgeClass: "bg-violet-100 text-violet-800 border-violet-200",
    cellClass: "bg-violet-50 text-violet-800 hover:bg-violet-100 border-violet-200",
  },
  UNAVAILABLE: {
    short: "UA",
    label: "Unavailable",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
    cellClass: "bg-rose-50 text-rose-800 hover:bg-rose-100 border-rose-200",
  },
};

export const OPERATING_MODE_LABELS: Record<OperatingMode, string> = {
  "365_days": "365 Days (Incl. Sun & Holidays)",
  except_holidays: "Daily (Excl. Public Holidays)",
  except_sundays_and_holidays: "Mon–Sat (Excl. Sun & Holidays)",
  custom_days: "Custom Days of Week",
};

export function getMonthDates(month: string): string[] {
  const [yStr, mStr] = month.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const days = new Date(y, m, 0).getDate();
  return Array.from({ length: days }, (_, i) => {
    const d = String(i + 1).padStart(2, "0");
    return `${yStr}-${mStr}-${d}`;
  });
}

export function getDayShort(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const jsDay = new Date(y, m - 1, d).getDay(); // 0=Sun..6=Sat
  const pyIdx = jsDay === 0 ? 6 : jsDay - 1;
  return WEEKDAY_NAMES[pyIdx];
}

export function isSunday(dateStr: string): boolean {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).getDay() === 0;
}

export function exportRosterToCsv(
  month: string,
  employees: Employee[],
  pods: Pod[],
  brands: Brand[],
  processes: ProcessItem[],
  entries: RosterEntry[]
): void {
  const dates = getMonthDates(month);
  const podMap = new Map(pods.map((p) => [p.id, p.name]));
  const brandMap = new Map(brands.map((b) => [b.id, b.name]));
  const procMap = new Map(processes.map((p) => [p.id, p.code]));
  const entryMap = new Map(entries.map((e) => [`${e.employee_id}:${e.date}`, e]));

  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const headers = ["Employee", "Role", "Pod", ...dates];
  const rows = [headers.map(esc).join(",")];

  for (const emp of employees) {
    const row = [
      emp.name,
      emp.role === "pod_lead" ? "Pod Lead" : "Specialist",
      podMap.get(emp.pod_id) || emp.pod_id,
    ];
    for (const d of dates) {
      const e = entryMap.get(`${emp.id}:${d}`);
      if (!e) {
        row.push("");
      } else if (e.status === "WORKING" && e.assigned_tasks.length > 0) {
        const tasks = e.assigned_tasks
          .map((t) => `${brandMap.get(t.brand_id) ?? t.brand_id}:${procMap.get(t.process_id) ?? t.process_id}`)
          .join("; ");
        row.push(`W (${tasks})`);
      } else {
        row.push(STATUS_META[e.status].short);
      }
    }
    rows.push(row.map(esc).join(","));
  }

  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `smart-roster-${month}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
