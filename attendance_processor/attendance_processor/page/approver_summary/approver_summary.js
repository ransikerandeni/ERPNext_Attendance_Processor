// ─────────────────────────────────────────────────────────────────────────────
// Approver Summary — Frappe desk page
// ─────────────────────────────────────────────────────────────────────────────

frappe.pages["approver-summary"].on_page_load = function (wrapper) {
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __("Approver Summary"),
		single_column: true,
	});

	new ApproverSummaryPage(page);
};

// ─────────────────────────────────────────────────────────────────────────────

class ApproverSummaryPage {
	constructor(page) {
		this.page = page;
		this.entries = [];
		this.query = "";
		this._req = 0;
		this.loaded = false;
		this._render_shell();
		this._load();
	}

	// ── Shell: hero + period picker + results ──────────────────────────────

	_render_shell() {
		this.$wrap = $(`<div class="ap-page ap-approver">${APUI.hero({ eyebrow: __("Pending approvals") })}</div>`)
			.appendTo($(this.page.main));
		this.filters = new APUI.FilterBar({
			parent:    this.$wrap,
			preset:    "This Month",
			on_change: () => this._load(),
		});
		this.$results = $('<div class="ap-results"></div>').appendTo(this.$wrap);
		this.$wrap.find(".ap-refresh").on("click", () => this._load());
	}

	_set_live(state, text) {
		this.$wrap.find(".ap-live").attr("data-state", state).find(".ap-live-text").text(text);
	}

	// ── Load ───────────────────────────────────────────────────────────────

	_load() {
		var me = this, id = ++this._req;
		var s = this.filters.state;
		this.$wrap.find(".ap-hero-title").text(APUI.period_title(s.preset, s.from, s.to));
		this.$wrap.find(".ap-hero-sub").text(APUI.fmt_range(s.from, s.to) + " · " + __("Items awaiting a decision, grouped by approver"));
		this._set_live("loading", __("Updating…"));
		this.$wrap.find(".ap-refresh").prop("disabled", true).addClass("is-spinning");
		if (!this.loaded) this.$results.html(APUI.skeleton());
		else this.$results.addClass("is-stale");

		frappe.call({
			method: "attendance_processor.www.approver_summary.get_approver_summary",
			args:   { from_date: s.from, to_date: s.to },
			callback: (r) => {
				if (id !== me._req) return;
				me.loaded = true;
				me._renderResults((r && r.message) || {});
				me._set_live("ok", __("Updated {0}", [moment().format("h:mm A")]));
			},
			error: () => {
				if (id !== me._req) return;
				me._set_live("error", __("Could not load"));
				me.$results.removeClass("is-stale").html(APUI.empty_state({
					icon: "alert", tone: "missed",
					title: __("Something went wrong"),
					text:  __("The summary could not be loaded. Use Refresh to try again."),
				}));
			},
			always: () => {
				if (id !== me._req) return;
				me.$wrap.find(".ap-refresh").prop("disabled", false).removeClass("is-spinning");
			},
		});
	}

	// ── Rendering ──────────────────────────────────────────────────────────

	_renderResults(approverData) {
		var me = this;
		this.$results.removeClass("is-stale").empty();

		this.entries = Object.keys(approverData || {}).map((key) => {
			const data  = approverData[key];
			const total =
				(data.missed_attendance_requests || []).length +
				(data.leave_applications || []).length +
				(data.short_leave_applications || []).length +
				(data.two_late_applications || []).length;
			return { key, data, total };
		}).filter(e => e.total > 0).sort((a, b) => b.total - a.total);

		if (!this.entries.length) {
			this.$results.html(APUI.empty_state({
				icon:  "check-circle", tone: "success",
				title: __("Nothing pending"),
				text:  __("No pending applications were found for the selected period."),
			}));
			return;
		}

		const sumOf = (k) => this.entries.reduce((s, e) => s + (e.data[k] || []).length, 0);
		const all   = this.entries.reduce((s, e) => s + e.total, 0);
		this.$results.append(APUI.stat_cards([
			{ label: "Approvers with pending items", value: this.entries.length, icon: "user-check",
			  sub: __("{0} items in total", [all]) },
			{ label: "Missed attendance",   value: sumOf("missed_attendance_requests"), tone: "missed",   icon: "clock" },
			{ label: "Leave applications",  value: sumOf("leave_applications"),         tone: "leave",    icon: "calendar" },
			{ label: "Short leave",         value: sumOf("short_leave_applications"),   tone: "short",    icon: "timer" },
			{ label: "Two late → half day", value: sumOf("two_late_applications"),      tone: "two-late", icon: "alert" },
		]));

		this.$results.append(`
			<div class="ap-toolbar">
				${APUI.search_input("ap-q", __("Search approvers"))}
				<div class="ap-toolbar-meta">
					<span class="ap-count ap-num"></span>
					<span class="ap-toolbar-sep"></span>
					<button type="button" class="ap-icon-btn ap-expand-all" title="${__("Expand all")}">${APUI.icon("expand")}</button>
					<button type="button" class="ap-icon-btn ap-collapse-all" title="${__("Collapse all")}">${APUI.icon("collapse")}</button>
				</div>
			</div>
			<div class="ap-approver-list"></div>
		`);
		this.$list = this.$results.find(".ap-approver-list");

		this.$results.find(".ap-q").val(this.query).on("input", APUI.debounce(function () {
			me.query = $(this).val().toLowerCase().trim();
			me._paint_list();
		}, 120));
		this.$results.find(".ap-expand-all").on("click", () => this._toggle_all(true));
		this.$results.find(".ap-collapse-all").on("click", () => this._toggle_all(false));

		this.$list.on("click keydown", ".approver-card-header", function (e) {
			if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
			e.preventDefault();
			var $card = $(this).closest(".approver-card");
			me._toggle_card($card, !$card.hasClass("is-open"));
		});
		this.$list.on("click", ".detail-section-header", function () {
			$(this).toggleClass("collapsed").next(".detail-section-body").toggleClass("hidden");
		});

		this._paint_list();
	}

