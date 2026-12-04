// ─────────────────────────────────────────────────────────────────────────────
// Attendance Processor — shared UI layer (window.APUI)
// Loaded on every desk page via app_include_js.
//
//   APUI.*               markup helpers (icons, badges, tables, empty states)
//   APUI.PERIODS         date-range presets (week / month / year)
//   APUI.FilterBar       period picker + optional employee filter, auto-fires
//   APUI.AnalysisReport  base class shared by Attendance Summary + HR Report
// ─────────────────────────────────────────────────────────────────────────────

(function () {
	"use strict";

	// ── Icons (24×24 stroke, Lucide geometry) ─────────────────────────────────
	var ICONS = {
		"chevron-right": '<path d="m9 18 6-6-6-6"/>',
		"chevron-down":  '<path d="m6 9 6 6 6-6"/>',
		"chevron-left":  '<path d="m15 18-6-6 6-6"/>',
		"arrow-right":   '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
		"arrow-left":    '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
		"external":      '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
		"search":        '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
		"x":             '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
		"check":         '<path d="M20 6 9 17l-5-5"/>',
		"check-circle":  '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
		"users":         '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
		"user-check":    '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/>',
		"user-plus":     '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/>',
		"alert":         '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
		"clock":         '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
		"calendar":      '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
		"calendar-check":'<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>',
		"clipboard":     '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
		"mail":          '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
		"send":          '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
		"sliders":       '<path d="M21 4h-7"/><path d="M10 4H3"/><path d="M21 12h-9"/><path d="M8 12H3"/><path d="M21 20h-5"/><path d="M12 20H3"/><path d="M14 2v4"/><path d="M8 10v4"/><path d="M16 18v4"/>',
		"inbox":         '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z"/>',
		"lock":          '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
		"refresh":       '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
		"file-text":     '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/>',
		"sheet":         '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M8 13h8"/><path d="M8 17h8"/><path d="M12 11v8"/>',
		"download":      '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
		"timer":         '<path d="M10 2h4"/><path d="m12 14 3-3"/><circle cx="12" cy="14" r="8"/>',
		"filter":        '<path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3Z"/>',
		"layers":        '<path d="m12 2 10 5-10 5L2 7l10-5Z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
		"wallet":        '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
		"minus-circle":  '<circle cx="12" cy="12" r="10"/><path d="M8 12h8"/>',
		"expand":        '<path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/>',
		"collapse":      '<path d="m7 20 5-5 5 5"/><path d="m7 4 5 5 5-5"/>',
		"activity":      '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
		"trending":      '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
	};

	function icon(name, cls) {
		return '<svg class="ap-icon' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" aria-hidden="true">' +
			(ICONS[name] || "") + "</svg>";
	}

	function esc(s) {
		if (s === null || s === undefined) return "";
		return String(s)
			.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
	}

	function t(s, args) { return (typeof __ === "function") ? __(s, args) : s; }

	// Frappe's Date control always opens its calendar on the "left" side
	// (aligned to the input's left edge). For inputs near the right edge of
	// the page that pushes half the calendar off screen, so flip it to the
	// "right" side whenever it would not fit.
	function keep_datepicker_on_screen(control) {
		if (!control || typeof control.update_datepicker_position !== "function") return;
		var orig = control.update_datepicker_position.bind(control);
		control.update_datepicker_position = function () {
			orig();
			var dp = control.datepicker;
			if (!dp || !dp.$datepicker || !control.$input) return;
			var vertical = String((dp.opts && dp.opts.position) || "bottom left").split(" ")[0];
			var picker_w = dp.$datepicker.outerWidth() || 250;
			var input_left = control.$input.offset().left - $(window).scrollLeft();
			var input_right = input_left + control.$input.outerWidth();
			var win_w = $(window).width();
			var side;
			if (input_left + picker_w > win_w - 8 && input_right - picker_w >= 8) side = "right";
			else if (input_right - picker_w < 8 && input_left + picker_w <= win_w - 8) side = "left";
			if (side) dp.update("position", vertical + " " + side);
		};
	}

	function fmt_num(n) {
		n = Number(n) || 0;
		return (Math.round(n * 100) / 100).toLocaleString();
	}

	// ── Attendance issue categories ───────────────────────────────────────────
	var ISSUE_TYPES = [
		{ key: "missed_attendance_request", tone: "missed",   label: "Missed Attendance",   short: "Missed",     plural: "Missed Attendance",  icon: "clock" },
		{ key: "leave_application",         tone: "leave",    label: "Leave Application",   short: "Leave",      plural: "Leave Applications", icon: "calendar" },
		{ key: "short_leave_application",   tone: "short",    label: "Short Leave",         short: "Short leave", plural: "Short Leave",       icon: "timer" },
		{ key: "two_late_to_half_day",      tone: "two-late", label: "Two Late → Half Day", short: "Two late",   plural: "Two Late → Half Day", icon: "alert" },
	];

	// ── Avatars ───────────────────────────────────────────────────────────────
	var AVATAR_HUES = [221, 262, 190, 152, 24, 340, 199, 280, 12, 168];

	function initials(name) {
		var parts = String(name || "").trim().split(/\s+/).filter(Boolean);
		if (!parts.length) return "?";
		var first = parts[0][0] || "";
		var last  = parts.length > 1 ? parts[parts.length - 1][0] : "";
		return esc((first + last).toUpperCase());
	}

	function avatar(name, key) {
		var s = String(key || name || ""), h = 0;
		for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
		var hue = AVATAR_HUES[h % AVATAR_HUES.length];
		return '<span class="ap-avatar" style="--ap-av-h:' + hue + '">' + initials(name) + "</span>";
	}

	// ── Period presets ────────────────────────────────────────────────────────
	var D = "YYYY-MM-DD";
	var PERIODS = {
		"This Week":  function () { return [moment().startOf("isoWeek"), moment().endOf("isoWeek")]; },
		"Last Week":  function () { var m = moment().subtract(1, "weeks"); return [m.clone().startOf("isoWeek"), m.clone().endOf("isoWeek")]; },
		"This Month": function () { return [moment().startOf("month"), moment().endOf("month")]; },
		"Last Month": function () { var m = moment().subtract(1, "months"); return [m.clone().startOf("month"), m.clone().endOf("month")]; },
		"This Year":  function () { return [moment().startOf("year"), moment().endOf("year")]; },
		"Last Year":  function () { var m = moment().subtract(1, "years"); return [m.clone().startOf("year"), m.clone().endOf("year")]; },
	};
	var DEFAULT_PRESETS = ["This Week", "Last Week", "This Month", "Last Month", "This Year", "Last Year"];

	function period_range(preset) {
		var r = PERIODS[preset] && PERIODS[preset]();
		return r ? [r[0].format(D), r[1].format(D)] : null;
	}

	function fmt_range(from, to) {
		var a = moment(from), b = moment(to);
		if (!a.isValid() || !b.isValid()) return "";
		if (a.year() === b.year()) {
			if (a.month() === b.month()) return a.format("D") + " – " + b.format("D MMM YYYY");
			return a.format("D MMM") + " – " + b.format("D MMM YYYY");
		}
		return a.format("D MMM YYYY") + " – " + b.format("D MMM YYYY");
	}

	// Headline for a period: "November 2026", "2025", "Week of 23 Nov", …
	function period_title(preset, from, to) {
		var a = moment(from), b = moment(to);
		if (!a.isValid() || !b.isValid()) return "";
		if (preset === "This Year" || preset === "Last Year") return a.format("YYYY");
		if (preset === "This Month" || preset === "Last Month") return a.format("MMMM YYYY");
		if (preset === "This Week" || preset === "Last Week") return t("Week of {0}", [a.format("D MMM YYYY")]);
		if (a.isSame(a.clone().startOf("month"), "day") && b.isSame(a.clone().endOf("month"), "day")) return a.format("MMMM YYYY");
		if (a.isSame(a.clone().startOf("year"), "day") && b.isSame(a.clone().endOf("year"), "day")) return a.format("YYYY");
		return fmt_range(from, to);
	}

	// ── Markup helpers ────────────────────────────────────────────────────────

	// cards: [{ label, value, tone?, icon?, sub?, filter?, pct? }]
	function stat_cards(cards, active) {
		return '<div class="ap-stats">' + cards.map(function (c) {
			var tone  = c.tone ? " ap-tone-" + c.tone : "";
			var lead  = '<span class="ap-stat-icon">' + icon(c.icon || "activity") + "</span>";
			var zero  = !Number(c.value) ? " is-zero" : "";
			var click = c.filter ? " is-clickable" : "";
			var on    = (c.filter && c.filter !== "all" && c.filter === active) ? " is-active" : "";
			var attrs = c.filter ? ' role="button" tabindex="0" data-filter="' + esc(c.filter) + '" aria-pressed="' + (on ? "true" : "false") + '"' : "";
			var bar   = (c.pct !== undefined)
				? '<div class="ap-stat-bar"><span style="width:' + Math.max(0, Math.min(100, c.pct)) + '%"></span></div>' : "";
			return '<div class="ap-stat' + tone + click + on + '"' + attrs + ">" +
				'<div class="ap-stat-top">' + lead +
				'<span class="ap-stat-label" title="' + esc(t(c.label)) + '">' + esc(t(c.label)) + "</span></div>" +
				'<div class="ap-stat-value' + zero + '">' + esc(fmt_num(c.value)) + "</div>" +
				(c.sub ? '<div class="ap-stat-sub">' + c.sub + "</div>" : "") +
				bar + "</div>";
		}).join("") + "</div>";
	}

	function badge(text, tone, opts) {
		opts = opts || {};
		var lead = opts.icon ? icon(opts.icon) : (tone && !opts.no_dot ? '<span class="ap-dot"></span>' : "");
		var count = (opts.count !== undefined) ? '<span class="ap-badge-count">' + esc(opts.count) + "</span> " : "";
		return '<span class="ap-badge' + (tone ? " ap-tone-" + tone : "") + '">' +
			lead + "<span>" + count + esc(text) + "</span></span>";
	}

	function empty_state(opts) {
		return '<div class="ap-empty' + (opts.compact ? " is-compact" : "") + '">' +
			'<div class="ap-empty-icon' + (opts.tone ? " ap-tone-" + opts.tone : "") + '">' + icon(opts.icon || "inbox") + "</div>" +
			(opts.title ? '<p class="ap-empty-title">' + esc(opts.title) + "</p>" : "") +
			(opts.html || opts.text ? '<p class="ap-empty-text">' + (opts.html || esc(opts.text)) + "</p>" : "") +
			"</div>";
	}

	function no_access(wrapper) {
		$(wrapper).html('<div class="ap-page">' + empty_state({
			icon:  "lock",
			title: t("Access restricted"),
			text:  t("You do not have permission to access this page. Contact your system administrator if you need access."),
		}) + "</div>");
	}

	function ext_link(href, label) {
		return '<a class="ap-ext-link" href="' + esc(href) + '" target="_blank" rel="noopener">' +
			esc(label) + icon("external") + "</a>";
	}

	function search_input(cls, placeholder) {
		return '<div class="ap-search">' + icon("search") +
			'<input type="search" class="ap-input ' + cls + '" placeholder="' + esc(placeholder) + '" autocomplete="off">' +
			"</div>";
	}

	function skeleton(kind) {
		var stats = '<div class="ap-stats">' + [1, 2, 3, 4, 5, 6].map(function () {
			return '<div class="ap-stat ap-skel-card"><span class="ap-skel" style="width:55%"></span>' +
				'<span class="ap-skel ap-skel-lg" style="width:35%"></span></div>';
		}).join("") + "</div>";
		var rows = '<div class="ap-emp-list">' + [1, 2, 3, 4, 5, 6, 7].map(function (i) {
			return '<div class="ap-emp-card"><div class="ap-emp-header is-skel">' +
				'<span class="ap-skel ap-skel-circle"></span>' +
				'<span class="ap-emp-ident"><span class="ap-skel" style="width:' + (28 + (i * 7) % 20) + '%"></span>' +
				'<span class="ap-skel ap-skel-sm" style="width:12%"></span></span>' +
				'<span class="ap-skel ap-skel-pill"></span><span class="ap-skel ap-skel-pill"></span></div></div>';
		}).join("") + "</div>";
		if (kind === "table") {
			rows = '<div class="ap-table-wrap ap-skel-table">' + [1, 2, 3, 4, 5, 6, 7, 8].map(function (i) {
				return '<div class="ap-skel-row"><span class="ap-skel" style="width:' + (20 + (i * 9) % 25) + '%"></span>' +
					'<span class="ap-skel" style="width:14%"></span><span class="ap-skel" style="width:10%"></span>' +
					'<span class="ap-skel" style="width:10%"></span></div>';
			}).join("") + "</div>";
		}
		return '<div class="ap-skeleton" aria-busy="true" aria-label="' + esc(t("Loading")) + '">' + stats + rows + "</div>";
	}

	// Totals per issue type across a result set.
	function issue_totals(data) {
		var out = {};
		ISSUE_TYPES.forEach(function (it) { out[it.key] = { records: 0, employees: 0 }; });
		(data || []).forEach(function (emp) {
			ISSUE_TYPES.forEach(function (it) {
				var n = ((emp.issues || {})[it.key] || []).length;
				out[it.key].records += n;
				if (n) out[it.key].employees += 1;
			});
		});
		return out;
	}

	function pct(n, d) { return d ? Math.round((n / d) * 100) : 0; }

	// Clickable KPI row for attendance-analysis pages.
	function analysis_stats(data, active) {
		var totals = issue_totals(data);
		var n      = data.length;
		var with_issues = data.filter(function (e) { return e.total_issues > 0; }).length;
		var cards = [
			{ label: "Employees analysed", value: n, icon: "users", filter: "all",
			  sub: t("{0} with no issues", [fmt_num(n - with_issues)]) },
			{ label: "With issues", value: with_issues, icon: "alert", tone: "accent", filter: "issues",
			  sub: t("{0}% of employees", [pct(with_issues, n)]), pct: pct(with_issues, n) },
		];
		ISSUE_TYPES.forEach(function (it) {
			var tt = totals[it.key];
			cards.push({
				label: it.plural, value: tt.records, tone: it.tone, icon: it.icon, filter: it.key,
				sub: t("{0} employees", [fmt_num(tt.employees)]), pct: pct(tt.employees, n),
			});
		});
		return stat_cards(cards, active);
	}

	function issue_badges(emp) {
		if (!(emp.total_issues > 0)) return badge(t("All clear"), "success", { icon: "check" });
		return ISSUE_TYPES.map(function (it) {
			var n = ((emp.issues || {})[it.key] || []).length;
			return n ? badge(t(it.short), it.tone, { count: n }) : "";
		}).join("");
	}

	function trim_time(v) {
		return v ? String(v).replace(/(\d{2}:\d{2}:\d{2})\.\d+/, "$1") : "";
	}

	function fmt_date(v) {
		if (!v) return "";
		var m = moment(v);
		return m.isValid() ? m.format("ddd, D MMM YYYY") : v;
	}

	// "Apply" opens the Attendance record and runs its own button flow for this
	// issue type (see public/js/attendance_apply.js), e.g. Missed Attendance →
	// the "Create Missed Attendance Request" button.
	function apply_link(rec, it) {
		var href = "/desk/attendance/" + encodeURIComponent(rec.name) + "?ap_apply=" + encodeURIComponent(it.key);
		return '<a class="ap-ext-link ap-apply-link" href="' + esc(href) + '" target="_blank" rel="noopener" title="' +
			esc(t("Apply for {0}", [t(it.label)])) + '">' + esc(t("Apply")) + icon("arrow-right") + "</a>";
	}

	// Apply is shown only when the report allows it and the viewer may apply for
	// this record: System Managers for anyone, others for their own Employee.
	function can_apply(rec, opts) {
		var p = opts.apply_links && opts.apply_permission;
		if (!p || !rec.name) return false;
		return !!p.all || (p.employees || []).indexOf(rec.employee) !== -1;
	}

	function issue_table(records, it, opts) {
		opts = opts || {};
		var dash = '<span class="ap-muted">—</span>';
		var cell = function (v) { return (v === null || v === undefined || v === "") ? dash : esc(v); };
		var rows = records.map(function (rec) {
			var remark = rec.custom_remarks || "";
			return "<tr>" +
				'<td class="ap-num">' + cell(fmt_date(rec.attendance_date)) + "</td>" +
				"<td>" + cell(rec.status || rec.custom_ucsc_status) + "</td>" +
				'<td class="ap-num">' + cell(trim_time(rec.in_time)) + "</td>" +
				'<td class="ap-num">' + cell(trim_time(rec.out_time)) + "</td>" +
				"<td>" + cell(rec.shift) + "</td>" +
				'<td class="is-truncate" title="' + esc(remark) + '">' + cell(remark) + "</td>" +
				'<td class="is-right ap-rec-links">' + (rec.name
					? (can_apply(rec, opts) ? apply_link(rec, it) : "") +
					  ext_link("/desk/attendance/" + encodeURIComponent(rec.name), t("Open"))
					: "") + "</td>" +
				"</tr>";
		}).join("");

		return '<div class="ap-issue-group ap-tone-' + it.tone + '">' +
			'<div class="ap-issue-head"><span class="ap-issue-icon">' + icon(it.icon) + "</span>" +
			esc(t(it.plural || it.label)) +
			'<span class="ap-count">' + records.length + " " + (records.length === 1 ? t("record") : t("records")) + "</span></div>" +
			'<div class="ap-table-wrap"><table class="ap-table is-fixed" style="min-width:720px;">' +
			'<colgroup><col style="width:15%"><col style="width:12%"><col style="width:15%"><col style="width:15%">' +
			'<col style="width:10%"><col><col style="width:' + (opts.apply_links ? "17%" : "9%") + '"></colgroup><thead><tr>' +
			"<th>" + t("Date") + "</th><th>" + t("Status") + "</th><th>" + t("In") + "</th><th>" + t("Out") + "</th>" +
			"<th>" + t("Shift") + "</th><th>" + t("Remarks") + '</th><th class="is-right"></th>' +
			"</tr></thead><tbody>" + rows + "</tbody></table></div></div>";
	}

	// Expanded body for one employee in the analysis accordion.
	function issue_body(emp, opts) {
		var html = "";
		if (emp.total_issues > 0) {
			ISSUE_TYPES.forEach(function (it) {
				var recs = (emp.issues || {})[it.key] || [];
				if (recs.length) html += issue_table(recs, it, opts);
			});
		} else {
			html = '<div class="ap-all-clear">' + icon("check-circle") +
				esc(t("No uncovered attendance issues for this period.")) + "</div>";
		}
		html += '<div class="ap-emp-footer">' +
			ext_link("/desk/employee/" + encodeURIComponent(emp.employee_id), t("View employee record")) + "</div>";
		return html;
	}

	// Toggle a single accordion row; the body is rendered on first open.
	function toggle_row($card, open) {
		var $body = $card.find("> .ap-emp-body");
		var is_open = $card.hasClass("is-open");
		if (open === undefined) open = !is_open;
		if (open === is_open) return;
		if (open && !$body.data("rendered")) {
			var emp = $card.data("emp");
			if (emp) $body.html(issue_body(emp, $card.data("ap-opts")));
			$body.data("rendered", true);
		}
		$card.toggleClass("is-open", open);
		$card.find("> .ap-emp-header").attr("aria-expanded", open ? "true" : "false");
		open ? $body.stop(true, true).slideDown(180) : $body.stop(true, true).slideUp(150);
	}

	function download(result) {
		try {
			var bytes = Uint8Array.from(atob(result.content), function (c) { return c.charCodeAt(0); });
			var url = URL.createObjectURL(new Blob([bytes], { type: result.content_type }));
			var a = document.createElement("a");
			a.href = url;
			a.download = result.filename;
			document.body.appendChild(a);
			a.click();
			document.body.removeChild(a);
			setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
		} catch (err) {
			console.error("Attendance Processor download error:", err);
			frappe.msgprint({
				title:     t("Download Failed"),
				message:   t("The file could not be downloaded. Please try again."),
				indicator: "red",
			});
		}
	}

	function debounce(fn, ms) {
		var h;
		return function () {
			var args = arguments, self = this;
			clearTimeout(h);
			h = setTimeout(function () { fn.apply(self, args); }, ms);
		};
	}

	// Page hero: back link + headline period + live status + refresh.
	function hero(opts) {
		return '<div class="ap-hero">' +
			'<div class="ap-hero-main">' +
			'<a class="ap-back" href="/desk/attendance-processor-home">' + icon("arrow-left") + esc(t("Attendance workspace")) + "</a>" +
			'<div class="ap-hero-eyebrow">' + esc(opts.eyebrow || t("Reporting period")) + "</div>" +
			'<h2 class="ap-hero-title">—</h2>' +
			'<div class="ap-hero-sub"></div>' +
			"</div>" +
			'<div class="ap-hero-side">' +
			'<span class="ap-live"><span class="ap-live-dot"></span><span class="ap-live-text">' + esc(t("Loading…")) + "</span></span>" +
			'<button type="button" class="btn btn-default btn-sm ap-refresh" title="' + esc(t("Reload")) + '">' + icon("refresh") + "<span>" + esc(t("Refresh")) + "</span></button>" +
			"</div></div>";
	}

	// ─────────────────────────────────────────────────────────────────────────
	// FilterBar — segmented period picker, custom date range, employee chips.
	// Calls opts.on_change(state) (debounced) whenever anything changes.
	// state: { preset, from, to, employees: [] }
	// ─────────────────────────────────────────────────────────────────────────
	class FilterBar {
		constructor(opts) {
			this.opts = Object.assign({
				presets:   DEFAULT_PRESETS,
				preset:    "This Month",
				employees: false,
				dates:     true,
			}, opts || {});
			var r = period_range(this.opts.preset) || period_range("This Month");
			this.state = { preset: this.opts.preset, from: r[0], to: r[1], employees: [] };
			this._syncing = false;
			this._fire = debounce(() => this.opts.on_change && this.opts.on_change(this.get_state()), 250);
			this._render();
		}

		get_state() {
			return Object.assign({}, this.state, { employees: this.state.employees.slice() });
		}

		_render() {
			var me = this;
			var seg = this.opts.presets.map(p =>
				`<button type="button" class="ap-seg-btn" data-preset="${esc(p)}">${esc(t(p))}</button>`
			).join("") + `<button type="button" class="ap-seg-btn" data-preset="Custom">${icon("calendar")}${esc(t("Custom"))}</button>`;

			this.$el = $(`
				<div class="ap-filterbar">
					<div class="ap-fb-row">
						<div class="ap-seg" role="group" aria-label="${esc(t("Period"))}">${seg}</div>
						<div class="ap-fb-dates" ${this.opts.dates ? "" : 'style="display:none"'}>
							<div class="ap-fb-date ap-fb-from"></div>
							<span class="ap-fb-arrow">${icon("arrow-right")}</span>
							<div class="ap-fb-date ap-fb-to"></div>
						</div>
					</div>
					${this.opts.employees ? `
					<div class="ap-fb-row ap-fb-emp-row">
						<div class="ap-fb-emp">${icon("user-plus")}<div class="ap-fb-emp-control"></div></div>
						<div class="ap-fb-chips"></div>
					</div>` : ""}
				</div>
			`).appendTo(this.opts.parent);

			this.$el.find(".ap-seg-btn").on("click", function () {
				var p = $(this).data("preset");
				if (p === "Custom") {
					me.state.preset = "Custom";
					me._paint_seg();
					me.c_from && me.c_from.$input && me.c_from.$input.trigger("focus");
					return;
				}
				me.set_preset(p);
			});

			if (this.opts.dates) {
				var mk = (cls, placeholder) => frappe.ui.form.make_control({
					parent: this.$el.find(cls),
					df: {
						fieldtype: "Date", fieldname: "ap" + cls.replace(/\W/g, "_"),
						placeholder: placeholder,
						change: () => this._on_date_change(),
					},
					render_input: true,
				});
				this.c_from = mk(".ap-fb-from", t("From"));
				this.c_to   = mk(".ap-fb-to", t("To"));
				keep_datepicker_on_screen(this.c_from);
				keep_datepicker_on_screen(this.c_to);
			}

			if (this.opts.employees) {
				this.c_emp = frappe.ui.form.make_control({
					parent: this.$el.find(".ap-fb-emp-control"),
					df: {
						fieldtype: "Link", options: "Employee", fieldname: "ap_fb_employee",
						placeholder: t("Filter by employee…"),
						change: () => {
							var v = this.c_emp.get_value();
							if (!v) return;
							if (!this.state.employees.includes(v)) {
								this.state.employees.push(v);
								this._paint_chips();
								this._fire();
							}
							setTimeout(() => this.c_emp.set_value(""), 0);
						},
					},
					render_input: true,
				});
				this._paint_chips();
			}

			this._paint_seg();
			this._sync_dates();
		}

		set_preset(p) {
			var r = period_range(p);
			if (!r) return;
			this.state.preset = p;
			this.state.from = r[0];
			this.state.to = r[1];
			this._paint_seg();
			this._sync_dates();
			this._fire();
		}

		_sync_dates() {
			if (!this.c_from) return;
			this._syncing = true;
			Promise.all([this.c_from.set_value(this.state.from), this.c_to.set_value(this.state.to)])
				.then(() => setTimeout(() => { this._syncing = false; }, 50))
				.catch(() => { this._syncing = false; });
		}

		_on_date_change() {
			if (this._syncing || !this.c_from) return;
			var f = this.c_from.get_value(), to = this.c_to.get_value();
			if (!f || !to) return;
			if (f === this.state.from && to === this.state.to) return;
			if (moment(f).isAfter(moment(to))) {
				frappe.show_alert({ message: t("From date must be on or before To date."), indicator: "orange" }, 4);
				return;
			}
			this.state.from = f;
			this.state.to = to;
			this.state.preset = "Custom";
			this._paint_seg();
			this._fire();
		}

		_paint_seg() {
			var p = this.state.preset;
			this.$el.find(".ap-seg-btn").each(function () {
				var on = $(this).data("preset") === p;
				$(this).toggleClass("is-active", on).attr("aria-pressed", on ? "true" : "false");
			});
			this.$el.toggleClass("is-custom", p === "Custom");
		}

		_paint_chips() {
			var me = this, $w = this.$el.find(".ap-fb-chips").empty();
			var sel = this.state.employees;
			if (!sel.length) {
				$w.append(`<span class="ap-filter-empty">${esc(t("Showing all employees"))}</span>`);
				return;
			}
			sel.forEach(emp => {
				$w.append(`<span class="ap-chip">${avatar(emp)}<span>${esc(emp)}</span>` +
					`<span class="ap-pill-remove" role="button" tabindex="0" data-emp="${esc(emp)}" title="${esc(t("Remove"))}">${icon("x")}</span></span>`);
			});
			if (sel.length > 1) $w.append(`<button type="button" class="ap-link-btn ap-pill-clear-all">${esc(t("Clear all"))}</button>`);
			$w.find(".ap-pill-remove").on("click keydown", function (e) {
				if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
				var emp = String($(this).data("emp"));
				me.state.employees = me.state.employees.filter(x => x !== emp);
				me._paint_chips();
				me._fire();
			});
			$w.find(".ap-pill-clear-all").on("click", function () {
				me.state.employees = [];
				me._paint_chips();
				me._fire();
			});
		}
	}

	// ─────────────────────────────────────────────────────────────────────────
	// AnalysisReport — shared page controller for attendance-analysis reports.
	// Loads the current month immediately and reloads whenever filters change.
	// Subclasses may override: row_actions(emp), on_row_action($btn, emp),
	// setup_actions(), shell_before(), shell_after().
	// ─────────────────────────────────────────────────────────────────────────
	class AnalysisReport {
		constructor(page, opts) {
			this.page = page;
			this.opts = opts || {};
			this.data = [];
			this.view = [];
			this.filter = "all";
			this.query = "";
			this.sort_order = "issues_desc";
			this._req = 0;
			this.loaded = false;

			this.$wrap = $(`<div class="ap-page ap-report">${hero({ eyebrow: this.opts.eyebrow })}</div>`).appendTo(this.page.main);
			this.shell_before && this.shell_before();
			this.$report = $('<div class="ap-report-panel"></div>').appendTo(this.$panel_parent || this.$wrap);

			this.filters = new FilterBar({
				parent:    this.$report,
				employees: true,
				preset:    this.opts.preset || "This Month",
				on_change: () => this.load(),
			});
			this.$results = $('<div class="ap-results"></div>').appendTo(this.$report);
			this.shell_after && this.shell_after();

			this.$wrap.find(".ap-refresh").on("click", () => this.load());
			this.setup_actions && this.setup_actions();
			this.load();
		}

		// Current filter state shortcuts
		get from() { return this.filters.state.from; }
		get to() { return this.filters.state.to; }
		get employees() { return this.filters.state.employees; }

		_set_live(state, text) {
			var $l = this.$wrap.find(".ap-live");
			$l.attr("data-state", state).find(".ap-live-text").text(text);
		}

		_paint_hero() {
			var s = this.filters.state;
			this.$wrap.find(".ap-hero-title").text(period_title(s.preset, s.from, s.to));
			var sub = fmt_range(s.from, s.to);
			if (s.employees.length) sub += " · " + t("{0} selected employee(s)", [s.employees.length]);
			this.$wrap.find(".ap-hero-sub").text(sub);
		}

		load() {
			var me = this, id = ++this._req;
			this._paint_hero();
			this._set_live("loading", t("Updating…"));
			this.$wrap.find(".ap-refresh").prop("disabled", true).addClass("is-spinning");
			if (!this.loaded) this.$results.html(skeleton());
			else this.$results.addClass("is-stale");

			frappe.call({
				method: "attendance_processor.utils.api.get_attendance_analysis",
				args:   { from_date: this.from, to_date: this.to, employees: JSON.stringify(this.employees) },
				callback(r) {
					if (id !== me._req) return;
					me.data = r.message || [];
					me.loaded = true;
					me._render();
					me._set_live("ok", t("Updated {0}", [moment().format("h:mm A")]));
				},
				error() {
					if (id !== me._req) return;
					me._set_live("error", t("Could not load"));
					me.$results.removeClass("is-stale").html(empty_state({
						icon: "alert", tone: "missed",
						title: t("Something went wrong"),
						text:  t("The report could not be loaded. Use Refresh to try again."),
					}));
				},
				always() {
					if (id !== me._req) return;
					me.$wrap.find(".ap-refresh").prop("disabled", false).removeClass("is-spinning");
				},
			});
		}

		_render() {
			var me = this;
			this.$results.removeClass("is-stale").empty();

			if (!this.data.length) {
				this.$results.html(empty_state({
					icon:  "users",
					title: t("No attendance in this period"),
					text:  t("No active employees have attendance records for the selected period and filters."),
				}));
				return;
			}

			this.$results.append('<div class="ap-kpis"></div>');
			this._paint_kpis();

			this.$results.append(`
				<div class="ap-toolbar">
					${search_input("ap-q", t("Search by name or employee ID"))}
					<select class="ap-select ap-sort" aria-label="${esc(t("Sort"))}">
						<option value="issues_desc">${esc(t("Most issues first"))}</option>
						<option value="issues_asc">${esc(t("Fewest issues first"))}</option>
						<option value="name_asc">${esc(t("Name A–Z"))}</option>
						<option value="name_desc">${esc(t("Name Z–A"))}</option>
					</select>
					<div class="ap-active-filter"></div>
					<div class="ap-toolbar-meta">
						<span class="ap-count ap-num"></span>
						<span class="ap-toolbar-sep"></span>
						<button type="button" class="ap-icon-btn ap-expand-all" title="${esc(t("Expand all"))}">${icon("expand")}</button>
						<button type="button" class="ap-icon-btn ap-collapse-all" title="${esc(t("Collapse all"))}">${icon("collapse")}</button>
					</div>
				</div>
				<div class="ap-emp-list"></div>
			`);
			this.$list = this.$results.find(".ap-emp-list");

			this.$results.find(".ap-q").val(this.query).on("input", debounce(function () {
				me.query = $(this).val().toLowerCase().trim();
				me._paint_list();
			}, 120));
			this.$results.find(".ap-sort").val(this.sort_order).on("change", function () {
				me.sort_order = $(this).val();
				me._paint_list();
			});
			this.$results.find(".ap-expand-all").on("click", () => {
				this.$list.find(".ap-emp-card").each(function () { toggle_row($(this), true); });
			});
			this.$results.find(".ap-collapse-all").on("click", () => {
				this.$list.find(".ap-emp-card").each(function () { toggle_row($(this), false); });
			});
			this.$list.on("click keydown", ".ap-emp-header", function (e) {
				if ($(e.target).closest(".ap-row-action").length) return;
				if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
				if (e.type === "keydown") e.preventDefault();
				toggle_row($(this).closest(".ap-emp-card"));
			});
			this.$list.on("click", ".ap-row-action", function (e) {
				e.stopPropagation();
				var emp = $(this).closest(".ap-emp-card").data("emp");
				me.on_row_action && me.on_row_action($(this), emp);
			});

			this._paint_list();
		}

		_paint_kpis() {
			var me = this;
			var $k = this.$results.find(".ap-kpis").html(analysis_stats(this.data, this.filter));
			$k.find(".ap-stat.is-clickable").on("click keydown", function (e) {
				if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
				e.preventDefault();
				var f = $(this).data("filter");
				me.filter = (me.filter === f && f !== "all") ? "all" : f;
				me._paint_kpis();
				me._paint_list();
			});
		}

		_matches(emp) {
			var f = this.filter;
			if (f === "issues" && !(emp.total_issues > 0)) return false;
			if (f !== "all" && f !== "issues" && !((emp.issues || {})[f] || []).length) return false;
			var q = this.query;
			if (q && !((emp.employee_name || "").toLowerCase().includes(q) || (emp.employee_id || "").toLowerCase().includes(q))) return false;
			return true;
		}

		_paint_list() {
			var me = this;
			var order = this.sort_order;
			this.view = this.data.filter(e => this._matches(e)).sort((a, b) => {
				if (order === "issues_desc") return b.total_issues - a.total_issues;
				if (order === "issues_asc")  return a.total_issues - b.total_issues;
				var na = (a.employee_name || "").toLowerCase(), nb = (b.employee_name || "").toLowerCase();
				return order === "name_desc" ? nb.localeCompare(na) : na.localeCompare(nb);
			});

			this.$results.find(".ap-count").html(
				`<strong>${fmt_num(this.view.length)}</strong> ${esc(t("of"))} ${fmt_num(this.data.length)} ${esc(t("employees"))}`);

			var $af = this.$results.find(".ap-active-filter").empty();
			if (this.filter !== "all") {
				var it = ISSUE_TYPES.find(x => x.key === this.filter);
				var label = it ? t(it.plural) : t("With issues");
				$af.html(`<span class="ap-chip ap-chip-filter ${it ? "ap-tone-" + it.tone : ""}">${icon("filter")}<span>${esc(label)}</span>` +
					`<span class="ap-pill-remove" role="button" tabindex="0" title="${esc(t("Clear filter"))}">${icon("x")}</span></span>`);
				$af.find(".ap-pill-remove").on("click", () => { this.filter = "all"; this._paint_kpis(); this._paint_list(); });
			}

			this.$list.empty();
			if (!this.view.length) {
				this.$list.html(empty_state({
					icon: "search", compact: true,
					title: t("No matching employees"),
					text:  t("Try a different search or clear the active filter."),
				}));
				return;
			}

			var frag = document.createDocumentFragment();
			this.view.forEach(function (emp) {
				var $card = $(me._card_html(emp));
				$card.data("emp", emp);
				$card.data("ap-opts", me.opts);
				frag.appendChild($card[0]);
			});
			this.$list[0].appendChild(frag);
		}

		_card_html(emp) {
			var sev = emp.total_issues >= 10 ? "high" : emp.total_issues >= 4 ? "mid" : emp.total_issues > 0 ? "low" : "none";
			return `
				<div class="ap-emp-card">
					<div class="ap-emp-header" role="button" tabindex="0" aria-expanded="false">
						<span class="ap-chevron">${icon("chevron-right")}</span>
						${avatar(emp.employee_name, emp.employee_id)}
						<span class="ap-emp-ident">
							<span class="ap-emp-name">${esc(emp.employee_name)}</span>
							<span class="ap-emp-id">${esc(emp.employee_id)}</span>
						</span>
						<span class="ap-badges">${issue_badges(emp)}</span>
						<span class="ap-total" data-sev="${sev}" title="${esc(t("Total issues"))}">${emp.total_issues}</span>
						${this.row_actions ? `<span class="ap-emp-actions">${this.row_actions(emp)}</span>` : ""}
					</div>
					<div class="ap-emp-body" style="display:none;"></div>
				</div>`;
		}
	}

	window.APUI = {
		icon: icon,
		esc: esc,
		fmt_num: fmt_num,
		ISSUE_TYPES: ISSUE_TYPES,
		PERIODS: PERIODS,
		period_range: period_range,
		period_title: period_title,
		fmt_range: fmt_range,
		initials: initials,
		avatar: avatar,
		stat_cards: stat_cards,
		analysis_stats: analysis_stats,
		badge: badge,
		issue_badges: issue_badges,
		issue_body: issue_body,
		empty_state: empty_state,
		no_access: no_access,
		ext_link: ext_link,
		search_input: search_input,
		skeleton: skeleton,
		toggle_row: toggle_row,
		download: download,
		debounce: debounce,
		hero: hero,
		FilterBar: FilterBar,
		AnalysisReport: AnalysisReport,
	};
}());
