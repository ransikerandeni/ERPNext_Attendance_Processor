// ─────────────────────────────────────────────────────────────────────────────
// Leave Balance Report — Frappe desk page
// ─────────────────────────────────────────────────────────────────────────────

frappe.pages["leave-balance-report"].on_page_load = function (wrapper) {
	var allowed = ["System Manager", "HR Manager", "HR User"];
	var hasAccess = frappe.user_roles.some(function (r) { return allowed.includes(r); });
	if (!hasAccess) {
		APUI.no_access(wrapper);
		return;
	}

	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __("Leave Balance Report"),
		single_column: true,
	});

	new LeaveBalanceReport(page);
};

// ─────────────────────────────────────────────────────────────────────────────

var MONTH_NAMES = [
	"January", "February", "March", "April", "May", "June",
	"July", "August", "September", "October", "November", "December",
];

class LeaveBalanceReport {
	constructor(page) {
		this.page = page;
		this.data = [];
		this.filtered_data = [];
		this._req = 0;
		this.loaded = false;
		this.month = moment().month() + 1;   // 1-indexed
		this.year  = moment().year();

		this._render_shell();
		this._setup_actions();
		this._load_data();
	}

	// ─── Page actions ──────────────────────────────────────────────────────

	_setup_actions() {
		this.page.set_primary_action(__("Export Excel"), () => this._export(), "download");
	}

	// ─── Shell: hero + month/year picker + results ─────────────────────────

	_render_shell() {
		var me = this;
		var this_year = moment().year();
		var years = [];
		for (var y = this_year + 1; y >= this_year - 5; y--) years.push(y);

		this.$wrap = $(`
			<div class="ap-page ap-lb-wrap">
				${APUI.hero({ eyebrow: __("Leave balances as at") })}
				<div class="ap-filterbar">
					<div class="ap-fb-row">
						<div class="ap-seg" role="group" aria-label="${__("Period")}">
							<button type="button" class="ap-seg-btn" data-rel="0">${__("This Month")}</button>
							<button type="button" class="ap-seg-btn" data-rel="-1">${__("Last Month")}</button>
						</div>
						<div class="ap-fb-step">
							<button type="button" class="ap-icon-btn ap-lb-prev" title="${__("Previous month")}">${APUI.icon("chevron-left")}</button>
							<select class="ap-select ap-lb-month" aria-label="${__("Month")}">
								${MONTH_NAMES.map((m, i) => `<option value="${i + 1}">${__(m)}</option>`).join("")}
							</select>
							<select class="ap-select ap-lb-year" aria-label="${__("Year")}">
								${years.map(y => `<option value="${y}">${y}</option>`).join("")}
							</select>
							<button type="button" class="ap-icon-btn ap-lb-next" title="${__("Next month")}">${APUI.icon("chevron-right")}</button>
						</div>
					</div>
				</div>
				<div class="ap-results"></div>
			</div>
		`).appendTo($(this.page.main));

		this.$results = this.$wrap.find(".ap-results");

		this.$wrap.find(".ap-seg-btn").on("click", function () {
			var m = moment().add(parseInt($(this).data("rel"), 10), "months");
			me._set_period(m.month() + 1, m.year());
		});
		this.$wrap.find(".ap-lb-month, .ap-lb-year").on("change", function () {
			me._set_period(parseInt(me.$wrap.find(".ap-lb-month").val(), 10),
			               parseInt(me.$wrap.find(".ap-lb-year").val(), 10));
		});
		this.$wrap.find(".ap-lb-prev, .ap-lb-next").on("click", function () {
			var m = moment({ year: me.year, month: me.month - 1, day: 1 })
				.add($(this).hasClass("ap-lb-next") ? 1 : -1, "months");
			me._set_period(m.month() + 1, m.year());
		});
		this.$wrap.find(".ap-refresh").on("click", () => this._load_data());
	}

	_set_period(month, year) {
		if (!month || !year) return;
		if (month === this.month && year === this.year) return;
		this.month = month;
		this.year = year;
		this._load_data();
	}

