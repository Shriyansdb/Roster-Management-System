import { useMemo, useState } from "react";
import { Calendar, Search, User } from "lucide-react";
import {
  getMonthDates,
  STATUS_META,
  WEEKDAY_NAMES,
} from "../../utils/rosterHelpers";
import type {
  Assignment,
  Brand,
  Employee,
  LeaveRequest,
  Pod,
  ProcessItem,
  PublicHoliday,
  RosterEntry,
} from "../../types";

interface EmployeeWiseViewProps {
  month: string;
  employees: Employee[];
  pods: Pod[];
  brands: Brand[];
  processes: ProcessItem[];
  assignments: Assignment[];
  holidays: PublicHoliday[];
  leaves: LeaveRequest[];
  entries: RosterEntry[];
  onCellClick: (entry: RosterEntry, employee: Employee) => void;
}

export function EmployeeWiseView({
  month,
  employees,
  pods,
  brands,
  processes,
  assignments,
  holidays,
  leaves,
  entries,
  onCellClick,
}: EmployeeWiseViewProps) {
  const [selectedEmpId, setSelectedEmpId] = useState(employees[0]?.id ?? "");
  const [search, setSearch] = useState("");

  const dates = useMemo(() => getMonthDates(month), [month]);
  const podMap = useMemo(() => new Map(pods.map((p) => [p.id, p])), [pods]);
  const brandMap = useMemo(() => new Map(brands.map((b) => [b.id, b])), [brands]);
  const procMap = useMemo(
    () => new Map(processes.map((p) => [p.id, p])),
    [processes]
  );
  const holidayMap = useMemo(
    () => new Map(holidays.map((h) => [h.date, h.name])),
    [holidays]
  );

  const selectedEmp =
    employees.find((e) => e.id === selectedEmpId) ?? employees[0];

  const empEntries = useMemo(
    () =>
      new Map(
        entries
          .filter((e) => e.employee_id === selectedEmp?.id)
          .map((e) => [e.date, e])
      ),
    [entries, selectedEmp]
  );

  const empAssignments = useMemo(
    () => assignments.filter((a) => a.employee_id === selectedEmp?.id),
    [assignments, selectedEmp]
  );

  const empLeaves = useMemo(
    () => leaves.filter((l) => l.employee_id === selectedEmp?.id),
    [leaves, selectedEmp]
  );

  const filteredList = useMemo(() => {
    if (!search.trim()) return employees;
    const q = search.toLowerCase();
    return employees.filter((e) => e.name.toLowerCase().includes(q));
  }, [employees, search]);

  const counts = useMemo(() => {
    const res = {
      WORKING: 0,
      WEEKLY_OFF: 0,
      PUBLIC_HOLIDAY: 0,
      PLANNED_LEAVE: 0,
      COMP_OFF: 0,
      UNAVAILABLE: 0,
    };
    for (const d of dates) {
      const e = empEntries.get(d);
      if (e) res[e.status] += 1;
    }
    return res;
  }, [dates, empEntries]);

  // Leading empty cells for Monday-start calendar
  const firstWeekdayOffset = useMemo(() => {
    if (!dates[0]) return 0;
    const [y, m, d] = dates[0].split("-").map(Number);
    const jsDay = new Date(y, m - 1, d).getDay();
    return jsDay === 0 ? 6 : jsDay - 1;
  }, [dates]);

  if (!selectedEmp) return null;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Employee selector sidebar */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs lg:col-span-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter employees..."
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <div className="mt-2.5 max-h-[540px] space-y-1 overflow-y-auto pr-1">
          {filteredList.map((emp) => {
            const active = emp.id === selectedEmp.id;
            return (
              <button
                key={emp.id}
                type="button"
                onClick={() => setSelectedEmpId(emp.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "hover:bg-slate-100 text-slate-800"
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold">{emp.name}</div>
                  <div
                    className={`truncate text-[10px] ${
                      active ? "text-indigo-100" : "text-slate-500"
                    }`}
                  >
                    {podMap.get(emp.pod_id)?.name.split("(")[0].trim()} ·{" "}
                    {emp.skills.join(", ")}
                  </div>
                </div>
                {emp.role === "pod_lead" && (
                  <span
                    className={`ml-1 shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-indigo-100 text-indigo-700"
                    }`}
                  >
                    LEAD
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Individual calendar & breakdown */}
      <div className="space-y-4 lg:col-span-9">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
                <User className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">
                    {selectedEmp.name}
                  </h3>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    {podMap.get(selectedEmp.pod_id)?.name}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Skills: <strong>{selectedEmp.skills.join(", ")}</strong> ·
                  Preferred Weekly Off:{" "}
                  <strong>
                    {selectedEmp.preferred_weekly_off_day !== null
                      ? WEEKDAY_NAMES[selectedEmp.preferred_weekly_off_day]
                      : "None"}
                  </strong>{" "}
                  · Max Daily Load: <strong>{selectedEmp.max_daily_load}</strong>
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {empAssignments.map((a) => (
                    <span
                      key={a.id}
                      className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800"
                    >
                      {brandMap.get(a.brand_id)?.name ?? a.brand_id} ·{" "}
                      {procMap.get(a.process_id)?.code ?? a.process_id}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <div className="rounded-lg bg-emerald-50 px-3 py-1.5 text-center">
                <div className="font-mono text-sm font-bold text-emerald-700">
                  {counts.WORKING}
                </div>
                <div className="text-[10px] text-emerald-700">Working</div>
              </div>
              <div className="rounded-lg bg-slate-100 px-3 py-1.5 text-center">
                <div className="font-mono text-sm font-bold text-slate-700">
                  {counts.WEEKLY_OFF}
                </div>
                <div className="text-[10px] text-slate-600">Weekly Off</div>
              </div>
              <div className="rounded-lg bg-sky-50 px-3 py-1.5 text-center">
                <div className="font-mono text-sm font-bold text-sky-700">
                  {counts.PUBLIC_HOLIDAY}
                </div>
                <div className="text-[10px] text-sky-700">Holidays</div>
              </div>
              <div className="rounded-lg bg-amber-50 px-3 py-1.5 text-center">
                <div className="font-mono text-sm font-bold text-amber-800">
                  {counts.PLANNED_LEAVE + counts.COMP_OFF + counts.UNAVAILABLE}
                </div>
                <div className="text-[10px] text-amber-800">Leaves</div>
              </div>
            </div>
          </div>

          {empLeaves.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3 text-xs">
              <span className="font-semibold text-slate-600">
                Leave Records:
              </span>
              {empLeaves.map((lv) => (
                <span
                  key={lv.id}
                  className="rounded bg-amber-50 px-2 py-0.5 text-amber-800 ring-1 ring-amber-200"
                >
                  {lv.start_date} → {lv.end_date} ({lv.leave_type.replace("_", " ")})
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-indigo-600" />
              <h4 className="text-sm font-semibold text-slate-900">
                Monthly Calendar ({month})
              </h4>
            </div>
            <span className="text-xs text-slate-500">
              Click any day card to modify shift
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-500">
            {WEEKDAY_NAMES.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-2">
            {Array.from({ length: firstWeekdayOffset }).map((_, i) => (
              <div key={`empty-${i}`} className="h-24 rounded-lg bg-slate-50/50" />
            ))}
            {dates.map((d) => {
              const entry = empEntries.get(d);
              const holName = holidayMap.get(d);
              if (!entry) return null;
              const meta = STATUS_META[entry.status];

              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => onCellClick(entry, selectedEmp)}
                  className={`flex min-h-[96px] flex-col justify-between rounded-xl border p-2 text-left transition ${meta.cellClass}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold">
                      {d.slice(8)}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                    >
                      {meta.short}
                    </span>
                  </div>

                  {holName && (
                    <div className="truncate text-[10px] font-medium text-sky-700">
                      {holName}
                    </div>
                  )}

                  <div className="mt-1 space-y-0.5 overflow-hidden">
                    {entry.status === "WORKING" ? (
                      entry.assigned_tasks.slice(0, 3).map((t, i) => (
                        <div
                          key={i}
                          className="truncate rounded bg-white/80 px-1 py-0.5 text-[10px] font-medium text-slate-800"
                        >
                          {brandMap.get(t.brand_id)?.name.split(" ")[0]} ·{" "}
                          {procMap.get(t.process_id)?.code}
                        </div>
                      ))
                    ) : (
                      <div className="text-[10px] font-medium opacity-85">
                        {meta.label}
                      </div>
                    )}
                    {entry.assigned_tasks.length > 3 && (
                      <div className="text-[10px] font-semibold">
                        +{entry.assigned_tasks.length - 3} more
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
