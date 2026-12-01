import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Layers } from "lucide-react";
import {
  getMonthDates,
  OPERATING_MODE_LABELS,
} from "../../utils/rosterHelpers";
import type {
  Assignment,
  Brand,
  BrandProcessRule,
  CoverageCell,
  Employee,
  Pod,
  ProcessItem,
} from "../../types";

interface BrandWiseViewProps {
  month: string;
  brands: Brand[];
  pods: Pod[];
  processes: ProcessItem[];
  rules: BrandProcessRule[];
  assignments: Assignment[];
  employees: Employee[];
  coverageMatrix: CoverageCell[];
  onInspectGap: () => void;
}

export function BrandWiseView({
  month,
  brands,
  pods,
  processes,
  rules,
  assignments,
  employees,
  coverageMatrix,
  onInspectGap,
}: BrandWiseViewProps) {
  const [filterType, setFilterType] = useState<
    "all" | "single" | "multi" | "gaps"
  >("all");
  const dates = useMemo(() => getMonthDates(month), [month]);
  const podMap = useMemo(() => new Map(pods.map((p) => [p.id, p])), [pods]);
  const procMap = useMemo(
    () => new Map(processes.map((p) => [p.id, p])),
    [processes]
  );
  const empMap = useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees]
  );

  const covByKey = useMemo(() => {
    const m = new Map<string, CoverageCell>();
    for (const c of coverageMatrix) {
      m.set(`${c.brand_id}:${c.process_id}:${c.date}`, c);
    }
    return m;
  }, [coverageMatrix]);

  const brandCards = useMemo(() => {
    return brands.map((b) => {
      const brandRules = rules.filter((r) => r.brand_id === b.id);
      const brandAsgs = assignments.filter((a) => a.brand_id === b.id);
      const uniqueEmpIds = Array.from(
        new Set(brandAsgs.map((a) => a.employee_id))
      );
      const isSingleResource = uniqueEmpIds.length <= 1;

      let gapCount = 0;
      for (const r of brandRules) {
        for (const d of dates) {
          const cell = covByKey.get(`${b.id}:${r.process_id}:${d}`);
          if (
            cell &&
            (cell.status === "UNCOVERED" || cell.status === "UNDERSTAFFED")
          ) {
            gapCount += 1;
          }
        }
      }

      return {
        brand: b,
        pod: podMap.get(b.pod_id),
        brandRules,
        brandAsgs,
        uniqueEmpIds,
        isSingleResource,
        gapCount,
      };
    });
  }, [brands, rules, assignments, dates, covByKey, podMap]);

  const filtered = brandCards.filter((card) => {
    if (filterType === "single") return card.isSingleResource;
    if (filterType === "multi") return !card.isSingleResource;
    if (filterType === "gaps") return card.gapCount > 0;
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "all", label: `All Brands (${brandCards.length})` },
            {
              id: "single",
              label: `Single-Resource (${brandCards.filter((c) => c.isSingleResource).length})`,
            },
            {
              id: "multi",
              label: `Multi-Employee (${brandCards.filter((c) => !c.isSingleResource).length})`,
            },
            {
              id: "gaps",
              label: `With Coverage Gaps (${brandCards.filter((c) => c.gapCount > 0).length})`,
            },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() =>
                setFilterType(btn.id as "all" | "single" | "multi" | "gaps")
              }
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filterType === btn.id
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Covered
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Understaffed
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> Uncovered
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-slate-200" /> Closed
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {filtered.map(
          ({
            brand,
            pod,
            brandRules,
            brandAsgs,
            uniqueEmpIds,
            isSingleResource,
            gapCount,
          }) => (
            <div
              key={brand.id}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Layers className="h-4 w-4 text-indigo-600" />
                    <h3 className="text-sm font-bold text-slate-900">
                      {brand.name}
                    </h3>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        isSingleResource
                          ? "bg-slate-100 text-slate-700"
                          : "bg-indigo-100 text-indigo-700"
                      }`}
                    >
                      {isSingleResource
                        ? "Single-Resource Brand"
                        : `Multi-Employee (${uniqueEmpIds.length} staff)`}
                    </span>
                    {gapCount > 0 ? (
                      <button
                        type="button"
                        onClick={onInspectGap}
                        className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-200"
                      >
                        <AlertTriangle className="h-3 w-3" />
                        {gapCount} Gap Slot(s) — Resolve
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        100% Covered
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {pod?.name} · Assigned:{" "}
                    {uniqueEmpIds
                      .map((eid) => empMap.get(eid)?.name ?? eid)
                      .join(", ") || "None"}
                  </p>
                </div>
              </div>

              <div className="mt-3 space-y-2.5">
                {brandRules.map((rule) => {
                  const proc = procMap.get(rule.process_id);
                  const slotEmps = brandAsgs
                    .filter((a) => a.process_id === rule.process_id)
                    .map((a) => empMap.get(a.employee_id)?.name ?? a.employee_id);

                  return (
                    <div
                      key={rule.id}
                      className="rounded-lg border border-slate-100 bg-slate-50/60 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                            {proc?.code ?? rule.process_id}
                          </span>
                          <span className="text-xs font-semibold text-slate-800">
                            {proc?.name}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            · {OPERATING_MODE_LABELS[rule.operating_mode]} · Min
                            Staff: {rule.min_staffing}
                            {Object.keys(rule.day_overrides || {}).length > 0 &&
                              " (+peak overrides)"}
                          </span>
                        </div>
                        <span className="text-[11px] font-medium text-slate-600">
                          Staff: {slotEmps.join(", ") || "Unassigned"}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1">
                        {dates.map((d) => {
                          const cell = covByKey.get(
                            `${brand.id}:${rule.process_id}:${d}`
                          );
                          const st = cell?.status ?? "NOT_OPERATING";
                          const color =
                            st === "COVERED"
                              ? "bg-emerald-500 text-white"
                              : st === "UNDERSTAFFED"
                                ? "bg-amber-400 text-slate-900"
                                : st === "UNCOVERED"
                                  ? "bg-rose-500 text-white"
                                  : "bg-slate-200 text-slate-500";
                          const workers = (cell?.working_employee_ids ?? [])
                            .map((id) => empMap.get(id)?.name ?? id)
                            .join(", ");

                          return (
                            <div
                              key={d}
                              title={`${brand.name} (${proc?.code}) · ${d}\nStatus: ${st}\nActual/Req: ${cell?.actual_staff ?? 0}/${cell?.required_staff ?? 0}\nWorking: ${workers || "None"}`}
                              className={`flex h-6 w-6 items-center justify-center rounded font-mono text-[10px] font-semibold ${color}`}
                            >
                              {d.slice(8)}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        )}
      </div>
    </div>
  );
}
