import re
from contextlib import asynccontextmanager
import uuid
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .database import Base, IS_SQLITE, SessionLocal, engine, get_db
from .engine.calendar import is_brand_process_operating_day
from .engine.change_impact import find_backups_for_slot, simulate_change
from .engine.scheduler import generate_monthly_roster
from .engine.validator import validate_roster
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
from .schemas import (
    ApplyBackupRequest,
    AssignmentIn,
    AssignmentOut,
    BackupCandidate,
    BrandIn,
    BrandOut,
    BrandProcessRuleIn,
    BrandProcessRuleOut,
    EmployeeIn,
    EmployeeOut,
    GenerateRosterRequest,
    LeaveRequestIn,
    LeaveRequestOut,
    PatchRosterEntryRequest,
    PodIn,
    PodOut,
    ProcessIn,
    ProcessOut,
    PublicHolidayIn,
    PublicHolidayOut,
    RosterResponse,
    SimulateChangeRequest,
    SimulateChangeResponse,
)
from .seed import seed_database


def _is_ready() -> bool:
    if not inspect(engine).has_table(Employee.__tablename__):
        return False
    with SessionLocal() as db:
        return db.query(Employee).count() > 0


def _create_and_seed() -> None:
    """Create tables and seed sample data, using a single database connection."""
    with engine.begin() as conn:
        if not IS_SQLITE:
            # Instances starting together take turns; released on commit.
            conn.execute(text("SELECT pg_advisory_xact_lock(727274)"))
        Base.metadata.create_all(bind=conn)
        # The seeder's commits become savepoints inside this one transaction.
        with Session(bind=conn, join_transaction_mode="create_savepoint") as db:
            seed_database(db, force=False)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Normal startup: the database is already set up, so no lock is needed.
    if not _is_ready():
        _create_and_seed()
    yield


app = FastAPI(title="Smart Roster Management System API", version="1.0.0", lifespan=lifespan)

_CORS_ORIGINS = [
    "http://localhost:5173",  # Vite dev server
    "http://localhost:3000",  # CRA / alternative dev
    "http://127.0.0.1:5173",
    "http://127.0.0.1:3000",
    "https://*.vercel.app",   # Vercel preview deployments
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],            # Allow all – credentials NOT sent; safe for a public assessment tool
    allow_credentials=False,        # Must be False when allow_origins=["*"] (CORS spec)
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "Accept"],
)


MONTH_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


def _validate_month(month: str) -> None:
    if not MONTH_RE.match(month):
        raise HTTPException(422, "month must be in YYYY-MM format")


def _uid(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}"


def _commit_or_400(db: Session, detail: str = "Invalid reference or duplicate record") -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(400, detail) from exc


def _load_domain(db: Session):
    return (
        db.query(Employee).order_by(Employee.id).all(),
        db.query(Brand).order_by(Brand.id).all(),
        db.query(Process).order_by(Process.id).all(),
        db.query(BrandProcessRule).order_by(BrandProcessRule.id).all(),
        db.query(Assignment).order_by(Assignment.id).all(),
        db.query(PublicHoliday).order_by(PublicHoliday.date).all(),
        db.query(LeaveRequest).order_by(LeaveRequest.start_date).all(),
    )


def _build_roster_response(db: Session, month: str) -> RosterResponse:
    employees, brands, processes, rules, assignments, holidays, leaves = _load_domain(db)
    entries = db.query(RosterEntry).filter(RosterEntry.month == month).order_by(RosterEntry.date, RosterEntry.employee_id).all()
    if not entries and employees:
        # Auto-generate on first view of a new month
        generated = generate_monthly_roster(
            month, employees, brands, processes, rules, assignments, holidays, leaves
        )
        for idx, g in enumerate(generated, start=1):
            entry = RosterEntry(
                id=f"re-{month}-{idx:04d}-{uuid.uuid4().hex[:4]}",
                month=g.month,
                date=g.date,
                employee_id=g.employee_id,
                status=g.status,
                assigned_tasks=g.assigned_tasks,
                is_manual_override=g.is_manual_override,
                notes=g.notes,
            )
            db.add(entry)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()  # another request generated this month first
        entries = db.query(RosterEntry).filter(RosterEntry.month == month).order_by(RosterEntry.date, RosterEntry.employee_id).all()

    val = validate_roster(month, entries, employees, brands, processes, rules, assignments, holidays, leaves)
    return RosterResponse(
        month=month,
        entries=entries,
        coverage_matrix=val["coverage_matrix"],
        conflicts=val["conflicts"],
        summary=val["summary"],
    )


