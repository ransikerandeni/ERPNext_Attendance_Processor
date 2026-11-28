// ─────────────────────────────────────────────────────────────────────────────
// Attendance Processor — My Checkout Time
// Read-only: the logged-in employee sees when they may leave on a day (Normal,
// Short Leave, Half Day), worked out from their earliest check-in and shift by
// attendance_processor.utils.checkout_time.get_my_checkout_times. Nothing here
// creates or saves a document. A System Manager or HR Manager also gets an
// Employee picker to look up anyone else (checked again on the server).
// ─────────────────────────────────────────────────────────────────────────────

frappe.pages["my-checkout-time"].on_page_load = function (wrapper) {
	var page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __("My Checkout Time"),
		single_column: true,
	});
	wrapper.my_checkout_time = new MyCheckoutTime(page);
};

frappe.pages["my-checkout-time"].on_page_show = function (wrapper) {
	// Coming back to the page later in the day: show fresh figures.
	if (wrapper.my_checkout_time) wrapper.my_checkout_time.load();
};

class MyCheckoutTime {
	constructor(page) {
		this.page = page;
		this.date = frappe.datetime.get_today();
		this.employee = null; // null: the logged-in user's own record
		this.is_manager = frappe.user.has_role(["System Manager", "HR Manager"]);
		this._req = 0;
		this._render();
		this.load();
	}

	_render() {
		var esc = frappe.utils.escape_html;
		this.$wrap = $(`
			<div class="ap-page ap-checkout">
				<div class="ap-hero">
					<div class="ap-hero-main">
						<a class="ap-back" href="/desk/attendance-processor-home">${APUI.icon("arrow-left")}${esc(__("Attendance workspace"))}</a>
						<div class="ap-hero-eyebrow">${esc(__("My Checkout Time"))}</div>
						<h2 class="ap-hero-title">—</h2>
						<div class="ap-hero-sub"></div>
					</div>
					<div class="ap-hero-side">
						${this.is_manager ? '<div class="ap-co-emp"></div>' : ""}
						<div class="ap-co-date"></div>
						<button type="button" class="btn btn-default btn-sm ap-refresh" title="${esc(__("Reload"))}">${APUI.icon("refresh")}<span>${esc(__("Refresh"))}</span></button>
					</div>
				</div>
				<div class="ap-co-results"></div>
			</div>
		`).appendTo($(this.page.main));

		this.date_field = frappe.ui.form.make_control({
			parent: this.$wrap.find(".ap-co-date"),
			df: {
				fieldtype: "Date",
				fieldname: "checkout_date",
				placeholder: __("Date"),
				change: () => {
					var v = this.date_field.get_value();
					if (v && v !== this.date) {
						this.date = v;
						this.load();
					}
				},
			},
			render_input: true,
		});
		this.date_field.set_value(this.date);
		if (this.is_manager) {
			this.emp_field = frappe.ui.form.make_control({
				parent: this.$wrap.find(".ap-co-emp"),
				df: {
					fieldtype: "Link",
					options: "Employee",
					fieldname: "checkout_employee",
					placeholder: __("Any employee (empty: me)"),
					change: () => {
						var v = this.emp_field.get_value() || null;
						if (v !== this.employee) {
							this.employee = v;
							this.load();
						}
					},
				},
				render_input: true,
			});
		}
		this.$results = this.$wrap.find(".ap-co-results");
		this.$wrap.find(".ap-refresh").on("click", () => this.load());
	}

