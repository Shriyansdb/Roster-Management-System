import os
import sys
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

# Ensure backend/ is importable
BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

# Use a dedicated test SQLite file
TEST_DB = BACKEND_DIR / "test_roster.db"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.engine.calendar import get_required_staff_count, is_brand_process_operating_day  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import DEFAULT_MONTH, seed_database  # noqa: E402


@pytest.fixture(scope="module")
def client():
    if TEST_DB.exists():
        TEST_DB.unlink()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db, force=True)
    finally:
        db.close()

    with TestClient(app) as c:
        yield c

    engine.dispose()
    if TEST_DB.exists():
        TEST_DB.unlink()


def test_calendar_operating_modes():
    holidays = {"2026-11-08"}  # Sunday 2026-11-08
    assert is_brand_process_operating_day("365_days", [], "2026-11-08", holidays) is True
    assert is_brand_process_operating_day("except_holidays", [], "2026-11-08", holidays) is False
    assert is_brand_process_operating_day("except_holidays", [], "2026-11-09", holidays) is True
    assert is_brand_process_operating_day("except_sundays_and_holidays", [], "2026-11-15", holidays) is False
    assert is_brand_process_operating_day("except_sundays_and_holidays", [], "2026-11-16", holidays) is True
    assert is_brand_process_operating_day("custom_days", [0, 2, 4], "2026-11-09", holidays) is True
    assert is_brand_process_operating_day("custom_days", [0, 2, 4], "2026-11-10", holidays) is False

    req = get_required_staff_count("365_days", [], 1, {"weekday:0": 2, "2026-11-10": 3}, "2026-11-10", holidays)
    assert req == 3
    req_mon = get_required_staff_count("365_days", [], 1, {"weekday:0": 2}, "2026-11-09", holidays)
    assert req_mon == 2


def test_sample_dataset_scale_and_structure(client: TestClient):
    emps = client.get("/api/employees").json()
    brands = client.get("/api/brands").json()
    pods = client.get("/api/pods").json()
    asgs = client.get("/api/assignments").json()

    assert len(emps) >= 30
    assert len(pods) == 4
    assert len(brands) == 16

    # Check ~80% single-resource brands vs ~20% multi-resource brands
    brand_emp_counts = {
        b["id"]: len({a["employee_id"] for a in asgs if a["brand_id"] == b["id"]})
        for b in brands
    }
    single_resource = sum(1 for c in brand_emp_counts.values() if c == 1)
    multi_resource = sum(1 for c in brand_emp_counts.values() if c > 1)
    assert single_resource == 13
    assert multi_resource == 3

    # Verify emp-29 handles multiple brands (HomelyNest + BrewForge)
    emp29_brands = {a["brand_id"] for a in asgs if a["employee_id"] == "emp-29"}
    assert len(emp29_brands) == 2


def test_roster_generation_and_conflict_detection(client: TestClient):
    res = client.post("/api/roster/generate", json={"month": DEFAULT_MONTH, "respect_preferences": True})
    assert res.status_code == 200
    data = res.json()

    assert data["month"] == DEFAULT_MONTH
    assert data["summary"]["total_employees"] >= 30
    assert len(data["entries"]) == data["summary"]["total_employees"] * 30

    # emp-09 (single-resource owner of VelvetGlow) has approved leave on 2026-11-18 and 2026-11-19
    leave_conflicts = [
        c for c in data["conflicts"]
        if c["type"] == "LEAVE_COVERAGE_CONFLICT" and c["brand_id"] == "brand-velvetglow"
    ]
    assert len(leave_conflicts) >= 2
    assert any(c["date"] == "2026-11-18" for c in leave_conflicts)
    assert any(c["date"] == "2026-11-19" for c in leave_conflicts)


def test_hard_constraints_override_soft_preferences(client: TestClient):
    data = client.get(f"/api/roster/{DEFAULT_MONTH}").json()
    emp05_sundays = [
        e for e in data["entries"]
        if e["employee_id"] == "emp-05" and e["date"] in ("2026-11-01", "2026-11-08", "2026-11-15", "2026-11-22", "2026-11-29")
    ]
    assert all(e["status"] == "WORKING" for e in emp05_sundays)
    pref_conflicts = [
        c for c in data["conflicts"]
        if c["employee_id"] == "emp-05" and c["type"] == "PREFERENCE_VIOLATION"
    ]
    assert len(pref_conflicts) >= 1


def test_manual_edit_preservation_and_backup_resolution(client: TestClient):
    res = client.post(
        "/api/roster/apply-backup",
        json={
            "month": DEFAULT_MONTH,
            "date": "2026-11-18",
            "backup_employee_id": "emp-01",
            "brand_id": "brand-velvetglow",
            "process_id": "proc-cs",
        },
    )
    assert res.status_code == 200
    data = res.json()
    cov_cell = next(
        c for c in data["coverage_matrix"]
        if c["date"] == "2026-11-18" and c["brand_id"] == "brand-velvetglow" and c["process_id"] == "proc-cs"
    )
    assert cov_cell["status"] == "COVERED"
    assert "emp-01" in cov_cell["working_employee_ids"]

    # Regenerating without overwrite_manual_overrides preserves the backup override
    regen = client.post(
        "/api/roster/generate",
        json={"month": DEFAULT_MONTH, "respect_preferences": True, "overwrite_manual_overrides": False},
    ).json()
    emp01_entry = next(e for e in regen["entries"] if e["employee_id"] == "emp-01" and e["date"] == "2026-11-18")
    assert emp01_entry["is_manual_override"] is True
    assert any(t["brand_id"] == "brand-velvetglow" for t in emp01_entry["assigned_tasks"])

    # Manual cell edit: put emp-17 (single-resource ThreadCraft) on WEEKLY_OFF on 2026-11-20 -> flags COVERAGE_GAP
    patch_res = client.patch(
        "/api/roster/entry",
        json={
            "month": DEFAULT_MONTH,
            "date": "2026-11-20",
            "employee_id": "emp-17",
            "status": "WEEKLY_OFF",
            "notes": "Test manual off",
        },
    )
    assert patch_res.status_code == 200
    patched = patch_res.json()
    assert any(
        c["date"] == "2026-11-20" and c["brand_id"] == "brand-threadcraft" and c["severity"] == "critical"
        for c in patched["conflicts"]
    )


