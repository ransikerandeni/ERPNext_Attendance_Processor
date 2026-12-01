// ─────────────────────────────────────────────────────────────────────────────
// Attendance form — "Apply" hand-off from the Attendance Summary Report.
//
// The report links to /desk/attendance/<name>?ap_apply=<issue key>. When the
// Attendance form opens with that parameter, this script runs the same flow
// the user would by hand: it waits for the form's own button (added by the
// Attendance client scripts) and clicks it, so the application form opens
// prefilled from this attendance record exactly as it does today.
//
// Leave Application has no button on the Attendance form, so that one opens a
// new Leave Application prefilled with the employee and the attendance date.
// ─────────────────────────────────────────────────────────────────────────────

(function () {
	var PARAM = "ap_apply";
	var WAIT_MS = 10000; // client-script buttons appear after async lookups
	var POLL_MS = 150;

	var FLOWS = {
		missed_attendance_request: {
			doctype: "Missed Attendance Request",
			button: "Create Missed Attendance Request",
		},
		short_leave_application: {
			doctype: "Short Leave Application",
			button: "Create Short Leave",
		},
		two_late_to_half_day: {
			doctype: "Two Late Attendance To One Half Day",
			button: "Mark as Two Late Attendance to One Half Day",
		},
		leave_application: {
			doctype: "Leave Application",
			run: open_leave_application,
		},
	};

	// Pending Leave Application prefill, consumed by the Leave Application form.
	var pending_leave = null;

	// Read and remove ?ap_apply=… so a reload or "back" does not re-run it.
	function take_request(frm) {
		var key = null;
		var params = new URLSearchParams(window.location.search);
		if (params.has(PARAM)) {
			key = params.get(PARAM);
			params.delete(PARAM);
			var qs = params.toString();
			window.history.replaceState(
				window.history.state,
				"",
				window.location.pathname + (qs ? "?" + qs : "") + window.location.hash
			);
		}
		if (frappe.route_options && frappe.route_options[PARAM]) {
			key = key || frappe.route_options[PARAM];
			delete frappe.route_options[PARAM];
		}
		if (!key || !FLOWS[key] || frm.is_new()) return null;

		// Only act on the record the link was for.
		var route = frappe.get_route() || [];
		if (route[2] && decodeURIComponent(route[2]) !== frm.doc.name) return null;
		return key;
	}

	function find_button(frm, label) {
		var tr = __(label);
		if (frm.custom_buttons && frm.custom_buttons[tr]) return frm.custom_buttons[tr];
		return null;
	}

	function click_when_ready(frm, flow) {
		var started = Date.now();
		var tick = function () {
			if (frm.doc.doctype !== "Attendance" || !frm.page.wrapper.is(":visible")) return;
			var $btn = find_button(frm, flow.button);
			if ($btn) {
				$btn.trigger("click");
				return;
			}
			if (Date.now() - started < WAIT_MS) {
				setTimeout(tick, POLL_MS);
				return;
			}
			frappe.msgprint({
				title: __("Cannot apply from this record"),
				indicator: "orange",
				message: __(
					"The <b>{0}</b> button is not available for attendance {1}, so a {2} cannot be created from it. Check the attendance status, times and shift, or contact HR.",
					[__(flow.button), frappe.utils.escape_html(frm.doc.name), __(flow.doctype)]
				),
			});
		};
		frappe.show_alert({ message: __("Opening {0}…", [__(flow.doctype)]), indicator: "blue" }, 3);
		tick();
	}

	function open_leave_application(frm) {
		if (frm.doc.leave_application) {
			frappe.msgprint({
				title: __("Already applied"),
				indicator: "blue",
				message: __("This attendance is already linked to Leave Application {0}.", [
					frappe.utils.get_form_link("Leave Application", frm.doc.leave_application, true),
				]),
			});
			return;
		}
		var half_day =
			frm.doc.status === "Half Day" || frm.doc.custom_ucsc_status === "Half Day" ? 1 : 0;
		pending_leave = {
			employee: frm.doc.employee,
			from_date: frm.doc.attendance_date,
			to_date: frm.doc.attendance_date,
			half_day: half_day,
			half_day_date: half_day ? frm.doc.attendance_date : null,
		};
		frappe.new_doc("Leave Application", {
			employee: frm.doc.employee,
			employee_name: frm.doc.employee_name,
		});
	}

	// Same rule as the report's Apply link: System Managers for anyone,
	// everyone else only for their own Employee's attendance.
	function may_apply(frm) {
		if (frappe.user_roles.includes("System Manager")) return Promise.resolve(true);
		return frappe
			.call({ method: "attendance_processor.utils.api.get_apply_permission" })
			.then((r) => {
				var p = r.message || {};
				return !!p.all || (p.employees || []).includes(frm.doc.employee);
			});
	}

	frappe.ui.form.on("Attendance", {
		refresh(frm) {
			var key = take_request(frm);
			if (!key) return;
			var flow = FLOWS[key];
			may_apply(frm).then((ok) => {
				if (!ok) {
					frappe.msgprint({
						title: __("Not permitted"),
						indicator: "red",
						message: __("You can only apply from your own attendance records."),
					});
					return;
				}
				if (flow.run) {
					flow.run(frm);
				} else {
					click_when_ready(frm, flow);
				}
			});
		},
	});

	// Fill the dates through set_value so HRMS's own field events run
	// (leave balance, approver, total leave days, half-day date checks).
	frappe.ui.form.on("Leave Application", {
		async refresh(frm) {
			if (!pending_leave || !frm.is_new()) return;
			var p = pending_leave;
			pending_leave = null;
			if (frm.doc.employee !== p.employee) await frm.set_value("employee", p.employee);
			else frm.trigger("employee");
			await frm.set_value("from_date", p.from_date);
			await frm.set_value("to_date", p.to_date);
			if (p.half_day) {
				await frm.set_value("half_day", 1);
				await frm.set_value("half_day_date", p.half_day_date);
			}
		},
	});
})();
