// ─────────────────────────────────────────────────────────────────────────────
// Shift-D Attendance — Frappe desk page
// Daily hours and weekly coverage for Shift-D employees, from the
// "Shift D Weekly Attendance Report" (attendance_processor/utils/shift_d.py).
// Open to System Managers (all Shift-D employees) and to employees on
// Shift-D (their own attendance only). Everyone else sees "Access restricted".
// ─────────────────────────────────────────────────────────────────────────────

frappe.pages["shift-d-attendance"].on_page_load = function (wrapper) {
	frappe.call({
		method: "attendance_processor.utils.shift_d.get_shift_d_access",
		callback(r) {
			var access = r.message || {};
			if (!access.allowed) {
				APUI.no_access(wrapper);
				return;
			}
			var page = frappe.ui.make_app_page({
				parent: wrapper,
				title: __("Shift-D Attendance"),
				single_column: true,
			});
			new ShiftDAttendance(page, access);
		},
		error() {
			APUI.no_access(wrapper);
		},
	});
};

// ─────────────────────────────────────────────────────────────────────────────

var SHIFT_D_REPORT = "Shift D Weekly Attendance Report";

class ShiftDAttendance {
	constructor(page, access) {
		this.page = page;
		this.access = access;
		this.employee = "";
		this.data = null;
		this._req = 0;
		this.loaded = false;

		this._add_style();
		this._render_shell();
		this._setup_actions();
		this.load();
	}

	_setup_actions() {
		if (this.access.all) {
			this.page.add_inner_button(__("Open as Report"), () => {
				frappe.set_route("query-report", SHIFT_D_REPORT, {
					from_date: this.filters.state.from,
					to_date:   this.filters.state.to,
					employee:  this.employee || undefined,
				});
			});
		}
	}

	// ─── Shell: hero + filters + results ───────────────────────────────────

	_render_shell() {
		var me = this, esc = frappe.utils.escape_html;

		this.$wrap = $(`<div class="ap-page ap-report ap-sd">${APUI.hero({ eyebrow: __("Shift-D attendance") })}</div>`)
			.appendTo(this.page.main);
		this.$report = $('<div class="ap-report-panel"></div>').appendTo(this.$wrap);

		this.filters = new APUI.FilterBar({
			parent:    this.$report,
			presets:   ["This Week", "Last Week", "This Month", "Last Month"],
			preset:    "This Month",
			on_change: () => this.load(),
		});

		// Employee picker: System Managers choose among Shift-D employees.
		var emps = this.access.employees || [];
		if (this.access.all && emps.length > 1) {
			var opts = `<option value="">${__("All Shift-D employees")}</option>` +
				emps.map(e => `<option value="${esc(e.employee)}">${esc(e.employee_name)} (${esc(e.employee)})</option>`).join("");
			$(`<div class="ap-fb-row ap-sd-emp-row">
					<span class="ap-sd-emp-label">${APUI.icon("users")}${__("Employee")}</span>
					<select class="ap-select ap-sd-emp-select" aria-label="${__("Employee")}">${opts}</select>
				</div>`).appendTo(this.filters.$el);
			this.filters.$el.find(".ap-sd-emp-select").on("change", function () {
				me.employee = $(this).val() || "";
				me.load();
			});
		}

		this.$results = $('<div class="ap-results"></div>').appendTo(this.$report);
		this.$wrap.find(".ap-refresh").on("click", () => this.load());
	}

	_paint_hero() {
		var s = this.filters.state;
		this.$wrap.find(".ap-hero-title").text(APUI.period_title(s.preset, s.from, s.to));
		var who;
		if (!this.access.all) {
			var me = (this.access.employees || [])[0] || {};
			who = me.employee_name || me.employee || "";
		} else if (this.employee) {
			var e = (this.access.employees || []).find(x => x.employee === this.employee) || {};
			who = e.employee_name || this.employee;
		} else {
			who = __("All Shift-D employees");
		}
		this.$wrap.find(".ap-hero-sub").text(APUI.fmt_range(s.from, s.to) + (who ? " · " + who : ""));
	}

	_set_live(state, text) {
		this.$wrap.find(".ap-live").attr("data-state", state).find(".ap-live-text").text(text);
	}

	// ─── Data load ──────────────────────────────────────────────────────────

	load() {
		var me = this, id = ++this._req;
		this._paint_hero();
		this._set_live("loading", __("Updating…"));
		this.$wrap.find(".ap-refresh").prop("disabled", true).addClass("is-spinning");
		if (!this.loaded) this.$results.html(APUI.skeleton("table"));
		else this.$results.addClass("is-stale");

		frappe.call({
			method: "attendance_processor.utils.shift_d.get_shift_d_attendance",
			args: {
				from_date: this.filters.state.from,
				to_date:   this.filters.state.to,
				employee:  this.employee || null,
			},
			callback(r) {
				if (id !== me._req) return;
				me.data = r.message || { days: [], weeks: [], summary: {} };
				me.loaded = true;
				me._render();
				me._set_live("ok", __("Updated {0}", [moment().format("h:mm A")]));
			},
			error() {
				if (id !== me._req) return;
				me._set_live("error", __("Could not load"));
				me.$results.removeClass("is-stale").html(APUI.empty_state({
					icon: "alert", tone: "missed",
					title: __("Something went wrong"),
					text:  __("Shift-D attendance could not be loaded. Use Refresh to try again."),
				}));
			},
			always() {
				if (id !== me._req) return;
				me.$wrap.find(".ap-refresh").prop("disabled", false).removeClass("is-spinning");
			},
		});
	}

