// ─────────────────────────────────────────────────────────────────────────────
// Attendance Summary Report — Frappe desk page
// ─────────────────────────────────────────────────────────────────────────────

frappe.pages["attendance-summary-report"].on_page_load = function (wrapper) {
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __("Attendance Summary Report"),
		single_column: true,
	});

	new AttendanceSummaryReport(page);
};

// ─────────────────────────────────────────────────────────────────────────────

class AttendanceSummaryReport {
	constructor(page) {
		this.page = page;
		this.data = []; // full result set from the server
		this.filtered_data = []; // after client-side search
		this.sort_order = "issues_desc";
		this._setting_dates = false; // prevents change-event loops
		this.selected_employees = []; // multi-employee filter list

		this._setup_filter_bar();
		this._setup_actions();
		this._render_shell();

		// Apply default period (last month) right away so the fields are
		// pre-filled when the page first opens.
		this._apply_preset("Last Month");
	}

	// ─── Filter bar ────────────────────────────────────────────────────────

	_setup_filter_bar() {
		var me = this;

		this.f_preset = this.page.add_field({
			label: __("Period"),
			fieldname: "period_preset",
			fieldtype: "Select",
			options: [
				"",
				"Last Week",
				"Last Month",
				"This Week",
				"This Month",
				"Custom",
			].join("\n"),
			change() {
				if (me._setting_dates) return;
				var v = me.f_preset.get_value();
				if (v && v !== "Custom") me._apply_preset(v);
			},
		});

		this.f_from = this.page.add_field({
			label: __("From Date"),
			fieldname: "from_date",
			fieldtype: "Date",
			change() {
				if (!me._setting_dates) me.f_preset.set_value("Custom");
			},
		});

		this.f_to = this.page.add_field({
			label: __("To Date"),
			fieldname: "to_date",
			fieldtype: "Date",
			change() {
				if (!me._setting_dates) me.f_preset.set_value("Custom");
			},
		});

		this.f_employee = this.page.add_field({
			label: __("Add Employee"),
			fieldname: "employee",
			fieldtype: "Link",
			options: "Employee",
			change() {
				var val = me.f_employee.get_value();
				if (val) {
					me._add_selected_employee(val);
					// Clear the field so user can add another
					setTimeout(() => me.f_employee.set_value(""), 0);
				}
			},
		});
	}

	// ─── Multi-employee tag picker ─────────────────────────────────────────

	_add_selected_employee(emp_id) {
		emp_id = (emp_id || "").trim();
		if (!emp_id) return;
		if (!this.selected_employees.includes(emp_id)) {
			this.selected_employees.push(emp_id);
			this._render_emp_pills();
		}
	}

	_render_emp_pills() {
		var me   = this;
		var $wrap = this.$emp_tags_wrap;
		$wrap.empty();

		if (!this.selected_employees.length) {
			$wrap.append(
				`<span style="font-size:12px;color:#aaa;font-style:italic;">
					${__("No employee filter — showing all")}
				</span>`
			);
			return;
		}

		$wrap.append(
			`<span style="font-size:12px;color:#666;margin-right:2px;flex-shrink:0;">
				${__("Employees")}:
			</span>`
		);

		this.selected_employees.forEach(emp => {
			$wrap.append(`
				<span class="ap-emp-pill"
				      style="display:inline-flex;align-items:center;gap:3px;
				             background:#EFF6FF;color:#2563EB;
				             border:1px solid #BFDBFE;border-radius:20px;
				             padding:2px 10px 2px 10px;font-size:12px;font-weight:500;">
					${frappe.utils.escape_html(emp)}
					<span class="ap-pill-remove" data-emp="${frappe.utils.escape_html(emp)}"
					      style="cursor:pointer;font-size:15px;line-height:1;
					             color:#6c757d;margin-left:3px;" title="${__('Remove')}">
						&times;
					</span>
				</span>
			`);
		});

		if (this.selected_employees.length > 1) {
			$wrap.append(
				`<span class="ap-pill-clear-all"
				      style="font-size:11px;color:#888;cursor:pointer;
				             text-decoration:underline;margin-left:4px;flex-shrink:0;">
					${__("Clear all")}
				</span>`
			);
		}

		$wrap.find(".ap-pill-remove").on("click", function () {
			var emp = $(this).data("emp");
			me.selected_employees = me.selected_employees.filter(e => e !== emp);
			me._render_emp_pills();
		});
		$wrap.find(".ap-pill-clear-all").on("click", function () {
			me.selected_employees = [];
			me._render_emp_pills();
		});
	}

