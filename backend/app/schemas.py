from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

MONTH_PATTERN = r"^\d{4}-(0[1-9]|1[0-2])$"
DATE_PATTERN = r"^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$"


OperatingMode = Literal["365_days", "except_holidays", "except_sundays_and_holidays", "custom_days"]
EmployeeRole = Literal["agent", "pod_lead"]
BrandTier = Literal["standard", "enterprise"]
LeaveType = Literal["planned_leave", "comp_off", "emergency_leave"]
LeaveStatus = Literal["approved", "pending"]
ShiftStatus = Literal["WORKING", "WEEKLY_OFF", "PUBLIC_HOLIDAY", "PLANNED_LEAVE", "COMP_OFF", "UNAVAILABLE"]
ConflictSeverity = Literal["critical", "warning", "preference"]
ConflictType = Literal[
    "COVERAGE_GAP",
    "INSUFFICIENT_STAFFING",
    "LEAVE_COVERAGE_CONFLICT",
    "OVERLAP_OR_OVERLOAD",
    "PREFERENCE_VIOLATION",
]


class PodIn(BaseModel):
    id: str | None = None
    name: str
    lead_employee_id: str | None = None
    description: str = ""


class PodOut(PodIn):
    model_config = ConfigDict(from_attributes=True)
    id: str


class EmployeeIn(BaseModel):
    id: str | None = None
    name: str
    email: str = ""
    role: EmployeeRole = "agent"
    pod_id: str
    skills: list[str] = Field(default_factory=list)
    weekly_off_quota: int = 1
    preferred_weekly_off_day: int | None = Field(default=6, ge=0, le=6)
    max_daily_load: int = Field(default=4, ge=1, le=12)


class EmployeeOut(EmployeeIn):
    model_config = ConfigDict(from_attributes=True)
    id: str


class ProcessIn(BaseModel):
    id: str | None = None
    code: str
    name: str
    description: str = ""


class ProcessOut(ProcessIn):
    model_config = ConfigDict(from_attributes=True)
    id: str


class BrandIn(BaseModel):
    id: str | None = None
    name: str
    pod_id: str
    tier: BrandTier = "standard"


class BrandOut(BrandIn):
    model_config = ConfigDict(from_attributes=True)
    id: str


class BrandProcessRuleIn(BaseModel):
    id: str | None = None
    brand_id: str
    process_id: str
    operating_mode: OperatingMode = "except_sundays_and_holidays"
    custom_working_days: list[int] = Field(default_factory=list)
    min_staffing: int = Field(default=1, ge=1, le=20)
    day_overrides: dict[str, int] = Field(default_factory=dict)


class BrandProcessRuleOut(BrandProcessRuleIn):
    model_config = ConfigDict(from_attributes=True)
    id: str


class AssignmentIn(BaseModel):
    id: str | None = None
    employee_id: str
    brand_id: str
    process_id: str
    is_primary: bool = True


class AssignmentOut(AssignmentIn):
    model_config = ConfigDict(from_attributes=True)
    id: str


class PublicHolidayIn(BaseModel):
    id: str | None = None
    date: str = Field(pattern=DATE_PATTERN)
    name: str = Field(min_length=1, max_length=120)


class PublicHolidayOut(PublicHolidayIn):
    model_config = ConfigDict(from_attributes=True)
    id: str


class LeaveRequestIn(BaseModel):
    id: str | None = None
    employee_id: str
    start_date: str = Field(pattern=DATE_PATTERN)
    end_date: str = Field(pattern=DATE_PATTERN)
    leave_type: LeaveType = "planned_leave"
    status: LeaveStatus = "approved"
    reason: str = Field(default="", max_length=300)

    @model_validator(mode="after")
    def validate_dates(self):
        if self.end_date < self.start_date:
            raise ValueError("end_date must be on or after start_date")
        return self


class LeaveRequestOut(LeaveRequestIn):
    model_config = ConfigDict(from_attributes=True)
    id: str


class AssignedTask(BaseModel):
    brand_id: str
    process_id: str


class RosterEntryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    month: str
    date: str
    employee_id: str
    status: ShiftStatus
    assigned_tasks: list[AssignedTask] = Field(default_factory=list)
    is_manual_override: bool = False
    notes: str = ""


class CoverageCell(BaseModel):
    date: str
    brand_id: str
    process_id: str
    required_staff: int
    actual_staff: int
    assigned_employee_ids: list[str]
    working_employee_ids: list[str]
    status: Literal["COVERED", "UNDERSTAFFED", "UNCOVERED", "NOT_OPERATING"]


class ConflictOut(BaseModel):
    id: str
    severity: ConflictSeverity
    type: ConflictType
    date: str
    brand_id: str | None = None
    process_id: str | None = None
    employee_id: str | None = None
    message: str
    suggested_resolutions: list[str] = Field(default_factory=list)


class RosterSummary(BaseModel):
    month: str
    total_days: int
    total_employees: int
    total_operating_slots: int
    covered_slots: int
    coverage_percent: float
    critical_conflicts: int
    warning_conflicts: int
    preference_overrides: int


class RosterResponse(BaseModel):
    month: str
    entries: list[RosterEntryOut]
    coverage_matrix: list[CoverageCell]
    conflicts: list[ConflictOut]
    summary: RosterSummary


class GenerateRosterRequest(BaseModel):
    month: str = Field(pattern=MONTH_PATTERN)
    respect_preferences: bool = True
    overwrite_manual_overrides: bool = False


class PatchRosterEntryRequest(BaseModel):
    month: str = Field(pattern=MONTH_PATTERN)
    date: str = Field(pattern=DATE_PATTERN)
    employee_id: str
    status: ShiftStatus
    assigned_tasks: list[AssignedTask] | None = None
    notes: str = Field(default="", max_length=300)


class BackupCandidate(BaseModel):
    employee_id: str
    employee_name: str
    pod_id: str
    same_pod: bool
    current_status: ShiftStatus
    current_load: int
    max_daily_load: int
    has_required_skill: bool
    breaks_own_coverage: bool
    score: int
    reason: str


class SimulateChangeRequest(BaseModel):
    month: str = Field(pattern=MONTH_PATTERN)
    change_type: Literal["add_leave", "update_rule_min_staffing"]
    employee_id: str | None = None
    start_date: str | None = Field(default=None, pattern=DATE_PATTERN)
    end_date: str | None = Field(default=None, pattern=DATE_PATTERN)
    leave_type: LeaveType = "emergency_leave"
    rule_id: str | None = None
    new_min_staffing: int | None = Field(default=None, ge=1, le=20)

    @model_validator(mode="after")
    def validate_sim_dates(self):
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValueError("end_date must be on or after start_date")
        return self


class ImpactedSlot(BaseModel):
    date: str
    brand_id: str
    brand_name: str
    process_id: str
    process_code: str
    required_staff: int
    remaining_staff: int
    is_single_resource_brand: bool
    backup_candidates: list[BackupCandidate] = Field(default_factory=list)


class SimulateChangeResponse(BaseModel):
    month: str
    change_summary: str
    new_critical_conflicts: list[ConflictOut]
    resolved_by_remaining_staff: list[str]
    impacted_slots: list[ImpactedSlot]


class ApplyBackupRequest(BaseModel):
    month: str = Field(pattern=MONTH_PATTERN)
    date: str = Field(pattern=DATE_PATTERN)
    backup_employee_id: str
    brand_id: str
    process_id: str
