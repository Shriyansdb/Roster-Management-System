import type {
  AssignedTask,
  Assignment,
  BackupCandidate,
  Brand,
  BrandProcessRule,
  Employee,
  LeaveRequest,
  Pod,
  ProcessItem,
  PublicHoliday,
  RosterResponse,
  ShiftStatus,
  SimulateChangeResponse,
} from "./types";

const BASE = "/api";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") {
        message = body.detail;
      } else if (Array.isArray(body.detail) && body.detail[0]?.msg) {
        message = body.detail[0].msg;
      }
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Master data
  getPods: () => req<Pod[]>("/pods"),
  createPod: (data: Omit<Pod, "id">) =>
    req<Pod>("/pods", { method: "POST", body: JSON.stringify(data) }),
  deletePod: (id: string) => req(`/pods/${id}`, { method: "DELETE" }),

  getProcesses: () => req<ProcessItem[]>("/processes"),
  createProcess: (data: Omit<ProcessItem, "id">) =>
    req<ProcessItem>("/processes", { method: "POST", body: JSON.stringify(data) }),

  getEmployees: () => req<Employee[]>("/employees"),
  createEmployee: (data: Omit<Employee, "id">) =>
    req<Employee>("/employees", { method: "POST", body: JSON.stringify(data) }),
  updateEmployee: (id: string, data: Omit<Employee, "id">) =>
    req<Employee>(`/employees/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteEmployee: (id: string) => req(`/employees/${id}`, { method: "DELETE" }),

  getBrands: () => req<Brand[]>("/brands"),
  createBrand: (data: Omit<Brand, "id">) =>
    req<Brand>("/brands", { method: "POST", body: JSON.stringify(data) }),
  deleteBrand: (id: string) => req(`/brands/${id}`, { method: "DELETE" }),

  getRules: () => req<BrandProcessRule[]>("/rules"),
  upsertRule: (data: Omit<BrandProcessRule, "id">) =>
    req<BrandProcessRule>("/rules", { method: "POST", body: JSON.stringify(data) }),
  deleteRule: (id: string) => req(`/rules/${id}`, { method: "DELETE" }),

  getAssignments: () => req<Assignment[]>("/assignments"),
  createAssignment: (data: Omit<Assignment, "id">) =>
    req<Assignment>("/assignments", { method: "POST", body: JSON.stringify(data) }),
  deleteAssignment: (id: string) => req(`/assignments/${id}`, { method: "DELETE" }),

  getHolidays: () => req<PublicHoliday[]>("/holidays"),
  createHoliday: (data: Omit<PublicHoliday, "id">) =>
    req<PublicHoliday>("/holidays", { method: "POST", body: JSON.stringify(data) }),
  deleteHoliday: (id: string) => req(`/holidays/${id}`, { method: "DELETE" }),

  getLeaves: () => req<LeaveRequest[]>("/leaves"),
  createLeave: (data: Omit<LeaveRequest, "id">) =>
    req<LeaveRequest>("/leaves", { method: "POST", body: JSON.stringify(data) }),
  deleteLeave: (id: string) => req(`/leaves/${id}`, { method: "DELETE" }),

  // Roster operations
  getRoster: (month: string) => req<RosterResponse>(`/roster/${month}`),
  generateRoster: (
    month: string,
    respect_preferences = true,
    overwrite_manual_overrides = false
  ) =>
    req<RosterResponse>("/roster/generate", {
      method: "POST",
      body: JSON.stringify({ month, respect_preferences, overwrite_manual_overrides }),
    }),
  patchRosterEntry: (payload: {
    month: string;
    date: string;
    employee_id: string;
    status: ShiftStatus;
    assigned_tasks?: AssignedTask[];
    notes?: string;
  }) =>
    req<RosterResponse>("/roster/entry", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getBackups: (month: string, date: string, brand_id: string, process_id: string) =>
    req<BackupCandidate[]>(
      `/roster/${month}/backups?date=${encodeURIComponent(date)}&brand_id=${encodeURIComponent(brand_id)}&process_id=${encodeURIComponent(process_id)}`
    ),
  simulateChange: (payload: {
    month: string;
    change_type: "add_leave" | "update_rule_min_staffing";
    employee_id?: string;
    start_date?: string;
    end_date?: string;
    leave_type?: "planned_leave" | "comp_off" | "emergency_leave";
    rule_id?: string;
    new_min_staffing?: number;
  }) =>
    req<SimulateChangeResponse>("/roster/simulate-change", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  applyBackup: (payload: {
    month: string;
    date: string;
    backup_employee_id: string;
    brand_id: string;
    process_id: string;
  }) =>
    req<RosterResponse>("/roster/apply-backup", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  resetSampleData: () => req<{ status: string }>("/reset", { method: "POST" }),
};