@app.get("/api/health")
def health_check():
    return {"status": "ok"}


@app.post("/api/reset")
def reset_sample_data(db: Session = Depends(get_db)):
    seed_database(db, force=True)
    return {"status": "reset_complete"}


# --- Pods ---
@app.get("/api/pods", response_model=list[PodOut])
def list_pods(db: Session = Depends(get_db)):
    return db.query(Pod).order_by(Pod.name).all()


@app.post("/api/pods", response_model=PodOut)
def create_pod(payload: PodIn, db: Session = Depends(get_db)):
    obj = Pod(id=payload.id or _uid("pod"), **payload.model_dump(exclude={"id"}))
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


@app.delete("/api/pods/{pod_id}")
def delete_pod(pod_id: str, db: Session = Depends(get_db)):
    obj = db.get(Pod, pod_id)
    if not obj:
        raise HTTPException(404, "Pod not found")
    db.delete(obj)
    db.commit()
    return {"deleted": pod_id}


# --- Processes ---
@app.get("/api/processes", response_model=list[ProcessOut])
def list_processes(db: Session = Depends(get_db)):
    return db.query(Process).order_by(Process.code).all()


@app.post("/api/processes", response_model=ProcessOut)
def create_process(payload: ProcessIn, db: Session = Depends(get_db)):
    obj = Process(id=payload.id or _uid("proc"), **payload.model_dump(exclude={"id"}))
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


# --- Employees ---
@app.get("/api/employees", response_model=list[EmployeeOut])
def list_employees(db: Session = Depends(get_db)):
    return db.query(Employee).order_by(Employee.pod_id, Employee.name).all()


@app.post("/api/employees", response_model=EmployeeOut)
def create_employee(payload: EmployeeIn, db: Session = Depends(get_db)):
    obj = Employee(id=payload.id or _uid("emp"), **payload.model_dump(exclude={"id"}))
    db.add(obj)
    _commit_or_400(db, "Invalid pod_id or duplicate employee")
    db.refresh(obj)
    return obj


@app.put("/api/employees/{emp_id}", response_model=EmployeeOut)
def update_employee(emp_id: str, payload: EmployeeIn, db: Session = Depends(get_db)):
    obj = db.get(Employee, emp_id)
    if not obj:
        raise HTTPException(404, "Employee not found")
    for k, v in payload.model_dump(exclude={"id"}).items():
        setattr(obj, k, v)
    _commit_or_400(db, "Invalid pod_id")
    db.refresh(obj)
    return obj


@app.delete("/api/employees/{emp_id}")
def delete_employee(emp_id: str, db: Session = Depends(get_db)):
    obj = db.get(Employee, emp_id)
    if not obj:
        raise HTTPException(404, "Employee not found")
    db.delete(obj)
    db.commit()
    return {"deleted": emp_id}


# --- Brands ---
@app.get("/api/brands", response_model=list[BrandOut])
def list_brands(db: Session = Depends(get_db)):
    return db.query(Brand).order_by(Brand.name).all()


@app.post("/api/brands", response_model=BrandOut)
def create_brand(payload: BrandIn, db: Session = Depends(get_db)):
    obj = Brand(id=payload.id or _uid("brand"), **payload.model_dump(exclude={"id"}))
    db.add(obj)
    _commit_or_400(db, "Invalid pod_id or duplicate brand")
    db.refresh(obj)
    return obj


@app.delete("/api/brands/{brand_id}")
def delete_brand(brand_id: str, db: Session = Depends(get_db)):
    obj = db.get(Brand, brand_id)
    if not obj:
        raise HTTPException(404, "Brand not found")
    db.delete(obj)
    db.commit()
    return {"deleted": brand_id}


# --- Brand Process Rules ---
@app.get("/api/rules", response_model=list[BrandProcessRuleOut])
def list_rules(db: Session = Depends(get_db)):
    return db.query(BrandProcessRule).order_by(BrandProcessRule.brand_id, BrandProcessRule.process_id).all()


