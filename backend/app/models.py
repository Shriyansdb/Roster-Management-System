from sqlalchemy import Boolean, ForeignKey, Integer, JSON, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from .database import Base


class Pod(Base):
    __tablename__ = "pods"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    lead_employee_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    description: Mapped[str] = mapped_column(String(500), default="")


class Employee(Base):
    __tablename__ = "employees"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(180), default="")
    role: Mapped[str] = mapped_column(String(32), default="agent")  # agent | pod_lead
    pod_id: Mapped[str] = mapped_column(ForeignKey("pods.id", ondelete="CASCADE"), nullable=False)
    skills: Mapped[list[str]] = mapped_column(JSON, default=list)  # list of process codes
    weekly_off_quota: Mapped[int] = mapped_column(Integer, default=1)  # weekly offs per 7-day window
    preferred_weekly_off_day: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 0=Mon..6=Sun
    max_daily_load: Mapped[int] = mapped_column(Integer, default=4)


class Process(Base):
    __tablename__ = "processes"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(String(500), default="")


class Brand(Base):
    __tablename__ = "brands"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    pod_id: Mapped[str] = mapped_column(ForeignKey("pods.id", ondelete="CASCADE"), nullable=False)
    tier: Mapped[str] = mapped_column(String(32), default="standard")  # standard | enterprise


class BrandProcessRule(Base):
    __tablename__ = "brand_process_rules"
    __table_args__ = (UniqueConstraint("brand_id", "process_id", name="uq_brand_process_rule"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    brand_id: Mapped[str] = mapped_column(ForeignKey("brands.id", ondelete="CASCADE"), nullable=False)
    process_id: Mapped[str] = mapped_column(ForeignKey("processes.id", ondelete="CASCADE"), nullable=False)
    # operating_mode: 365_days | except_holidays | except_sundays_and_holidays | custom_days
    operating_mode: Mapped[str] = mapped_column(String(48), default="except_sundays_and_holidays")
    custom_working_days: Mapped[list[int]] = mapped_column(JSON, default=list)  # 0=Mon..6=Sun
    min_staffing: Mapped[int] = mapped_column(Integer, default=1)
    # day_overrides: {"2026-11-15": 2} or {"weekday:0": 2}
    day_overrides: Mapped[dict[str, int]] = mapped_column(JSON, default=dict)


class Assignment(Base):
    __tablename__ = "assignments"
    __table_args__ = (
        UniqueConstraint("employee_id", "brand_id", "process_id", name="uq_emp_brand_process"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    employee_id: Mapped[str] = mapped_column(ForeignKey("employees.id", ondelete="CASCADE"), nullable=False)
    brand_id: Mapped[str] = mapped_column(ForeignKey("brands.id", ondelete="CASCADE"), nullable=False)
    process_id: Mapped[str] = mapped_column(ForeignKey("processes.id", ondelete="CASCADE"), nullable=False)
    is_primary: Mapped[bool] = mapped_column(Boolean, default=True)


class PublicHoliday(Base):
    __tablename__ = "public_holidays"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    date: Mapped[str] = mapped_column(String(10), unique=True, nullable=False)  # YYYY-MM-DD
    name: Mapped[str] = mapped_column(String(120), nullable=False)


class LeaveRequest(Base):
    __tablename__ = "leave_requests"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    employee_id: Mapped[str] = mapped_column(ForeignKey("employees.id", ondelete="CASCADE"), nullable=False)
    start_date: Mapped[str] = mapped_column(String(10), nullable=False)  # YYYY-MM-DD
    end_date: Mapped[str] = mapped_column(String(10), nullable=False)  # YYYY-MM-DD
    leave_type: Mapped[str] = mapped_column(String(32), default="planned_leave")  # planned_leave | comp_off | emergency_leave
    status: Mapped[str] = mapped_column(String(32), default="approved")  # approved | pending
    reason: Mapped[str] = mapped_column(String(300), default="")


class RosterEntry(Base):
    __tablename__ = "roster_entries"
    __table_args__ = (UniqueConstraint("date", "employee_id", name="uq_roster_date_employee"),)

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    month: Mapped[str] = mapped_column(String(7), index=True, nullable=False)  # YYYY-MM
    date: Mapped[str] = mapped_column(String(10), index=True, nullable=False)  # YYYY-MM-DD
    employee_id: Mapped[str] = mapped_column(ForeignKey("employees.id", ondelete="CASCADE"), nullable=False)
    # status: WORKING | WEEKLY_OFF | PUBLIC_HOLIDAY | PLANNED_LEAVE | COMP_OFF | UNAVAILABLE
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    # assigned_tasks: [{"brand_id": "...", "process_id": "..."}]
    assigned_tasks: Mapped[list[dict[str, str]]] = mapped_column(JSON, default=list)
    is_manual_override: Mapped[bool] = mapped_column(Boolean, default=False)
    notes: Mapped[str] = mapped_column(String(300), default="")
