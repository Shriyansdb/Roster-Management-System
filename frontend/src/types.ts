export type OperatingMode =
  | "365_days"
  | "except_holidays"
  | "except_sundays_and_holidays"
  | "custom_days";

export type ShiftStatus =
  | "WORKING"
  | "WEEKLY_OFF"
  | "PUBLIC_HOLIDAY"
  | "PLANNED_LEAVE"
  | "COMP_OFF"
  | "UNAVAILABLE";

export type LeaveType = "planned_leave" | "comp_off" | "emergency_leave";
export type LeaveStatus = "approved" | "pending";
export type ConflictSeverity = "critical" | "warning" | "preference";

export interface Pod {
  id: string;
  name: string;
  lead_employee_id: string | null;
  description: string;
}

export interface Employee {
  id: string;
  name: string;
  email: string;
  role: "agent" | "pod_lead";
  pod_id: string;
  skills: string[];
  weekly_off_quota: number;
  preferred_weekly_off_day: number | null;
  max_daily_load: number;
}

export interface ProcessItem {
  id: string;
  code: string;
  name: string;
  description: string;
}

export interface Brand {
  id: string;
  name: string;
  pod_id: string;
  tier: "standard" | "enterprise";
}

export interface BrandProcessRule {
  id: string;
  brand_id: string;
  process_id: string;
  operating_mode: OperatingMode;
  custom_working_days: number[];
  min_staffing: number;
  day_overrides: Record<string, number>;
}

export interface Assignment {
  id: string;
  employee_id: string;
  brand_id: string;
  process_id: string;
  is_primary: boolean;
}

export interface PublicHoliday {
  id: string;
  date: string;
  name: string;
}

export interface LeaveRequest {
  id: string;
  employee_id: string;
  start_date: string;
  end_date: string;
  leave_type: LeaveType;
  status: LeaveStatus;
  reason: string;
}

export interface AssignedTask {
  brand_id: string;
  process_id: string;
}

export interface RosterEntry {
  id: string;
  month: string;
  date: string;
  employee_id: string;
  status: ShiftStatus;
  assigned_tasks: AssignedTask[];
  is_manual_override: boolean;
  notes: string;
}

export interface CoverageCell {
  date: string;
  brand_id: string;
  process_id: string;
  required_staff: number;
  actual_staff: number;
  assigned_employee_ids: string[];
  working_employee_ids: string[];
  status: "COVERED" | "UNDERSTAFFED" | "UNCOVERED" | "NOT_OPERATING";
}

export interface ConflictItem {
  id: string;
  severity: ConflictSeverity;
  type:
    | "COVERAGE_GAP"
    | "INSUFFICIENT_STAFFING"
    | "LEAVE_COVERAGE_CONFLICT"
    | "OVERLAP_OR_OVERLOAD"
    | "PREFERENCE_VIOLATION";
  date: string;
  brand_id: string | null;
  process_id: string | null;
  employee_id: string | null;
  message: string;
  suggested_resolutions: string[];
}

export interface RosterSummary {
  month: string;
  total_days: number;
  total_employees: number;
  total_operating_slots: number;
  covered_slots: number;
  coverage_percent: number;
  critical_conflicts: number;
  warning_conflicts: number;
  preference_overrides: number;
}

export interface RosterResponse {
  month: string;
  entries: RosterEntry[];
  coverage_matrix: CoverageCell[];
  conflicts: ConflictItem[];
  summary: RosterSummary;
}

export interface BackupCandidate {
  employee_id: string;
  employee_name: string;
  pod_id: string;
  same_pod: boolean;
  current_status: ShiftStatus;
  current_load: number;
  max_daily_load: number;
  has_required_skill: boolean;
  breaks_own_coverage: boolean;
  score: number;
  reason: string;
}

export interface ImpactedSlot {
  date: string;
  brand_id: string;
  brand_name: string;
  process_id: string;
  process_code: string;
  required_staff: number;
  remaining_staff: number;
  is_single_resource_brand: boolean;
  backup_candidates: BackupCandidate[];
}

export interface SimulateChangeResponse {
  month: string;
  change_summary: string;
  new_critical_conflicts: ConflictItem[];
  resolved_by_remaining_staff: string[];
  impacted_slots: ImpactedSlot[];
}

export type ActiveTab =
  | "company"
  | "pod"
  | "brand"
  | "process"
  | "employee"
  | "config";
