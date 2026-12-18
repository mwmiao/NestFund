# NestFund

A self-hosted personal finance dashboard (PT and EN): accounts, monthly budget, goals, savings interest,
read-only Trading 212 sync every 6 hours, and simulators. Next.js. Next.js here is newer than your training
data: read `node_modules/next/dist/docs/` before using its APIs. Dev server: `npm run dev` (port 7777).

A push to `main` publishes `eazyeight/nestfund:latest`; Watchtower deploys it to the NAS. So work on a
branch and open a PR.

## Done
`bash scripts/check.sh` passes (typecheck and tests; the Stop hook runs it too).
For UI changes, follow `.claude/skills/verify/SKILL.md`.

## Rules that the code doesn't show
- These are the owner's real finances. Booked amounts, dates and interest are never recalculated; a new
  interest rate applies from the date the user picks. Changes to stored records need a migration.
- The Trading 212 integration is read-only. Never add anything that places orders or moves money.
- Category colours and other seeded values become user data once saved, so a change only migrates
  built-in records still on their old default.
- `data/` holds real data and is off limits; use a throwaway database for checks.
- `HANDOFF.md` stays local because the repo is public. Never commit it.
- The app shows simulations and records, not financial advice; keep that notice.