	_apply_preset(preset) {
		var me   = this;
		var from, to;
		switch (preset) {
			case "Last Week":
				from = moment().subtract(1, "weeks").startOf("isoWeek").format("YYYY-MM-DD");
				to   = moment().subtract(1, "weeks").endOf("isoWeek").format("YYYY-MM-DD");
				break;
			case "Last Month":
				from = moment().subtract(1, "months").startOf("month").format("YYYY-MM-DD");
				to   = moment().subtract(1, "months").endOf("month").format("YYYY-MM-DD");
				break;
			case "This Week":
				from = moment().startOf("isoWeek").format("YYYY-MM-DD");
				to   = moment().endOf("isoWeek").format("YYYY-MM-DD");
				break;
			case "This Month":
				from = moment().startOf("month").format("YYYY-MM-DD");
				to   = moment().endOf("month").format("YYYY-MM-DD");
				break;
			default:
				return;
		}

		// Frappe's set_value fires df.change asynchronously (via frappe.run_serially /
		// Promise chain). Setting _setting_dates = false at the end of this function
		// (synchronously) would therefore have no effect — the change callbacks would
		// always see _setting_dates = false and wrongly reset the preset to "Custom".
		//
		// Fix: keep _setting_dates = true by chaining the two set_value Promises, and
		// only clear the flag once both async callbacks have finished.
		// The preset Select is updated directly on the DOM to avoid firing its own
		// change event (which would re-enter _apply_preset and cause an infinite loop).
		me._setting_dates = true;
		me.f_from.set_value(from)
			.then(() => me.f_to.set_value(to))
			.then(() => {
				// Update the Select display without triggering its change callback.
				me.f_preset.$input && me.f_preset.$input.val(preset);
				me._setting_dates = false;
			});
	}

	// ─── Page action buttons ────────────────────────────────────────────────

	_setup_actions() {
		var me = this;

		this.page.add_button(__("Home"), function () {
			frappe.set_route("attendance-processor-home");
		}, { icon: "home", btn_class: "btn-default" });

		this.page.set_primary_action(__("Preview Report"), function () {
			me._load_data();
		}, "search");

		this.page.add_button(__("Export Excel"), function () {
			me._export("excel");
		}, { btn_class: "btn-default" });

		this.page.add_button(__("Export PDF"), function () {
			me._export("pdf");
		}, { btn_class: "btn-default" });

		if (frappe.user_roles.includes("System Manager")) {
			this.page.add_button(__("Send Emails"), function () {
				me._confirm_send();
			}, { btn_class: "btn-warning" });
		}
	}

	// ─── Static shell rendered once into page.main ─────────────────────────

	_render_shell() {
		this.$wrap = $(`
			<div class="ap-report-wrap" style="padding:0 20px 60px;">

				<div class="ap-emp-tags-wrap"
				     style="display:flex;flex-wrap:wrap;align-items:center;
				            gap:6px;padding:10px 0 8px;
				            border-bottom:1px solid #eee;margin-bottom:12px;
				            min-height:36px;">
				</div>

				<div class="ap-empty-state text-center text-muted"
				     style="padding:80px 0 60px;">
					<div style="font-size:52px;margin-bottom:14px;">&#x1F4CB;</div>
					<p style="font-size:15px;">
						Choose a date range and click
						<strong>Preview Report</strong> to analyse attendance records.
					</p>
				</div>

				<div class="ap-results" style="display:none;"></div>
			</div>
		`).appendTo($(this.page.main));

		this.$emp_tags_wrap = this.$wrap.find(".ap-emp-tags-wrap");
		this._render_emp_pills();
	}

	// ─── Data load ─────────────────────────────────────────────────────────

