"""My Checkout Time: when the logged-in employee may leave today.

The rules are the ones of the "Check my Checkout Time Script" client script on
the Check My Checkout Time doctype, moved to the server so every employee can
see their own times without being able to create or save anything:

- Normal checkout: shift end adjusted for an early or late (within grace) arrival.
- Short leave checkout: the afternoon short leave start, adjusted the same way.
- Half day checkout: shift start + the absent threshold (+ adjustment).

Employees see only their own times. A System Manager or HR Manager may also
look up any other employee.
"""

import datetime
import math

import frappe
from frappe import _
from frappe.utils import getdate, get_datetime

MANAGER_ROLES = ("System Manager", "HR Manager")
EMPLOYEE_FIELDS = ["name", "employee_name", "default_shift"]

SHIFT_FIELDS = (
	"name", "start_time", "end_time", "late_entry_grace_period", "early_exit_grace_period",
	"custom_last_start_time", "custom_morning_short_leave_end_time",
	"custom_afternoon_short_leave_start_time", "working_hours_threshold_for_absent",
	"working_hours_threshold_for_half_day", "custom_adjustment_threshold_for_absent",
	"custom_adjustment_threshold_for_half_day",
)


# ── pure helpers (same arithmetic as the client script) ──────────────────────

def time_to_decimal(value):
	"""A Time value (timedelta, time or 'HH:MM:SS') as decimal hours; empty is 0."""
	if value in (None, ""):
		return 0
	if isinstance(value, datetime.timedelta):
		total = int(value.total_seconds())
		return total // 3600 + (total % 3600 // 60) / 60 + (total % 60) / 3600
	if isinstance(value, datetime.time):
		return value.hour + value.minute / 60 + value.second / 3600
	parts = str(value).split(":")
	nums = [int(float(p or 0)) for p in parts] + [0, 0, 0]
	return nums[0] + nums[1] / 60 + nums[2] / 3600


def decimal_to_time(hours):
	"""Decimal hours as 'HH:MM:00', leftover seconds rounding the minute up."""
	if hours < 0:
		hours = 0
	if hours >= 24:
		hours = hours % 24
	h = math.floor(hours)
	minutes_float = (hours - h) * 60
	m = math.floor(minutes_float)
	seconds_float = (minutes_float - m) * 60
	if _js_round(seconds_float) > 0:
		m += 1
		if m == 60:
			m = 0
			h += 1
			if h == 24:
				h = 0
	return f"{h:02d}:{m:02d}:00"


def _js_round(x):
	return math.floor(x + 0.5)


def _num(value):
	return float(value or 0)


def calculate(checkin, shift):
	"""Checkout times for an earliest check-in (datetime) on a shift (dict).

	Returns {"normal", "short_leave", "half_day", "notes"}; a time is None when
	that checkout does not apply.
	"""
	notes = []
	t = get_datetime(checkin).replace(second=0, microsecond=0)
	checkin_time = t.hour + t.minute / 60

	shift_start = time_to_decimal(shift.get("start_time"))
	shift_end = time_to_decimal(shift.get("end_time"))
	morning_sl_end = time_to_decimal(shift.get("custom_morning_short_leave_end_time"))
	afternoon_sl_start = time_to_decimal(shift.get("custom_afternoon_short_leave_start_time"))
	last_start = time_to_decimal(shift.get("custom_last_start_time"))
	late_grace = _num(shift.get("late_entry_grace_period")) / 60
	early_grace = _num(shift.get("early_exit_grace_period")) / 60

	absent_threshold = _num(shift.get("working_hours_threshold_for_absent"))
	if _num(shift.get("custom_adjustment_threshold_for_absent")) > 0:
		absent_threshold += _num(shift.get("custom_adjustment_threshold_for_absent")) / 60

	# Normal checkout
	normal = None
	if 0 < checkin_time <= shift_start - 0.25:
		normal = shift_end - early_grace
	elif shift_start - 0.25 < checkin_time <= shift_start:
		extra = checkin_time - shift_start + 0.25
		normal = (shift_end - early_grace) + extra
	elif shift_start < checkin_time <= shift_start + late_grace:
		normal = shift_end + (checkin_time - shift_start)
	elif shift_start + late_grace < checkin_time < last_start:
		normal = shift_end
	elif last_start <= checkin_time <= last_start + 0.25:
		normal = checkin_time + absent_threshold
	else:
		notes.append(_("Your check-in time is too late for a normal checkout: the day counts as absent."))

	# Half day checkout
	half_day = None
	if checkin_time <= shift_start:
		half_day = shift_start + absent_threshold
	elif shift_start < checkin_time <= shift_start + late_grace:
		half_day = shift_start + absent_threshold + (checkin_time - shift_start)
	elif shift_start + late_grace < checkin_time < last_start:
		half_day = checkin_time + 4
	elif last_start <= checkin_time <= last_start + 0.25:
		half_day = checkin_time + 3.5
	else:
		notes.append(_("Half day is not applicable for this check-in time."))

	# Short leave checkout
	short_leave = None
	if shift_start + late_grace < checkin_time <= morning_sl_end:
		notes.append(_("You arrived within the morning short leave period, so no afternoon short leave applies."))
	elif checkin_time <= shift_start:
		short_leave = afternoon_sl_start
	elif shift_start < checkin_time <= shift_start + late_grace:
		short_leave = afternoon_sl_start + (checkin_time - shift_start)

	fmt = lambda v: decimal_to_time(v) if v is not None else None  # noqa: E731
	return {"normal": fmt(normal), "short_leave": fmt(short_leave), "half_day": fmt(half_day), "notes": notes}


