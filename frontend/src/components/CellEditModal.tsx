import { useState } from "react";
import { Loader2, Save, X } from "lucide-react";
import { STATUS_META } from "../utils/rosterHelpers";
import type {
  AssignedTask,
  Assignment,
  Brand,
  Employee,
  ProcessItem,
  RosterEntry,
  ShiftStatus,
} from "../types";

interface CellEditModalProps {
  entry: RosterEntry;
  employee: Employee;
  brands: Brand[];
  processes: ProcessItem[];
  assignments: Assignment[];
  onClose: () => void;
  onSave: (payload: {
    month: string;
    date: string;
    employee_id: string;
    status: ShiftStatus;
    assigned_tasks?: AssignedTask[];
    notes?: string;
  }) => Promise<void>;
}

const ALL_STATUSES: ShiftStatus[] = [
  "WORKING",
  "WEEKLY_OFF",
  "PUBLIC_HOLIDAY",
  "PLANNED_LEAVE",
  "COMP_OFF",
  "UNAVAILABLE",
];

export function CellEditModal({
  entry,
  employee,
  brands,
  processes,
  assignments,
  onClose,
  onSave,
}: CellEditModalProps) {
  const [status, setStatus] = useState<ShiftStatus>(entry.status);
  const [notes, setNotes] = useState(entry.notes || "");
  const [selectedTasks, setSelectedTasks] = useState<AssignedTask[]>(
    entry.assigned_tasks || []
  );
  const [saving, setSaving] = useState(false);

  const brandMap = new Map(brands.map((b) => [b.id, b]));
  const procMap = new Map(processes.map((p) => [p.id, p]));
  const empAssignments = assignments.filter(
    (a) => a.employee_id === employee.id
  );

  // Combine employee's normal assignments + any extra backup tasks already on the entry
  const availableTaskOptions: AssignedTask[] = [];
  const seen = new Set<string>();
  for (const a of empAssignments) {
    const k = `${a.brand_id}:${a.process_id}`;
    if (!seen.has(k)) {
      seen.add(k);
      availableTaskOptions.push({ brand_id: a.brand_id, process_id: a.process_id });
    }
  }
  for (const t of entry.assigned_tasks || []) {
    const k = `${t.brand_id}:${t.process_id}`;
    if (!seen.has(k)) {
      seen.add(k);
      availableTaskOptions.push(t);
    }
  }

  function toggleTask(task: AssignedTask) {
    const exists = selectedTasks.some(
      (t) => t.brand_id === task.brand_id && t.process_id === task.process_id
    );
    if (exists) {
      setSelectedTasks((prev) =>
        prev.filter(
          (t) => !(t.brand_id === task.brand_id && t.process_id === task.process_id)
        )
      );
    } else {
      setSelectedTasks((prev) => [...prev, task]);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        month: entry.month,
        date: entry.date,
        employee_id: employee.id,
        status,
        assigned_tasks:
          status === "WORKING"
            ? selectedTasks.length > 0
              ? selectedTasks
              : undefined
            : [],
        notes,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Edit Shift · {employee.name}
            </h3>
            <p className="text-xs text-slate-500">
              Date: <span className="font-mono font-medium">{entry.date}</span>{" "}
              (live conflict validation runs on save)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Shift Status
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {ALL_STATUSES.map((st) => {
                const meta = STATUS_META[st];
                const active = status === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatus(st)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition ${
                      active
                        ? "border-indigo-600 bg-indigo-50 text-indigo-800 ring-1 ring-indigo-600"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <span>{meta.label}</span>
                    <span className="font-mono text-[11px] opacity-75">
                      {meta.short}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {status === "WORKING" && availableTaskOptions.length > 0 && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Active Brand & Process Tasks
              </label>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Leave unchecked to auto-assign operating tasks for this date.
              </p>
              <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2">
                {availableTaskOptions.map((t) => {
                  const b = brandMap.get(t.brand_id);
                  const p = procMap.get(t.process_id);
                  const checked = selectedTasks.some(
                    (x) =>
                      x.brand_id === t.brand_id && x.process_id === t.process_id
                  );
                  return (
                    <label
                      key={`${t.brand_id}:${t.process_id}`}
                      className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTask(t)}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span className="font-medium text-slate-800">
                        {b?.name ?? t.brand_id}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                        {p?.code ?? t.process_id}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Manager Note
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Reason for manual adjustment..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save & Validate
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
