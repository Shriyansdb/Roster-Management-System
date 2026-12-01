import { useState } from "react";
import {
  Check,
  Loader2,
  ShieldAlert,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { api } from "../api";
import type {
  BackupCandidate,
  Brand,
  ConflictItem,
  Employee,
  ProcessItem,
} from "../types";

interface ConflictDrawerProps {
  open: boolean;
  month: string;
  conflicts: ConflictItem[];
  brands: Brand[];
  processes: ProcessItem[];
  employees: Employee[];
  onClose: () => void;
  onApplyBackup: (
    date: string,
    backupEmployeeId: string,
    brandId: string,
    processId: string
  ) => Promise<void>;
  onSelectDateEmployee?: (date: string, employeeId: string) => void;
}

export function ConflictDrawer({
  open,
  month,
  conflicts,
  brands,
  processes,
  employees,
  onClose,
  onApplyBackup,
}: ConflictDrawerProps) {
  const [filter, setFilter] = useState<"critical" | "warning" | "preference">(
    "critical"
  );
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [backupsByConflict, setBackupsByConflict] = useState<
    Record<string, BackupCandidate[]>
  >({});
  const [applyingId, setApplyingId] = useState<string | null>(null);

  if (!open) return null;

  const brandMap = new Map(brands.map((b) => [b.id, b]));
  const procMap = new Map(processes.map((p) => [p.id, p]));
  const empMap = new Map(employees.map((e) => [e.id, e]));

  const critical = conflicts.filter((c) => c.severity === "critical");
  const warnings = conflicts.filter((c) => c.severity === "warning");
  const prefs = conflicts.filter((c) => c.severity === "preference");

  const activeList =
    filter === "critical" ? critical : filter === "warning" ? warnings : prefs;

  async function handleFindBackups(c: ConflictItem) {
    if (!c.brand_id || !c.process_id) return;
    setLoadingKey(c.id);
    try {
      const res = await api.getBackups(month, c.date, c.brand_id, c.process_id);
      setBackupsByConflict((prev) => ({ ...prev, [c.id]: res }));
    } finally {
      setLoadingKey(null);
    }
  }

  async function handleAssign(c: ConflictItem, backupEmpId: string) {
    if (!c.brand_id || !c.process_id) return;
    const key = `${c.id}:${backupEmpId}`;
    setApplyingId(key);
    try {
      await onApplyBackup(c.date, backupEmpId, c.brand_id, c.process_id);
      setBackupsByConflict((prev) => {
        const next = { ...prev };
        delete next[c.id];
        return next;
      });
    } finally {
      setApplyingId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-5 w-5 text-rose-600" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Validation & Conflict Center
              </h2>
              <p className="text-xs text-slate-500">
                Hard constraints vs. soft preferences for {month}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setFilter("critical")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              filter === "critical"
                ? "bg-rose-600 text-white"
                : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
            }`}
          >
            Critical ({critical.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("warning")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              filter === "warning"
                ? "bg-amber-600 text-white"
                : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
            }`}
          >
            Overload ({warnings.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("preference")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              filter === "preference"
                ? "bg-indigo-600 text-white"
                : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100"
            }`}
          >
            Preferences ({prefs.length})
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {activeList.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center">
              <Check className="mx-auto h-8 w-8 text-emerald-500" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                No {filter} issues detected
              </p>
            </div>
          )}

          {activeList.map((c) => {
            const brand = c.brand_id ? brandMap.get(c.brand_id) : undefined;
            const proc = c.process_id ? procMap.get(c.process_id) : undefined;
            const emp = c.employee_id ? empMap.get(c.employee_id) : undefined;
            const backups = backupsByConflict[c.id];

            return (
              <div
                key={c.id}
                className={`rounded-xl border p-4 ${
                  c.severity === "critical"
                    ? "border-rose-200 bg-rose-50/40"
                    : c.severity === "warning"
                      ? "border-amber-200 bg-amber-50/40"
                      : "border-slate-200 bg-slate-50/70"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                      {c.date}
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                      {c.type.replace(/_/g, " ")}
                    </span>
                    {brand && (
                      <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                        {brand.name} {proc ? `· ${proc.code}` : ""}
                      </span>
                    )}
                    {emp && !brand && (
                      <span className="rounded bg-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {emp.name}
                      </span>
                    )}
                  </div>
                </div>

                <p className="mt-2 text-sm text-slate-800">{c.message}</p>

                {c.suggested_resolutions.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs text-slate-600">
                    {c.suggested_resolutions.map((r, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-indigo-500" />
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {c.severity === "critical" && c.brand_id && c.process_id && (
                  <div className="mt-3">
                    {!backups ? (
                      <button
                        type="button"
                        onClick={() => handleFindBackups(c)}
                        disabled={loadingKey === c.id}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                      >
                        {loadingKey === c.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <UserPlus className="h-3.5 w-3.5" />
                        )}
                        Find Qualified Backups
                      </button>
                    ) : (
                      <div className="mt-2 space-y-2 rounded-lg border border-slate-200 bg-white p-3">
                        <p className="text-xs font-semibold text-slate-700">
                          Recommended Backup Resources
                        </p>
                        {backups.length === 0 ? (
                          <p className="text-xs text-rose-600">
                            No available backup with required {proc?.code} skill
                            found on {c.date}.
                          </p>
                        ) : (
                          backups.map((b) => {
                            const btnKey = `${c.id}:${b.employee_id}`;
                            return (
                              <div
                                key={b.employee_id}
                                className="flex items-center justify-between gap-2 rounded-md border border-slate-100 bg-slate-50 px-2.5 py-2"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate text-xs font-semibold text-slate-900">
                                      {b.employee_name}
                                    </span>
                                    {b.same_pod && (
                                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                        Same Pod
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-slate-500">
                                    {b.reason}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={applyingId === btnKey}
                                  onClick={() => handleAssign(c, b.employee_id)}
                                  className="shrink-0 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                                >
                                  {applyingId === btnKey ? "Applying..." : "Assign"}
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