	_paint_filters() {
		var me = this;
		var $y = this.$wrap.find(".ap-lb-year");
		if (!$y.find(`option[value="${this.year}"]`).length) {
			$y.append(`<option value="${this.year}">${this.year}</option>`);
		}
		this.$wrap.find(".ap-lb-month").val(String(this.month));
		$y.val(String(this.year));
		this.$wrap.find(".ap-seg-btn").each(function () {
			var m = moment().add(parseInt($(this).data("rel"), 10), "months");
			var on = (m.month() + 1 === me.month && m.year() === me.year);
			$(this).toggleClass("is-active", on).attr("aria-pressed", on ? "true" : "false");
		});
		var start = moment({ year: this.year, month: this.month - 1, day: 1 });
		this.$wrap.find(".ap-hero-title").text(start.format("MMMM YYYY"));
		this.$wrap.find(".ap-hero-sub").text(__("Casual and Casual (Contract) leave for Contract and Contract Basis employees"));
	}

	_set_live(state, text) {
		this.$wrap.find(".ap-live").attr("data-state", state).find(".ap-live-text").text(text);
	}

	// ─── Data load ──────────────────────────────────────────────────────────

	_load_data() {
		var me = this, id = ++this._req;
		this._paint_filters();
		this._set_live("loading", __("Updating…"));
		this.$wrap.find(".ap-refresh").prop("disabled", true).addClass("is-spinning");
		if (!this.loaded) this.$results.html(APUI.skeleton("table"));
		else this.$results.addClass("is-stale");

		frappe.call({
			method: "attendance_processor.utils.api.get_leave_balance_data",
			args:   { month: this.month, year: this.year },
			callback(r) {
				if (id !== me._req) return;
				me.data          = r.message || [];
				me.filtered_data = [...me.data];
				me.loaded        = true;
				me._render_results();
				me._set_live("ok", __("Updated {0}", [moment().format("h:mm A")]));
			},
			error() {
				if (id !== me._req) return;
				me._set_live("error", __("Could not load"));
				me.$results.removeClass("is-stale").html(APUI.empty_state({
					icon: "alert", tone: "missed",
					title: __("Something went wrong"),
					text:  __("Leave balances could not be loaded. Use Refresh to try again."),
				}));
			},
			always() {
				if (id !== me._req) return;
				me.$wrap.find(".ap-refresh").prop("disabled", false).removeClass("is-spinning");
			},
		});
	}

	// ─── Results rendering ──────────────────────────────────────────────────

	_render_results() {
		var $results = this.$results.removeClass("is-stale").empty();

		if (!this.data.length) {
			$results.html(APUI.empty_state({
				icon:  "calendar",
				title: __("No leave allocations"),
				text:  __("No leave allocations were found for contract employees in this period."),
			}));
			return;
		}

		this._render_stats($results);
		this._render_toolbar($results);
		this._render_table($results);
	}

	// ─── Summary stat cards ─────────────────────────────────────────────────

	_render_stats($c) {
		var sum = (k) => this.data.reduce((s, e) => s + (e[k] || 0), 0);
		var alloc = sum("total_allocated"), taken = sum("total_taken"), bal = sum("total_balance");
		var used  = alloc ? Math.round((taken / alloc) * 100) : 0;
		var none  = this.data.filter(e => (e.total_balance || 0) <= 0).length;
		$c.append(APUI.stat_cards([
			{ label: "Employees",      value: this.data.length, icon: "users",
			  sub: __("{0} with no balance left", [none]) },
			{ label: "Days allocated", value: alloc, icon: "layers", tone: "short" },
			{ label: "Days taken",     value: taken, icon: "calendar", tone: "leave",
			  sub: __("{0}% of allocation used", [used]), pct: used },
			{ label: "Days remaining", value: bal,   icon: "wallet", tone: "success",
			  sub: __("{0}% still available", [alloc ? 100 - used : 0]), pct: alloc ? 100 - used : 0 },
		]));
	}

	// ─── Toolbar: search + department + employment type ─────────────────────

	_render_toolbar($c) {
		var me  = this;
		var esc = frappe.utils.escape_html;

		var departments = [...new Set(this.data.map(e => e.department || "").filter(Boolean))].sort();
		var dept_options = `<option value="">${__("All departments")}</option>` +
			departments.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join("");

		$c.append(`
			<div class="ap-toolbar ap-lb-toolbar">
				${APUI.search_input("ap-lb-search", __("Search by employee name or ID"))}
				<select class="ap-select ap-lb-dept" aria-label="${__("Department")}">${dept_options}</select>
				<select class="ap-select ap-lb-type" aria-label="${__("Employment type")}">
					<option value="">${__("All employment types")}</option>
					<option value="Contract">${__("Contract")}</option>
					<option value="Contract Basis">${__("Contract Basis")}</option>
				</select>
				<div class="ap-toolbar-meta ap-lb-count"></div>
			</div>
		`);

		function _apply() {
			var q     = $c.find(".ap-lb-search").val().toLowerCase().trim();
			var dept  = $c.find(".ap-lb-dept").val();
			var etype = $c.find(".ap-lb-type").val();

			me.filtered_data = me.data.filter(function (e) {
				var matchName = !q ||
					(e.employee_name || "").toLowerCase().includes(q) ||
					(e.employee_id  || "").toLowerCase().includes(q);
				var matchDept = !dept  || (e.department      || "") === dept;
				var matchType = !etype || (e.employment_type || "") === etype;
				return matchName && matchDept && matchType;
			});

			me.$tbody && me.$tbody.html(me._build_rows());
			me._update_count($c);
		}

		$c.find(".ap-lb-search").on("input", _apply);
		$c.find(".ap-lb-dept").on("change", _apply);
		$c.find(".ap-lb-type").on("change", _apply);
	}

