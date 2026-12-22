# src/lib/savings/

Household savings: a two-person monthly savings plan, the ledger of payments that fund it, and the investments the money goes to. UI lives at `/finance/savings` (This month, The year, Payments, Investments, Setup). Added Dec 2026; replaces a standalone calculator page Callum used to work out the split.

## The idea

- Two people with fixed monthly take-home pay save toward one yearly goal (e.g. $100k).
- **Same percentage each:** every month, the amount to save ÷ combined pay gives one percentage, and each person saves that percentage of their own pay. The higher earner puts in more dollars; both give up the same share.
- **The amount can climb through the year.** Each of the 12 months has an _annual rate_ (80,000 = saving as if putting away $80k a year, so $6,667 that month). A null rate is a **balance** month: balance months share whatever the goal still needs after the fixed months. Presets: step up by quarter (80% / balance / 120% of the goal's pace), gradual climb (80% to 120%), same every month.
- **Payments are the record.** Each payment says who paid, how much, the day it went through (`paid_on`), the month it counts toward (`period`, first of month), and which investment it went to. Payments aren't tied to a plan, so history from before the first plan, or between plans, is kept, and deleting a plan never deletes payments.
- **Catch-up ("Keep us on track").** Months before the current calendar month are _past_ and count what was actually paid. The gap between past months' payments and their plan is spread over the remaining months in proportion to each month's plan. Off: the plan stays as set, and the projected total shows where you'll land.
- A person's month is **done** when they've paid within 1% of their share (`DONE_TOLERANCE`); the exact gap still feeds catch-up.

## Files

- `plan.ts`: pure maths and types, browser-safe. `computePlan(plan, payments, today?)` is the single source of truth for every number on every page, the setup preview and the demo fixtures. `planHealth()` is the one-line check on the Year page.
- `format.ts`: display helpers (whole dollars, percent, person colours, status chips, `savingsHref` which keeps `?plan=` in links).
- `load.server.ts`: `loadSavings()`, used by `(app)/finance/savings/+layout.server.ts`. Picks the household (see below) and loads its plans, payments, investments, the names of people who added payments, and (owner only) who it's shared with.
- `actions.server.ts`: `addPayment` / `deletePayment` form actions shared by This month and Payments, plus `writeError()` which turns RLS refusals into a readable message, and `unchanged()`.
- **RLS refuses updates and deletes silently.** A blocked insert errors (42501), but a blocked update or delete just matches no rows and returns no error. So every update/delete ends in `.select('id')` and goes through `unchanged()`, which turns "touched nothing" into a 403 with a readable message. Without it a view-only partner sees "Saved" while nothing changes.
- Errors from small inline actions (removing a payment, archiving an investment) carry `formKey: 'list'` and show in the banner in `/finance/savings/+layout.svelte`.
- `PaymentForm.svelte`: the record-a-payment form. Fixed person and month on This month; everything selectable (and a note) on Payments for back-filling. "New investment…" creates one inline.

## Households and sharing

- Tables: `almanac.savings_plans`, `almanac.savings_payments`, `almanac.savings_investments` (migration `20261222120000_create_savings.sql`).
- Every row's `owner_id` is the **household owner** (whoever set it up). The partner gets in through a whole-domain `'savings'` share (read, or read + write), granted from Setup → "Who else can see this" (or Settings → Shares). Payments the partner adds still carry the owner's `owner_id`; `created_by` records who typed them, shown as "added by" in Payments.
- RLS uses `almanac.can_access_from(owner_id, 'savings', id, perm)`, which, unlike `can_access()`, also requires the share to come from the row's owner. Partners can insert/update/delete payments and investments and edit plans; only the owner deletes plans or investments outright.
- `loadSavings()` shows the viewer's own household if they own a plan (or nothing is shared with them), otherwise the first household shared with them. `?plan=<id>` switches plan and, through its owner, household.
- **Investments → Stuff.** An investment can link to an `assets` row (`asset_id`, kind investment/cash/property) so the Investments page shows what it's worth now beside what's been put in. Only assets the viewer can read appear in the picker.

## Data loading

Cold, not in the userData store: only `/finance/savings` needs it, and a household's history is small (dozens of rows a year). The savings layout load runs on every navigation under `/finance/savings` and re-runs after any form action.

## Demo mode

`fixtures.server.ts` → `savings()`: Riley and Sam's plan for the current year (or financial year early in the calendar year), three months of pre-plan payments, one short month, and a `savings` share to Sam so Setup shows the sharing UI. Generated with `computePlan`, so it stays consistent with the maths.

## Extension points

- **Pay changes mid-year:** pay is per plan. A raise mid-year is handled by editing pay (past months keep their actual payments). Per-month pay overrides would go on the plan as a 12-slot array like `rates`.
- **More than two people:** `person` is `'a' | 'b'` on purpose. Generalising means a `savings_members` table and per-member pay.
- **Asset values from payments:** payments could bump the linked asset's `value` or feed net-worth snapshots. Not done: assets often hold money from elsewhere, so it would double count.
- **Auto-matching from bank imports:** a transfer in `transactions` to a known account could pre-fill a payment. The finance categoriser is the place to hook it.