	_load_data() {
		var me   = this;
		var from = this.f_from.get_value();
		var to   = this.f_to.get_value();

		if (!from || !to) {
			frappe.msgprint({
				title:     __("Missing Dates"),
				message:   __("Please select both From Date and To Date."),
				indicator: "orange",
			});
			return;
		}
		if (moment(from).isAfter(moment(to))) {
			frappe.msgprint({
				title:     __("Invalid Range"),
				message:   __("From Date must be on or before To Date."),
				indicator: "red",
			});
			return;
		}

		frappe.call({
			method: "attendance_processor.utils.api.get_attendance_analysis",
			args:   { from_date: from, to_date: to,
			          employees: JSON.stringify(this.selected_employees) },
			freeze: true,
			freeze_message: __("Analysing attendance records…"),
			callback(r) {
				if (r.message !== undefined) {
					me.data          = r.message;
					me.filtered_data = [...me.data];
					me.sort_order    = "issues_desc";
					me._render_results();
				}
			},
		});
	}

	_period_label() {
		var preset = this.f_preset.get_value();
		var from   = this.f_from.get_value();
		var to     = this.f_to.get_value();
		return (preset && preset !== "Custom")
			? `${preset} (${from} to ${to})`
			: `${from} to ${to}`;
	}

	// ─── Results rendering ──────────────────────────────────────────────────

	_render_results() {
		var $placeholder = this.$wrap.find(".ap-empty-state");
		var $results     = this.$wrap.find(".ap-results");

		$placeholder.hide();
		$results.show().empty();

		if (!this.data.length) {
			$results.html(`
				<div class="text-center text-muted" style="padding:60px 0;">
					<div style="font-size:44px;margin-bottom:14px;">&#10003;</div>
					<p style="font-size:15px;">
						No active employees found for this period.
					</p>
				</div>
			`);
			return;
		}

		this._render_stats($results);
		this._render_toolbar($results);
		this._render_list($results);
	}

	// ── Summary stat cards ─────────────────────────────────────────────────

	_render_stats($c) {
		var total       = this.data.length;
		var with_issues = this.data.filter(e => e.total_issues > 0).length;

		var counts = {
			missed_attendance_request: 0,
			leave_application:         0,
			short_leave_application:   0,
			two_late_to_half_day:      0,
		};
		this.data.forEach(emp => {
			Object.keys(counts).forEach(k => {
				counts[k] += (emp.issues[k] || []).length;
			});
		});

		const CARDS = [
			{ key: null,                           icon: "👥",  label: "Employees Analysed",        val: total,                                color: "#2563EB" },
			{ key: null,                           icon: "⚠️",  label: "Employees with Issues",     val: with_issues,                          color: "#DC2626" },
			{ key: "missed_attendance_request",    icon: "🕐",  label: "Missed Attendance",         val: counts.missed_attendance_request,     color: "#DC2626" },
			{ key: "leave_application",            icon: "📋",  label: "Leave Applications",        val: counts.leave_application,             color: "#EA580C" },
			{ key: "short_leave_application",      icon: "🌤",  label: "Short Leave",               val: counts.short_leave_application,       color: "#2563EB" },
			{ key: "two_late_to_half_day",         icon: "⏰",  label: "Two Late → Half Day",       val: counts.two_late_to_half_day,          color: "#7C3AED" },
		];

		var cards_html = CARDS.map(c => `
			<div class="col-xs-6 col-sm-4 col-md-2" style="padding:6px;">
				<div style="border:1px solid #e4e4e4; border-top:3px solid ${c.color};
				            border-radius:6px; text-align:center; padding:14px 8px;
				            background:#fff; height:100%;">
					<div style="font-size:24px;margin-bottom:4px;">${c.icon}</div>
					<div style="font-size:26px; font-weight:700; line-height:1;
					            color:${c.val > 0 ? c.color : "#aaa"};">
						${c.val}
					</div>
					<div style="font-size:11px; color:#777; margin-top:5px;
					            line-height:1.3;">
						${__(c.label)}
					</div>
				</div>
			</div>
		`).join("");

		$c.append(`
			<div style="margin-bottom:24px;">
				<div class="row" style="margin:0 -6px;">${cards_html}</div>
			</div>
		`);
	}

	// ── Toolbar: search + sort + expand/collapse ───────────────────────────

