import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  Loader2,
  UserCheck,
  X,
} from "lucide-react";
import { api } from "../api";
import type {
  Brand,
  BrandProcessRule,
  Employee,
  LeaveType,
  ProcessItem,
  SimulateChangeResponse,
} from "../types";

interface ChangeSimulatorModalProps {
  open: boolean;
  month: string;
  employees: Employee[];
  brands: Brand[];
  processes: ProcessItem[];
  rules: BrandProcessRule[];
  onClose: () => void;
  onApplyBackup: (
    date: string,
    backupEmployeeId: string,
    brandId: string,
    processId: string
  ) => Promise<void>;
  onCommitLeave: (payload: {
    employee_id: string;
    start_date: string;
    end_date: string;
    leave_type: LeaveType;
  }) => Promise<void>;
}

export function ChangeSimulatorModal({
  open,
  month,
  employees,
  brands,
  processes,
  rules,
  onClose,
  onApplyBackup,
  onCommitLeave,
}: ChangeSimulatorModalProps) {
  const [changeType, setChangeType] = useState<
    "add_leave" | "update_rule_min_staffing"
  >("add_leave");
  const [employeeId, setEmployeeId] = useState(employees[8]?.id || employees[0]?.id || "");
  const [startDate, setStartDate] = useState(`${month}-15`);
  const [endDate, setEndDate] = useState(`${month}-15`);
  const [leaveType, setLeaveType] = useState<LeaveType>("emergency_leave");
  const [ruleId, setRuleId] = useState(rules[0]?.id || "");
  const [newMinStaffing, setNewMinStaffing] = useState(2);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SimulateChangeResponse | null>(null);
  const [committing, setCommitting] = useState(false);

  useEffect(() => {
    setStartDate(`${month}-20`);
    setEndDate(`${month}-20`);
    setResult(null);
    setError(null);
  }, [month, open]);

  if (!open) return null;

  const brandMap = new Map(brands.map((b) => [b.id, b]));
  const procMap = new Map(processes.map((p) => [p.id, p]));

  async function handleSimulate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api.simulateChange({
        month,
        change_type: changeType,
        employee_id:
          changeType === "add_leave" ? employeeId || employees[0]?.id : undefined,
        start_date: changeType === "add_leave" ? startDate : undefined,
        end_date: changeType === "add_leave" ? endDate : undefined,
        leave_type: changeType === "add_leave" ? leaveType : undefined,
        rule_id:
          changeType === "update_rule_min_staffing"
            ? ruleId || rules[0]?.id
            : undefined,
        new_min_staffing:
          changeType === "update_rule_min_staffing" ? newMinStaffing : undefined,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleCommitLeaveToRoster() {
    setCommitting(true);
    try {
      await onCommitLeave({
        employee_id: employeeId,
        start_date: startDate,
        end_date: endDate,
        leave_type: leaveType,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply leave");
    } finally {
      setCommitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="rounded-lg bg-indigo-100 p-2 text-indigo-700">
              <FlaskConical className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Change Impact Simulator & Backup Resolver
              </h2>
              <p className="text-xs text-slate-500">
                Test sudden leaves or brand rule changes without rebuilding the
                entire roster manually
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

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          <form
            onSubmit={handleSimulate}
            className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4"
          >
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setChangeType("add_leave");
                  setResult(null);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  changeType === "add_leave"
                    ? "bg-indigo-600 text-white"
                    : "bg-white text-slate-700 ring-1 ring-slate-200"
                }`}
              >
                Employee Leave / Unavailability
              </button>
              <button
                type="button"
                onClick={() => {
                  setChangeType("update_rule_min_staffing");
                  setResult(null);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  changeType === "update_rule_min_staffing"
                    ? "bg-indigo-600 text-white"
                    : "bg-white text-slate-700 ring-1 ring-slate-200"
                }`}
              >
                Brand Staffing Requirement Change
              </button>
            </div>

            {changeType === "add_leave" ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600">
                    Employee
                  </label>
                  <select
                    value={employeeId || employees[0]?.id || ""}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.role === "pod_lead" ? "Lead" : "Agent"})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600">
                    Leave Type
                  </label>
                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="emergency_leave">Emergency Unavailability</option>
                    <option value="planned_leave">Planned Leave</option>
                    <option value="comp_off">Approved Comp-Off</option>
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600">
                    Brand & Process Rule
                  </label>
                  <select
                    value={ruleId || rules[0]?.id || ""}
                    onChange={(e) => setRuleId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    {rules.map((r) => (
                      <option key={r.id} value={r.id}>
                        {brandMap.get(r.brand_id)?.name ?? r.brand_id} —{" "}
                        {procMap.get(r.process_id)?.code ?? r.process_id} (Current
                        min: {r.min_staffing})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    New Min Staffing
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={newMinStaffing}
                    onChange={(e) => setNewMinStaffing(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
              <p className="text-[11px] text-slate-500">
                Tip: Try <strong>Siddharth Joshi</strong> (single-resource
                brand) or <strong>Yash Agarwal</strong> (multi-brand) vs{" "}
                <strong>Karan Malhotra</strong> (multi-employee UrbanGear CS).
              </p>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Run Impact Analysis
              </button>
            </div>
          </form>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              {error}
            </div>
          )}

          {result && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-indigo-900">
                    {result.change_summary}
                  </p>
                  <p className="mt-0.5 text-xs text-indigo-700">
                    {result.new_critical_conflicts.length} new coverage gap(s) ·{" "}
                    {result.resolved_by_remaining_staff.length} multi-employee
                    absorption(s)
                  </p>
                </div>
                {changeType === "add_leave" && (
                  <button
                    type="button"
                    disabled={committing}
                    onClick={handleCommitLeaveToRoster}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {committing ? "Saving..." : "Apply Leave & Regenerate"}
                  </button>
                )}
              </div>

              {result.resolved_by_remaining_staff.length > 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Maintained by Remaining Team (Multi-Employee Brand)
                  </p>
                  <ul className="mt-2 space-y-1 text-xs text-emerald-800">
                    {result.resolved_by_remaining_staff.map((msg, i) => (
                      <li key={i}>• {msg}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.impacted_slots.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 text-center text-xs font-medium text-emerald-800">
                  Zero new coverage gaps! The current team absorbs this change
                  without breaking client coverage rules.
                </div>
              ) : (
                <div className="space-y-3">
                  {result.impacted_slots.map((slot) => (
                    <div
                      key={`${slot.date}:${slot.brand_id}:${slot.process_id}`}
                      className="rounded-xl border border-rose-200 bg-rose-50/30 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="h-4 w-4 text-rose-600" />
                          <span className="font-mono text-xs font-bold text-slate-900">
                            {slot.date}
                          </span>
                          <span className="text-xs font-semibold text-slate-900">
                            {slot.brand_name} ({slot.process_code})
                          </span>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                              slot.is_single_resource_brand
                                ? "bg-rose-100 text-rose-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {slot.is_single_resource_brand
                              ? "Single-Resource Brand"
                              : "Multi-Resource Brand"}
                          </span>
                        </div>
                        <span className="text-xs font-semibold text-rose-700">
                          Staffing: {slot.remaining_staff} / {slot.required_staff}
                        </span>
                      </div>

                      <div className="mt-3 space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                          Ranked Backup Recommendations
                        </p>
                        {slot.backup_candidates.length === 0 ? (
                          <p className="text-xs text-rose-700">
                            No idle or spare-capacity specialist with{" "}
                            {slot.process_code} skill available.
                          </p>
                        ) : (
                          slot.backup_candidates.map((cand) => (
                            <div
                              key={cand.employee_id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                            >
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-semibold text-slate-900">
                                    {cand.employee_name}
                                  </span>
                                  {cand.same_pod && (
                                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                      Same Pod
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  {cand.reason}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={async () => {
                                  await onApplyBackup(
                                    slot.date,
                                    cand.employee_id,
                                    slot.brand_id,
                                    slot.process_id
                                  );
                                  onClose();
                                }}
                                className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                                Apply Backup
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