@app.post("/api/rules", response_model=BrandProcessRuleOut)
def upsert_rule(payload: BrandProcessRuleIn, db: Session = Depends(get_db)):
    existing = (
        db.query(BrandProcessRule)
        .filter(BrandProcessRule.brand_id == payload.brand_id, BrandProcessRule.process_id == payload.process_id)
        .first()
    )
    if existing:
        for k, v in payload.model_dump(exclude={"id"}).items():
            setattr(existing, k, v)
        db.commit()
        db.refresh(existing)
        return existing
    obj = BrandProcessRule(id=payload.id or _uid("rule"), **payload.model_dump(exclude={"id"}))
    db.add(obj)
    _commit_or_400(db, "Invalid brand_id or process_id")
    db.refresh(obj)
    return obj


@app.delete("/api/rules/{rule_id}")
def delete_rule(rule_id: str, db: Session = Depends(get_db)):
    obj = db.get(BrandProcessRule, rule_id)
    if not obj:
        raise HTTPException(404, "Rule not found")
    db.delete(obj)
    db.commit()
    return {"deleted": rule_id}


# --- Assignments ---
@app.get("/api/assignments", response_model=list[AssignmentOut])
def list_assignments(db: Session = Depends(get_db)):
    return db.query(Assignment).order_by(Assignment.brand_id, Assignment.employee_id).all()


@app.post("/api/assignments", response_model=AssignmentOut)
def create_assignment(payload: AssignmentIn, db: Session = Depends(get_db)):
    existing = (
        db.query(Assignment)
        .filter(
            Assignment.employee_id == payload.employee_id,
            Assignment.brand_id == payload.brand_id,
            Assignment.process_id == payload.process_id,
        )
        .first()
    )
    if existing:
        existing.is_primary = payload.is_primary
        db.commit()
        db.refresh(existing)
        return existing
    obj = Assignment(id=payload.id or _uid("asg"), **payload.model_dump(exclude={"id"}))
    db.add(obj)
    _commit_or_400(db, "Invalid employee_id, brand_id, or process_id")
    db.refresh(obj)
    return obj


@app.delete("/api/assignments/{assignment_id}")
def delete_assignment(assignment_id: str, db: Session = Depends(get_db)):
    obj = db.get(Assignment, assignment_id)
    if not obj:
        raise HTTPException(404, "Assignment not found")
    db.delete(obj)
    db.commit()
    return {"deleted": assignment_id}


# --- Public Holidays ---
@app.get("/api/holidays", response_model=list[PublicHolidayOut])
def list_holidays(db: Session = Depends(get_db)):
    return db.query(PublicHoliday).order_by(PublicHoliday.date).all()


@app.post("/api/holidays", response_model=PublicHolidayOut)
def create_holiday(payload: PublicHolidayIn, db: Session = Depends(get_db)):
    obj = PublicHoliday(id=payload.id or _uid("hol"), **payload.model_dump(exclude={"id"}))
    db.add(obj)
    _commit_or_400(db, "A holiday already exists on this date")
    db.refresh(obj)
    return obj


@app.delete("/api/holidays/{holiday_id}")
def delete_holiday(holiday_id: str, db: Session = Depends(get_db)):
    obj = db.get(PublicHoliday, holiday_id)
    if not obj:
        raise HTTPException(404, "Holiday not found")
    db.delete(obj)
    db.commit()
    return {"deleted": holiday_id}


# --- Leave Requests ---
@app.get("/api/leaves", response_model=list[LeaveRequestOut])
def list_leaves(db: Session = Depends(get_db)):
    return db.query(LeaveRequest).order_by(LeaveRequest.start_date).all()


@app.post("/api/leaves", response_model=LeaveRequestOut)
def create_leave(payload: LeaveRequestIn, db: Session = Depends(get_db)):
    obj = LeaveRequest(id=payload.id or _uid("lv"), **payload.model_dump(exclude={"id"}))
    db.add(obj)
    _commit_or_400(db, "Invalid employee_id")
    db.refresh(obj)
    return obj


@app.delete("/api/leaves/{leave_id}")
def delete_leave(leave_id: str, db: Session = Depends(get_db)):
    obj = db.get(LeaveRequest, leave_id)
    if not obj:
        raise HTTPException(404, "Leave request not found")
    db.delete(obj)
    db.commit()
    return {"deleted": leave_id}


# --- Roster Generation, Viewing, Editing & Change Simulation ---
@app.get("/api/roster/{month}", response_model=RosterResponse)
def get_roster(month: str, db: Session = Depends(get_db)):
    _validate_month(month)
    return _build_roster_response(db, month)


