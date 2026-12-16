# Back arrow
- Back arrows that depend on history go through useGoBack (src/lib/goBack.ts): back when the router has an in-app entry, else a fixed route; never /trilha, which redirects a project without a trail back to Sofia.

# Admin access tracking
- Labels, counters, filters and the CSV of the Painel Admin access view live in src/lib/adminAccess.ts as pure functions, so the table, the counters and the export never disagree and Vitest covers them.
- Plan, access and text filters share filterStudents and URL parameters; planOptions counts the full loaded student list and includes unknown plans, so changing one filter preserves the others and future plans remain selectable.
- Last access and password-login come only from the admin-only database function admin_student_access (auth data is not readable from the browser); the password date is written by mark_password_set from the reset-password screen.

# iPhone safe area
- Read the iPhone margins only through --safe-top and --safe-bottom (src/index.css), never env() directly: body pads the top and paints the fixed strip, so screens and the chat subtract --safe-top instead of padding again, and a browser check can simulate the margins by overriding the two variables.
- Fixed bars and floating notices add --safe-top or --safe-bottom to their own offset; the tour balloon is clamped by keepPopoverInSafeArea (src/lib/safeArea.ts).
