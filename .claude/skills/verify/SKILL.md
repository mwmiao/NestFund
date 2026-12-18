---
name: verify
description: Check a change in NestFund in a real browser before calling it done. Use after any UI, money or data change.
---

1. `bash scripts/check.sh` must pass. Paste its last lines in the report.
2. Start the dev server on a free port against a throwaway data folder under `%TEMP%` (never `data/`), and open it in the built-in browser.
3. Open the changed screen at 375 px and at 1440 px, in PT and EN, light and dark.
4. Exercise the change, then one input that should fail (an impossible date, a negative or empty amount, a malformed CSV import) and confirm it fails safely.
5. For money changes: record income, a purchase and a transfer, change a savings rate from a later date, and confirm earlier balances and interest didn't change.
6. Report with screenshots and any console errors. Stop the server when done.

If a step can't run, say which one and why instead of skipping it silently.
