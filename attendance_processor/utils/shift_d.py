"""
Shift-D Attendance page.

Runs the site's "Shift D Weekly Attendance Report" (a Script Report kept in
the database, so HR can keep editing it) and returns its rows in a shape the
desk page can render.

Who can see it:
  * System Managers: every Shift-D employee.
  * Employees on Shift-D: only their own attendance.
  * Everyone else: no access.

An employee is "on Shift-D" when their Employee record has default shift
Shift-D, or they have a submitted, active Shift Assignment for Shift-D that
covers today.
"""

import frappe
from frappe import _
from frappe.utils import getdate, nowdate, strip_html

SHIFT = "Shift-D"
REPORT = "Shift D Weekly Attendance Report"


def _shift_d_employees():
	"""Active employees currently on Shift-D: {employee: employee_name}."""
	out = {
		e.name: e.employee_name
		for e in frappe.get_all(
			"Employee",
			filters={"default_shift": SHIFT, "status": "Active"},
			fields=["name", "employee_name"],
		)
	}

	today = nowdate()
	rows = frappe.db.sql(
		"""
		SELECT sa.employee, sa.employee_name
		FROM `tabShift Assignment` sa
		JOIN `tabEmployee` e ON e.name = sa.employee AND e.status = 'Active'
		WHERE sa.shift_type = %(shift)s
		  AND sa.docstatus = 1
		  AND sa.status = 'Active'
		  AND sa.start_date <= %(today)s
		  AND (sa.end_date IS NULL OR sa.end_date >= %(today)s)
		""",
		{"shift": SHIFT, "today": today},
		as_dict=True,
	)
	for r in rows:
		out.setdefault(r.employee, r.employee_name)
	return out


def _access():
	"""What the current user may see on the Shift-D page."""
	shift_d = _shift_d_employees()

	if "System Manager" in frappe.get_roles():
		return {
			"allowed": True,
			"all": True,
			"employees": [{"employee": k, "employee_name": v} for k, v in sorted(shift_d.items())],
		}

	own = frappe.get_all(
		"Employee", filters={"user_id": frappe.session.user, "status": "Active"}, pluck="name"
	)
	mine = [e for e in own if e in shift_d]
	return {
		"allowed": bool(mine),
		"all": False,
		"employees": [{"employee": e, "employee_name": shift_d[e]} for e in mine],
	}


@frappe.whitelist()
def get_shift_d_access():
	"""Used by the home page (card visibility) and the Shift-D page."""
	return _access()


@frappe.whitelist()
def get_shift_d_attendance(from_date, to_date, employee=None):
	"""
	Run the Shift-D report for the period and return
	{ days: [...], weeks: [...], summary: {...} }.

	Non-System Managers always get their own employee only, whatever they pass.
	"""
	access = _access()
	if not access["allowed"]:
		frappe.throw(_("Only Shift-D employees and System Managers can view this page."), frappe.PermissionError)

	if getdate(from_date) > getdate(to_date):
		frappe.throw(_("From date must be on or before To date."))

	allowed_ids = [e["employee"] for e in access["employees"]]
	if access["all"]:
		if employee and employee not in allowed_ids:
			frappe.throw(_("{0} is not a Shift-D employee.").format(employee))
		targets = [employee] if employee else allowed_ids
	else:
		targets = allowed_ids if not employee or employee not in allowed_ids else [employee]

	if not targets:
		return {"days": [], "weeks": [], "summary": _summary([], [])}

	report = frappe.get_doc("Report", REPORT)
	if report.disabled:
		frappe.throw(_("The report {0} is disabled.").format(REPORT))

	days, weeks = [], []
	for emp in targets:
		res = report.execute_script_report(
			{"from_date": str(getdate(from_date)), "to_date": str(getdate(to_date)), "employee": emp}
		)
		rows = res[1] if isinstance(res, (list, tuple)) and len(res) > 1 else []
		for r in rows or []:
			r = frappe._dict(r)
			if r.employee != emp:
				continue
			label = strip_html(r.week_label or "").strip()
			if "Total" in label:
				covered_text = strip_html(r.covered or "")
				weeks.append(
					{
						"employee": r.employee,
						"employee_name": r.employee_name,
						"week": label.replace(" - Total", ""),
						"total_hours": float(r.total_hours or 0),
						"target_hours": float(r.target_hours or 0),
						"covered": "Not Covered" not in covered_text,
					}
				)
			else:
				days.append(
					{
						"employee": r.employee,
						"employee_name": r.employee_name,
						"date": str(r.date) if r.date else None,
						"day": r.day,
						"month": r.month,
						"week": label,
						"first_checkin": _hms(r.first_checkin),
						"last_checkout": _hms(r.last_checkout),
						"daily_hours": float(r.daily_hours or 0),
					}
				)

	return {"days": days, "weeks": weeks, "summary": _summary(days, weeks)}


def _hms(value):
	"""'07:51:07.000000' -> '07:51:07'."""
	return str(value).split(".")[0] if value else ""


def _summary(days, weeks):
	return {
		"employees": len({d["employee"] for d in days} | {w["employee"] for w in weeks}),
		"days_worked": len(days),
		"total_hours": round(sum(d["daily_hours"] for d in days), 2),
		"weeks": len(weeks),
		"weeks_not_covered": sum(1 for w in weeks if not w["covered"]),
	}
