# Smart Roster Management System

A production-quality roster management system built for a D2C CX & Operations company. It enables scheduling coordinators to generate, visualise, edit, and simulate monthly rosters for 34 employees across 4 pods, 16 brands, and 5 CX processes — with real-time conflict detection and change-impact simulation.

---

## Table of Contents

1. [Features](#features)
2. [Architecture](#architecture)
3. [Data Model](#data-model)
4. [Local Development Setup](#local-development-setup)
5. [Production Deployment (Vercel + Neon Postgres)](#production-deployment)
6. [Running Tests](#running-tests)
7. [Sample Dataset](#sample-dataset)
8. [Tell Us How You Think — Q&A](#tell-us-how-you-think)

---

## Features

| Category | Capability |
|---|---|
| **Roster Generation** | Deterministic 3-phase constraint solver (hard → weekly-off → task-mapping) |
| **Conflict Detection** | 5 conflict types: `COVERAGE_GAP`, `INSUFFICIENT_STAFFING`, `LEAVE_COVERAGE_CONFLICT`, `OVERLAP_OR_OVERLOAD`, `PREFERENCE_VIOLATION` |
| **Change Impact Simulation** | Simulate sudden leave / rule change → see affected slots + ranked backup options |
| **Inline Cell Editing** | Click any roster cell → edit status, tasks, manager note; triggers live re-validation |
| **5 Stakeholder Views** | Company-Wide matrix, Pod-Wise, Brand-Wise, Process-Wise, Employee-Wise |
| **Config CRUD** | Manage employees, brands+rules, assignments, leaves, holidays, pods from the UI |
| **CSV Export** | One-click export of the full monthly roster grid |
| **Summary KPIs** | Coverage %, critical conflict count, preference overrides, operational scope |

---

## Architecture

```
d:\Portfolio website\
├── backend/                    # Python 3.12 · FastAPI · SQLAlchemy 2
│   ├── app/
│   │   ├── main.py             # FastAPI app, all REST endpoints, lifespan seeder
│   │   ├── models.py           # SQLAlchemy ORM models (9 tables)
│   │   ├── schemas.py          # Pydantic v2 request/response schemas
│   │   ├── database.py         # Engine factory (SQLite dev / PostgreSQL prod)
│   │   ├── seed.py             # 34 employees, 16 brands, pre-seeded conflicts
│   │   └── engine/
│   │       ├── calendar.py     # Operating-mode calendar helpers
│   │       ├── scheduler.py    # 3-phase roster generator
│   │       ├── validator.py    # Conflict detection engine
│   │       └── change_impact.py# Change simulator + backup recommender
│   └── tests/
│       └── test_engine_and_api.py  # 8 pytest tests (all passing)
│
├── frontend/                   # React 19 · TypeScript · Vite · Tailwind CSS v4
│   └── src/
│       ├── App.tsx             # Main shell, 6 tabs, all modals wired
│       ├── api.ts              # Typed API client
│       ├── types.ts            # TypeScript interfaces
│       ├── components/
│       │   ├── SummaryKpis.tsx       # 4 KPI cards
│       │   ├── ConflictDrawer.tsx    # Side drawer with backup finder
│       │   ├── CellEditModal.tsx     # Inline cell editor
│       │   ├── ChangeSimulatorModal.tsx  # Change impact simulator
│       │   ├── ConfigPanel.tsx       # 6-subtab CRUD panel
│       │   └── views/
│       │       ├── RosterMatrixGrid.tsx  # Monthly employee×day grid
│       │       ├── BrandWiseView.tsx     # Brand coverage heat bars
│       │       ├── ProcessWiseView.tsx   # Actual vs required staffing
│       │       └── EmployeeWiseView.tsx  # Per-employee calendar
│       └── utils/rosterHelpers.ts    # CSV export, date helpers
│
├── api/index.py                # Vercel Python serverless entry point
├── vercel.json                 # Route /api/* → Python, everything else → frontend/dist
├── requirements.txt            # Mirrors backend/requirements.txt
└── .env.example                # Environment variable documentation
```

### Request Flow

```
Browser → Vite dev proxy → FastAPI (uvicorn)
                                ↓
              SQLAlchemy ORM → SQLite (dev) / PostgreSQL (prod)
                                ↓
              engine/scheduler  → generate_monthly_roster()
              engine/validator  → run_validation()
              engine/change_impact → simulate_change()
```

---

## Data Model

```
Pod ──< Employee >──< Assignment >── Brand ──< BrandProcessRule >── Process
                                              ↑
                              LeaveRequest ──< Employee
                              PublicHoliday (global)
                              RosterEntry (month × employee × date)
```

| Table | Key Fields |
|---|---|
| `pod` | id, name, lead_employee_id |
| `employee` | id, name, pod_id, role, skills[], weekly_off_quota, preferred_weekly_off_day |
| `process` | id, code (CS/ACC/RET/NDR/VIP), name |
| `brand` | id, name, pod_id, tier (standard/enterprise) |
| `brand_process_rule` | brand_id, process_id, operating_mode, min_staffing, day_overrides{} |
| `assignment` | employee_id, brand_id, process_id, is_primary |
| `leave_request` | employee_id, start_date, end_date, leave_type, status |
| `public_holiday` | date, name |
| `roster_entry` | month, date, employee_id, status, assigned_tasks[], is_manual_override |

---

## Local Development Setup

### Prerequisites

- Python 3.11+ and `pip`
- Node.js 20+ and `npm`

### Backend

```bash
cd backend
python -m venv .venv

# Windows
.venv\Scripts\activate

# macOS/Linux
source .venv/bin/activate

pip install -r requirements.txt

# Start the API server (auto-seeds the SQLite DB on first run)
uvicorn app.main:app --reload --port 8000
```

The API is now available at `http://localhost:8000`. Interactive docs at `http://localhost:8000/docs`.

> **Note:** With no `DATABASE_URL` set, the app auto-creates `roster.db` (SQLite) in the backend directory. No database installation needed for local development.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

The UI opens at `http://localhost:5173`. API calls are proxied to `http://localhost:8000` via the Vite dev proxy configured in `vite.config.ts`.

### Environment Variables

| Variable | Description | Default |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string (e.g. `postgresql://user:pass@host/db`) | SQLite auto-created |

Copy `.env.example` to `.env` and fill in values for production.

---

## Production Deployment

### Vercel + Neon (or Supabase) PostgreSQL

1. **Create a Postgres database** on [Neon](https://neon.tech) or [Supabase](https://supabase.com). Copy the connection string.

2. **Push to GitHub** and import the repository to Vercel.

3. **Set environment variables** in Vercel project settings:
   ```
   DATABASE_URL = postgresql+psycopg://user:pass@host/db
   ```

4. **Deploy.** Vercel uses `vercel.json` to route:
   - `/api/*` → `api/index.py` (Python serverless function)
   - `/*` → `frontend/dist` (static React build, produced by Vite)

> **Build command:** `npm run build --prefix frontend`  
> **Output directory:** `frontend/dist`

The first API request will seed the database automatically via the FastAPI lifespan event.

---

## Running Tests

### Backend (pytest)

```bash
cd backend
.venv\Scripts\activate      # Windows
# or: source .venv/bin/activate

python -m pytest tests -v
```

Expected output:
```
test_calendar_operating_modes PASSED
test_sample_dataset_scale_and_structure PASSED
test_roster_generation_and_conflict_detection PASSED
test_hard_constraints_override_soft_preferences PASSED
test_manual_edit_preservation_and_backup_resolution PASSED
test_simulate_change_single_multi_and_multibrand PASSED
test_dynamic_crud_and_overload_detection PASSED
test_backups_endpoint_and_input_validation PASSED

8 passed in ~2s
```

### Frontend (TypeScript strict build)

```bash
cd frontend
npm run build      # runs: tsc -b && vite build
```

Zero TypeScript errors; output in `frontend/dist/`.

---

## Sample Dataset

The system seeds the following on first run:

| Entity | Count | Notes |
|---|---|---|
| Pods | 4 | Alpha (Beauty), Beta (Apparel), Gamma (Health), Delta (Home & Electronics) |
| Employees | 34 | 4 Pod Leads + 30 Specialists |
| Brands | 16 | 13 single-resource + 3 multi-resource (enterprise tier) |
| Processes | 5 | CS, ACC, RET, NDR, VIP |
| Brand-Process Rules | 29 | Mix of `365_days`, `except_holidays`, `except_sundays_and_holidays` |
| Public Holidays | 3 | Diwali (Nov 8), Guru Nanak Jayanti (Nov 24), Christmas (Dec 25) |
| Pre-seeded Leaves | 3 | Triggers visible conflicts in Nov 2026 |

**Notable multi-resource scenarios:**

- **LuxeSkin Beauty** — 3 employees each own a separate process (CS=365_days, ACC=except_holidays, NDR=except_sundays_and_holidays), demonstrating mixed operating calendars within one brand.
- **UrbanGear Athletics** — 2 employees share CS with `min_staffing=2` on weekdays (Mon–Wed override), 1 employee handles RET+NDR. A leave on either CS agent degrades below threshold and triggers `INSUFFICIENT_STAFFING`.
- **PureBotanics** — 2 employees split across CS, ACC, RET; emp-32 provides secondary backup on RET.
- **Yash Agarwal (emp-29)** — Owns two single-resource brands (HomelyNest + BrewForge). A single leave creates cascading coverage gaps across both brands simultaneously.

**Pre-seeded conflicts to explore:**

| Conflict | Employee | Dates | Type |
|---|---|---|---|
| Divya Menon on leave | emp-09 (VelvetGlow sole owner) | Nov 18–19 | `LEAVE_COVERAGE_CONFLICT` → `COVERAGE_GAP` |
| Riya Deshmukh comp-off | emp-13 (UrbanGear CS, min_staff=2 on weekdays) | Nov 12 | `INSUFFICIENT_STAFFING` |
| Aarav Choudhary leave | emp-21 (PureBotanics CS) | Nov 26–27 | `LEAVE_COVERAGE_CONFLICT` |

---

## Tell Us How You Think

### Q1 — How do you distinguish a brand/process's operating calendar from an employee's personal schedule?

The system maintains a strict separation between **brand-process operating rules** and **employee roster status**:

- Each `BrandProcessRule` record defines _when a brand's process operates_ via `operating_mode` (one of `365_days`, `except_holidays`, `except_sundays_and_holidays`, or `custom`) plus optional `day_overrides` (e.g. `weekday:0 → min_staff=2`). This is a property of the _business_, not of any person.
- An employee's daily `RosterEntry.status` (WORKING, WEEKLY_OFF, PLANNED_LEAVE, etc.) is derived by the scheduler in a separate phase. The scheduler first asks: "Does this employee have an approved leave?" → then: "Do any of their assigned brand-processes operate today?" → only then does it mark them as WORKING.
- The validator then cross-references the two: for every operating day of a brand-process, it checks whether _enough assigned employees_ (per `min_staffing`) are in WORKING status. A mismatch triggers a conflict — without ever confusing the brand's calendar with the employee's calendar.

This two-layer design means that a 365-day CS process and an except-sundays NDR process on the _same brand_ can be handled by two different employees on completely independent schedules, and each is validated correctly.

---

### Q2 — How do you handle single-resource vs. multi-resource brand scenarios?

The `Assignment` table is the bridge: an employee is linked to a brand and a process. The count of assignments to a given (brand_id, process_id) pair determines whether it is single- or multi-resource:

- **Single-resource:** Exactly one primary employee owns all processes for a brand. Any absence means zero coverage — triggering a `COVERAGE_GAP` or `LEAVE_COVERAGE_CONFLICT` immediately.
- **Multi-resource:** Two or more employees are assigned to the same (brand, process). The validator checks whether the working count ≥ `min_staffing`. If `min_staffing=2` and one employee is on leave, the other covers as long as `working_count ≥ 2` — no conflict. If `working_count` drops below `min_staffing`, an `INSUFFICIENT_STAFFING` conflict fires.
- **Multi-process split:** One brand can have different employees per process (e.g. LuxeSkin: emp-05→CS, emp-06→ACC, emp-07→NDR). Each process is validated independently.

The roster engine and validator are entirely data-driven: no hard-coded brand types. The same code handles all three patterns correctly, determined solely by the assignment records in the database.

---

### Q3 — How do you detect and explain conflicts?

The validator (`engine/validator.py`) runs a **coverage matrix scan** over every operating day for every (brand, process) rule:

1. **For each `BrandProcessRule`:** Enumerate every date in the month where the brand-process is operating.
2. **For each such date:** Count how many assigned employees are in WORKING status.
3. **Compare to `min_staffing`** (adjusted by `day_overrides` for that day):
   - `working_count == 0` → `COVERAGE_GAP` (critical — nobody is there)
   - `0 < working_count < required` → `INSUFFICIENT_STAFFING` (critical — understaffed)
   - Any approved leave on a date where the brand-process operates and `working_count < required` → additionally tagged as `LEAVE_COVERAGE_CONFLICT` (warning)
   - An employee with assigned tasks who is simultaneously marked WEEKLY_OFF → `OVERLAP_OR_OVERLOAD` (warning)
   - Employee on leave on their `preferred_weekly_off_day` without compensation → `PREFERENCE_VIOLATION` (info)

Each conflict object carries: `type`, `severity`, `brand_id`, `process_id`, `employee_id` (if applicable), `date`, and a human-readable `message`. The frontend groups these by severity into Critical / Warning / Preference tabs in the ConflictDrawer.

---

### Q4 — How do you handle hard constraints vs. soft preferences?

The scheduler uses a **strict phase ordering** that naturally enforces priority:

**Phase 1 — Hard constraints (non-negotiable):**
- Approved leaves (PLANNED_LEAVE, COMP_OFF, UNAVAILABLE) are written first and cannot be overridden.
- Public holidays: if _all_ of an employee's assigned brand-processes are closed on a holiday, they are marked PUBLIC_HOLIDAY. If even one process runs on the holiday (e.g. `365_days`), they remain WORKING.
- Existing manual overrides (cells edited by a manager) are preserved verbatim — `is_manual_override=True` entries are locked from regeneration.

**Phase 2 — Soft preferences (best-effort):**
Weekly off allocation scores candidate days using a priority function:
```
score = preferred_day_match × 100 + is_weekend × 25 + staffing_surplus × 10
```
- If the employee's `preferred_weekly_off_day` matches the candidate date's weekday, it scores +100.
- Weekend off gets +25 (minus a fatigue penalty for repeated weekend offs: `−15 × weekend_offs_already_given`).
- Days with higher staffing surplus (more people available to cover) score higher.

The scheduler then picks the **highest-scoring feasible day** — but only if `can_take_weekly_off()` returns True (i.e. every assigned brand-process still meets `min_staffing` after removing this employee). If no feasible day exists in a window, the off is simply skipped for that week — the employee works through — and the validator records a `PREFERENCE_VIOLATION`.

This architecture guarantees that hard constraints are never violated by preference logic, because phase 2 only runs after phase 1 has locked all non-negotiable statuses.

---

### Q5 — How do you evaluate change impact (sudden leave / rule change)?

The change impact simulator (`engine/change_impact.py`) runs a **fresh validation pass on a modified in-memory snapshot** of the roster — no database writes occur during simulation:

1. The caller sends a `SimulateChangeRequest` specifying either:
   - **Sudden leave:** An employee, a date range, and a leave type (PLANNED_LEAVE / COMP_OFF / UNAVAILABLE).
   - **Rule change:** A brand-process rule modification (new `operating_mode`, `min_staffing`, or `day_overrides`).

2. The engine clones the relevant roster entries and applies the change to the copy (overriding statuses or rule parameters in memory).

3. It runs the validator on both the **original** and **modified** snapshots, then diffs the conflict sets.

4. It returns:
   - `affected_slots`: every (brand, process, date) tuple where coverage changed.
   - `new_conflicts`: conflicts that exist in the modified state but not the original.
   - `resolved_conflicts`: conflicts that disappear after the change.
   - `backup_recommendations`: for each newly uncovered slot, a ranked list of available employees (see Q6).

5. The `/api/roster/apply-backup` endpoint then writes the chosen backup's assignment as a manual override — transitioning the simulated change into a real roster edit.

This design lets managers freely explore "what-if" scenarios during the planning phase, see the blast radius of a sudden leave, and pick a resolution — all without touching live data until they confirm.

---

### Q6 — How do you recommend backup resources?

For each uncovered (brand, process, date) slot, `find_backups_for_slot()` searches for the best available substitutes using a **multi-criteria ranking**:

**Eligibility filters (hard gates):**
- Employee must be in WORKING status on that date (not on leave, not on weekly off).
- Employee must have the required process in their `skills[]` list.
- Employee must be in the same pod as the brand (pod affinity — avoids cross-pod disruption).

**Ranking criteria (soft preferences, combined into a score):**
| Criterion | Weight | Rationale |
|---|---|---|
| Already assigned to that brand | +50 | Zero ramp-up; knows the brand's workflows |
| Has the process as a primary assignment | +30 | Stronger expertise; not just cross-trained |
| Lower current daily task count | +20 − tasks | Avoids overloading busy agents |
| Skills overlap with the brand's other processes | +5 per extra skill | Future-proofs against further absences |

The result is a ranked list of `BackupRecommendation` objects, each carrying the employee's id, name, score, current task count, and explanation string — displayed in the UI's ConflictDrawer and ChangeSimulatorModal so the manager can apply with one click.

For single-resource brands with no pod-eligible candidates (e.g. all pod members are also on leave), the system returns an empty backup list and flags the slot as `COVERAGE_GAP` — the manager must manually resolve it, possibly by cross-pod reallocation or bringing in a freelancer.

---

### Q7 — How would you scale this for 500+ employees?

The current architecture is intentionally modular; the following changes would handle 500+ employees across 100+ brands without redesigning the core logic:

**Data layer:**
- Replace SQLite with PostgreSQL (already supported — just set `DATABASE_URL`). Add indexes on `(employee_id, date)`, `(brand_id, process_id)`, and `(month, date)` on `roster_entry`.
- Partition `roster_entry` by `month` (PostgreSQL table partitioning or TimescaleDB hypertable) so each month's query touches only 1/N of the data.
- Use a read replica for all GET endpoints (roster views, conflict reads); writes go to the primary.

**Scheduler:**
- The current O(E × D × B × P) scheduler (employees × dates × brands × processes) completes in <100ms for 34 employees. At 500 employees it would still be <2s — acceptable for a background job.
- For real-time use, pre-compute and cache the roster in Redis on generation; invalidate only the affected employee rows on a manual override or leave approval.
- Parallelise generation with `asyncio.gather` or Celery tasks per pod — each pod's roster is independent.

**API & frontend:**
- Add pagination to `/api/roster/{month}` (cursor-based, keyed on `employee_id`).
- Replace the full-month grid download with a virtual scroll / windowed table (e.g. TanStack Virtual) so the browser renders only visible rows.
- Push conflict updates via WebSocket or Server-Sent Events instead of polling.

**Validation:**
- The validator's coverage matrix scan is O(B × P × D) — independent of employee count. It stays fast.
- Run validation asynchronously on a background worker (Celery + Redis); publish results to the client via WebSocket.

**Multi-tenancy:**
- Add an `organisation_id` foreign key to every table and filter all queries by it. Use Row-Level Security in PostgreSQL for strong tenant isolation.
- Each organisation gets its own seeded dataset, holiday calendar, and configuration panel.

---

### Q8 — What would you improve given more time?

**1. Drag-and-drop roster editing**  
The current cell-click modal works well for single edits. A drag-and-drop interface (e.g. with `@dnd-kit/core`) would let managers move entire blocks of assignments visually — far faster for bulk re-planning after a sudden leave wave.

**2. Automated conflict resolution suggestions**  
Right now, backups are _recommended_ but the manager must apply them manually. With more time, I'd add a one-click "Auto-resolve all critical conflicts" button that runs a greedy assignment pass: pick the top-ranked backup for each unresolved slot in conflict-severity order, apply them all in a single transaction, and show a diff summary.

**3. Historical analytics and shift-pattern learning**  
Store past rosters and use them to: (a) detect which employees consistently get sub-optimal weekly offs, (b) surface burnout risk (employees with low off-day scores over 3+ consecutive months), and (c) learn preferred backup pairings from past manager choices.

**4. Mobile-responsive UI**  
The current grid is built for desktop/tablet. A mobile layout (collapsed to a list view or horizontal swipe cards) would let team leads check and approve rosters from their phones.

**5. Leave request workflow**  
Currently leaves are managed via the Config panel (admin-only CRUD). A proper employee self-service leave request flow — with manager approval, notifications, and automatic re-validation on approval — would close the loop without requiring admin intervention for every leave.

**6. Rule conflict detection at configuration time**  
If a manager sets `min_staffing=3` for a brand-process that has only 2 assigned employees, the system will always generate conflicts. I'd add a pre-flight check in the Config panel that warns about structurally impossible configurations before they're saved.

**7. Full test coverage with factory fixtures**  
The current 8 tests cover the core engine paths thoroughly, but a `pytest` factory (using `pytest-factory-boy` or Hypothesis) would let us property-test the scheduler with randomly generated employee counts, pod sizes, and operating modes — catching edge cases like a 1-day month, all employees on leave simultaneously, or a brand with zero assignments.

**8. OAuth and role-based access control**  
Production deployments need authentication. I'd add FastAPI + OAuth2 (via Google Workspace SSO common in D2C ops teams), with three roles: `viewer` (read-only roster), `manager` (edit, approve backups), and `admin` (full Config panel). Each row in the API would be scoped to the user's pod by default.
