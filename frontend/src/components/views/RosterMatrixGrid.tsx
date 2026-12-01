import { useMemo, useState } from "react";
import { Search, ShieldAlert } from "lucide-react";
import {
  getDayShort,
  getMonthDates,
  isSunday,
  STATUS_META,
} from "../../utils/rosterHelpers";
import type {
  Assignment,
  Brand,
  ConflictItem,
  Employee,
  Pod,
  ProcessItem,
  PublicHoliday,
  RosterEntry,
} from "../../types";

interface RosterMatrixGridProps {
  month: string;
  employees: Employee[];
  pods: Pod[];
  brands: Brand[];
  processes: ProcessItem[];
  assignments: Assignment[];
  holidays: PublicHoliday[];
  entries: RosterEntry[];
  conflicts: ConflictItem[];
  groupByPod?: boolean;
  onCellClick: (entry: RosterEntry, employee: Employee) => void;
}

export function RosterMatrixGrid({
  month,
  employees,
  pods,
  brands,
  processes,
  assignments,
  holidays,
  entries,
  conflicts,
  groupByPod = false,
  onCellClick,
}: RosterMatrixGridProps) {
  const [search, setSearch] = useState("");
  const [podFilter, setPodFilter] = useState("all");
  const [onlyFlagged, setOnlyFlagged] = useState(false);

  const dates = useMemo(() => getMonthDates(month), [month]);
  const podMap = useMemo(() => new Map(pods.map((p) => [p.id, p])), [pods]);
  const brandMap = useMemo(
    () => new Map(brands.map((b) => [b.id, b])),
    [brands]
  );
  const procMap = useMemo(
    () => new Map(processes.map((p) => [p.id, p])),
    [processes]
  );
  const holidayMap = useMemo(
    () => new Map(holidays.map((h) => [h.date, h.name])),
    [holidays]
  );

  const entryMap = useMemo(() => {
    const m = new Map<string, RosterEntry>();
    for (const e of entries) {
      m.set(`${e.employee_id}:${e.date}`, e);
    }
    return m;
  }, [entries]);

  const brandsByEmp = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const a of assignments) {
      const bName = brandMap.get(a.brand_id)?.name ?? a.brand_id;
      const arr = m.get(a.employee_id) ?? [];
      if (!arr.includes(bName)) arr.push(bName);
      m.set(a.employee_id, arr);
    }
    return m;
  }, [assignments, brandMap]);

  const flaggedEmpIds = useMemo(() => {
    const s = new Set<string>();
    for (const c of conflicts) {
      if (c.severity === "critical" || c.severity === "warning") {
        if (c.employee_id) s.add(c.employee_id);
        if (c.brand_id) {
          for (const a of assignments) {
            if (a.brand_id === c.brand_id) s.add(a.employee_id);
          }
        }
      }
    }
    return s;
  }, [conflicts, assignments]);

  const criticalDates = useMemo(() => {
    const s = new Set<string>();
    for (const c of conflicts) {
      if (c.severity === "critical") s.add(c.date);
    }
    return s;
  }, [conflicts]);

  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      if (podFilter !== "all" && emp.pod_id !== podFilter) return false;
      if (onlyFlagged && !flaggedEmpIds.has(emp.id)) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const empBrands = (brandsByEmp.get(emp.id) ?? []).join(" ").toLowerCase();
        return (
          emp.name.toLowerCase().includes(q) ||
          empBrands.includes(q) ||
          emp.skills.join(" ").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [employees, podFilter, onlyFlagged, flaggedEmpIds, search, brandsByEmp]);

  const sections = useMemo(() => {
    if (!groupByPod) {
      return [{ id: "all", title: "All Employees", leadName: "", list: filteredEmployees }];
    }
    return pods
      .map((pod) => {
        const lead = employees.find((e) => e.id === pod.lead_employee_id);
        return {
          id: pod.id,
          title: pod.name,
          leadName: lead?.name ?? "Unassigned",
          list: filteredEmployees.filter((e) => e.pod_id === pod.id),
        };
      })
      .filter((s) => s.list.length > 0);
  }, [groupByPod, pods, employees, filteredEmployees]);

  return (
    <div className="space-y-4">
      {/* Toolbar + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee, brand, or skill..."
              className="w-60 rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {!groupByPod && (
            <select
              value={podFilter}
              onChange={(e) => setPodFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Pods ({pods.length})</option>
              {pods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={onlyFlagged}
              onChange={(e) => setOnlyFlagged(e.target.checked)}
              className="rounded border-slate-300 text-rose-600"
            />
            <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
            Conflict-Impacted Only
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {Object.entries(STATUS_META).map(([key, meta]) => (
            <span
              key={key}
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-medium ${meta.badgeClass}`}
            >
              <span className="font-mono font-bold">{meta.short}</span>
              <span>{meta.label}</span>
            </span>
          ))}
          <span className="ml-1 text-slate-500">· Click any cell to edit</span>
        </div>
      </div>

      {sections.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          No employees match your current filters.
        </div>
      )}

      {sections.map((section) => (
        <div
          key={section.id}
          className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
        >
          {groupByPod && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {section.title}
                </h3>
                <p className="text-xs text-slate-500">
                  Pod Lead:{" "}
                  <span className="font-medium text-slate-700">
                    {section.leadName}
                  </span>{" "}
                  · {section.list.length} members
                </p>
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80">
                  <th className="sticky left-0 z-10 min-w-[210px] border-r border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                    Employee & Assigned Brands
                  </th>
                  {dates.map((d) => {
                    const holName = holidayMap.get(d);
                    const sun = isSunday(d);
                    const hasCrit = criticalDates.has(d);
                    return (
                      <th
                        key={d}
                        title={holName ? `Public Holiday: ${holName}` : d}
                        className={`min-w-[36px] border-r border-slate-100 px-1 py-1.5 text-center font-medium ${
                          holName
                            ? "bg-sky-50 text-sky-800"
                            : sun
                              ? "bg-slate-100/80 text-slate-600"
                              : "text-slate-600"
                        }`}
                      >
                        <div className="text-[10px] uppercase">
                          {getDayShort(d)}
                        </div>
                        <div className="flex items-center justify-center gap-0.5 font-mono text-[11px] font-bold">
                          {d.slice(8)}
                          {hasCrit && (
                            <span
                              className="inline-block h-1.5 w-1.5 rounded-full bg-rose-500"
                              title="Critical conflict on this date"
                            />
                          )}
                        </div>
                      </th>
                    );
                  })}
                  <th className="min-w-[60px] bg-slate-50 px-2 py-2 text-center font-semibold text-slate-700">
                    Work
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {section.list.map((emp) => {
                  const empBrands = brandsByEmp.get(emp.id) ?? [];
                  const pod = podMap.get(emp.pod_id);
                  let workingCount = 0;

                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/70">
                      <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-900">
                            {emp.name}
                          </span>
                          {emp.role === "pod_lead" && (
                            <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                              Lead
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-[10px] text-slate-500 max-w-[190px]">
                          {empBrands.length > 0
                            ? empBrands.join(", ")
                            : pod?.name ?? "Unassigned"}
                        </div>
                      </td>

                      {dates.map((d) => {
                        const entry = entryMap.get(`${emp.id}:${d}`);
                        if (!entry) {
                          return (
                            <td
                              key={d}
                              className="border-r border-slate-100 px-0.5 py-1 text-center text-slate-300"
                            >
                              —
                            </td>
                          );
                        }
                        if (entry.status === "WORKING") workingCount += 1;
                        const meta = STATUS_META[entry.status];
                        const taskSummary =
                          entry.assigned_tasks.length > 0
                            ? entry.assigned_tasks
                                .map(
                                  (t) =>
                                    `${brandMap.get(t.brand_id)?.name ?? t.brand_id} (${procMap.get(t.process_id)?.code ?? t.process_id})`
                                )
                                .join(", ")
                            : meta.label;

                        return (
                          <td
                            key={d}
                            className="border-r border-slate-100 p-0.5 text-center"
                          >
                            <button
                              type="button"
                              onClick={() => onCellClick(entry, emp)}
                              title={`${emp.name} · ${d}\n${meta.label}: ${taskSummary}${entry.is_manual_override ? "\n(Manual override)" : ""}`}
                              className={`relative flex h-7 w-full items-center justify-center rounded border font-mono text-[10px] font-bold transition ${meta.cellClass}`}
                            >
                              {meta.short}
                              {entry.is_manual_override && (
                                <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-indigo-600" />
                              )}
                            </button>
                          </td>
                        );
                      })}

                      <td className="px-2 py-2 text-center font-mono text-[11px] font-semibold text-slate-700">
                        {workingCount}d
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
