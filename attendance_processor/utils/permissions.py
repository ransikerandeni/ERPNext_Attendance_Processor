import frappe


def has_app_permission():
	"""
	Show the Attendance Processor tile on the Frappe v16 apps screen.

	The Attendance Processor Home page is open to every desk user (it shows
	role-aware cards), so the tile is shown to all System Users and hidden
	from Website Users / Guests.
	"""
	if frappe.session.user == "Guest":
		return False
	return frappe.get_cached_value("User", frappe.session.user, "user_type") == "System User"