	load() {
		var me = this, id = ++this._req;
		this.$wrap.find(".ap-hero-title").text(moment(this.date).format("dddd, D MMMM YYYY"));
		this.$wrap.find(".ap-refresh").prop("disabled", true).addClass("is-spinning");
		this.$results.html('<div class="ap-stats ap-co-cards">' + [1, 2, 3].map(() =>
			'<div class="ap-stat ap-skel-card"><span class="ap-skel" style="width:55%"></span><span class="ap-skel ap-skel-lg" style="width:40%"></span></div>').join("") + "</div>");
		frappe.call({
			method: "attendance_processor.utils.checkout_time.get_my_checkout_times",
			args: { date: this.date, employee: this.employee },
			callback(r) {
				if (id !== me._req) return;
				me._paint(r.message || {});
			},
			error() {
				if (id !== me._req) return;
				me.$results.html(APUI.empty_state({
					icon: "alert", tone: "missed",
					title: __("Something went wrong"),
					text: __("Your checkout times could not be loaded. Use Refresh to try again."),
				}));
			},
			always() {
				if (id !== me._req) return;
				me.$wrap.find(".ap-refresh").prop("disabled", false).removeClass("is-spinning");
			},
		});
	}

	_paint(d) {
		var esc = frappe.utils.escape_html;
		var mine = !this.employee || d.own;
		this.$wrap.find(".ap-hero-eyebrow").text(mine ? __("My Checkout Time") : __("Checkout Time"));
		var sub = d.employee_name ? d.employee_name + " · " + d.employee : "";
		if (d.shift) sub += (sub ? " · " : "") + __("{0} ({1} – {2})", [d.shift, this._t(d.shift_start), this._t(d.shift_end)]);
		this.$wrap.find(".ap-hero-sub").text(sub);

		var empty = mine ? {
			no_employee: this.is_manager
				? [__("Choose an employee"), __("Your user is not linked to an Employee record. Pick an employee above to see their checkout times.")]
				: [__("No employee record"), __("Your user is not linked to an Employee record. Please contact HR.")],
			no_shift: [__("No shift found"), __("No shift is assigned to you for this day. Please contact HR.")],
			no_checkin: [__("No check-in yet"), __("There is no check-in for you on this day yet. Your checkout times appear here once you have checked in.")],
		}[d.status] : {
			no_shift: [__("No shift found"), __("{0} has no shift for this day.", [d.employee_name || d.employee])],
			no_checkin: [__("No check-in"), __("{0} has no check-in on this day.", [d.employee_name || d.employee])],
		}[d.status];
		if (empty) {
			this.$results.html(APUI.empty_state({ icon: d.status === "no_checkin" ? "clock" : "alert", tone: d.status === "no_checkin" ? "" : "missed", title: empty[0], text: empty[1] }));
			return;
		}

		var card = (label, value, icon, tone, hint) => `
			<div class="ap-stat ap-co-card ap-tone-${tone}">
				<div class="ap-stat-top"><span class="ap-stat-icon">${APUI.icon(icon)}</span><span class="ap-stat-label">${esc(label)}</span></div>
				<div class="ap-stat-value ${value ? "" : "is-zero"}">${value ? esc(this._t(value)) : esc(__("Not applicable"))}</div>
				<div class="ap-stat-sub">${esc(hint)}</div>
			</div>`;

		var notes = (d.notes || []).map((n) => `<li>${esc(n)}</li>`).join("");
		this.$results.html(`
			<div class="ap-co-checkin">${APUI.icon("clock")}<span>${esc(mine ? __("Your first check-in") : __("First check-in"))}</span><b>${esc(this._t(d.checkin))}</b></div>
			<div class="ap-stats ap-co-cards">
				${card(__("Normal Checkout"), d.normal, "check-circle", "success", __("Leave at or after this time for a full day."))}
				${card(__("Short Leave Checkout"), d.short_leave, "clock", "short", __("Earliest time to leave on an afternoon short leave."))}
				${card(__("Half Day Checkout"), d.half_day, "calendar", "leave", __("Earliest time to leave on a half day."))}
			</div>
			${notes ? `<ul class="ap-co-notes">${notes}</ul>` : ""}
			<p class="ap-footnote">${esc(__("These times are worked out from your first check-in and your shift. They are for information only; your attendance is still processed by HR."))}</p>
		`);
	}

	// "16:18:00" / "16:18" as the user's time format (e.g. 4:18 PM).
	_t(v) {
		if (!v) return "—";
		var m = moment(v, ["HH:mm:ss", "HH:mm"]);
		return m.isValid() ? m.format("h:mm A") : v;
	}
}
