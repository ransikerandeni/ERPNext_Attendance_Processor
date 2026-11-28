// ─────────────────────────────────────────────────────────────────────────────
// HR Report — Frappe desk page
// Lets HR User / System Manager send individual attendance summary emails and
// review the history of sent reports. Opens on the current month and refreshes
// automatically when filters change (shared logic: APUI.AnalysisReport).
// ─────────────────────────────────────────────────────────────────────────────

frappe.pages["hr-report"].on_page_load = function (wrapper) {
	var allowed = ["HR User", "System Manager"];
	if (!frappe.user_roles.some(r => allowed.includes(r))) {
		APUI.no_access(wrapper);
		return;
	}

	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __("HR Report"),
		single_column: true,
	});

	new HRReport(page);
};

// ─────────────────────────────────────────────────────────────────────────────

class HRReport extends APUI.AnalysisReport {
	constructor(page) {
		super(page, { eyebrow: __("HR attendance report") });
		this._load_email_history();
	}

	// Tabs above the report; the base class renders the report into $panel_parent.
	shell_before() {
		var me = this;
		this.$wrap.append(`
			<div class="ap-tabs" role="tablist">
				<button class="ap-tab is-active" data-tab="report" role="tab" aria-selected="true">
					${APUI.icon("clipboard")} ${__("Attendance report")}
				</button>
				<button class="ap-tab" data-tab="history" role="tab" aria-selected="false">
					${APUI.icon("send")} ${__("Send history")}
					<span class="ap-tab-count ap-history-badge" style="display:none;">0</span>
				</button>
			</div>
			<div class="ap-panel ap-panel--report"></div>
			<div class="ap-panel ap-panel--history" style="display:none;">
				<div class="ap-section-head">
					<div>
						<h3 class="ap-section-title">${__("Email send history")}</h3>
						<p class="ap-section-sub">${__("Individual summaries sent from this page, most recent first.")}</p>
					</div>
					<button class="btn btn-default btn-sm ap-history-refresh">
						${APUI.icon("refresh")} ${__("Refresh")}
					</button>
				</div>
				<div class="ap-history-body">${APUI.skeleton("table")}</div>
			</div>
		`);
		this.$panel_parent = this.$wrap.find(".ap-panel--report");
		this.$history_body = this.$wrap.find(".ap-history-body");

		this.$wrap.find(".ap-tab").on("click", function () { me._switch_tab($(this).data("tab")); });
		this.$wrap.find(".ap-history-refresh").on("click", () => this._load_email_history());
	}

	_switch_tab(tab) {
		this.$wrap.find(".ap-tab").each(function () {
			var on = $(this).data("tab") === tab;
			$(this).toggleClass("is-active", on).attr("aria-selected", on ? "true" : "false");
		});
		this.$wrap.find(".ap-panel--report").toggle(tab === "report");
		this.$wrap.find(".ap-panel--history").toggle(tab === "history");
		if (tab === "history") this._load_email_history();
	}

	// ─── Per-row "Send email" action ───────────────────────────────────────

	row_actions() {
		return `<button class="btn btn-default btn-xs ap-row-action" title="${__("Send attendance summary email to this employee")}">
			${APUI.icon("send")}<span>${__("Send email")}</span></button>`;
	}

	on_row_action($btn, emp) {
		this._send_individual_email(emp.employee_id, emp.employee_name);
	}

	_send_individual_email(employee_id, employee_name) {
		var me   = this;
		var from = this.from;
		var to   = this.to;

		if (!from || !to) {
			frappe.msgprint({
				title:     __("Missing Dates"),
				message:   __("Please select a date range first."),
				indicator: "orange",
			});
			return;
		}

		frappe.confirm(
			__("Send attendance summary email to <strong>{0}</strong> for the period <strong>{1}</strong> to <strong>{2}</strong>?",
				[frappe.utils.escape_html(employee_name),
				 frappe.utils.escape_html(from),
				 frappe.utils.escape_html(to)]),
			function () {
				frappe.call({
					method: "attendance_processor.utils.api.send_hr_individual_email",
					args:   { employee_id, from_date: from, to_date: to },
					freeze: true,
					freeze_message: __("Sending email…"),
					callback(r) {
						if (r.message) {
							var ok = r.message.status === "sent";
							frappe.show_alert({
								message:   r.message.message,
								indicator: ok ? "green" : "red",
							}, 8);
							// Refresh the badge + history data in the background
							me._load_email_history();
						}
					},
				});
			}
		);
	}

	// ─── Send History tab ──────────────────────────────────────────────────

	_load_email_history() {
		var me = this;
		frappe.call({
			method: "attendance_processor.utils.api.get_hr_email_log",
			callback(r) {
				me._render_history(r.message || []);
			},
		});
	}

	_render_history(logs) {
		var $badge = this.$wrap.find(".ap-history-badge");
		if (logs.length) {
			$badge.text(logs.length).show();
		} else {
			$badge.hide();
		}

		var $body = this.$history_body;
		$body.empty();

		if (!logs.length) {
			$body.html(APUI.empty_state({
				icon:  "inbox",
				title: __("No emails sent yet"),
				text:  __("Emails you send from the Attendance report tab will appear here."),
			}));
			return;
		}

		var es = s => frappe.utils.escape_html(String(s || "—"));
		var rows_html = logs.map(log => {
			var ok      = log.status === "sent";
			var sent_on = log.sent_on ? frappe.datetime.str_to_user(log.sent_on) : "—";
			var status  = String(log.status || "failed");
			status      = __(status.charAt(0).toUpperCase() + status.slice(1));
			return `
				<tr>
					<td>
						<span class="ap-person">${APUI.avatar(log.employee_name, log.employee)}
							<span class="ap-emp-ident">
								<span class="ap-emp-name">${es(log.employee_name)}</span>
								<span class="ap-emp-id">${es(log.employee)}</span>
							</span>
						</span>
					</td>
					<td class="ap-num">${es(APUI.fmt_range(log.from_date, log.to_date))}</td>
					<td class="is-num ${log.issue_count > 0 ? "" : "ap-muted"}">${log.issue_count}</td>
					<td>${es(log.email_address)}</td>
					<td>${APUI.badge(status, ok ? "success" : "missed")}</td>
					<td class="ap-muted">${es(log.sent_by)}</td>
					<td class="ap-num ap-muted">${frappe.utils.escape_html(sent_on)}</td>
				</tr>
			`;
		}).join("");

		$body.html(`
			<div class="ap-table-wrap">
				<table class="ap-table" style="min-width:760px;">
					<thead>
						<tr>
							<th>${__("Employee")}</th>
							<th>${__("Period")}</th>
							<th class="is-num">${__("Issues")}</th>
							<th>${__("Email")}</th>
							<th>${__("Status")}</th>
							<th>${__("Sent by")}</th>
							<th>${__("Sent on")}</th>
						</tr>
					</thead>
					<tbody>${rows_html}</tbody>
				</table>
			</div>
			<div class="ap-footnote">
				${__("Showing the {0} most recent sends.", [logs.length])}
			</div>
		`);
	}
}