	_render_toolbar($c) {
		var me = this;

		var period_label = this._period_label();

		$c.append(`
			<div class="ap-toolbar"
			     style="display:flex; align-items:center; gap:10px;
			            flex-wrap:wrap; margin-bottom:14px;">

				<div style="flex:1; min-width:220px;">
					<input class="ap-search form-control"
					       placeholder="&#128269;  Filter by employee name or ID…"
					       style="max-width:340px; font-size:13px;">
				</div>

				<div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
					<label style="margin:0; font-size:12px; color:#888;">
						${__("Sort")}:
					</label>
					<select class="ap-sort form-control"
					        style="font-size:12px; width:auto; height:30px; padding:0 6px;">
						<option value="issues_desc">${__("Issues: High → Low")}</option>
						<option value="issues_asc">${__("Issues: Low → High")}</option>
						<option value="name_asc">${__("Name: A → Z")}</option>
						<option value="name_desc">${__("Name: Z → A")}</option>
					</select>
				</div>

				<div style="flex-shrink:0;">
					<button class="btn btn-xs btn-default ap-expand-all">
						${__("Expand All")}
					</button>
					<button class="btn btn-xs btn-default ap-collapse-all"
					        style="margin-left:4px;">
						${__("Collapse All")}
					</button>
				</div>

				<div style="flex-shrink:0; margin-left:auto;">
					<span style="font-size:12px; color:#888;">
						${__("Period")}: <strong>${frappe.utils.escape_html(period_label)}</strong>
						&nbsp;|&nbsp;
						Showing <span class="ap-count">${this.filtered_data.length}</span>
						/ ${this.data.length} ${__("employees")}
					</span>
				</div>
			</div>
		`);

		// Wire search
		$c.find(".ap-search").on("input", function () {
			var q = $(this).val().toLowerCase().trim();
			me.filtered_data = me.data.filter(e =>
				(e.employee_name || "").toLowerCase().includes(q) ||
				(e.employee_id  || "").toLowerCase().includes(q)
			);
			me._apply_sort();
			me._refresh_list();
			$c.find(".ap-count").text(me.filtered_data.length);
		});

		// Wire sort
		$c.find(".ap-sort").on("change", function () {
			me.sort_order = $(this).val();
			me._apply_sort();
			me._refresh_list();
		});

		// Expand / Collapse all
		$c.find(".ap-expand-all").on("click", function () {
			$c.find(".ap-emp-body").slideDown(150);
			$c.find(".ap-toggle-icon").text("▾");
		});
		$c.find(".ap-collapse-all").on("click", function () {
			$c.find(".ap-emp-body").slideUp(150);
			$c.find(".ap-toggle-icon").text("▸");
		});
	}

	// ── Employee accordion list ────────────────────────────────────────────

	_render_list($c) {
		this._apply_sort();
		this.$list = $('<div class="ap-emp-list"></div>').appendTo($c);
		this._populate_list();
	}

	_refresh_list() {
		if (!this.$list) return;
		this.$list.empty();
		this._populate_list();
	}

	_populate_list() {
		this.filtered_data.forEach((emp, i) => {
			this.$list.append(this._build_emp_card(emp, i));
		});
		this._wire_accordion(this.$list);
	}

	_apply_sort() {
		var order = this.sort_order;
		this.filtered_data.sort((a, b) => {
			if (order === "issues_desc") return b.total_issues - a.total_issues;
			if (order === "issues_asc")  return a.total_issues - b.total_issues;
			var na = (a.employee_name || "").toLowerCase();
			var nb = (b.employee_name || "").toLowerCase();
			if (order === "name_asc")  return na < nb ? -1 : na > nb ? 1 : 0;
			if (order === "name_desc") return na > nb ? -1 : na < nb ? 1 : 0;
			return 0;
		});
	}

	// ── Build one employee accordion card ─────────────────────────────────