	_paint_list() {
		var q = this.query;
		var view = this.entries.filter(e => !q || String(e.data.approver_name || e.key).toLowerCase().includes(q));
		this.$results.find(".ap-count").html(`<strong>${view.length}</strong> ${__("of")} ${this.entries.length} ${__("approvers")}`);
		if (!view.length) {
			this.$list.html(APUI.empty_state({ icon: "search", compact: true, title: __("No matching approvers") }));
			return;
		}
		// Open the first card by default so the page shows detail immediately.
		this.$list.html(view.map((e, i) => this._buildApproverCard(e.data, e.total, i === 0 && !q)).join(""));
	}

	_toggle_card($card, open) {
		$card.toggleClass("is-open", open);
		$card.find(".approver-card-header").attr("aria-expanded", open ? "true" : "false");
		var $b = $card.find(".approver-card-body");
		open ? $b.stop(true, true).slideDown(180) : $b.stop(true, true).slideUp(150);
	}

	_toggle_all(open) {
		var me = this;
		this.$list.find(".approver-card").each(function () { me._toggle_card($(this), open); });
	}

	_buildApproverCard(data, total, open) {
		const missedCount  = (data.missed_attendance_requests || []).length;
		const leaveCount   = (data.leave_applications || []).length;
		const shortCount   = (data.short_leave_applications || []).length;
		const twoLateCount = (data.two_late_applications || []).length;

		let html =
			'<div class="approver-card' + (open ? " is-open" : "") + '">' +
			'<div class="approver-card-header" role="button" tabindex="0" aria-expanded="' + (open ? "true" : "false") + '">' +
			'<span class="ap-chevron">' + APUI.icon("chevron-right") + "</span>" +
			APUI.avatar(data.approver_name) +
			"<h3>" + this._esc(data.approver_name) + "</h3>" +
			'<div class="as-overall-summary">';
		if (missedCount)   html += this._chip("chip-missed",   missedCount,  __("Missed"));
		if (leaveCount)    html += this._chip("chip-leave",    leaveCount,   __("Leave"));
		if (shortCount)    html += this._chip("chip-short",    shortCount,   __("Short leave"));
		if (twoLateCount)  html += this._chip("chip-two-late", twoLateCount, __("Two late"));
		html += "</div>" +
			'<span class="pending-badge">' + total + " " + this._esc(__("pending")) + "</span>" +
			"</div>" +
			'<div class="approver-card-body"' + (open ? "" : ' style="display:none"') + ">";

		if (missedCount)   html += this._buildSection("missed-section",   __("Missed Attendance Requests"),          missedCount,   this._buildMissedTable(data.missed_attendance_requests));
		if (leaveCount)    html += this._buildSection("leave-section",    __("Leave Applications"),                  leaveCount,    this._buildLeaveTable(data.leave_applications));
		if (shortCount)    html += this._buildSection("short-section",    __("Short Leave Applications"),            shortCount,    this._buildShortTable(data.short_leave_applications));
		if (twoLateCount)  html += this._buildSection("two-late-section", __("Two Late Attendance \u2192 One Half Day"), twoLateCount, this._buildTwoLateTable(data.two_late_applications));

		html += "</div></div>";
		return html;
	}

	_chip(cls, count, label) {
		return (
			'<div class="as-summary-chip ' + cls + '">' +
			'<span class="chip-count">' + count + "</span>" +
			"<span>" + this._esc(label) + "</span>" +
			"</div>"
		);
	}

