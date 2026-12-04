// ─────────────────────────────────────────────────────────────────────────────
// Attendance Processor — Home / Hub page
// Provides a single place with cards linking to every page in the module.
// ─────────────────────────────────────────────────────────────────────────────

frappe.pages["attendance-processor-home"].on_page_load = function (wrapper) {
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __("Attendance Processor"),
		single_column: true,
	});

	new AttendanceProcessorHome(page);
};

// ─────────────────────────────────────────────────────────────────────────────

class AttendanceProcessorHome {
	constructor(page) {
		this.page = page;
		this._render();
	}

	_render() {
		var roles          = frappe.user_roles || [];
		var isManager      = roles.includes("System Manager");
		var isHRUser       = roles.includes("HR User");
		var isHRManager    = roles.includes("HR Manager");
		var isApprover     = roles.includes("Department Head Attendance Appr");

		var cards = [
			{
				// Every employee: their own checkout times for today (read only).
				route:       "my-checkout-time",
				icon:        "clock",
				tone:        "success",
				title:       __("My Checkout Time"),
				description: __("See when you can leave today: normal, short leave and half day checkout times."),
			},
			{
				route:       "attendance-summary-report",
				icon:        "clipboard",
				tone:        "short",
				title:       __("Attendance Summary Report"),
				description: __("Analyse attendance for any date range, review issues per employee and send summary emails."),
			},
		];

		if (isHRUser || isManager) {
			cards.push({
				route:       "hr-report",
				icon:        "mail",
				tone:        "two-late",
				title:       __("HR Report"),
				description: __("Send attendance summaries to individual employees and review the history of sent reports."),
			});
		}

		if (isHRUser || isHRManager || isManager) {
			cards.push({
				route:       "leave-balance-report",
				icon:        "calendar-check",
				tone:        "success",
				title:       __("Leave Balance Report"),
				description: __("Casual and Casual (Contract) leave balances for contract employees, by month."),
			});
		}

		if (isManager || isApprover) {
			cards.push({
				route:       "approver-summary",
				icon:        "user-check",
				tone:        "leave",
				title:       __("Approver Summary"),
				description: __("Pending attendance and leave items grouped by approver, ready for review."),
			});
		}

		if (isManager) {
			cards.push({
				route:       "attendance-processor-settings",
				icon:        "sliders",
				tone:        "neutral",
				title:       __("Settings"),
				description: __("Schedule weekly and monthly report emails, set send times and trigger reports on demand."),
			});
		}

		var cards_html = cards.map(c => `
			<a class="ap-hub-card ap-tone-${c.tone}" href="/desk/${frappe.utils.escape_html(c.route)}">
				<span class="ap-hub-icon">${APUI.icon(c.icon)}</span>
				<h3 class="ap-hub-title">${c.title}</h3>
				<p class="ap-hub-desc">${c.description}</p>
				<span class="ap-hub-link">${__("Open")} ${APUI.icon("arrow-right")}</span>
			</a>
		`).join("");

		var hour  = moment().hour();
		var greet = hour < 12 ? __("Good morning") : hour < 17 ? __("Good afternoon") : __("Good evening");
		var first = (frappe.session.user_fullname || "").split(" ")[0];

		this.$wrap = $(`
			<div class="ap-page ap-home">
				<div class="ap-welcome">
					<div class="ap-welcome-text">
						<div class="ap-hero-eyebrow">${moment().format("dddd, D MMMM YYYY")}</div>
						<h2 class="ap-welcome-title">${frappe.utils.escape_html(greet + (first ? ", " + first : ""))}</h2>
						<p class="ap-welcome-sub">${__("Review attendance, follow up on issues and keep approvals moving.")}</p>
					</div>
					<div class="ap-glance">
						<div class="ap-glance-head">
							<span>${__("{0} at a glance", [moment().format("MMMM")])}</span>
							<a href="/desk/attendance-summary-report">${__("Open report")} ${APUI.icon("arrow-right")}</a>
						</div>
						<div class="ap-glance-body">
							${[1, 2, 3].map(() => `<div class="ap-glance-item"><span class="ap-skel ap-skel-lg" style="width:50%"></span><span class="ap-skel ap-skel-sm" style="width:80%"></span></div>`).join("")}
						</div>
					</div>
				</div>
				<div class="ap-section-head">
					<h3 class="ap-section-title">${__("Tools")}</h3>
				</div>
				<div class="ap-hub-grid">${cards_html}</div>
			</div>
		`).appendTo($(this.page.main));

		this._load_glance();
		this._load_shift_d_card();
	}

	// Shift-D Attendance: only for employees on Shift-D and System Managers,
	// so the card is added once the server confirms access.
	_load_shift_d_card() {
		frappe.call({
			method: "attendance_processor.utils.shift_d.get_shift_d_access",
			callback: (r) => {
				if (!(r.message && r.message.allowed)) return;
				var $card = $(`
					<a class="ap-hub-card ap-tone-two-late" href="/desk/shift-d-attendance">
						<span class="ap-hub-icon">${APUI.icon("timer")}</span>
						<h3 class="ap-hub-title">${__("Shift-D Attendance")}</h3>
						<p class="ap-hub-desc">${__("Daily Shift-D hours and whether each week's target hours were covered.")}</p>
						<span class="ap-hub-link">${__("Open")} ${APUI.icon("arrow-right")}</span>
					</a>
				`);
				var $after = this.$wrap.find('.ap-hub-card[href="/desk/attendance-summary-report"]');
				if ($after.length) $card.insertAfter($after);
				else $card.appendTo(this.$wrap.find(".ap-hub-grid"));
			},
		});
	}

	_load_glance() {
		var $b = this.$wrap.find(".ap-glance-body");
		var r  = APUI.period_range("This Month");
		frappe.call({
			method: "attendance_processor.utils.api.get_attendance_analysis",
			args:   { from_date: r[0], to_date: r[1], employees: "[]" },
			callback(res) {
				var data   = res.message || [];
				var issues = data.filter(e => e.total_issues > 0).length;
				var total  = data.reduce((s, e) => s + (e.total_issues || 0), 0);
				var item   = (v, l, tone) => `<div class="ap-glance-item ${tone ? "ap-tone-" + tone : ""}">
					<span class="ap-glance-value">${APUI.fmt_num(v)}</span><span class="ap-glance-label">${l}</span></div>`;
				$b.html(
					item(data.length, __("Employees active")) +
					item(issues, __("With attendance issues"), issues ? "missed" : "success") +
					item(total, __("Open issues to resolve"), total ? "leave" : "success")
				);
			},
			error() {
				$b.html(`<div class="ap-glance-item"><span class="ap-glance-label">${__("Summary unavailable right now.")}</span></div>`);
			},
		});
	}
}
