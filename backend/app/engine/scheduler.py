from collections import defaultdict
from dataclasses import dataclass
from .calendar import get_month_dates, get_required_staff_count, is_brand_process_operating_day, parse_date


@dataclass
class GeneratedEntry:
    month: str
    date: str
    employee_id: str
    status: str
    assigned_tasks: list[dict[str, str]]
    is_manual_override: bool = False
    notes: str = ""


def _leave_status(leave_type: str) -> str:
    if leave_type == "comp_off":
        return "COMP_OFF"
    if leave_type == "emergency_leave":
        return "UNAVAILABLE"
    return "PLANNED_LEAVE"


def generate_monthly_roster(
    month: str,
    employees: list,
    brands: list,
    processes: list,
    rules: list,
    assignments: list,
    holidays: list,
    leaves: list,
    existing_entries: list | None = None,
    respect_preferences: bool = True,
    overwrite_manual_overrides: bool = False,
) -> list[GeneratedEntry]:
    """
    Generate a monthly roster using a two-phase deterministic constraint solver:
      1. Hard constraints: approved leaves, comp-offs, public holidays (when all assigned
         brand-processes are closed), and preserved manual overrides.
      2. Fair & preference-aware weekly-off allocation: assigns weekly offs per 7-day
         window only when doing so does not violate any brand-process min_staffing.
    """
    dates = get_month_dates(month)
    holiday_dates = {h.date for h in holidays}

    # Index rules by (brand_id, process_id)
    rule_map: dict[tuple[str, str], object] = {
        (r.brand_id, r.process_id): r for r in rules
    }

    # Index assignments by employee and by (brand_id, process_id)
    emp_assignments: dict[str, list[tuple[str, str]]] = defaultdict(list)
    slot_employees: dict[tuple[str, str], list[str]] = defaultdict(list)
    for a in assignments:
        emp_assignments[a.employee_id].append((a.brand_id, a.process_id))
        slot_employees[(a.brand_id, a.process_id)].append(a.employee_id)

    # Index approved leaves by (employee_id, date)
    leave_map: dict[tuple[str, str], str] = {}
    for lv in leaves:
        if lv.status != "approved":
            continue
        for d in dates:
            if lv.start_date <= d <= lv.end_date:
                leave_map[(lv.employee_id, d)] = _leave_status(lv.leave_type)

    # Index existing manual overrides
    override_map: dict[tuple[str, str], object] = {}
    if existing_entries and not overwrite_manual_overrides:
        for e in existing_entries:
            if e.is_manual_override:
                override_map[(e.employee_id, e.date)] = e

    # Phase 1: Initial status assignment (Working vs Leave vs Holiday vs Natural Sunday Off)
    status_grid: dict[tuple[str, str], str] = {}
    notes_grid: dict[tuple[str, str], str] = {}
    manual_tasks_grid: dict[tuple[str, str], list[dict[str, str]]] = {}

    for emp in employees:
        assigned_slots = emp_assignments.get(emp.id, [])
        for d in dates:
            key = (emp.id, d)
            if key in override_map:
                ov = override_map[key]
                status_grid[key] = ov.status
                notes_grid[key] = ov.notes or ""
                manual_tasks_grid[key] = list(ov.assigned_tasks or [])
                continue

            if key in leave_map:
                status_grid[key] = leave_map[key]
                continue

            # Check if any assigned slot operates on this date
            any_operating = False
            for bp in assigned_slots:
                rule = rule_map.get(bp)
                if rule and is_brand_process_operating_day(
                    rule.operating_mode, rule.custom_working_days, d, holiday_dates
                ):
                    any_operating = True
                    break

            if d in holiday_dates and not any_operating:
                status_grid[key] = "PUBLIC_HOLIDAY"
                continue

            if parse_date(d).weekday() == 6 and not any_operating and assigned_slots:
                # Natural Sunday off when none of the employee's brands operate on Sundays
                status_grid[key] = "WEEKLY_OFF"
                continue

            status_grid[key] = "WORKING"

    # Helper to check current working count for a slot on a date
    def working_count_for_slot(bp: tuple[str, str], d: str) -> int:
        return sum(
            1 for eid in slot_employees.get(bp, [])
            if status_grid.get((eid, d)) == "WORKING"
        )

    def can_take_weekly_off(emp_id: str, d: str) -> bool:
        if status_grid.get((emp_id, d)) != "WORKING":
            return False
        for bp in emp_assignments.get(emp_id, []):
            rule = rule_map.get(bp)
            if not rule:
                continue
            req = get_required_staff_count(
                rule.operating_mode,
                rule.custom_working_days,
                rule.min_staffing,
                rule.day_overrides,
                d,
                holiday_dates,
            )
            if req > 0 and working_count_for_slot(bp, d) - 1 < req:
                return False
        return True

    # Phase 2: Weekly-off allocation per 7-day window
    windows = [dates[i : i + 7] for i in range(0, len(dates), 7)]
    for emp in employees:
        quota = max(0, int(emp.weekly_off_quota))
        if quota == 0:
            continue

        weekend_offs_given = 0
        for window in windows:
            # Skip partial tail windows of <= 2 days unless employee already has 0 offs
            if len(window) <= 2:
                continue
            existing_offs = sum(
                1 for d in window
                if status_grid.get((emp.id, d)) in ("WEEKLY_OFF", "PUBLIC_HOLIDAY", "PLANNED_LEAVE", "COMP_OFF")
            )
            needed = quota - existing_offs
            if needed <= 0:
                continue

            for _ in range(needed):
                candidates: list[tuple[int, str]] = []
                for d in window:
                    if (emp.id, d) in override_map:
                        continue
                    if not can_take_weekly_off(emp.id, d):
                        continue

                    wd = parse_date(d).weekday()
                    score = 0
                    if respect_preferences and emp.preferred_weekly_off_day is not None:
                        if wd == emp.preferred_weekly_off_day:
                            score += 100
                    if wd == 6:
                        score += 25 - (weekend_offs_given * 15)

                    # Prefer days with higher staffing surplus across assigned slots
                    surplus = 0
                    for bp in emp_assignments.get(emp.id, []):
                        rule = rule_map.get(bp)
                        if not rule:
                            continue
                        req = get_required_staff_count(
                            rule.operating_mode,
                            rule.custom_working_days,
                            rule.min_staffing,
                            rule.day_overrides,
                            d,
                            holiday_dates,
                        )
                        if req == 0:
                            surplus += 2
                        else:
                            surplus += max(0, working_count_for_slot(bp, d) - 1 - req)
                    score += surplus * 10
                    candidates.append((score, d))

                if not candidates:
                    break
                candidates.sort(key=lambda item: (-item[0], item[1]))
                chosen_day = candidates[0][1]
                status_grid[(emp.id, chosen_day)] = "WEEKLY_OFF"
                if parse_date(chosen_day).weekday() in (5, 6):
                    weekend_offs_given += 1

    # Phase 3: Build final entries with daily assigned_tasks
    entries: list[GeneratedEntry] = []
    for d in dates:
        for emp in employees:
            key = (emp.id, d)
            st = status_grid[key]
            is_ov = key in override_map
            if is_ov:
                tasks = manual_tasks_grid[key]
            elif st == "WORKING":
                tasks = []
                for brand_id, process_id in emp_assignments.get(emp.id, []):
                    rule = rule_map.get((brand_id, process_id))
                    if rule and is_brand_process_operating_day(
                        rule.operating_mode, rule.custom_working_days, d, holiday_dates
                    ):
                        tasks.append({"brand_id": brand_id, "process_id": process_id})
            else:
                tasks = []

            entries.append(
                GeneratedEntry(
                    month=month,
                    date=d,
                    employee_id=emp.id,
                    status=st,
                    assigned_tasks=tasks,
                    is_manual_override=is_ov,
                    notes=notes_grid.get(key, ""),
                )
            )

    return entries
