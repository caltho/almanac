-- Savings: a two-person household savings plan, the payments that fund it,
-- and the investments those payments go to. UI lives under /finance/savings;
-- the plan maths is in src/lib/savings/plan.ts.
--
--   savings_plans        One row per savings year (12 months from starts_on).
--                        Goal, each person's monthly take-home pay, and a
--                        12-slot `rates` array of annual saving rates, where
--                        null means "balance": share whatever the goal still
--                        needs after the fixed months.
--   savings_investments  Where the money goes (a broker account, an ETF, an
--                        offset account). Optionally linked to a Stuff asset.
--   savings_payments     The ledger: who paid, how much, the day they paid,
--                        the month it counts toward (`period`), and which
--                        investment it went to. Not tied to a plan, so
--                        history from before the first plan is kept too.
--
-- One household owner. Every row's owner_id is the person who set the
-- household up. The other person gets in through a whole-domain 'savings'
-- share (read, or read + write). Rows they add still carry the owner's
-- owner_id; `created_by` records who typed a payment.
--
-- Access goes through almanac.can_access_from(), which, unlike
-- can_access(), also requires the share to have been granted by the row's
-- owner. A 'savings' share from one person never opens anyone else's rows.

create or replace function almanac.can_access_from(
	p_owner_id uuid,
	p_resource_type text,
	p_resource_id uuid,
	p_perm almanac.share_perm default 'read'
) returns boolean
language sql
stable
security invoker
set search_path = almanac, public
as $$
	select exists (
		select 1
		from almanac.shares s
		where s.owner_id = p_owner_id
			and s.grantee_id = auth.uid()
			and s.resource_type = p_resource_type
			and s.perms && array[p_perm]::almanac.share_perm[]
			and (s.resource_id is null or s.resource_id = p_resource_id)
	);
$$;

comment on function almanac.can_access_from(uuid, text, uuid, almanac.share_perm) is
	'True if auth.uid() holds a share of `perm` on the resource, granted by p_owner_id. '
	'Use for tables where one person''s share must not reach other owners'' rows.';

revoke all on function almanac.can_access_from(uuid, text, uuid, almanac.share_perm) from public;
grant execute on function almanac.can_access_from(uuid, text, uuid, almanac.share_perm) to authenticated;

-- Plans -----------------------------------------------------------------------

create table almanac.savings_plans (
	id uuid primary key default gen_random_uuid(),
	owner_id uuid not null references auth.users (id) on delete cascade,
	starts_on date not null,
	goal numeric(14, 2) not null check (goal >= 0),
	person_a_name text not null default '',
	person_b_name text not null default '',
	pay_a numeric(14, 2) not null default 0 check (pay_a >= 0),
	pay_b numeric(14, 2) not null default 0 check (pay_b >= 0),
	rates jsonb not null default '[null,null,null,null,null,null,null,null,null,null,null,null]'::jsonb,
	preset text check (preset in ('step', 'ramp', 'steady')),
	catch_up boolean not null default true,
	custom jsonb not null default '{}'::jsonb,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now(),
	constraint savings_plans_starts_first check (extract(day from starts_on) = 1),
	constraint savings_plans_rates_shape check (
		jsonb_typeof(rates) = 'array' and jsonb_array_length(rates) = 12
	),
	constraint savings_plans_unique_start unique (owner_id, starts_on)
);

create trigger savings_plans_touch_updated_at
before update on almanac.savings_plans
for each row execute function public.touch_updated_at();

alter table almanac.savings_plans enable row level security;

create policy "savings_plans_select"
	on almanac.savings_plans for select to authenticated
	using (owner_id = auth.uid() or almanac.can_access_from(owner_id, 'savings', id, 'read'));
create policy "savings_plans_insert"
	on almanac.savings_plans for insert to authenticated
	with check (owner_id = auth.uid() or almanac.can_access_from(owner_id, 'savings', id, 'write'));
create policy "savings_plans_update"
	on almanac.savings_plans for update to authenticated
	using (owner_id = auth.uid() or almanac.can_access_from(owner_id, 'savings', id, 'write'))
	with check (owner_id = auth.uid() or almanac.can_access_from(owner_id, 'savings', id, 'write'));
create policy "savings_plans_delete_own"
	on almanac.savings_plans for delete to authenticated
	using (owner_id = auth.uid());

-- Investments -----------------------------------------------------------------

create table almanac.savings_investments (
	id uuid primary key default gen_random_uuid(),
	owner_id uuid not null references auth.users (id) on delete cascade,
	name text not null check (length(btrim(name)) > 0),
	asset_id uuid references almanac.assets (id) on delete set null,
	notes text,
	archived_at timestamptz,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create index savings_investments_owner_idx
	on almanac.savings_investments (owner_id) where archived_at is null;

create trigger savings_investments_touch_updated_at
before update on almanac.savings_investments
for each row execute function public.touch_updated_at();

alter table almanac.savings_investments enable row level security;

create policy "savings_investments_select"
	on almanac.savings_investments for select to authenticated
	using (owner_id = auth.uid() or almanac.can_access_from(owner_id, 'savings', id, 'read'));
create policy "savings_investments_insert"
	on almanac.savings_investments for insert to authenticated
	with check (owner_id = auth.uid() or almanac.can_access_from(owner_id, 'savings', id, 'write'));
create policy "savings_investments_update"
	on almanac.savings_investments for update to authenticated
	using (owner_id = auth.uid() or almanac.can_access_from(owner_id, 'savings', id, 'write'))
	with check (owner_id = auth.uid() or almanac.can_access_from(owner_id, 'savings', id, 'write'));
create policy "savings_investments_delete_own"
	on almanac.savings_investments for delete to authenticated
	using (owner_id = auth.uid());

-- Payments --------------------------------------------------------------------

create table almanac.savings_payments (
	id uuid primary key default gen_random_uuid(),
	owner_id uuid not null references auth.users (id) on delete cascade,
	person text not null check (person in ('a', 'b')),
	amount numeric(14, 2) not null check (amount > 0),
	paid_on date not null default current_date,
	period date not null,
	investment_id uuid references almanac.savings_investments (id) on delete set null,
	note text,
	created_by uuid default auth.uid() references auth.users (id) on delete set null,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now(),
	constraint savings_payments_period_first check (extract(day from period) = 1)
);

create index savings_payments_owner_period_idx
	on almanac.savings_payments (owner_id, period);
create index savings_payments_investment_idx
	on almanac.savings_payments (investment_id);

create trigger savings_payments_touch_updated_at
before update on almanac.savings_payments
for each row execute function public.touch_updated_at();

alter table almanac.savings_payments enable row level security;

create policy "savings_payments_select"
	on almanac.savings_payments for select to authenticated
	using (owner_id = auth.uid() or almanac.can_access_from(owner_id, 'savings', id, 'read'));
create policy "savings_payments_insert"
	on almanac.savings_payments for insert to authenticated
	with check (owner_id = auth.uid() or almanac.can_access_from(owner_id, 'savings', id, 'write'));
create policy "savings_payments_update"
	on almanac.savings_payments for update to authenticated
	using (owner_id = auth.uid() or almanac.can_access_from(owner_id, 'savings', id, 'write'))
	with check (owner_id = auth.uid() or almanac.can_access_from(owner_id, 'savings', id, 'write'));
-- Either person can remove a payment typed by mistake.
create policy "savings_payments_delete"
	on almanac.savings_payments for delete to authenticated
	using (owner_id = auth.uid() or almanac.can_access_from(owner_id, 'savings', id, 'write'));

notify pgrst, 'reload schema';