	_update_count($c) {
		$c.find(".ap-lb-count").html(
			`<span class="ap-num">${this.filtered_data.length}</span> ${__("of")} ` +
			`<span class="ap-num">${this.data.length}</span> ${__("employees")}`
		);
	}

	// ─── Results table ──────────────────────────────────────────────────────

	_render_table($c) {
		var $wrap = $(`
			<div class="ap-table-wrap">
				<table class="ap-table" style="min-width:980px;">
					<thead>
						<tr>
							<th rowspan="2" class="is-num">#</th>
							<th rowspan="2">${__("Employee")}</th>
							<th rowspan="2">${__("Department")}</th>
							<th rowspan="2">${__("Type")}</th>
							<th colspan="3" class="is-group">${__("Casual Leave")}</th>
							<th colspan="3" class="is-group">${__("Casual Leave (Contract)")}</th>
							<th rowspan="2" class="is-right is-divider">${__("Total balance")}</th>
						</tr>
						<tr>
							<th class="is-right is-divider">${__("Allocated")}</th>
							<th class="is-right">${__("Taken")}</th>
							<th class="is-right">${__("Balance")}</th>
							<th class="is-right is-divider">${__("Allocated")}</th>
							<th class="is-right">${__("Taken")}</th>
							<th class="is-right">${__("Balance")}</th>
						</tr>
					</thead>
					<tbody></tbody>
				</table>
			</div>
		`).appendTo($c);

		this.$tbody = $wrap.find("tbody");
		this.$tbody.html(this._build_rows());
		this._update_count($c);
	}

	_build_rows() {
		if (!this.filtered_data.length) {
			return `<tr><td colspan="11">${APUI.empty_state({
				icon: "search", compact: true,
				title: __("No matching employees"),
				text:  __("Adjust the search or filters to see more results."),
			})}</td></tr>`;
		}
		var es  = s => frappe.utils.escape_html(String(s || ""));
		var bal = (v, extra) => `<td class="is-right ${extra || ""}"><span class="ap-bal ${v > 0 ? "is-pos" : "is-neg"}">${v}</span></td>`;

		return this.filtered_data.map((emp, i) => `
			<tr>
				<td class="is-num ap-muted">${i + 1}</td>
				<td>
					<span class="ap-person">${APUI.avatar(emp.employee_name, emp.employee_id)}
						<span class="ap-emp-ident">
							<span class="ap-emp-name">${es(emp.employee_name)}</span>
							<span class="ap-emp-id">${es(emp.employee_id)}</span>
						</span>
					</span>
				</td>
				<td>${es(emp.department) || '<span class="ap-muted">—</span>'}</td>
				<td class="ap-muted">${es(emp.employment_type)}</td>
				<td class="is-right is-divider">${emp.casual.allocated}</td>
				<td class="is-right">${emp.casual.taken}</td>
				${bal(emp.casual.balance)}
				<td class="is-right is-divider">${emp.casual_contract.allocated}</td>
				<td class="is-right">${emp.casual_contract.taken}</td>
				${bal(emp.casual_contract.balance)}
				${bal(emp.total_balance, "ap-strong is-divider")}
			</tr>
		`).join("");
	}

	// ─── Export ─────────────────────────────────────────────────────────────

	_export() {
		frappe.call({
			method:         "attendance_processor.utils.api.export_leave_balance_excel",
			args:           { month: this.month, year: this.year },
			freeze:         true,
			freeze_message: __("Generating Excel file…"),
			callback(r) {
				if (r && r.message) APUI.download(r.message);
			},
		});
	}

	_trigger_download(result) {
		APUI.download(result);
	}
}
