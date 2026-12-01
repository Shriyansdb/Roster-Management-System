from datetime import date
from sqlalchemy.orm import Session
from .models import (
    Assignment,
    Brand,
    BrandProcessRule,
    Employee,
    LeaveRequest,
    Pod,
    Process,
    PublicHoliday,
    RosterEntry,
)
from .engine.scheduler import generate_monthly_roster


DEFAULT_MONTH = "2026-11"


def seed_database(db: Session, force: bool = False) -> None:
    """Populate the database with a realistic 34-employee, 16-brand, 4-pod dataset."""
    if not force and db.query(Employee).count() > 0:
        return

    if force:
        db.query(RosterEntry).delete()
        db.query(LeaveRequest).delete()
        db.query(PublicHoliday).delete()
        db.query(Assignment).delete()
        db.query(BrandProcessRule).delete()
        db.query(Brand).delete()
        db.query(Employee).delete()
        db.query(Process).delete()
        db.query(Pod).delete()
        db.commit()

    # 1. Operational Pods (4 pods)
    pods = [
        Pod(id="pod-alpha", name="Pod Alpha (Beauty & Personal Care)", lead_employee_id="emp-01", description="Manages skincare, cosmetics, and wellness D2C accounts."),
        Pod(id="pod-beta", name="Pod Beta (Apparel & Lifestyle)", lead_employee_id="emp-02", description="Manages high-volume fashion, activewear, and footwear brands."),
        Pod(id="pod-gamma", name="Pod Gamma (Health & Nutrition)", lead_employee_id="emp-03", description="Manages supplements, organic foods, and subscription brands."),
        Pod(id="pod-delta", name="Pod Delta (Home & Electronics)", lead_employee_id="emp-04", description="Manages smart home, kitchenware, and consumer tech D2C brands."),
    ]
    db.add_all(pods)

    # 2. Processes (5 core CX & Ops processes)
    processes = [
        Process(id="proc-cs", code="CS", name="Customer Support", description="Inbound omnichannel tickets, email, chat, and voice support."),
        Process(id="proc-acc", code="ACC", name="Abandoned Cart Conversions", description="Proactive outbound recovery for high-intent abandoned checkouts."),
        Process(id="proc-ret", code="RET", name="Retention & Loyalty", description="Subscription renewals, churn prevention, and win-back campaigns."),
        Process(id="proc-ndr", code="NDR", name="NDR Management", description="Non-Delivery Report follow-ups, address verification, and RTO reduction."),
        Process(id="proc-vip", code="VIP", name="VIP & Escalations", description="Priority handling for high-LTV customers and executive escalations."),
    ]
    db.add_all(processes)
    db.flush()

    # 3. Employees (34 total: 4 Pod Leads + 30 Specialists)
    employees_data = [
        # Pod Leads
        ("emp-01", "Ananya Sharma", "ananya@opsflow.io", "pod_lead", "pod-alpha", ["CS", "ACC", "RET", "NDR", "VIP"], 1, 6, 4),
        ("emp-02", "Rohan Verma", "rohan@opsflow.io", "pod_lead", "pod-beta", ["CS", "ACC", "RET", "NDR", "VIP"], 1, 6, 4),
        ("emp-03", "Meera Nair", "meera@opsflow.io", "pod_lead", "pod-gamma", ["CS", "ACC", "RET", "NDR", "VIP"], 1, 6, 4),
        ("emp-04", "Vikramaditya Rao", "vikram@opsflow.io", "pod_lead", "pod-delta", ["CS", "ACC", "RET", "NDR", "VIP"], 1, 6, 4),
        # Pod Alpha Agents (8)
        ("emp-05", "Priya Patel", "priya@opsflow.io", "agent", "pod-alpha", ["CS", "ACC", "NDR"], 1, 6, 4),
        ("emp-06", "Kabir Mehta", "kabir@opsflow.io", "agent", "pod-alpha", ["CS", "ACC", "RET"], 1, 0, 4),
        ("emp-07", "Sneha Iyer", "sneha@opsflow.io", "agent", "pod-alpha", ["CS", "NDR"], 1, 2, 4),
        ("emp-08", "Arjun Kulkarni", "arjun@opsflow.io", "agent", "pod-alpha", ["ACC", "RET", "NDR"], 1, 6, 4),
        ("emp-09", "Divya Menon", "divya@opsflow.io", "agent", "pod-alpha", ["CS", "ACC", "NDR", "RET"], 1, 6, 4),
        ("emp-10", "Siddharth Joshi", "siddharth@opsflow.io", "agent", "pod-alpha", ["CS", "NDR", "VIP"], 1, 5, 4),
        ("emp-11", "Neha Gupta", "neha@opsflow.io", "agent", "pod-alpha", ["CS", "ACC", "RET"], 1, 6, 4),
        ("emp-12", "Aditya Kapoor", "aditya@opsflow.io", "agent", "pod-alpha", ["CS", "ACC", "NDR"], 1, 1, 4),
        # Pod Beta Agents (8)
        ("emp-13", "Riya Deshmukh", "riya@opsflow.io", "agent", "pod-beta", ["CS", "ACC", "NDR"], 1, 6, 4),
        ("emp-14", "Karan Malhotra", "karan@opsflow.io", "agent", "pod-beta", ["CS", "VIP"], 1, 3, 4),
        ("emp-15", "Pooja Reddy", "pooja@opsflow.io", "agent", "pod-beta", ["CS", "RET", "NDR"], 1, 6, 4),
        ("emp-16", "Nikhil Bansal", "nikhil@opsflow.io", "agent", "pod-beta", ["RET", "NDR", "ACC"], 1, 6, 4),
        ("emp-17", "Ishita Chatterjee", "ishita@opsflow.io", "agent", "pod-beta", ["CS", "ACC", "NDR"], 1, 6, 4),
        ("emp-18", "Varun Saxena", "varun@opsflow.io", "agent", "pod-beta", ["CS", "RET", "NDR"], 1, 4, 4),
        ("emp-19", "Tanvi Hegde", "tanvi@opsflow.io", "agent", "pod-beta", ["CS", "ACC", "NDR"], 1, 6, 4),
        ("emp-20", "Manish Tiwari", "manish@opsflow.io", "agent", "pod-beta", ["CS", "ACC", "RET"], 1, 6, 4),
        # Pod Gamma Agents (8)
        ("emp-21", "Aarav Choudhary", "aarav@opsflow.io", "agent", "pod-gamma", ["CS", "ACC", "RET"], 1, 6, 4),
        ("emp-22", "Shruti Nambiar", "shruti@opsflow.io", "agent", "pod-gamma", ["ACC", "RET", "NDR"], 1, 6, 4),
        ("emp-23", "Devansh Bhatt", "devansh@opsflow.io", "agent", "pod-gamma", ["CS", "NDR", "RET"], 1, 2, 4),
        ("emp-24", "Kavya Krishnan", "kavya@opsflow.io", "agent", "pod-gamma", ["CS", "ACC", "NDR"], 1, 6, 4),
        ("emp-25", "Harshvardhan Singh", "harsh@opsflow.io", "agent", "pod-gamma", ["CS", "RET", "VIP"], 1, 6, 4),
        ("emp-26", "Simran Kaur", "simran@opsflow.io", "agent", "pod-gamma", ["CS", "ACC", "NDR"], 1, 5, 4),
        ("emp-27", "Pranav Gokhale", "pranav@opsflow.io", "agent", "pod-gamma", ["CS", "ACC", "RET"], 1, 6, 4),
        ("emp-28", "Anjali Mishra", "anjali@opsflow.io", "agent", "pod-gamma", ["CS", "NDR", "RET"], 1, 6, 4),
        # Pod Delta Agents (6)
        ("emp-29", "Yash Agarwal", "yash@opsflow.io", "agent", "pod-delta", ["CS", "ACC", "NDR"], 1, 6, 4),
        ("emp-30", "kritika Bose", "kritika@opsflow.io", "agent", "pod-delta", ["CS", "NDR", "VIP"], 1, 6, 4),
        ("emp-31", "Saurabh Jain", "saurabh@opsflow.io", "agent", "pod-delta", ["CS", "ACC", "RET"], 1, 6, 4),
        ("emp-32", "Mitali Sengupta", "mitali@opsflow.io", "agent", "pod-delta", ["CS", "ACC", "NDR"], 1, 6, 4),
        ("emp-33", "Raghavendra Rao", "raghav@opsflow.io", "agent", "pod-delta", ["CS", "NDR", "RET"], 1, 1, 4),
        ("emp-34", "Zoya Khan", "zoya@opsflow.io", "agent", "pod-delta", ["CS", "ACC", "RET", "NDR"], 1, 6, 4),
    ]
    for eid, name, email, role, pod_id, skills, quota, pref_wo, max_load in employees_data:
        db.add(
            Employee(
                id=eid,
                name=name.title() if eid == "emp-30" else name,
                email=email,
                role=role,
                pod_id=pod_id,
                skills=skills,
                weekly_off_quota=quota,
                preferred_weekly_off_day=pref_wo,
                max_daily_load=max_load,
            )
        )

    # 4. Brands (16 D2C Brands: 13 Single-Resource (~81%) + 3 Multi-Resource (~19%))
    brands_data = [
        # Multi-resource brands (3)
        ("brand-luxeskin", "LuxeSkin Beauty", "pod-alpha", "enterprise"),       # 3 employees, split processes
        ("brand-urbangear", "UrbanGear Athletics", "pod-beta", "enterprise"),   # 3 employees, 2 share CS + 1 RET/NDR
        ("brand-purebotanics", "PureBotanics", "pod-gamma", "enterprise"),      # 2 employees, split processes
        # Single-resource brands (13)
        ("brand-velvetglow", "VelvetGlow Cosmetics", "pod-alpha", "standard"),
        ("brand-aurahair", "AuraHair Care", "pod-alpha", "standard"),
        ("brand-mintfresh", "MintFresh Oral", "pod-alpha", "standard"),
        ("brand-dermacalm", "DermaCalm Labs", "pod-alpha", "standard"),
        ("brand-threadcraft", "ThreadCraft Denim", "pod-beta", "standard"),
        ("brand-stridefit", "StrideFit Footwear", "pod-beta", "standard"),
        ("brand-kinetix", "Kinetix Active", "pod-beta", "standard"),
        ("brand-vitalroots", "VitalRoots Nutrition", "pod-gamma", "standard"),
        ("brand-zenbrew", "ZenBrew Matcha", "pod-gamma", "standard"),
        ("brand-nutripulse", "NutriPulse Daily", "pod-gamma", "standard"),
        ("brand-homelynest", "HomelyNest Decor", "pod-delta", "standard"),
        ("brand-voltify", "Voltify SmartHome", "pod-delta", "standard"),
        ("brand-brewforge", "BrewForge Kitchen", "pod-delta", "standard"),
    ]
    for bid, name, pod_id, tier in brands_data:
        db.add(Brand(id=bid, name=name, pod_id=pod_id, tier=tier))
    db.flush()

    # 5. Brand-Process Operating Rules & Assignments
    rules: list[BrandProcessRule] = []
    assignments: list[Assignment] = []
    rule_idx = 0
    assign_idx = 0

    def add_rule(brand_id: str, proc_id: str, mode: str, min_staff: int = 1, custom_days: list[int] | None = None, overrides: dict[str, int] | None = None):
        nonlocal rule_idx
        rule_idx += 1
        rules.append(
            BrandProcessRule(
                id=f"rule-{rule_idx:03d}",
                brand_id=brand_id,
                process_id=proc_id,
                operating_mode=mode,
                custom_working_days=custom_days or [],
                min_staffing=min_staff,
                day_overrides=overrides or {},
            )
        )

    def add_assign(emp_id: str, brand_id: str, proc_id: str, is_primary: bool = True):
        nonlocal assign_idx
        assign_idx += 1
        assignments.append(
            Assignment(
                id=f"asg-{assign_idx:03d}",
                employee_id=emp_id,
                brand_id=brand_id,
                process_id=proc_id,
                is_primary=is_primary,
            )
        )

    # Multi-resource 1: LuxeSkin Beauty (3 employees, separate processes, mixed calendars)
    add_rule("brand-luxeskin", "proc-cs", "365_days", min_staff=1)
    add_rule("brand-luxeskin", "proc-acc", "except_holidays", min_staff=1)
    add_rule("brand-luxeskin", "proc-ndr", "except_sundays_and_holidays", min_staff=1)
    add_assign("emp-05", "brand-luxeskin", "proc-cs")
    add_assign("emp-06", "brand-luxeskin", "proc-acc")
    add_assign("emp-07", "brand-luxeskin", "proc-ndr")

    # Multi-resource 2: UrbanGear Athletics (3 employees: 2 share CS with min_staff=2 on weekdays, 1 handles RET & NDR)
    add_rule("brand-urbangear", "proc-cs", "365_days", min_staff=1, overrides={"weekday:0": 2, "weekday:1": 2, "weekday:2": 2})
    add_rule("brand-urbangear", "proc-ret", "except_sundays_and_holidays", min_staff=1)
    add_rule("brand-urbangear", "proc-ndr", "except_holidays", min_staff=1)
    add_assign("emp-13", "brand-urbangear", "proc-cs")
    add_assign("emp-14", "brand-urbangear", "proc-cs")
    add_assign("emp-15", "brand-urbangear", "proc-ret")
    add_assign("emp-15", "brand-urbangear", "proc-ndr")

    # Multi-resource 3: PureBotanics (2 employees splitting processes)
    add_rule("brand-purebotanics", "proc-cs", "except_holidays", min_staff=1)
    add_rule("brand-purebotanics", "proc-acc", "except_sundays_and_holidays", min_staff=1)
    add_rule("brand-purebotanics", "proc-ret", "except_sundays_and_holidays", min_staff=1)
    add_assign("emp-21", "brand-purebotanics", "proc-cs")
    add_assign("emp-22", "brand-purebotanics", "proc-acc")
    add_assign("emp-22", "brand-purebotanics", "proc-ret")

    # Single-resource brands (13) — 1 dedicated employee manages all processes for each brand
    single_configs = [
        ("brand-velvetglow", "emp-09", [("proc-cs", "except_sundays_and_holidays"), ("proc-acc", "except_sundays_and_holidays"), ("proc-ndr", "except_sundays_and_holidays")]),
        ("brand-aurahair", "emp-10", [("proc-cs", "except_holidays"), ("proc-ndr", "except_sundays_and_holidays")]),
        ("brand-mintfresh", "emp-11", [("proc-cs", "except_sundays_and_holidays"), ("proc-ret", "except_sundays_and_holidays")]),
        ("brand-dermacalm", "emp-12", [("proc-cs", "365_days"), ("proc-acc", "except_holidays")]),
        ("brand-threadcraft", "emp-17", [("proc-cs", "except_sundays_and_holidays"), ("proc-ndr", "except_sundays_and_holidays")]),
        ("brand-stridefit", "emp-18", [("proc-cs", "except_holidays"), ("proc-ret", "except_sundays_and_holidays")]),
        ("brand-kinetix", "emp-19", [("proc-cs", "except_sundays_and_holidays"), ("proc-acc", "except_sundays_and_holidays")]),
        ("brand-vitalroots", "emp-24", [("proc-cs", "except_holidays"), ("proc-ndr", "except_sundays_and_holidays")]),
        ("brand-zenbrew", "emp-25", [("proc-cs", "except_sundays_and_holidays"), ("proc-ret", "except_sundays_and_holidays")]),
        ("brand-nutripulse", "emp-26", [("proc-cs", "365_days"), ("proc-acc", "except_sundays_and_holidays")]),
        ("brand-homelynest", "emp-29", [("proc-cs", "except_sundays_and_holidays"), ("proc-ndr", "except_sundays_and_holidays")]),
        ("brand-voltify", "emp-30", [("proc-cs", "365_days"), ("proc-vip", "except_holidays")]),
        ("brand-brewforge", "emp-29", [("proc-cs", "except_sundays_and_holidays"), ("proc-acc", "except_sundays_and_holidays")]),
    ]
    for bid, eid, proc_list in single_configs:
        for pid, mode in proc_list:
            add_rule(bid, pid, mode, min_staff=1)
            add_assign(eid, bid, pid)

    # Multi-brand / shared-process examples (keeping 13 single-resource brands and 3 multi-resource brands):
    # - emp-29 manages two single-resource brands (HomelyNest + BrewForge) -> a leave impacts multiple brands!
    # - emp-32 supports PureBotanics RET as secondary backup; emp-34 supports UrbanGear CS as shared specialist.
    add_assign("emp-34", "brand-urbangear", "proc-cs", is_primary=False)
    add_assign("emp-32", "brand-purebotanics", "proc-ret", is_primary=False)

    db.add_all(rules)
    db.add_all(assignments)

    # 6. Public Holidays (November & December 2026)
    holidays = [
        PublicHoliday(id="hol-1", date="2026-11-08", name="Diwali / Deepavali"),
        PublicHoliday(id="hol-2", date="2026-11-24", name="Guru Nanak Jayanti"),
        PublicHoliday(id="hol-3", date="2026-12-25", name="Christmas Day"),
    ]
    db.add_all(holidays)

    # 7. Planned Leaves & Approved Comp-Offs
    leaves = [
        LeaveRequest(
            id="lv-1",
            employee_id="emp-09",  # Single-resource owner of VelvetGlow Cosmetics -> demonstrates coverage gap conflict!
            start_date="2026-11-18",
            end_date="2026-11-19",
            leave_type="planned_leave",
            status="approved",
            reason="Family wedding",
        ),
        LeaveRequest(
            id="lv-2",
            employee_id="emp-13",  # One of two CS reps on UrbanGear Athletics -> demonstrates multi-employee handling
            start_date="2026-11-12",
            end_date="2026-11-12",
            leave_type="comp_off",
            status="approved",
            reason="Comp-off for weekend campaign support",
        ),
        LeaveRequest(
            id="lv-3",
            employee_id="emp-21",  # PureBotanics CS
            start_date="2026-11-26",
            end_date="2026-11-27",
            leave_type="planned_leave",
            status="approved",
            reason="Personal travel",
        ),
    ]
    db.add_all(leaves)
    db.commit()

    # 8. Pre-generate default month roster (2026-11)
    all_emps = db.query(Employee).all()
    all_brands = db.query(Brand).all()
    all_procs = db.query(Process).all()
    all_rules = db.query(BrandProcessRule).all()
    all_asgs = db.query(Assignment).all()
    all_hols = db.query(PublicHoliday).all()
    all_leaves = db.query(LeaveRequest).all()

    generated = generate_monthly_roster(
        DEFAULT_MONTH,
        all_emps,
        all_brands,
        all_procs,
        all_rules,
        all_asgs,
        all_hols,
        all_leaves,
    )
    for idx, g in enumerate(generated, start=1):
        db.add(
            RosterEntry(
                id=f"re-{DEFAULT_MONTH}-{idx:04d}",
                month=g.month,
                date=g.date,
                employee_id=g.employee_id,
                status=g.status,
                assigned_tasks=g.assigned_tasks,
                is_manual_override=g.is_manual_override,
                notes=g.notes,
            )
        )
    db.commit()