	_build_emp_card(emp) {
		const COLORS = {
			missed_attendance_request: "#DC2626",
			leave_application:         "#EA580C",
			short_leave_application:   "#2563EB",
			two_late_to_half_day:      "#7C3AED",
		};
		const LIGHT_COLORS = {
			missed_attendance_request: "#FEE2E2",
			leave_application:         "#FFEDD5",
			short_leave_application:   "#EFF6FF",
			two_late_to_half_day:      "#EDE9FE",
		};
		const DARK_TEXTS = {
			missed_attendance_request: "#991B1B",
			leave_application:         "#9A3412",
			short_leave_application:   "#1E40AF",
			two_late_to_half_day:      "#5B21B6",
		};
		const LABELS = {
			missed_attendance_request: __("Missed Attendance"),
			leave_application:         __("Leave Application"),
			short_leave_application:   __("Short Leave"),
			two_late_to_half_day:      __("Two Late → Half Day"),
		};

		var has_issues = emp.total_issues > 0;
		var header_bg  = has_issues ? "#fafafa" : "#F0FDF4";

		// Issue count badges in the collapsed header row
		var badges_html = "";
		if (has_issues) {
			Object.keys(COLORS).forEach(k => {
				var n = (emp.issues[k] || []).length;
				if (!n) return;
				badges_html += `
					<span style="display:inline-block; padding:2px 9px;
					             border-radius:10px; background:${LIGHT_COLORS[k]};
					             color:${DARK_TEXTS[k]}; font-size:11px; margin-left:6px;
					             border:1px solid ${COLORS[k]}; white-space:nowrap;">
						${n} ${LABELS[k]}
					</span>`;
			});
		} else {
			badges_html = `
				<span style="display:inline-block; padding:2px 9px;
				             border-radius:10px; background:#DCFCE7;
				             color:#166534; font-size:11px; margin-left:6px;
				             border:1px solid #16A34A;">
					&#10003; ${__("No Issues")}
				</span>`;
		}

		// Issue detail tables
		var tables_html = "";
		if (has_issues) {
			Object.keys(COLORS).forEach(k => {
				var recs = emp.issues[k] || [];
				if (recs.length) {
				tables_html += this._build_issue_table(recs, LABELS[k], COLORS[k], LIGHT_COLORS[k], DARK_TEXTS[k]);
				}
			});
		} else {
			tables_html = `
				<p style="color:#166534; padding:16px 20px 14px; margin:0; font-size:13px;
				          background:#F0FDF4; border-left:3px solid #16A34A;">
					&#10003; ${__("No uncovered attendance issues found for this period.")}
				</p>`;
		}

		var e_id   = frappe.utils.escape_html(emp.employee_id);
		var e_name = frappe.utils.escape_html(emp.employee_name);

		return `
			<div class="ap-emp-card"
			     style="border:1px solid #DEE2E6; border-radius:6px;
			            margin-bottom:8px; overflow:hidden;">

				<!-- Clickable header row -->
				<div class="ap-emp-header"
				     style="padding:11px 16px; cursor:pointer; background:${header_bg};
				            display:flex; align-items:center;
				            justify-content:space-between; user-select:none;">

					<div style="display:flex; align-items:center; gap:8px; min-width:0;">
						<span class="ap-toggle-icon"
						      style="font-size:12px; color:#aaa; min-width:12px;">▸</span>
						<span style="font-weight:600; color:#333; font-size:13px;
						            white-space:nowrap; overflow:hidden;
						            text-overflow:ellipsis;">
							${e_name}
						</span>
						<span style="color:#999; font-size:12px; white-space:nowrap;">
							(${e_id})
						</span>
					</div>

					<div style="flex-shrink:0; text-align:right;">
						${badges_html}
					</div>
				</div>

				<!-- Expandable body -->
				<div class="ap-emp-body"
				     style="display:none; border-top:1px solid #eee; background:#fff;">

					${tables_html}

					<div style="padding:10px 20px 14px;
					            border-top:1px solid #f0f0f0; background:#fafafa;">
						<a href="/desk/employee/${e_id}"
						   target="_blank"
					   style="font-size:12px; color:#2563EB; text-decoration:none; font-weight:500;">
							${__("View Employee Record")} &#8599;
						</a>
					</div>
				</div>
			</div>
		`;
	}

	// ── Single issue-category table ────────────────────────────────────────

