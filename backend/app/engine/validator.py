from collections import defaultdict
from .calendar import get_month_dates, get_required_staff_count, parse_date


def validate_roster(
    month: str,
    entries: list,
    employees: list,
    brands: list,
    processes: list,
    rules: list,
    assignments: list,
    holidays: list,
    leaves: list,
) -> dict:
    """
    Validate a monthly roster against all brand-process operating rules,
    employee capacity limits, leaves, and soft weekly-off preferences.
    Returns coverage_matrix, conflicts, and summary.
    """
    dates = get_month_dates(month)
    holiday_dates = {h.date for h in holidays}

    emp_map = {e.id: e for e in employees}
    brand_map = {b.id: b for b in brands}
    proc_map = {p.id: p for p in processes}

    # Index assignments by (brand_id, process_id)
    slot_employees: dict[tuple[str, str], list[str]] = defaultdict(list)
    for a in assignments:
        slot_employees[(a.brand_id, a.process_id)].append(a.employee_id)

    # Index roster entries by (employee_id, date)
    entry_map: dict[tuple[str, str], object] = {
        (e.employee_id, e.date): e for e in entries
    }

    # Index working employees per (brand_id, process_id, date) from assigned_tasks
    working_by_slot_date: dict[tuple[str, str, str], list[str]] = defaultdict(list)
    for e in entries:
        if e.status != "WORKING":
            continue
        for task in e.assigned_tasks or []:
            b_id = task["brand_id"] if isinstance(task, dict) else task.brand_id
            p_id = task["process_id"] if isinstance(task, dict) else task.process_id
            working_by_slot_date[(b_id, p_id, e.date)].append(e.employee_id)

    coverage_matrix: list[dict] = []
    conflicts: list[dict] = []
    total_operating_slots = 0
    covered_slots = 0
    conflict_seq = 0

    def next_cid(prefix: str) -> str:
        nonlocal conflict_seq
        conflict_seq += 1
        return f"{prefix}-{conflict_seq}"

    # 1. Coverage & Staffing Validation per (brand, process, date)
    for rule in rules:
        bp = (rule.brand_id, rule.process_id)
        assigned_eids = slot_employees.get(bp, [])
        brand_name = brand_map[rule.brand_id].name if rule.brand_id in brand_map else rule.brand_id
        proc_code = proc_map[rule.process_id].code if rule.process_id in proc_map else rule.process_id

        for d in dates:
            req = get_required_staff_count(
                rule.operating_mode,
                rule.custom_working_days,
                rule.min_staffing,
                rule.day_overrides,
                d,
                holiday_dates,
            )
            working_eids = working_by_slot_date.get((rule.brand_id, rule.process_id, d), [])
            actual = len(working_eids)

            if req == 0:
                cov_status = "NOT_OPERATING"
            else:
                total_operating_slots += 1
                if actual >= req:
                    cov_status = "COVERED"
                    covered_slots += 1
                elif actual == 0:
                    cov_status = "UNCOVERED"
                else:
                    cov_status = "UNDERSTAFFED"

            coverage_matrix.append(
                {
                    "date": d,
                    "brand_id": rule.brand_id,
                    "process_id": rule.process_id,
                    "required_staff": req,
                    "actual_staff": actual,
                    "assigned_employee_ids": assigned_eids,
                    "working_employee_ids": working_eids,
                    "status": cov_status,
                }
            )

            if req > 0 and actual < req:
                on_leave = [
                    emp_map[eid].name
                    for eid in assigned_eids
                    if eid in emp_map
                    and entry_map.get((eid, d))
                    and entry_map[(eid, d)].status in ("PLANNED_LEAVE", "COMP_OFF", "UNAVAILABLE")
                ]
                on_wo = [
                    emp_map[eid].name
                    for eid in assigned_eids
                    if eid in emp_map
                    and entry_map.get((eid, d))
                    and entry_map[(eid, d)].status == "WEEKLY_OFF"
                ]

                if actual == 0:
                    if not assigned_eids:
                        ctype = "COVERAGE_GAP"
                        msg = f"{brand_name} ({proc_code}) requires {req} staff on {d}, but no employees are assigned."
                        resolutions = [f"Assign at least {req} qualified employee(s) to {brand_name} - {proc_code}."]
                    elif on_leave:
                        ctype = "LEAVE_COVERAGE_CONFLICT"
                        msg = (
                            f"{brand_name} ({proc_code}) has 0 coverage on {d} (needs {req}) "
                            f"because assigned staff ({', '.join(on_leave)}) is on leave/unavailable."
                        )
                        resolutions = [
                            "Assign a cross-trained backup employee from the same pod.",
                            "Re-evaluate or reschedule leave if coverage is mandatory.",
                        ]
                    else:
                        ctype = "COVERAGE_GAP"
                        extra = f" (on weekly off: {', '.join(on_wo)})" if on_wo else ""
                        msg = f"{brand_name} ({proc_code}) has 0 coverage on {d} (needs {req}){extra}."
                        resolutions = [
                            "Convert an assigned employee's weekly off to WORKING on this date.",
                            "Assign a backup resource with matching process skills.",
                        ]
                else:
                    ctype = "INSUFFICIENT_STAFFING"
                    msg = (
                        f"{brand_name} ({proc_code}) is understaffed on {d}: "
                        f"{actual}/{req} required staff working."
                    )
                    resolutions = [
                        "Stagger weekly offs among assigned employees so min staffing is met.",
                        "Assign an additional backup employee for this date.",
                    ]

                conflicts.append(
                    {
                        "id": next_cid("crit"),
                        "severity": "critical",
                        "type": ctype,
                        "date": d,
                        "brand_id": rule.brand_id,
                        "process_id": rule.process_id,
                        "employee_id": assigned_eids[0] if len(assigned_eids) == 1 else None,
                        "message": msg,
                        "suggested_resolutions": resolutions,
                    }
                )

    # 2. Employee Overload & Soft Preference Validation
    for emp in employees:
        for d in dates:
            entry = entry_map.get((emp.id, d))
            if not entry:
                continue
            tasks = entry.assigned_tasks or []
            if entry.status == "WORKING" and len(tasks) > emp.max_daily_load:
                conflicts.append(
                    {
                        "id": next_cid("warn"),
                        "severity": "warning",
                        "type": "OVERLAP_OR_OVERLOAD",
                        "date": d,
                        "brand_id": None,
                        "process_id": None,
                        "employee_id": emp.id,
                        "message": (
                            f"{emp.name} is assigned {len(tasks)} active brand-process tasks on {d}, "
                            f"exceeding max daily load ({emp.max_daily_load})."
                        ),
                        "suggested_resolutions": [
                            "Redistribute one or more brand assignments to another pod member."
                        ],
                    }
                )

            if (
                entry.status == "WORKING"
                and emp.preferred_weekly_off_day is not None
                and parse_date(d).weekday() == emp.preferred_weekly_off_day
            ):
                conflicts.append(
                    {
                        "id": next_cid("pref"),
                        "severity": "preference",
                        "type": "PREFERENCE_VIOLATION",
                        "date": d,
                        "brand_id": None,
                        "process_id": None,
                        "employee_id": emp.id,
                        "message": (
                            f"{emp.name}'s preferred weekly off was overridden on {d} "
                            f"to satisfy mandatory client coverage."
                        ),
                        "suggested_resolutions": [
                            "Grant a compensatory off on a low-volume day or add secondary backup coverage."
                        ],
                    }
                )

    critical_count = sum(1 for c in conflicts if c["severity"] == "critical")
    warning_count = sum(1 for c in conflicts if c["severity"] == "warning")
    pref_count = sum(1 for c in conflicts if c["severity"] == "preference")
    cov_pct = round((covered_slots / total_operating_slots) * 100, 1) if total_operating_slots else 100.0

    return {
        "coverage_matrix": coverage_matrix,
        "conflicts": conflicts,
        "summary": {
            "month": month,
            "total_days": len(dates),
            "total_employees": len(employees),
            "total_operating_slots": total_operating_slots,
            "covered_slots": covered_slots,
            "coverage_percent": cov_pct,
            "critical_conflicts": critical_count,
            "warning_conflicts": warning_count,
            "preference_overrides": pref_count,
        },
    }