	_buildSection(sectionClass, title, count, tableHtml) {
		return (
			'<div class="detail-section ' + sectionClass + '">' +
			'<div class="detail-section-header">' +
			'<span class="ap-section-label">' + this._esc(title) + ' <span class="ap-count">' + count + "</span></span>" +
			'<span class="toggle-icon">' + APUI.icon("chevron-down") + "</span>" +
			"</div>" +
			'<div class="detail-section-body">' + tableHtml + "</div>" +
			"</div>"
		);
	}

	// ── Table builders ─────────────────────────────────────────────────────

	_tableWrap(headCells, rows) {
		const th = headCells.map((c) => "<th>" + this._esc(c) + "</th>").join("");
		return (
			'<table class="as-table"><thead><tr>' + th + "</tr></thead>" +
			"<tbody>" + rows.join("") + "</tbody></table>"
		);
	}

	_buildMissedTable(records) {
		const rows = records.map((r) =>
			"<tr>" +
			"<td>" + this._esc(r.employee) + "</td>" +
			"<td>" + this._esc(r.employee_name) + "</td>" +
			"<td>" + this._esc(r.department) + "</td>" +
			"<td>" + this._esc(r.attendance_date) + "</td>" +
			"<td>" + this._esc(r.status) + "</td>" +
			"<td>" + this._deskLink("Missed Attendance Request", r.name) + "</td>" +
			"</tr>"
		);
		return this._tableWrap(
			[__("Employee ID"), __("Employee Name"), __("Department"), __("Attendance Date"), __("Status"), __("ID")],
			rows
		);
	}

	_buildLeaveTable(records) {
		const rows = records.map((r) =>
			"<tr>" +
			"<td>" + this._esc(r.employee) + "</td>" +
			"<td>" + this._esc(r.employee_name) + "</td>" +
			"<td>" + this._esc(r.department) + "</td>" +
			"<td>" + this._esc(r.from_date) + "</td>" +
			"<td>" + this._esc(r.to_date) + "</td>" +
			"<td>" + this._esc(r.total_leave_days) + "</td>" +
			"<td>" + this._esc(r.status) + "</td>" +
			"<td>" + this._esc(r.leave_type) + "</td>" +
			"<td>" + this._deskLink("Leave Application", r.name) + "</td>" +
			"</tr>"
		);
		return this._tableWrap(
			[__("Employee ID"), __("Employee Name"), __("Department"), __("From Date"), __("To Date"),
			 __("Total Days"), __("Status"), __("Leave Type"), __("ID")],
			rows
		);
	}

	_buildShortTable(records) {
		const rows = records.map((r) =>
			"<tr>" +
			"<td>" + this._esc(r.employee) + "</td>" +
			"<td>" + this._esc(r.employee_name) + "</td>" +
			"<td>" + this._esc(r.department) + "</td>" +
			"<td>" + this._esc(r.attendance_date) + "</td>" +
			"<td>" + this._esc(r.status) + "</td>" +
			"<td>" + this._deskLink("Short Leave Application", r.name) + "</td>" +
			"</tr>"
		);
		return this._tableWrap(
			[__("Employee ID"), __("Employee Name"), __("Department"), __("Attendance Date"), __("Status"), __("ID")],
			rows
		);
	}

	_buildTwoLateTable(records) {
		const rows = records.map((r) =>
			"<tr>" +
			"<td>" + this._esc(r.employee) + "</td>" +
			"<td>" + this._esc(r.employee_name) + "</td>" +
			"<td>" + this._esc(r.department) + "</td>" +
			"<td>" + this._esc(r.attendance_date) + "</td>" +
			"<td>" + this._esc(r.second_attendance_date) + "</td>" +
			"<td>" + this._esc(r.status) + "</td>" +
			"<td>" + this._deskLink("Two Late Attendance To One Half Day", r.name) + "</td>" +
			"</tr>"
		);
		return this._tableWrap(
			[__("Employee ID"), __("Employee Name"), __("Department"), __("First Date"), __("Second Date"), __("Status"), __("ID")],
			rows
		);
	}

	// ── Utilities ──────────────────────────────────────────────────────────

	_esc(str) {
		if (str === null || str === undefined) return "";
		return String(str)
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;")
			.replace(/'/g, "&#39;");
	}

	_deskLink(doctype, docname) {
		const slug = doctype.toLowerCase().replace(/\s+/g, "-");
		const href = "/desk/" + slug + "/" + encodeURIComponent(docname);
		return '<a href="' + href + '" target="_blank" rel="noopener">' + this._esc(docname) + "</a>";
	}
}