	_build_issue_table(records, heading, color, lightBg, darkText) {
		var rows_html = records.map((rec, i) => {
			var bg = i % 2 === 0 ? "#f9f9f9" : "#fff";
			var es = s => frappe.utils.escape_html(String(s || "\u2014"));

			// derive the best display status
			var status = es(rec.status || rec.custom_ucsc_status);
			var trim_time = t => t ? String(t).replace(/(\d{2}:\d{2}:\d{2})\.\d+/, "$1") : null;
			var in_t   = es(trim_time(rec.in_time));
			var out_t  = es(trim_time(rec.out_time));
			var att_dt = es(rec.attendance_date);
			var shift  = es(rec.shift);
			var remark = es(rec.custom_remarks);
			var link   = frappe.utils.escape_html(rec.name || "");

			return `
				<tr style="background:${bg};">
					<td style="padding:6px 10px; border:1px solid #eee;">
						${att_dt}
					</td>
					<td style="padding:6px 10px; border:1px solid #eee;">
						${status}
					</td>
					<td style="padding:6px 10px; border:1px solid #eee;
					           white-space:nowrap;">
						${in_t}
					</td>
					<td style="padding:6px 10px; border:1px solid #eee;
					           white-space:nowrap;">
						${out_t}
					</td>
					<td style="padding:6px 10px; border:1px solid #eee;">
						${shift}
					</td>
					<td style="padding:6px 10px; border:1px solid #eee;
					           max-width:220px; overflow:hidden;
					           text-overflow:ellipsis; white-space:nowrap;"
					    title="${remark}">
						${remark}
					</td>
					<td style="padding:6px 10px; border:1px solid #eee;
					           text-align:center;">
						${link
							? `<a href="/desk/attendance/${link}"
							      target="_blank"
						      style="font-size:11px; color:#2563EB; font-weight:600;">
								   ${__("Open")} &#8599;
								</a>`
							: ""}
					</td>
				</tr>`;
		}).join("");

		return `
			<div style="padding:16px 20px 4px;">
				<h4 style="color:${color}; font-size:12px; font-weight:700; margin:0 0 8px;
				           text-transform:uppercase; letter-spacing:.5px;">
					${frappe.utils.escape_html(heading)}
					<span style="font-weight:400; text-transform:none;
					             font-size:11px; color:#888;">
						&mdash; ${records.length}
						${records.length === 1 ? __("record") : __("records")}
					</span>
				</h4>
				<div style="overflow-x:auto; margin-bottom:16px;">
					<table style="width:100%; border-collapse:collapse;
					              font-size:12px; min-width:560px;">
						<thead>
						<tr style="background:${lightBg}; color:${darkText};">
							<th style="padding:7px 10px; text-align:left; border:1px solid rgba(0,0,0,.08);">${__("Date")}</th>
							<th style="padding:7px 10px; text-align:left; border:1px solid rgba(0,0,0,.08);">${__("Status")}</th>
							<th style="padding:7px 10px; text-align:left; border:1px solid rgba(0,0,0,.08);">${__("In Time")}</th>
							<th style="padding:7px 10px; text-align:left; border:1px solid rgba(0,0,0,.08);">${__("Out Time")}</th>
							<th style="padding:7px 10px; text-align:left; border:1px solid rgba(0,0,0,.08);">${__("Shift")}</th>
							<th style="padding:7px 10px; text-align:left; border:1px solid rgba(0,0,0,.08);">${__("Remarks")}</th>
							<th style="padding:7px 10px; text-align:center; border:1px solid rgba(0,0,0,.08);">${__("Action")}</th>
							</tr>
						</thead>
						<tbody>${rows_html}</tbody>
					</table>
				</div>
			</div>
		`;
	}

	// ── Accordion toggle wiring ────────────────────────────────────────────

	_wire_accordion($list) {
		$list.find(".ap-emp-header").on("click", function () {
			var $card   = $(this).closest(".ap-emp-card");
			var $body   = $card.find(".ap-emp-body");
			var $toggle = $card.find(".ap-toggle-icon");
			if ($body.is(":visible")) {
				$body.slideUp(150);
				$toggle.text("▸");
			} else {
				$body.slideDown(200);
				$toggle.text("▾");
			}
		});
	}

	// ─── Export helpers ────────────────────────────────────────────────────

	_export(format) {
		var me   = this;
		var from = this.f_from.get_value();
		var to   = this.f_to.get_value();

		if (!from || !to) {
			frappe.msgprint({
				title:     __("Missing Dates"),
				message:   __("Please select a date range and click Preview Report before exporting."),
				indicator: "orange",
			});
			return;
		}

		if (!this.data || !this.data.length) {
			frappe.msgprint({
				title:     __("No Data"),
				message:   __("Please click Preview Report to load attendance data before exporting."),
				indicator: "orange",
			});
			return;
		}

		var method = format === "excel"
			? "attendance_processor.utils.api.export_attendance_summary_excel"
			: "attendance_processor.utils.api.export_attendance_summary_pdf";

		var freeze_msg = format === "excel"
			? __("Generating Excel file\u2026")
			: __("Generating PDF\u2026");

		frappe.call({
			method: method,
			args: {
				from_date: from,
				to_date:   to,
				employees: JSON.stringify(this.selected_employees),
			},
			freeze:         true,
			freeze_message: freeze_msg,
			callback(r) {
				if (r && r.message) {
					me._trigger_download(r.message);
				}
			},
		});
	}

