from copy import deepcopy
from dataclasses import dataclass
from .calendar import get_month_dates, get_required_staff_count
from .validator import validate_roster


@dataclass
class _SimEntry:
    month: str
    date: str
    employee_id: str
    status: str
    assigned_tasks: list[dict[str, str]]
    is_manual_override: bool = False
    notes: str = ""


@dataclass
class _SimRule:
    id: str
    brand_id: str
    process_id: str
    operating_mode: str
    custom_working_days: list[int]
    min_staffing: int
    day_overrides: dict[str, int]


def _find_backup_candidates(
    date_str: str,
    brand_id: str,
    process_id: str,
    sim_entries: list[_SimEntry],
    employees: list,
    brands: list,
    processes: list,
    rules: list,
    assignments: list,
    holiday_dates: set[str],
) -> list[dict]:
    brand_obj = next((b for b in brands if b.id == brand_id), None)
    proc_obj = next((p for p in processes if p.id == process_id), None)
    target_pod_id = brand_obj.pod_id if brand_obj else None
    proc_code = proc_obj.code if proc_obj else ""

    entry_by_emp_date = {(e.employee_id, e.date): e for e in sim_entries}
    rule_map = {(r.brand_id, r.process_id): r for r in rules}

    # Count working staff per slot on date_str
    slot_working: dict[tuple[str, str], int] = {}
    for e in sim_entries:
        if e.date == date_str and e.status == "WORKING":
            for t in e.assigned_tasks:
                bp = (t["brand_id"], t["process_id"])
                slot_working[bp] = slot_working.get(bp, 0) + 1

    # Already assigned to this exact slot
    already_assigned = {
        a.employee_id for a in assignments if a.brand_id == brand_id and a.process_id == process_id
    }

    candidates: list[dict] = []
    for emp in employees:
        if emp.id in already_assigned:
            continue
        entry = entry_by_emp_date.get((emp.id, date_str))
        if not entry or entry.status in ("PLANNED_LEAVE", "COMP_OFF", "UNAVAILABLE"):
            continue

        has_skill = proc_code in (emp.skills or [])
        if not has_skill:
            continue

        current_load = len(entry.assigned_tasks) if entry.status == "WORKING" else 0
        if entry.status == "WORKING" and current_load >= emp.max_daily_load:
            continue

        same_pod = emp.pod_id == target_pod_id

        # Adding a *new task* to an already-WORKING employee does NOT remove them from their existing
        # assignments, so it cannot break their own brand's coverage — breaks_own is always False.
        breaks_own = False

        score = 0
        if same_pod:
            score += 40
        if entry.status in ("WEEKLY_OFF", "PUBLIC_HOLIDAY"):
            score += 30
            reason = f"Currently {entry.status.replace('_', ' ').lower()}; qualified in {proc_code}"
        else:
            score += max(0, (emp.max_daily_load - current_load) * 10)
            reason = f"Working with spare capacity ({current_load}/{emp.max_daily_load} load); qualified in {proc_code}"

        if same_pod:
            reason += " (same pod)"

        candidates.append(
            {
                "employee_id": emp.id,
                "employee_name": emp.name,
                "pod_id": emp.pod_id,
                "same_pod": same_pod,
                "current_status": entry.status,
                "current_load": current_load,
                "max_daily_load": emp.max_daily_load,
                "has_required_skill": has_skill,
                "breaks_own_coverage": breaks_own,
                "score": score,
                "reason": reason,
            }
        )

    candidates.sort(key=lambda c: (-c["score"], c["current_load"], c["employee_name"]))
    return candidates[:5]


def find_backups_for_slot(
    date_str: str,
    brand_id: str,
    process_id: str,
    entries: list,
    employees: list,
    brands: list,
    processes: list,
    rules: list,
    assignments: list,
    holidays: list,
) -> list[dict]:
    """Public wrapper to recommend ranked backup candidates for an existing roster slot."""
    holiday_dates = {h.date for h in holidays}
    sim_entries = [
        _SimEntry(
            month=e.month,
            date=e.date,
            employee_id=e.employee_id,
            status=e.status,
            assigned_tasks=deepcopy(list(e.assigned_tasks or [])),
            is_manual_override=e.is_manual_override,
            notes=e.notes or "",
        )
        for e in entries
    ]
    return _find_backup_candidates(
        date_str, brand_id, process_id, sim_entries, employees, brands, processes, rules, assignments, holiday_dates
    )


