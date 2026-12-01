import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api } from "../api";
import { OPERATING_MODE_LABELS, WEEKDAY_NAMES } from "../utils/rosterHelpers";
import type {
  Assignment,
  Brand,
  BrandProcessRule,
  Employee,
  LeaveRequest,
  LeaveType,
  OperatingMode,
  Pod,
  ProcessItem,
  PublicHoliday,
} from "../types";

interface ConfigPanelProps {
  pods: Pod[];
  employees: Employee[];
  brands: Brand[];
  processes: ProcessItem[];
  rules: BrandProcessRule[];
  assignments: Assignment[];
  holidays: PublicHoliday[];
  leaves: LeaveRequest[];
  onRefreshData: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type SubTab =
  | "employees"
  | "brands"
  | "assignments"
  | "holidays"
  | "leaves"
  | "pods";

export function ConfigPanel({
  pods,
  employees,
  brands,
  processes,
  rules,
  assignments,
  holidays,
  leaves,
  onRefreshData,
  onNotify,
}: ConfigPanelProps) {
  const [subTab, setSubTab] = useState<SubTab>("employees");

  // Employee form
  const [empName, setEmpName] = useState("");
  const [empEmail, setEmpEmail] = useState("");
  const [empPod, setEmpPod] = useState(pods[0]?.id ?? "");
  const [empRole, setEmpRole] = useState<"agent" | "pod_lead">("agent");
  const [empPrefWo, setEmpPrefWo] = useState<number>(6);
  const [empSkills, setEmpSkills] = useState<string[]>(["CS"]);

  // Brand + initial rule form
  const [brandName, setBrandName] = useState("");
  const [brandPod, setBrandPod] = useState(pods[0]?.id ?? "");
  const [brandTier, setBrandTier] = useState<"standard" | "enterprise">(
    "standard"
  );

  // Rule form
  const [ruleBrand, setRuleBrand] = useState(brands[0]?.id ?? "");
  const [ruleProc, setRuleProc] = useState(processes[0]?.id ?? "");
  const [ruleMode, setRuleMode] = useState<OperatingMode>(
    "except_sundays_and_holidays"
  );
  const [ruleMinStaff, setRuleMinStaff] = useState(1);
  const [ruleCustomDays, setRuleCustomDays] = useState<number[]>([0, 1, 2, 3, 4]);

  // Assignment form
  const [asgEmp, setAsgEmp] = useState(employees[0]?.id ?? "");
  const [asgBrand, setAsgBrand] = useState(brands[0]?.id ?? "");
  const [asgProc, setAsgProc] = useState(processes[0]?.id ?? "");

  // Holiday form
  const [holDate, setHolDate] = useState("2026-11-15");
  const [holName, setHolName] = useState("");

  // Leave form
  const [lvEmp, setLvEmp] = useState(employees[0]?.id ?? "");
  const [lvStart, setLvStart] = useState("2026-11-22");
  const [lvEnd, setLvEnd] = useState("2026-11-22");
  const [lvType, setLvType] = useState<LeaveType>("planned_leave");
  const [lvReason, setLvReason] = useState("");

  // Pod form
  const [podName, setPodName] = useState("");
  const [podDesc, setPodDesc] = useState("");

  const podMap = new Map(pods.map((p) => [p.id, p.name]));
  const empMap = new Map(employees.map((e) => [e.id, e.name]));
  const brandMap = new Map(brands.map((b) => [b.id, b.name]));
  const procMap = new Map(processes.map((p) => [p.id, p]));

  function toggleSkill(code: string) {
    setEmpSkills((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  }

  async function runAction(fn: () => Promise<unknown>, message: string) {
    try {
      await fn();
      await onRefreshData();
      onNotify(message);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Operation failed");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
        {[
          { id: "employees", label: `Employees (${employees.length})` },
          { id: "brands", label: `Brands & Rules (${brands.length} / ${rules.length})` },
          { id: "assignments", label: `Allocations (${assignments.length})` },
          { id: "holidays", label: `Public Holidays (${holidays.length})` },
          { id: "leaves", label: `Leaves & Comp-Offs (${leaves.length})` },
          { id: "pods", label: `Pods (${pods.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as SubTab)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              subTab === t.id
                ? "bg-indigo-600 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* EMPLOYEES */}
      {subTab === "employees" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!empName.trim()) return;
              runAction(
                () =>
                  api.createEmployee({
                    name: empName.trim(),
                    email: empEmail.trim(),
                    role: empRole,
                    pod_id: empPod || pods[0]?.id,
                    skills: empSkills.length > 0 ? empSkills : ["CS"],
                    weekly_off_quota: 1,
                    preferred_weekly_off_day: empPrefWo,
                    max_daily_load: 4,
                  }),
                `Added employee ${empName.trim()}`
              );
              setEmpName("");
              setEmpEmail("");
            }}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-4"
          >
            <h3 className="text-sm font-bold text-slate-900">Add Employee</h3>
            <input
              required
              value={empName}
              onChange={(e) => setEmpName(e.target.value)}
              placeholder="Full Name"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={empEmail}
              onChange={(e) => setEmpEmail(e.target.value)}
              placeholder="Work Email"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={empPod}
                onChange={(e) => setEmpPod(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              >
                {pods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={empRole}
                onChange={(e) =>
                  setEmpRole(e.target.value as "agent" | "pod_lead")
                }
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              >
                <option value="agent">Specialist</option>
                <option value="pod_lead">Pod Lead</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600">
                Preferred Weekly Off
              </label>
              <select
                value={empPrefWo}
                onChange={(e) => setEmpPrefWo(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              >
                {WEEKDAY_NAMES.map((d, idx) => (
                  <option key={d} value={idx}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600">
                Process Skills
              </label>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {processes.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleSkill(p.code)}
                    className={`rounded border px-2 py-1 text-[11px] font-semibold ${
                      empSkills.includes(p.code)
                        ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {p.code}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add Employee
            </button>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-8">
            <div className="max-h-[520px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Name</th>
                    <th className="px-3 py-2.5 font-semibold">Pod</th>
                    <th className="px-3 py-2.5 font-semibold">Skills</th>
                    <th className="px-3 py-2.5 font-semibold">Pref. Off</th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {employees.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {e.name}{" "}
                        {e.role === "pod_lead" && (
                          <span className="ml-1 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] text-indigo-700">
                            Lead
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {podMap.get(e.pod_id)?.split("(")[0]}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-700">
                        {e.skills.join(", ")}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {e.preferred_weekly_off_day !== null
                          ? WEEKDAY_NAMES[e.preferred_weekly_off_day]
                          : "—"}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              () => api.deleteEmployee(e.id),
                              `Removed ${e.name}`
                            )
                          }
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* BRANDS & OPERATING RULES */}
      {subTab === "brands" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!brandName.trim()) return;
                runAction(
                  () =>
                    api.createBrand({
                      name: brandName.trim(),
                      pod_id: brandPod || pods[0]?.id,
                      tier: brandTier,
                    }),
                  `Added brand ${brandName.trim()}`
                );
                setBrandName("");
              }}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <h3 className="text-sm font-bold text-slate-900">Add Brand</h3>
              <input
                required
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="Brand Name"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={brandPod}
                  onChange={(e) => setBrandPod(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                >
                  {pods.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={brandTier}
                  onChange={(e) =>
                    setBrandTier(e.target.value as "standard" | "enterprise")
                  }
                  className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                >
                  <option value="standard">Standard</option>
                  <option value="enterprise">Enterprise</option>
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" /> Create Brand
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(
                  () =>
                    api.upsertRule({
                      brand_id: ruleBrand || brands[0]?.id,
                      process_id: ruleProc || processes[0]?.id,
                      operating_mode: ruleMode,
                      custom_working_days:
                        ruleMode === "custom_days" ? ruleCustomDays : [],
                      min_staffing: ruleMinStaff,
                      day_overrides: {},
                    }),
                  "Saved brand-process operating rule"
                );
              }}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <h3 className="text-sm font-bold text-slate-900">
                Set Operating Rule
              </h3>
              <select
                value={ruleBrand}
                onChange={(e) => setRuleBrand(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              >
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={ruleProc}
                  onChange={(e) => setRuleProc(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                >
                  {processes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={ruleMinStaff}
                  onChange={(e) => setRuleMinStaff(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  title="Minimum daily staffing"
                />
              </div>
              <select
                value={ruleMode}
                onChange={(e) => setRuleMode(e.target.value as OperatingMode)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              >
                {Object.entries(OPERATING_MODE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              {ruleMode === "custom_days" && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-600">
                    Active Working Days
                  </label>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {WEEKDAY_NAMES.map((name, idx) => {
                      const active = ruleCustomDays.includes(idx);
                      return (
                        <button
                          key={name}
                          type="button"
                          onClick={() =>
                            setRuleCustomDays((prev) =>
                              prev.includes(idx)
                                ? prev.filter((d) => d !== idx)
                                : [...prev, idx].sort()
                            )
                          }
                          className={`rounded border px-2 py-1 text-[11px] font-semibold ${
                            active
                              ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                              : "border-slate-200 bg-white text-slate-600"
                          }`}
                        >
                          {name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Save / Update Rule
              </button>
            </form>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-8">
            <div className="max-h-[540px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Brand</th>
                    <th className="px-3 py-2.5 font-semibold">Process</th>
                    <th className="px-3 py-2.5 font-semibold">Calendar Rule</th>
                    <th className="px-3 py-2.5 font-semibold">Min Staff</th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rules.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {brandMap.get(r.brand_id) ?? r.brand_id}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-indigo-700">
                        {procMap.get(r.process_id)?.code ?? r.process_id}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {OPERATING_MODE_LABELS[r.operating_mode]}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold">
                        {r.min_staffing}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            runAction(() => api.deleteRule(r.id), "Deleted rule")
                          }
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ASSIGNMENTS */}
      {subTab === "assignments" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(
                () =>
                  api.createAssignment({
                    employee_id: asgEmp || employees[0]?.id,
                    brand_id: asgBrand || brands[0]?.id,
                    process_id: asgProc || processes[0]?.id,
                    is_primary: true,
                  }),
                "Added resource allocation"
              );
            }}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-4"
          >
            <h3 className="text-sm font-bold text-slate-900">
              Assign Employee to Brand & Process
            </h3>
            <select
              value={asgEmp}
              onChange={(e) => setAsgEmp(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
            <select
              value={asgBrand}
              onChange={(e) => setAsgBrand(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            >
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <select
              value={asgProc}
              onChange={(e) => setAsgProc(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            >
              {processes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add Assignment
            </button>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-8">
            <div className="max-h-[520px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Employee</th>
                    <th className="px-3 py-2.5 font-semibold">Brand</th>
                    <th className="px-3 py-2.5 font-semibold">Process</th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assignments.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {empMap.get(a.employee_id) ?? a.employee_id}
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {brandMap.get(a.brand_id) ?? a.brand_id}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-indigo-700">
                        {procMap.get(a.process_id)?.code ?? a.process_id}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              () => api.deleteAssignment(a.id),
                              "Removed assignment"
                            )
                          }
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* HOLIDAYS */}
      {subTab === "holidays" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!holName.trim()) return;
              runAction(
                () => api.createHoliday({ date: holDate, name: holName.trim() }),
                `Added public holiday ${holName.trim()}`
              );
              setHolName("");
            }}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-4"
          >
            <h3 className="text-sm font-bold text-slate-900">
              Add Public Holiday
            </h3>
            <input
              type="date"
              required
              value={holDate}
              onChange={(e) => setHolDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              value={holName}
              onChange={(e) => setHolName(e.target.value)}
              placeholder="Holiday Name"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add Holiday
            </button>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-8">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Date</th>
                  <th className="px-4 py-2.5 font-semibold">Holiday</th>
                  <th className="px-4 py-2.5 text-right font-semibold">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {holidays.map((h) => (
                  <tr key={h.id}>
                    <td className="px-4 py-2.5 font-mono font-semibold">
                      {h.date}
                    </td>
                    <td className="px-4 py-2.5">{h.name}</td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            () => api.deleteHoliday(h.id),
                            "Deleted holiday"
                          )
                        }
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LEAVES */}
      {subTab === "leaves" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(
                () =>
                  api.createLeave({
                    employee_id: lvEmp || employees[0]?.id,
                    start_date: lvStart,
                    end_date: lvEnd,
                    leave_type: lvType,
                    status: "approved",
                    reason: lvReason,
                  }),
                "Added approved leave / comp-off"
              );
              setLvReason("");
            }}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-4"
          >
            <h3 className="text-sm font-bold text-slate-900">
              Add Leave / Comp-Off
            </h3>
            <select
              value={lvEmp}
              onChange={(e) => setLvEmp(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={lvStart}
                onChange={(e) => setLvStart(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
              <input
                type="date"
                value={lvEnd}
                onChange={(e) => setLvEnd(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <select
              value={lvType}
              onChange={(e) => setLvType(e.target.value as LeaveType)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            >
              <option value="planned_leave">Planned Leave</option>
              <option value="comp_off">Approved Comp-Off</option>
              <option value="emergency_leave">Emergency Unavailability</option>
            </select>
            <input
              value={lvReason}
              onChange={(e) => setLvReason(e.target.value)}
              placeholder="Reason (optional)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add Leave Record
            </button>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs lg:col-span-8">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Employee</th>
                  <th className="px-3 py-2.5 font-semibold">Dates</th>
                  <th className="px-3 py-2.5 font-semibold">Type</th>
                  <th className="px-3 py-2.5 font-semibold">Reason</th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leaves.map((lv) => (
                  <tr key={lv.id}>
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {empMap.get(lv.employee_id) ?? lv.employee_id}
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {lv.start_date} → {lv.end_date}
                    </td>
                    <td className="px-3 py-2 capitalize">
                      {lv.leave_type.replace("_", " ")}
                    </td>
                    <td className="px-3 py-2 text-slate-500">{lv.reason}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            () => api.deleteLeave(lv.id),
                            "Deleted leave request"
                          )
                        }
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PODS */}
      {subTab === "pods" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!podName.trim()) return;
              runAction(
                () =>
                  api.createPod({
                    name: podName.trim(),
                    lead_employee_id: employees[0]?.id ?? null,
                    description: podDesc.trim(),
                  }),
                `Created pod ${podName.trim()}`
              );
              setPodName("");
              setPodDesc("");
            }}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-4"
          >
            <h3 className="text-sm font-bold text-slate-900">Add Pod</h3>
            <input
              required
              value={podName}
              onChange={(e) => setPodName(e.target.value)}
              placeholder="Pod Name"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={podDesc}
              onChange={(e) => setPodDesc(e.target.value)}
              placeholder="Description"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add Pod
            </button>
          </form>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-8">
            {pods.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      {p.name}
                    </h4>
                    <p className="mt-1 text-xs text-slate-500">
                      {p.description}
                    </p>
                    <p className="mt-2 text-xs text-slate-600">
                      Lead:{" "}
                      <strong>
                        {p.lead_employee_id
                          ? empMap.get(p.lead_employee_id) ?? p.lead_employee_id
                          : "Unassigned"}
                      </strong>
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
