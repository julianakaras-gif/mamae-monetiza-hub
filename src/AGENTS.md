# Back arrow
- Back arrows that depend on history go through useGoBack (src/lib/goBack.ts): back when the router has an in-app entry, else a fixed route; never /trilha, which redirects a project without a trail back to Sofia.

# Admin access tracking
- Labels, counters, filters and the CSV of the Painel Admin access view live in src/lib/adminAccess.ts as pure functions, so the table, the counters and the export never disagree and Vitest covers them.
- Last access and password-login come only from the admin-only database function admin_student_access (auth data is not readable from the browser); the password date is written by mark_password_set from the reset-password screen.
