import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Building2,
  CalendarCog,
  Download,
  FlaskConical,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldAlert,
  UserCheck,
  Users,
} from "lucide-react";
import { api } from "./api";
import { CellEditModal } from "./components/CellEditModal";
import { ChangeSimulatorModal } from "./components/ChangeSimulatorModal";
import { ConfigPanel } from "./components/ConfigPanel";
import { ConflictDrawer } from "./components/ConflictDrawer";
import { SummaryKpis } from "./components/SummaryKpis";
import { BrandWiseView } from "./components/views/BrandWiseView";
import { EmployeeWiseView } from "./components/views/EmployeeWiseView";
import { ProcessWiseView } from "./components/views/ProcessWiseView";
import { RosterMatrixGrid } from "./components/views/RosterMatrixGrid";
import type {
  ActiveTab,
  Assignment,
  Brand,
  BrandProcessRule,
  Employee,
  LeaveRequest,
  Pod,
  ProcessItem,
  PublicHoliday,
  RosterEntry,
  RosterResponse,
} from "./types";
import { exportRosterToCsv } from "./utils/rosterHelpers";

export function App() {
  const [month, setMonth] = useState("2026-11");
  const [activeTab, setActiveTab] = useState<ActiveTab>("company");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [pods, setPods] = useState<Pod[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [processes, setProcesses] = useState<ProcessItem[]>([]);
  const [rules, setRules] = useState<BrandProcessRule[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [holidays, setHolidays] = useState<PublicHoliday[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [roster, setRoster] = useState<RosterResponse | null>(null);

  const [conflictsOpen, setConflictsOpen] = useState(false);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [editingCell, setEditingCell] = useState<{
    entry: RosterEntry;
    employee: Employee;
  } | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 4000);
  }, []);

  const loadAll = useCallback(
    async (targetMonth: string) => {
      setLoading(true);
      try {
        const [
          podsRes,
          empsRes,
          brandsRes,
          procsRes,
          rulesRes,
          asgsRes,
          holsRes,
          leavesRes,
          rosterRes,
        ] = await Promise.all([
          api.getPods(),
          api.getEmployees(),
          api.getBrands(),
          api.getProcesses(),
          api.getRules(),
          api.getAssignments(),
          api.getHolidays(),
          api.getLeaves(),
          api.getRoster(targetMonth),
        ]);
        setPods(podsRes);
        setEmployees(empsRes);
        setBrands(brandsRes);
        setProcesses(procsRes);
        setRules(rulesRes);
        setAssignments(asgsRes);
        setHolidays(holsRes);
        setLeaves(leavesRes);
        setRoster(rosterRes);
      } catch (err) {
        notify(
          err instanceof Error ? err.message : "Failed to load roster data"
        );
      } finally {
        setLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    loadAll(month);
  }, [month, loadAll]);

  async function handleGenerate(overwriteManual = false) {
    setGenerating(true);
    try {
      const updated = await api.generateRoster(month, true, overwriteManual);
      setRoster(updated);
      notify(
        `Generated ${month} roster · ${updated.summary.coverage_percent}% covered (${updated.summary.critical_conflicts} critical conflicts)`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to generate roster");
    } finally {
      setGenerating(false);
    }
  }

  async function handleReset() {
    setGenerating(true);
    try {
      await api.resetSampleData();
      setMonth("2026-11");
      await loadAll("2026-11");
      notify("Reset database to 34-employee sample dataset");
    } finally {
      setGenerating(false);
    }
  }

  async function handleApplyBackup(
    date: string,
    backupEmployeeId: string,
    brandId: string,
    processId: string
  ) {
    const updated = await api.applyBackup({
      month,
      date,
      backup_employee_id: backupEmployeeId,
      brand_id: brandId,
      process_id: processId,
    });
    setRoster(updated);
    notify(`Assigned backup coverage on ${date} — validation updated`);
  }

  const tabs: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    {
      id: "company",
      label: "Company-Wide",
      icon: <Building2 className="h-4 w-4" />,
    },
    { id: "pod", label: "Pod-Wise", icon: <Users className="h-4 w-4" /> },
    { id: "brand", label: "Brand-Wise", icon: <Layers className="h-4 w-4" /> },
    {
      id: "process",
      label: "Process-Wise",
      icon: <Activity className="h-4 w-4" />,
    },
    {
      id: "employee",
      label: "Employee-Wise",
      icon: <UserCheck className="h-4 w-4" />,
    },
    {
      id: "config",
      label: "Setup & Rules",
      icon: <Settings className="h-4 w-4" />,
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <CalendarCog className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900">
                OpsFlow Smart Roster
              </h1>
              <p className="text-xs text-slate-500">
                Multi-Brand CX Operations Scheduler & Conflict Engine
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-800"
            />

            <button
              type="button"
              disabled={generating}
              onClick={() => handleGenerate(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60"
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Generate Roster
            </button>

            <button
              type="button"
              onClick={() => setSimulatorOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Simulate Change
            </button>

            <button
              type="button"
              onClick={() => setConflictsOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                (roster?.summary.critical_conflicts ?? 0) > 0
                  ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Conflicts ({roster?.summary.critical_conflicts ?? 0})
            </button>

            {roster && (
              <button
                type="button"
                onClick={() =>
                  exportRosterToCsv(
                    month,
                    employees,
                    pods,
                    brands,
                    processes,
                    roster.entries
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            )}

            <button
              type="button"
              disabled={generating}
              onClick={handleReset}
              title="Reset to 34-employee sample dataset"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-[1600px] gap-1 overflow-x-auto px-4 sm:px-6">
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition ${
                  active
                    ? "border-indigo-600 text-indigo-700"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1600px] space-y-5 px-4 py-5 sm:px-6">
        {roster && (
          <SummaryKpis
            summary={roster.summary}
            brandCount={brands.length}
            podCount={pods.length}
            onOpenConflicts={() => setConflictsOpen(true)}
          />
        )}

        {loading || !roster ? (
          <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
              Loading roster & validating operational rules...
            </div>
          </div>
        ) : (
          <>
            {activeTab === "company" && (
              <RosterMatrixGrid
                month={month}
                employees={employees}
                pods={pods}
                brands={brands}
                processes={processes}
                assignments={assignments}
                holidays={holidays}
                entries={roster.entries}
                conflicts={roster.conflicts}
                groupByPod={false}
                onCellClick={(entry, employee) =>
                  setEditingCell({ entry, employee })
                }
              />
            )}

            {activeTab === "pod" && (
              <RosterMatrixGrid
                month={month}
                employees={employees}
                pods={pods}
                brands={brands}
                processes={processes}
                assignments={assignments}
                holidays={holidays}
                entries={roster.entries}
                conflicts={roster.conflicts}
                groupByPod={true}
                onCellClick={(entry, employee) =>
                  setEditingCell({ entry, employee })
                }
              />
            )}

            {activeTab === "brand" && (
              <BrandWiseView
                month={month}
                brands={brands}
                pods={pods}
                processes={processes}
                rules={rules}
                assignments={assignments}
                employees={employees}
                coverageMatrix={roster.coverage_matrix}
                onInspectGap={() => setConflictsOpen(true)}
              />
            )}

            {activeTab === "process" && (
              <ProcessWiseView
                month={month}
                processes={processes}
                brands={brands}
                employees={employees}
                coverageMatrix={roster.coverage_matrix}
              />
            )}

            {activeTab === "employee" && (
              <EmployeeWiseView
                month={month}
                employees={employees}
                pods={pods}
                brands={brands}
                processes={processes}
                assignments={assignments}
                holidays={holidays}
                leaves={leaves}
                entries={roster.entries}
                onCellClick={(entry, employee) =>
                  setEditingCell({ entry, employee })
                }
              />
            )}

            {activeTab === "config" && (
              <ConfigPanel
                pods={pods}
                employees={employees}
                brands={brands}
                processes={processes}
                rules={rules}
                assignments={assignments}
                holidays={holidays}
                leaves={leaves}
                onRefreshData={() => loadAll(month)}
                onNotify={notify}
              />
            )}
          </>
        )}
      </main>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Drawers & Modals */}
      {roster && (
        <ConflictDrawer
          open={conflictsOpen}
          month={month}
          conflicts={roster.conflicts}
          brands={brands}
          processes={processes}
          employees={employees}
          onClose={() => setConflictsOpen(false)}
          onApplyBackup={handleApplyBackup}
        />
      )}

      <ChangeSimulatorModal
        open={simulatorOpen}
        month={month}
        employees={employees}
        brands={brands}
        processes={processes}
        rules={rules}
        onClose={() => setSimulatorOpen(false)}
        onApplyBackup={handleApplyBackup}
        onCommitLeave={async (payload) => {
          await api.createLeave({
            ...payload,
            status: "approved",
            reason: "Added via Change Simulator",
          });
          await loadAll(month);
          const regenerated = await api.generateRoster(month, true, false);
          setRoster(regenerated);
          notify("Leave saved and monthly roster updated");
        }}
      />

      {editingCell && (
        <CellEditModal
          entry={editingCell.entry}
          employee={editingCell.employee}
          brands={brands}
          processes={processes}
          assignments={assignments}
          onClose={() => setEditingCell(null)}
          onSave={async (payload) => {
            const updated = await api.patchRosterEntry(payload);
            setRoster(updated);
            notify(
              `Updated ${editingCell.employee.name} on ${payload.date} (${updated.summary.critical_conflicts} critical conflicts)`
            );
          }}
        />
      )}
    </div>
  );
}

export default App;