@app.get("/api/roster/{month}/backups", response_model=list[BackupCandidate])
def get_backup_candidates(
    month: str,
    date: str = Query(...),
    brand_id: str = Query(...),
    process_id: str = Query(...),
    db: Session = Depends(get_db),
):
    _validate_month(month)
    employees, brands, processes, rules, assignments, holidays, _leaves = _load_domain(db)
    entries = db.query(RosterEntry).filter(RosterEntry.month == month).all()
    if not entries:
        raise HTTPException(404, f"No roster found for {month}")
    return find_backups_for_slot(
        date, brand_id, process_id, entries, employees, brands, processes, rules, assignments, holidays
    )


@app.post("/api/roster/generate", response_model=RosterResponse)
def generate_roster(payload: GenerateRosterRequest, db: Session = Depends(get_db)):
    employees, brands, processes, rules, assignments, holidays, leaves = _load_domain(db)
    existing = db.query(RosterEntry).filter(RosterEntry.month == payload.month).all()
    generated = generate_monthly_roster(
        payload.month,
        employees,
        brands,
        processes,
        rules,
        assignments,
        holidays,
        leaves,
        existing_entries=existing,
        respect_preferences=payload.respect_preferences,
        overwrite_manual_overrides=payload.overwrite_manual_overrides,
    )
    db.query(RosterEntry).filter(RosterEntry.month == payload.month).delete()
    db.commit()
    for idx, g in enumerate(generated, start=1):
        db.add(
            RosterEntry(
                id=f"re-{payload.month}-{idx:04d}-{uuid.uuid4().hex[:4]}",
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
    return _build_roster_response(db, payload.month)


@app.patch("/api/roster/entry", response_model=RosterResponse)
def patch_roster_entry(payload: PatchRosterEntryRequest, db: Session = Depends(get_db)):
    entry = (
        db.query(RosterEntry)
        .filter(RosterEntry.date == payload.date, RosterEntry.employee_id == payload.employee_id)
        .first()
    )
    if not entry:
        raise HTTPException(404, "Roster entry not found")

    entry.status = payload.status
    entry.is_manual_override = True
    entry.notes = payload.notes

    if payload.status == "WORKING":
        if payload.assigned_tasks is not None:
            entry.assigned_tasks = [t.model_dump() for t in payload.assigned_tasks]
        else:
            # Auto-populate operating tasks from employee's assignments
            holiday_dates = {h.date for h in db.query(PublicHoliday).all()}
            rule_map = {(r.brand_id, r.process_id): r for r in db.query(BrandProcessRule).all()}
            asgs = db.query(Assignment).filter(Assignment.employee_id == payload.employee_id).all()
            tasks = []
            for a in asgs:
                r = rule_map.get((a.brand_id, a.process_id))
                if r and is_brand_process_operating_day(
                    r.operating_mode, r.custom_working_days, payload.date, holiday_dates
                ):
                    tasks.append({"brand_id": a.brand_id, "process_id": a.process_id})
            entry.assigned_tasks = tasks
    else:
        entry.assigned_tasks = []

    db.commit()
    return _build_roster_response(db, payload.month)


@app.post("/api/roster/simulate-change", response_model=SimulateChangeResponse)
def simulate_roster_change(payload: SimulateChangeRequest, db: Session = Depends(get_db)):
    employees, brands, processes, rules, assignments, holidays, leaves = _load_domain(db)
    entries = db.query(RosterEntry).filter(RosterEntry.month == payload.month).all()
    if not entries:
        raise HTTPException(404, f"No roster generated yet for {payload.month}")
    return simulate_change(
        payload.month, entries, payload, employees, brands, processes, rules, assignments, holidays, leaves
    )


@app.post("/api/roster/apply-backup", response_model=RosterResponse)
def apply_backup_assignment(payload: ApplyBackupRequest, db: Session = Depends(get_db)):
    entry = (
        db.query(RosterEntry)
        .filter(RosterEntry.date == payload.date, RosterEntry.employee_id == payload.backup_employee_id)
        .first()
    )
    if not entry:
        raise HTTPException(404, "Backup employee roster entry not found")

    tasks = list(entry.assigned_tasks or [])
    new_task = {"brand_id": payload.brand_id, "process_id": payload.process_id}
    if new_task not in tasks:
        tasks.append(new_task)

    entry.status = "WORKING"
    entry.assigned_tasks = tasks
    entry.is_manual_override = True
    entry.notes = entry.notes or "Assigned as backup coverage"
    db.commit()
    return _build_roster_response(db, payload.month)
