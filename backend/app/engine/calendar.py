from calendar import monthrange
from datetime import date


def parse_date(date_str: str) -> date:
    return date.fromisoformat(date_str)


def get_month_dates(month: str) -> list[str]:
    year_s, month_s = month.split("-")
    year, mon = int(year_s), int(month_s)
    num_days = monthrange(year, mon)[1]
    return [f"{year:04d}-{mon:02d}-{day:02d}" for day in range(1, num_days + 1)]


def is_brand_process_operating_day(
    operating_mode: str,
    custom_working_days: list[int] | None,
    date_str: str,
    holiday_dates: set[str],
) -> bool:
    """Return True if a brand-process pair requires operations on date_str."""
    d = parse_date(date_str)
    weekday = d.weekday()  # 0=Mon .. 6=Sun

    if operating_mode == "365_days":
        return True
    if operating_mode == "except_holidays":
        return date_str not in holiday_dates
    if operating_mode == "except_sundays_and_holidays":
        return weekday != 6 and date_str not in holiday_dates
    if operating_mode == "custom_days":
        allowed = set(custom_working_days or [])
        return weekday in allowed and date_str not in holiday_dates
    return True


def get_required_staff_count(
    operating_mode: str,
    custom_working_days: list[int] | None,
    min_staffing: int,
    day_overrides: dict[str, int] | None,
    date_str: str,
    holiday_dates: set[str],
) -> int:
    """Return required headcount for a brand-process on date_str (0 if closed)."""
    if not is_brand_process_operating_day(operating_mode, custom_working_days, date_str, holiday_dates):
        return 0
    overrides = day_overrides or {}
    if date_str in overrides:
        return max(0, int(overrides[date_str]))
    weekday_key = f"weekday:{parse_date(date_str).weekday()}"
    if weekday_key in overrides:
        return max(0, int(overrides[weekday_key]))
    return max(0, int(min_staffing))