	_trigger_download(result) {
		try {
			var byteArray = Uint8Array.from(
				atob(result.content),
				function (c) { return c.charCodeAt(0); }
			);
			var blob = new Blob([byteArray], { type: result.content_type });
			var url  = URL.createObjectURL(blob);
			var a    = document.createElement("a");
			a.href     = url;
			a.download = result.filename;
			document.body.appendChild(a);
			a.click();
			document.body.removeChild(a);
			setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
		} catch (err) {
			console.error("Attendance export download error:", err);
			frappe.msgprint({
				title:     __("Download Failed"),
				message:   __("The file could not be downloaded. Please try again."),
				indicator: "red",
			});
		}
	}

	// ─── Send-emails flow ───────────────────────────────────────────────────

	_confirm_send() {
		var me   = this;
		var from = this.f_from.get_value();
		var to   = this.f_to.get_value();

		if (!from || !to) {
			frappe.msgprint({
				title:     __("Missing Dates"),
				message:   __("Please select both From Date and To Date before sending emails."),
				indicator: "orange",
			});
			return;
		}

		// Fetch the exact recipient list first, then show a confirmation dialog
		frappe.call({
			method: "attendance_processor.utils.api.get_email_send_preview",
			args:   { from_date: from, to_date: to,
			          employees: JSON.stringify(this.selected_employees) },
			freeze: true,
			freeze_message: __("Preparing email preview…"),
			callback(r) {
				if (r.message !== undefined) {
					me._show_send_dialog(from, to, r.message);
				}
			},
		});
	}

