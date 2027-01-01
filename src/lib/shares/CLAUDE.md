# src/lib/shares/

Granular cross-user sharing primitives. The `shares` table + Postgres RLS helpers are the single source of truth for "can user X see row Y".

## Model (live as of M1)

`shares(id, owner_id, grantee_id, resource_type, resource_id, scope jsonb, perms share_perm[])`

- `resource_type` — domain name: `journal`, `sleep`, `tasks`, `habits`, `finance`, `assets`, `savings`, `projects`, `pages`. Free-form text so future domains don't require a schema migration.
- `resource_id` — nullable. **Null = whole-domain share** ("share all my journal with X"). Non-null = one row.
- `scope jsonb` — optional narrowing filter, e.g. `{ "category_id": "..." }` to share only one finance category. Compared against each row's attributes via `share.scope <@ row_extra` in `can_access()`: every key in share.scope must match in the row.
- `perms share_perm[]` — enum subset of `read | comment | write`.
- Duplicate grants on the same `(owner, grantee, resource_type, resource_id)` tuple are prevented by a unique index.

## Rules

- **No ad-hoc access checks in app code.** RLS policies on each domain table call a helper `can_access_from(owner_id, resource_type, resource_id, perm)`; together they check `owner_id = auth.uid() OR EXISTS (...shares...)`.
- Finance policies must be strict: default deny, explicit shares only, no implicit "everyone in my household" shortcuts.
- UI for managing shares lives under `src/routes/(app)/settings/shares/` (M1).
- Invite-by-email flow resolves the email → `profiles.id` via a server action before inserting into `shares`.

## `can_access_from`, not `can_access`

- **Every policy uses `can_access_from(owner_id, resource_type, resource_id, perm)`.** It requires `s.owner_id = p_owner_id`, so a share only opens rows owned by whoever granted it. For child rows, pass the parent's `owner_id`. Shares narrowed by a non-empty `scope` open nothing here.
- The older `can_access(resource_type, resource_id, perm, extra)` does not check who granted the share. No policy has used it since migration `20261229170000_shares_from_owner`. Do not use it in new ones.
- New sign-ups are off (`enable_signup = false` under `[auth]` in `supabase/config.toml`). Add people in the Supabase dashboard: Authentication, Users.
