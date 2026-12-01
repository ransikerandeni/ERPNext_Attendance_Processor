// ─────────────────────────────────────────────────────────────────────────────
// Attendance Summary Report — Frappe desk page
// Opens on the current month and refreshes automatically when filters change.
// Shared behaviour lives in APUI.AnalysisReport (public/js/ap_ui.js).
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

class AttendanceSummaryReport extends APUI.AnalysisReport {
	constructor(page) {
		super(page, { eyebrow: __("Attendance summary"), apply_links: true });
		this._load_apply_permission();
	}

	// Apply links stay hidden until we know who may apply (see can_apply in ap_ui).
	_load_apply_permission() {
		frappe.call({
			method: "attendance_processor.utils.api.get_apply_permission",
			callback: (r) => {
				this.opts.apply_permission = r.message || { all: false, employees: [] };
				// Re-render rows that were already expanded before the answer arrived.
				this.$wrap.find(".ap-emp-card").each(function () {
					var $card = $(this), $body = $card.find("> .ap-emp-body");
					if ($body.data("rendered")) {
						$body.html(APUI.issue_body($card.data("emp"), $card.data("ap-opts")));
					}
				});
			},
		});
	}

	setup_actions() {
		this.page.add_inner_button(__("Excel (.xlsx)"), () => this._export("excel"), __("Export"));
		this.page.add_inner_button(__("PDF"), () => this._export("pdf"), __("Export"));

		if (frappe.user_roles.includes("System Manager")) {
			this.page.set_primary_action(__("Send Emails"), () => this._confirm_send(), "mail");
		}
	}

	// ─── Export ────────────────────────────────────────────────────────────

	_export(format) {
		if (!this.data || !this.data.length) {
			frappe.show_alert({ message: __("There is no data to export for this period."), indicator: "orange" }, 5);
			return;
		}

		var method = format === "excel"
			? "attendance_processor.utils.api.export_attendance_summary_excel"
			: "attendance_processor.utils.api.export_attendance_summary_pdf";

		frappe.call({
			method: method,
			args: { from_date: this.from, to_date: this.to, employees: JSON.stringify(this.employees) },
			freeze: true,
			freeze_message: format === "excel" ? __("Generating Excel file…") : __("Generating PDF…"),
			callback(r) {
				if (r && r.message) APUI.download(r.message);
			},
		});
	}

	// ─── Send-emails flow ──────────────────────────────────────────────────

	_confirm_send() {
		var me = this, from = this.from, to = this.to;
		frappe.call({
			method: "attendance_processor.utils.api.get_email_send_preview",
			args:   { from_date: from, to_date: to, employees: JSON.stringify(this.employees) },
			freeze: true,
			freeze_message: __("Preparing email preview…"),
			callback(r) {
				if (r.message !== undefined) me._show_send_dialog(from, to, r.message);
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

		var esc = frappe.utils.escape_html;
		var rows_html = recipients.map(r => `
			<tr class="ap-recv-row is-selectable" data-emp="${esc(r.employee_id)}">
				<td class="is-check">
					<input type="checkbox" class="ap-recv-chk" data-emp="${esc(r.employee_id)}" checked>
				</td>
				<td class="ap-num">${esc(r.employee_id)}</td>
				<td class="ap-strong">${esc(r.employee_name)}</td>
				<td>${r.email ? esc(r.email) : '<span class="ap-muted">—</span>'}</td>
				<td class="is-num">${r.issue_count}</td>
			</tr>
		`).join("");

		var table_html = `
			<p class="ap-dialog-lead">
				<strong>${recipients.length}</strong>
				${__("employee(s) have attendance issues between")}
				<strong>${esc(from)}</strong> ${__("and")} <strong>${esc(to)}</strong>.
				${__("Choose who should receive an email.")}
			</p>
			<div class="ap-dialog-bar">
				<button class="btn btn-default btn-xs ap-select-all">${__("Select all")}</button>
				<button class="btn btn-default btn-xs ap-unselect-all">${__("Clear selection")}</button>
				<span class="ap-sel-count">
					<span class="ap-sel-num">${recipients.length}</span> / ${recipients.length} ${__("selected")}
				</span>
			</div>
			<div class="ap-table-wrap is-scroll">
				<table class="ap-table">
					<thead>
						<tr>
							<th class="is-check">
								<input type="checkbox" id="ap-chk-header" checked title="${__("Toggle all")}">
							</th>
							<th>${__("Employee ID")}</th>
							<th>${__("Name")}</th>
							<th>${__("Email")}</th>
							<th class="is-num">${__("Issues")}</th>
						</tr>
					</thead>
					<tbody>${rows_html}</tbody>
				</table>
			</div>
			<div class="ap-footnote">
				${__("Employees without a linked user email are skipped.")}
			</div>
		`;

		var d = new frappe.ui.Dialog({
			title: __("Send attendance emails"),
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
