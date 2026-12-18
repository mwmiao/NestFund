# Review instructions

The worst failure here is the owner's financial history changing silently. Always mark these Important:
- Recalculated booked amounts or interest, or a rate change applied before its chosen date.
- Migrations that rewrite user data, including seeded values the user may have changed.
- Any Trading 212 call that isn't read-only, or API keys reachable from the browser or logs.
- Totals or goals that double-count transfers or ignore the meal card.

Every finding needs a file and line as evidence. When a bug pattern appears, list every place it occurs.
Skip `package-lock.json`, screenshots and anything `scripts/check.sh` already checks.
Style issues are Nits, at most 5.