def simulate_change(
    month: str,
    entries: list,
    change_req,
    employees: list,
    brands: list,
    processes: list,
    rules: list,
    assignments: list,
    holidays: list,
    leaves: list,
) -> dict:
    """
    Simulate a post-generation change (sudden leave or brand min_staffing change)
    and return newly introduced conflicts, multi-employee absorption analysis,
    and ranked backup recommendations.
    """
    dates = get_month_dates(month)
    holiday_dates = {h.date for h in holidays}
    emp_map = {e.id: e for e in employees}
    brand_map = {b.id: b for b in brands}
    proc_map = {p.id: p for p in processes}

    # Baseline validation
    before_val = validate_roster(
        month, entries, employees, brands, processes, rules, assignments, holidays, leaves
    )
    before_crit_keys = {
        (c["date"], c["brand_id"], c["process_id"])
        for c in before_val["conflicts"]
        if c["severity"] == "critical"
    }

    sim_entries = [
        _SimEntry(
            month=e.month,
            date=e.date,
            employee_id=e.employee_id,
            status=e.status,
            assigned_tasks=deepcopy(list(e.assigned_tasks or [])),
            is_manual_override=e.is_manual_override,
            notes=e.notes or "",
        )
        for e in entries
    ]
    sim_rules = [
        _SimRule(
            id=r.id,
            brand_id=r.brand_id,
            process_id=r.process_id,
            operating_mode=r.operating_mode,
            custom_working_days=list(r.custom_working_days or []),
            min_staffing=r.min_staffing,
            day_overrides=dict(r.day_overrides or {}),
        )
        for r in rules
    ]

    affected_brand_procs: set[tuple[str, str]] = set()
    affected_dates: set[str] = set()
    change_summary = ""

    if change_req.change_type == "add_leave" and change_req.employee_id:
        emp = emp_map.get(change_req.employee_id)
        emp_name = emp.name if emp else change_req.employee_id
        s_date = change_req.start_date or dates[0]
        e_date = change_req.end_date or s_date
        new_status = "COMP_OFF" if change_req.leave_type == "comp_off" else (
            "UNAVAILABLE" if change_req.leave_type == "emergency_leave" else "PLANNED_LEAVE"
        )
        change_summary = f"Simulated {change_req.leave_type.replace('_', ' ')} for {emp_name} ({s_date} to {e_date})"

        for entry in sim_entries:
            if entry.employee_id == change_req.employee_id and s_date <= entry.date <= e_date:
                for t in entry.assigned_tasks:
                    affected_brand_procs.add((t["brand_id"], t["process_id"]))
                affected_dates.add(entry.date)
                entry.status = new_status
                entry.assigned_tasks = []

    elif change_req.change_type == "update_rule_min_staffing" and change_req.rule_id:
        for r in sim_rules:
            if r.id == change_req.rule_id and change_req.new_min_staffing is not None:
                b_name = brand_map[r.brand_id].name if r.brand_id in brand_map else r.brand_id
                p_code = proc_map[r.process_id].code if r.process_id in proc_map else r.process_id
                change_summary = (
                    f"Simulated min staffing change for {b_name} ({p_code}): "
                    f"{r.min_staffing} -> {change_req.new_min_staffing}"
                )
                r.min_staffing = change_req.new_min_staffing
                affected_brand_procs.add((r.brand_id, r.process_id))
                affected_dates.update(dates)

    after_val = validate_roster(
        month, sim_entries, employees, brands, processes, sim_rules, assignments, holidays, leaves
    )

    new_critical = [
        c
        for c in after_val["conflicts"]
        if c["severity"] == "critical"
        and (c["date"], c["brand_id"], c["process_id"]) not in before_crit_keys
    ]

    # Check multi-employee brands that absorbed the absence without breaking coverage
    resolved_by_remaining: list[str] = []
    cov_lookup = {
        (c["date"], c["brand_id"], c["process_id"]): c for c in after_val["coverage_matrix"]
    }
    for b_id, p_id in sorted(affected_brand_procs):
        b_name = brand_map[b_id].name if b_id in brand_map else b_id
        p_code = proc_map[p_id].code if p_id in proc_map else p_id
        assigned_count = sum(1 for a in assignments if a.brand_id == b_id and a.process_id == p_id)
        if assigned_count > 1:
            still_ok_dates = [
                d
                for d in sorted(affected_dates)
                if cov_lookup.get((d, b_id, p_id), {}).get("status") == "COVERED"
            ]
            if still_ok_dates:
                resolved_by_remaining.append(
                    f"{b_name} ({p_code}) maintained required coverage on {len(still_ok_dates)} affected day(s) using remaining assigned team members."
                )

    # Build impacted_slots with backup recommendations
    impacted_slots: list[dict] = []
    seen_slots: set[tuple[str, str, str]] = set()
    for c in new_critical:
        key = (c["date"], c["brand_id"] or "", c["process_id"] or "")
        if key in seen_slots or not c["brand_id"] or not c["process_id"]:
            continue
        seen_slots.add(key)
        cov = cov_lookup.get(key, {})
        b_id, p_id = c["brand_id"], c["process_id"]
        b_name = brand_map[b_id].name if b_id in brand_map else b_id
        p_code = proc_map[p_id].code if p_id in proc_map else p_id
        brand_emp_ids = {a.employee_id for a in assignments if a.brand_id == b_id}

        backups = _find_backup_candidates(
            c["date"], b_id, p_id, sim_entries, employees, brands, processes, sim_rules, assignments, holiday_dates
        )
        impacted_slots.append(
            {
                "date": c["date"],
                "brand_id": b_id,
                "brand_name": b_name,
                "process_id": p_id,
                "process_code": p_code,
                "required_staff": cov.get("required_staff", 1),
                "remaining_staff": cov.get("actual_staff", 0),
                "is_single_resource_brand": len(brand_emp_ids) <= 1,
                "backup_candidates": backups,
            }
        )

    return {
        "month": month,
        "change_summary": change_summary,
        "new_critical_conflicts": new_critical,
        "resolved_by_remaining_staff": resolved_by_remaining,
        "impacted_slots": impacted_slots,
    }