	_show_send_dialog(from, to, recipients) {
		var me = this;

		if (!recipients.length) {
			frappe.msgprint({
				title:     __("No Emails to Send"),
				message:   __("No active employees with attendance issues were found for this period."),
				indicator: "blue",
			});
			return;
		}

		// Build table rows with a checkbox per row
		var rows_html = recipients.map((r, i) => `
			<tr class="ap-recv-row" data-emp="${frappe.utils.escape_html(r.employee_id)}"
			    style="background:${i % 2 === 0 ? "#f9f9f9" : "#fff"}; cursor:pointer;">
				<td style="padding:7px 10px;border:1px solid #eee;text-align:center;width:36px;">
					<input type="checkbox" class="ap-recv-chk"
					       data-emp="${frappe.utils.escape_html(r.employee_id)}"
					       checked style="cursor:pointer;width:14px;height:14px;">
				</td>
				<td style="padding:7px 10px;border:1px solid #eee;font-size:12px;">
					${frappe.utils.escape_html(r.employee_id)}
				</td>
				<td style="padding:7px 10px;border:1px solid #eee;font-size:12px;font-weight:500;">
					${frappe.utils.escape_html(r.employee_name)}
				</td>
				<td style="padding:7px 10px;border:1px solid #eee;font-size:12px;color:#2563EB;">
					${frappe.utils.escape_html(r.email || "\u2014")}
				</td>
				<td style="padding:7px 10px;border:1px solid #eee;font-size:12px;
				           text-align:center;font-weight:600;color:#DC2626;">
					${r.issue_count}
				</td>
			</tr>
		`).join("");

		var table_html = `
			<div style="margin-bottom:10px;font-size:13px;color:#444;line-height:1.5;">
				${__("The following")} <strong>${recipients.length}</strong>
				${__("employee(s) have attendance issues for the period")}
				<strong>${frappe.utils.escape_html(from)}</strong> ${__("to")}
				<strong>${frappe.utils.escape_html(to)}</strong>.
				${__("Select the employees you want to email.")}
			</div>

			<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
				<button class="btn btn-xs btn-default ap-select-all">${__("Select All")}</button>
				<button class="btn btn-xs btn-default ap-unselect-all">${__("Unselect All")}</button>
				<span class="ap-sel-count" style="font-size:12px;color:#888;
				      margin-left:4px;">
					<span class="ap-sel-num">${recipients.length}</span>
					/ ${recipients.length} ${__("selected")}
				</span>
			</div>

			<div style="max-height:360px;overflow-y:auto;
			            border:1px solid #ddd;border-radius:4px;">
				<table style="width:100%;border-collapse:collapse;">
					<thead>
						<tr style="background:#EFF6FF;color:#1E40AF;">
							<th style="padding:8px 10px;text-align:center;font-size:12px;width:36px;
							           border:1px solid rgba(0,0,0,.08);">
								<input type="checkbox" id="ap-chk-header" checked
								       style="cursor:pointer;width:14px;height:14px;" title="${__("Toggle all")}">
							</th>
							<th style="padding:8px 10px;text-align:left;font-size:12px;
							           border:1px solid rgba(0,0,0,.08);">${__("Employee ID")}</th>
							<th style="padding:8px 10px;text-align:left;font-size:12px;
							           border:1px solid rgba(0,0,0,.08);">${__("Name")}</th>
							<th style="padding:8px 10px;text-align:left;font-size:12px;
							           border:1px solid rgba(0,0,0,.08);">${__("Email")}</th>
							<th style="padding:8px 10px;text-align:center;font-size:12px;
							           border:1px solid rgba(0,0,0,.08);">${__("Issues")}</th>
						</tr>
					</thead>
					<tbody>${rows_html}</tbody>
				</table>
			</div>
			<div style="margin-top:8px;font-size:11px;color:#999;">
				${__("Employees shown as \u2014 for email have no linked ERPNext user and will be skipped.")}
			</div>
		`;

		var d = new frappe.ui.Dialog({
			title: __("Confirm: Send Attendance Emails"),
			size:  "large",
			fields: [
				{
					fieldtype: "HTML",
					fieldname: "preview_html",
					options:   table_html,
				},
			],
			primary_action_label: __("Send Emails"),
			primary_action() {
				var selected = [];
				d.$wrapper.find(".ap-recv-chk:checked").each(function () {
					selected.push($(this).data("emp"));
				});
				if (!selected.length) {
					frappe.msgprint({
						title:     __("No Selection"),
						message:   __("Please select at least one employee to send emails to."),
						indicator: "orange",
					});
					return;
				}
				d.hide();
				me._do_send(from, to, selected);
			},
		});
		d.show();

		// ── Wire interactivity after dialog renders ──────────────────────
		var $w = d.$wrapper;

		// Helper: refresh the "N / total selected" counter
		function _update_count() {
			var n = $w.find(".ap-recv-chk:checked").length;
			$w.find(".ap-sel-num").text(n);
			// sync header checkbox state
			var total = $w.find(".ap-recv-chk").length;
			$w.find("#ap-chk-header").prop("indeterminate", n > 0 && n < total)
									 .prop("checked", n === total);
		}

		// Row checkbox changes
		$w.on("change", ".ap-recv-chk", _update_count);

		// Clicking the row itself toggles the checkbox
		$w.on("click", ".ap-recv-row", function (e) {
			if ($(e.target).is("input[type=checkbox]")) return; // let native handle it
			var $chk = $(this).find(".ap-recv-chk");
			$chk.prop("checked", !$chk.prop("checked"));
			_update_count();
		});

		// Header checkbox toggles all
		$w.on("change", "#ap-chk-header", function () {
			$w.find(".ap-recv-chk").prop("checked", this.checked);
			_update_count();
		});

		// Select All / Unselect All buttons
		$w.find(".ap-select-all").on("click", function () {
			$w.find(".ap-recv-chk").prop("checked", true);
			_update_count();
		});
		$w.find(".ap-unselect-all").on("click", function () {
			$w.find(".ap-recv-chk").prop("checked", false);
			_update_count();
		});
	}

	_do_send(from, to, selected_employees) {
		frappe.call({
			method: "attendance_processor.utils.api.send_attendance_emails",
			args: {
				from_date:          from,
				to_date:            to,
				selected_employees: JSON.stringify(selected_employees || []),
			},
			freeze: true,
			freeze_message: __("Queuing email job…"),
			callback(r) {
				if (r.message) {
					frappe.show_alert({
						message:   r.message.message || __("Email job queued successfully."),
						indicator: "green",
					}, 8);
				}
			},
		});
	}
}