def test_simulate_change_single_multi_and_multibrand(client: TestClient):
    client.post("/api/reset")
    # 1. Single-resource brand owner emp-10 (AuraHair) takes emergency leave on 2026-11-23
    sim_single = client.post(
        "/api/roster/simulate-change",
        json={
            "month": DEFAULT_MONTH,
            "change_type": "add_leave",
            "employee_id": "emp-10",
            "start_date": "2026-11-23",
            "end_date": "2026-11-23",
            "leave_type": "emergency_leave",
        },
    )
    assert sim_single.status_code == 200
    s_data = sim_single.json()
    assert len(s_data["new_critical_conflicts"]) >= 1
    slot = next(sl for sl in s_data["impacted_slots"] if sl["brand_id"] == "brand-aurahair")
    assert slot["is_single_resource_brand"] is True
    assert len(slot["backup_candidates"]) >= 1

    # 2. Multi-brand employee emp-29 (HomelyNest + BrewForge) takes leave -> impacts BOTH brands
    sim_multi_brand = client.post(
        "/api/roster/simulate-change",
        json={
            "month": DEFAULT_MONTH,
            "change_type": "add_leave",
            "employee_id": "emp-29",
            "start_date": "2026-11-25",
            "end_date": "2026-11-25",
            "leave_type": "emergency_leave",
        },
    )
    assert sim_multi_brand.status_code == 200
    mb_brands = {sl["brand_id"] for sl in sim_multi_brand.json()["impacted_slots"]}
    assert "brand-homelynest" in mb_brands
    assert "brand-brewforge" in mb_brands

    # 3. Multi-employee brand: emp-14 (one of CS reps on UrbanGear) takes leave on Saturday (min_staffing=1)
    sim_multi = client.post(
        "/api/roster/simulate-change",
        json={
            "month": DEFAULT_MONTH,
            "change_type": "add_leave",
            "employee_id": "emp-14",
            "start_date": "2026-11-21",
            "end_date": "2026-11-21",
            "leave_type": "planned_leave",
        },
    )
    assert sim_multi.status_code == 200
    m_data = sim_multi.json()
    assert len(m_data["resolved_by_remaining_staff"]) >= 1


def test_dynamic_crud_and_overload_detection(client: TestClient):
    # Add a new brand, rule, employee with max_daily_load=1, and 2 assignments -> overload warning
    b_res = client.post("/api/brands", json={"name": "TestBrand X", "pod_id": "pod-alpha", "tier": "standard"})
    assert b_res.status_code == 200
    brand_id = b_res.json()["id"]

    r1 = client.post("/api/rules", json={"brand_id": brand_id, "process_id": "proc-cs", "operating_mode": "except_sundays_and_holidays", "min_staffing": 1})
    r2 = client.post("/api/rules", json={"brand_id": brand_id, "process_id": "proc-acc", "operating_mode": "except_sundays_and_holidays", "min_staffing": 1})
    assert r1.status_code == 200 and r2.status_code == 200

    e_res = client.post("/api/employees", json={"name": "Overload Test", "pod_id": "pod-alpha", "skills": ["CS", "ACC"], "max_daily_load": 1})
    assert e_res.status_code == 200
    emp_id = e_res.json()["id"]

    client.post("/api/assignments", json={"employee_id": emp_id, "brand_id": brand_id, "process_id": "proc-cs"})
    client.post("/api/assignments", json={"employee_id": emp_id, "brand_id": brand_id, "process_id": "proc-acc"})

    roster = client.post("/api/roster/generate", json={"month": "2026-12", "overwrite_manual_overrides": True}).json()
    assert any(c["type"] == "OVERLAP_OR_OVERLOAD" and c["employee_id"] == emp_id for c in roster["conflicts"])

    # Clean up via reset
    assert client.post("/api/reset").status_code == 200


def test_backups_endpoint_and_input_validation(client: TestClient):
    # Backups for VelvetGlow CS on 2026-11-18 (emp-09 on leave)
    b_res = client.get(
        f"/api/roster/{DEFAULT_MONTH}/backups",
        params={"date": "2026-11-18", "brand_id": "brand-velvetglow", "process_id": "proc-cs"},
    )
    assert b_res.status_code == 200
    candidates = b_res.json()
    assert len(candidates) >= 1
    assert all(c["has_required_skill"] is True for c in candidates)

    # Validation checks: malformed month, inverted leave dates, bad foreign key
    assert client.get("/api/roster/2026-13").status_code == 422
    assert client.post(
        "/api/leaves",
        json={"employee_id": "emp-01", "start_date": "2026-11-20", "end_date": "2026-11-18"},
    ).status_code == 422
    assert client.post(
        "/api/brands",
        json={"name": "BadPodBrand", "pod_id": "nonexistent-pod"},
    ).status_code == 400