# ── data ─────────────────────────────────────────────────────────────────────

def _employee_for(user):
	return frappe.db.get_value(
		"Employee", {"user_id": user, "status": "Active"}, EMPLOYEE_FIELDS, as_dict=True,
	) or frappe.db.get_value("Employee", {"user_id": user}, EMPLOYEE_FIELDS, as_dict=True)


def is_manager(user=None):
	"""System Manager or HR Manager: may see any employee's checkout times."""
	return bool(set(frappe.get_roles(user or frappe.session.user)) & set(MANAGER_ROLES))


def _shift_for(employee, date):
	"""The shift on that date: a submitted active Shift Assignment, else the default shift."""
	rows = frappe.get_all(
		"Shift Assignment",
		filters={"employee": employee.name, "docstatus": 1, "status": "Active", "start_date": ["<=", date]},
		or_filters=[["end_date", "is", "not set"], ["end_date", ">=", date]],
		fields=["shift_type"], order_by="start_date desc", limit=1,
	)
	name = rows[0].shift_type if rows else employee.default_shift
	if not name:
		return None
	return frappe.db.get_value("Shift Type", name, list(SHIFT_FIELDS), as_dict=True)


def _earliest_checkin(employee, date):
	rows = frappe.get_all(
		"Employee Checkin",
		filters={"employee": employee, "time": ["between", [f"{date} 00:00:00", f"{date} 23:59:59"]]},
		fields=["time"], order_by="time asc", limit=1,
	)
	return rows[0].time if rows else None


@frappe.whitelist()
def get_my_checkout_times(date=None, employee=None):
	"""Checkout times for a date (default today). Read only.

	Without `employee`: the logged-in user's own Employee record. With another
	employee: only for a System Manager or HR Manager.
	"""
	user = frappe.session.user
	if user == "Guest":
		frappe.throw(_("Please log in."), frappe.PermissionError)
	date = getdate(date) if date else getdate()
	manager = is_manager(user)

	own = _employee_for(user)
	if employee and not (own and own.name == employee):
		if not manager:
			frappe.throw(_("You can only see your own checkout times."), frappe.PermissionError)
		target = frappe.db.get_value("Employee", employee, EMPLOYEE_FIELDS, as_dict=True)
		if not target:
			frappe.throw(_("Employee {0} not found.").format(employee))
	else:
		target = own
	employee = target
	if not employee:
		return {"status": "no_employee", "date": str(date), "is_manager": manager}

	shift = _shift_for(employee, date)
	out = {
		"is_manager": manager,
		"own": bool(own and own.name == employee.name),
		"date": str(date),
		"employee": employee.name,
		"employee_name": employee.employee_name,
		"shift": shift.name if shift else None,
		"shift_start": decimal_to_time(time_to_decimal(shift.start_time)) if shift else None,
		"shift_end": decimal_to_time(time_to_decimal(shift.end_time)) if shift else None,
		"checkin": None, "normal": None, "short_leave": None, "half_day": None, "notes": [],
	}
	if not shift:
		out["status"] = "no_shift"
		return out

	checkin = _earliest_checkin(employee.name, date)
	if not checkin:
		out["status"] = "no_checkin"
		return out

	out["checkin"] = get_datetime(checkin).strftime("%H:%M")
	out.update(calculate(checkin, shift))
	out["status"] = "ok"
	return out
