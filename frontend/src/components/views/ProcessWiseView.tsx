import { useMemo, useState } from "react";
import { Activity } from "lucide-react";
import { getDayShort, getMonthDates } from "../../utils/rosterHelpers";
import type {
  Brand,
  CoverageCell,
  Employee,
  ProcessItem,
} from "../../types";

interface ProcessWiseViewProps {
  month: string;
  processes: ProcessItem[];
  brands: Brand[];
  employees: Employee[];
  coverageMatrix: CoverageCell[];
}

export function ProcessWiseView({
  month,
  processes,
  brands,
  employees,
  coverageMatrix,
}: ProcessWiseViewProps) {
  const [selectedProcessId, setSelectedProcessId] = useState(
    processes[0]?.id ?? "proc-cs"
  );
  const dates = useMemo(() => getMonthDates(month), [month]);
  const brandMap = useMemo(() => new Map(brands.map((b) => [b.id, b])), [brands]);
  const empMap = useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees]
  );

  const activeProcess =
    processes.find((p) => p.id === selectedProcessId) ?? processes[0];

  const procCells = useMemo(
    () => coverageMatrix.filter((c) => c.process_id === activeProcess?.id),
    [coverageMatrix, activeProcess]
  );

  const brandIdsForProc = useMemo(
    () => Array.from(new Set(procCells.map((c) => c.brand_id))),
    [procCells]
  );

  const cellLookup = useMemo(() => {
    const m = new Map<string, CoverageCell>();
    for (const c of procCells) {
      m.set(`${c.brand_id}:${c.date}`, c);
    }
    return m;
  }, [procCells]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap gap-2">
          {processes.map((proc) => (
            <button
              key={proc.id}
              type="button"
              onClick={() => setSelectedProcessId(proc.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeProcess?.id === proc.id
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {proc.code} · {proc.name}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <Activity className="h-4 w-4 text-indigo-500" />
          <span>
            {brandIdsForProc.length} brand(s) running{" "}
            <strong>{activeProcess?.code}</strong>
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="sticky left-0 z-10 min-w-[190px] border-r border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-700">
                  Brand ({activeProcess?.code})
                </th>
                {dates.map((d) => (
                  <th
                    key={d}
                    className="min-w-[38px] border-r border-slate-100 px-1 py-1.5 text-center font-medium text-slate-600"
                  >
                    <div className="text-[10px] uppercase">{getDayShort(d)}</div>
                    <div className="font-mono text-[11px] font-bold">
                      {d.slice(8)}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {brandIdsForProc.map((bId) => {
                const brand = brandMap.get(bId);
                return (
                  <tr key={bId} className="hover:bg-slate-50/70">
                    <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2 font-semibold text-slate-900">
                      {brand?.name ?? bId}
                    </td>
                    {dates.map((d) => {
                      const cell = cellLookup.get(`${bId}:${d}`);
                      if (!cell || cell.status === "NOT_OPERATING") {
                        return (
                          <td
                            key={d}
                            className="border-r border-slate-100 bg-slate-50 px-1 py-1.5 text-center font-mono text-[10px] text-slate-400"
                          >
                            OFF
                          </td>
                        );
                      }
                      const badge =
                        cell.status === "COVERED"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : cell.status === "UNDERSTAFFED"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-rose-50 text-rose-700 border-rose-200";
                      const names = cell.working_employee_ids
                        .map((id) => empMap.get(id)?.name ?? id)
                        .join(", ");

                      return (
                        <td
                          key={d}
                          title={`${brand?.name} · ${d}\nStaffing: ${cell.actual_staff}/${cell.required_staff}\nWorking: ${names || "None"}`}
                          className="border-r border-slate-100 p-0.5 text-center"
                        >
                          <div
                            className={`flex h-7 items-center justify-center rounded border font-mono text-[10px] font-bold ${badge}`}
                          >
                            {cell.actual_staff}/{cell.required_staff}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
