# Back arrow
- Back arrows that depend on history go through useGoBack (src/lib/goBack.ts): back when the router has an in-app entry, else a fixed route; never /trilha, which redirects a project without a trail back to Sofia.