	// ─── Rendering ──────────────────────────────────────────────────────────

	_render() {
		var $r = this.$results.removeClass("is-stale").empty();
		var d = this.data;

		if (!d.days.length && !d.weeks.length) {
			$r.html(APUI.empty_state({
				icon:  "calendar",
				title: __("No Shift-D check-ins"),
				text:  __("No Shift-D check-ins were found for this period."),
			}));
			return;
		}

		var s = d.summary || {};
		var covered = (s.weeks || 0) - (s.weeks_not_covered || 0);
		var cards = [];
		if (this.access.all && !this.employee) {
			cards.push({ label: "Employees", value: s.employees || 0, icon: "users" });
		}
		cards.push(
			{ label: "Days worked",    value: s.days_worked || 0, icon: "calendar", tone: "short" },
			{ label: "Hours logged",   value: s.total_hours || 0, icon: "clock",    tone: "accent" },
			{ label: "Weeks covered",  value: covered,             icon: "check-circle", tone: "success",
			  sub: __("{0} of {1} weeks", [covered, s.weeks || 0]),
			  pct: s.weeks ? Math.round((covered / s.weeks) * 100) : 0 },
			{ label: "Weeks not covered", value: s.weeks_not_covered || 0, icon: "alert",
			  tone: s.weeks_not_covered ? "missed" : "success" },
		);
		$r.append(APUI.stat_cards(cards));

		// Group by employee, then by week (in date order).
		var by_emp = {};
		d.days.forEach(x => {
			var e = by_emp[x.employee] = by_emp[x.employee] || { name: x.employee_name, weeks: {}, order: [] };
			if (!e.weeks[x.week]) { e.weeks[x.week] = { days: [], total: null }; e.order.push(x.week); }
			e.weeks[x.week].days.push(x);
		});
		d.weeks.forEach(w => {
			var e = by_emp[w.employee] = by_emp[w.employee] || { name: w.employee_name, weeks: {}, order: [] };
			if (!e.weeks[w.week]) { e.weeks[w.week] = { days: [], total: null }; e.order.push(w.week); }
			e.weeks[w.week].total = w;
		});

		Object.keys(by_emp).sort((a, b) => (by_emp[a].name || a).localeCompare(by_emp[b].name || b))
			.forEach(emp => $r.append(this._emp_section(emp, by_emp[emp])));

		$r.append(`<p class="ap-footnote">${__("Hours count only time inside Shift-D hours. Weekly totals leave out Saturdays and Sundays; the weekly target is 40 hours less 8 hours for each holiday in that week.")}</p>`);
	}

	_emp_section(emp, e) {
		var es = s => frappe.utils.escape_html(String(s === null || s === undefined ? "" : s));
		var hrs = v => (Math.round((v || 0) * 100) / 100).toFixed(2);

		var rows = e.order.map(wk => {
			var w = e.weeks[wk];
			var day_rows = w.days.map(x => `
				<tr>
					<td>${es(frappe.datetime.str_to_user(x.date))}</td>
					<td class="ap-muted">${es(x.day)}</td>
					<td class="ap-num">${es(x.first_checkin) || '<span class="ap-muted">—</span>'}</td>
					<td class="ap-num">${es(x.last_checkout) || '<span class="ap-muted">—</span>'}</td>
					<td class="is-right ap-num">${hrs(x.daily_hours)}</td>
					<td></td>
				</tr>`).join("");
			var t = w.total;
			var total_row = t ? `
				<tr class="ap-sd-total">
					<td colspan="4"><span class="ap-strong">${es(wk)}</span> <span class="ap-muted">${__("total")}</span></td>
					<td class="is-right ap-num ap-strong">${hrs(t.total_hours)} <span class="ap-muted">/ ${hrs(t.target_hours)}</span></td>
					<td>${t.covered
						? APUI.badge(__("Covered"), "success", { icon: "check" })
						: APUI.badge(__("Not covered"), "missed", { icon: "alert" })}</td>
				</tr>` : "";
			return day_rows + total_row;
		}).join("");

		return `
			<div class="ap-sd-emp">
				<div class="ap-section-head">
					<span class="ap-person">${APUI.avatar(e.name, emp)}
						<span class="ap-emp-ident">
							<span class="ap-emp-name">${es(e.name)}</span>
							<span class="ap-emp-id">${es(emp)}</span>
						</span>
					</span>
				</div>
				<div class="ap-table-wrap">
					<table class="ap-table" style="min-width:680px;">
						<thead>
							<tr>
								<th>${__("Date")}</th>
								<th>${__("Day")}</th>
								<th>${__("First check-in")}</th>
								<th>${__("Last check-out")}</th>
								<th class="is-right">${__("Hours")}</th>
								<th>${__("Coverage")}</th>
							</tr>
						</thead>
						<tbody>${rows}</tbody>
					</table>
				</div>
			</div>`;
	}

	_add_style() {
		if (document.getElementById("ap-sd-style")) return;
		$(`<style id="ap-sd-style">
			.ap-sd .ap-sd-emp { margin-top: 20px; }
			.ap-sd .ap-sd-total td { background: var(--ap-subtle); border-top: 1px solid var(--ap-border-strong); }
			.ap-sd .ap-sd-emp-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
			.ap-sd .ap-sd-emp-label { display: inline-flex; align-items: center; gap: 6px; color: var(--ap-muted); font-size: 13px; }
			.ap-sd .ap-sd-emp-label .ap-icon { width: 16px; height: 16px; }
			.ap-sd .ap-sd-emp-select { min-width: 260px; max-width: 100%; }
		</style>`).appendTo(document.head);
	}
}
