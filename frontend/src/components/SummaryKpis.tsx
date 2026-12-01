import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import type { RosterSummary } from "../types";

interface SummaryKpisProps {
  summary: RosterSummary;
  brandCount: number;
  podCount: number;
  onOpenConflicts: () => void;
}

export function SummaryKpis({
  summary,
  brandCount,
  podCount,
  onOpenConflicts,
}: SummaryKpisProps) {
  const isHealthy = summary.critical_conflicts === 0;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Coverage Health
          </span>
          <span
            className={`rounded-full p-1.5 ${
              summary.coverage_percent >= 99
                ? "bg-emerald-50 text-emerald-600"
                : "bg-amber-50 text-amber-600"
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-bold text-slate-900">
            {summary.coverage_percent}%
          </span>
          <span className="text-xs text-slate-500">
            {summary.covered_slots} / {summary.total_operating_slots} slots
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all ${
              summary.coverage_percent >= 99 ? "bg-emerald-500" : "bg-amber-500"
            }`}
            style={{ width: `${Math.min(100, summary.coverage_percent)}%` }}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenConflicts}
        className={`rounded-xl border p-4 text-left shadow-xs transition hover:shadow-sm ${
          isHealthy
            ? "border-emerald-200 bg-emerald-50/40"
            : "border-rose-200 bg-rose-50/60"
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-600">
            Critical Conflicts
          </span>
          <span
            className={`rounded-full p-1.5 ${
              isHealthy
                ? "bg-emerald-100 text-emerald-700"
                : "bg-rose-100 text-rose-700"
            }`}
          >
            <ShieldAlert className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span
            className={`text-2xl font-bold ${
              isHealthy ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {summary.critical_conflicts}
          </span>
          <span className="text-xs text-slate-600">
            {summary.warning_conflicts} overload warning(s)
          </span>
        </div>
        <p className="mt-1.5 text-xs font-medium text-indigo-700">
          {isHealthy
            ? "All required operating slots covered →"
            : "Click to inspect & assign backups →"}
        </p>
      </button>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Preference Overrides
          </span>
          <span className="rounded-full bg-amber-50 p-1.5 text-amber-600">
            <Sparkles className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-bold text-slate-900">
            {summary.preference_overrides}
          </span>
          <span className="text-xs text-slate-500">soft constraints</span>
        </div>
        <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-500">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
          Client coverage prioritized over preferred WO
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Operational Scope
          </span>
          <span className="rounded-full bg-indigo-50 p-1.5 text-indigo-600">
            <Users className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-2 flex items-baseline gap-2">
          <span className="text-2xl font-bold text-slate-900">
            {summary.total_employees}
          </span>
          <span className="text-xs text-slate-500">employees</span>
        </div>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
          <CalendarDays className="h-3.5 w-3.5 text-indigo-500" />
          {brandCount} brands · {podCount} pods · {summary.total_days} days
        </p>
      </div>
    </div>
  );
}
