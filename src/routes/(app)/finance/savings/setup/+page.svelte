<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import * as Card from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Badge } from '$lib/components/ui/badge';
	import {
		addMonths,
		computePlan,
		monthShort,
		parseMoney,
		planLabel,
		planSpan,
		presetRates,
		PRESETS,
		toMonthKey,
		type Person,
		type Preset
	} from '$lib/savings/plan';

	const NEW_PEOPLE: { who: Person; label: string }[] = [
		{ who: 'a', label: 'Person 1' },
		{ who: 'b', label: 'Person 2' }
	];
	import { dollars, percent, plainAmount, PERSON_COLOR } from '$lib/savings/format';

	let { data, form } = $props();

	const s = $derived(data.savings);
	const plan = $derived(s.plan);
	const creating = $derived(!plan || page.url.searchParams.get('new') === '1');
	const last = $derived(s.plans[s.plans.length - 1] ?? null);

	// --- new plan form (with a live preview) ---
	function defaultStart() {
		if (last) return addMonths(last.starts_on, 12).slice(0, 7);
		const d = new Date();
		return `${d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()}-01`;
	}
	let nStart = $derived(defaultStart());
	let nNameA = $derived(last?.person_a_name ?? '');
	let nNameB = $derived(last?.person_b_name ?? '');
	let nPayA = $derived(last ? plainAmount(last.pay_a) : '');
	let nPayB = $derived(last ? plainAmount(last.pay_b) : '');
	let nGoal = $derived(last ? plainAmount(last.goal) : '100,000');
	let nPreset = $derived<Preset>(last?.preset ?? 'step');
	let nCatchUp = $derived(last?.catch_up ?? true);

	const preview = $derived.by(() => {
		const payA = parseMoney(nPayA);
		const payB = parseMoney(nPayB);
		const example = !(payA > 0 && payB > 0);
		const goal = parseMoney(nGoal);
		const g = goal > 0 ? goal : 0;
		const startsOn = /^\d{4}-\d{2}$/.test(nStart) ? toMonthKey(nStart) : toMonthKey(defaultStart());
		const p = {
			id: 'preview',
			owner_id: s.ownerId,
			starts_on: startsOn,
			goal: g,
			person_a_name: nNameA,
			person_b_name: nNameB,
			pay_a: example ? 10000 : payA,
			pay_b: example ? 7500 : payB,
			rates: presetRates(nPreset, g),
			preset: nPreset,
			catch_up: nCatchUp
		};
		const r = computePlan(p, [], startsOn);
		const lo = r.months.reduce((a, m) => (m.plan < a.plan ? m : a));
		const hi = r.months.reduce((a, m) => (m.plan > a.plan ? m : a));
		const max = Math.max(...r.months.map((m) => m.plan), g / 12, 1) * 1.12;
		return { p, r, lo, hi, max, example };
	});
	const pa = $derived(nNameA.trim() || 'Person 1');
	const pb = $derived(nNameB.trim() || 'Person 2');

	let confirmDelete = $state(false);
	const errorFor = (key: string) =>
		form && 'formKey' in form && form.formKey === key ? form.error : null;
	const generalError = $derived(form && !('formKey' in form && form.formKey) ? form.error : null);
	const shareSent = $derived(form && 'shared' in form && form.shared);
</script>

{#if creating}
	{#if !s.canWrite}
		<p class="text-sm text-muted-foreground">
			You can see this household's savings but not change them. Ask {s.ownerName ?? 'the owner'} for edit
			access.
		</p>
	{:else}
		<form method="POST" action="?/createPlan" use:enhance class="space-y-6">
			<input type="hidden" name="owner_id" value={s.ownerId} />
			<Card.Root>
				<Card.Header>
					<Card.Title class="text-base"
						>{s.plans.length ? 'Plan another year' : 'Set up your savings year'}</Card.Title
					>
					<Card.Description class="max-w-prose">
						Each month you'll both save the same percentage of your own pay. The amount can rise
						through the year and still land on the goal.
					</Card.Description>
				</Card.Header>
				<Card.Content class="grid gap-4 sm:grid-cols-3">
					{#each NEW_PEOPLE as f (f.who)}
						<div class="space-y-2">
							<Label for={`n-name-${f.who}`} class="flex items-center gap-1.5 text-xs">
								<span class={`size-2.5 rounded-sm ${PERSON_COLOR[f.who].swatch}`}></span>Name
							</Label>
							{#if f.who === 'a'}
								<Input
									id="n-name-a"
									name="person_a_name"
									placeholder={f.label}
									bind:value={nNameA}
								/>
							{:else}
								<Input
									id="n-name-b"
									name="person_b_name"
									placeholder={f.label}
									bind:value={nNameB}
								/>
							{/if}
							<Label for={`n-pay-${f.who}`} class="text-xs">Monthly take-home pay</Label>
							{#if f.who === 'a'}
								<Input
									id="n-pay-a"
									name="pay_a"
									inputmode="decimal"
									placeholder="e.g. 9,500"
									bind:value={nPayA}
									required
								/>
							{:else}
								<Input
									id="n-pay-b"
									name="pay_b"
									inputmode="decimal"
									placeholder="e.g. 7,000"
									bind:value={nPayB}
									required
								/>
							{/if}
						</div>
					{/each}
					<div class="space-y-2">
						<Label for="n-goal" class="text-xs">Savings goal for the year</Label>
						<Input id="n-goal" name="goal" inputmode="decimal" bind:value={nGoal} required />
						<Label for="n-start" class="text-xs">Year starts</Label>
						<Input id="n-start" name="starts_on" type="month" bind:value={nStart} required />
						<p class="text-xs text-muted-foreground">Pick July for a financial year.</p>
					</div>
				</Card.Content>
			</Card.Root>

			<Card.Root>
				<Card.Header>
					<Card.Title class="text-base">How the year climbs</Card.Title>
				</Card.Header>
				<Card.Content class="space-y-4">
					<div class="grid gap-2" role="radiogroup" aria-label="How the year climbs">
						{#each PRESETS as p (p.value)}
							<label class="flex cursor-pointer items-start gap-2.5 text-sm">
								<input
									type="radio"
									name="preset"
									value={p.value}
									bind:group={nPreset}
									class="mt-1 accent-foreground"
								/>
								<span
									>{p.label}<span class="block text-xs text-muted-foreground">{p.hint}</span></span
								>
							</label>
						{/each}
					</div>
					<label class="flex cursor-pointer items-start gap-2.5 text-sm">
						<input
							type="checkbox"
							name="catch_up"
							bind:checked={nCatchUp}
							class="mt-1 accent-foreground"
						/>
						<span>
							Keep us on track
							<span class="block text-xs text-muted-foreground">
								If a month comes in over or under plan, the months left go down or up to make up the
								difference.
							</span>
						</span>
					</label>

					<div class="space-y-3 rounded-lg bg-muted/50 p-4">
						<p class="flex items-center gap-2 text-sm font-medium">
							Preview
							{#if preview.example}<Badge variant="outline">Example pay</Badge>{/if}
						</p>
						<p class="max-w-prose text-sm">
							{#if Math.abs(preview.hi.plan - preview.lo.plan) < 0.5}
								You'd save {dollars(preview.lo.plan)} together each month ({percent(preview.lo.pct)} of
								pay): {pa}
								{dollars(preview.lo.planA)}, {pb}
								{dollars(preview.lo.planB)}.
							{:else}
								You'd save from {dollars(preview.lo.plan)} a month ({percent(preview.lo.pct)} of pay)
								up to
								{dollars(preview.hi.plan)} ({percent(preview.hi.pct)}). {pa} puts in {dollars(
									preview.lo.planA
								)}
								to {dollars(preview.hi.planA)}, and {pb}
								{dollars(preview.lo.planB)} to {dollars(preview.hi.planB)}.
							{/if}
							Over {planLabel(preview.p.starts_on)}: {pa}
							{dollars(preview.r.yearA)}, {pb}
							{dollars(preview.r.yearB)}.
						</p>
						<div aria-hidden="true" class="space-y-1">
							<div class="grid h-24 grid-cols-12 items-end gap-1 border-b">
								{#each preview.r.months as m (m.key)}
									<div class="flex h-full flex-col-reverse">
										<div
											class={PERSON_COLOR.a.bar}
											style={`height:${(100 * m.planA) / preview.max}%`}
										></div>
										<div
											class={`rounded-t-sm ${PERSON_COLOR.b.bar}`}
											style={`height:${(100 * m.planB) / preview.max}%`}
										></div>
									</div>
								{/each}
							</div>
							<div class="grid grid-cols-12 gap-1 text-center text-[10px] text-muted-foreground">
								{#each preview.r.months as m (m.key)}<span>{monthShort(m.key).charAt(0)}</span
									>{/each}
							</div>
						</div>
					</div>

					{#if generalError}<p class="text-sm text-destructive">{generalError}</p>{/if}
				</Card.Content>
				<Card.Footer class="flex gap-3">
					<Button type="submit">Create plan</Button>
					{#if plan}<Button variant="ghost" href={`/finance/savings/setup?plan=${plan.id}`}
							>Cancel</Button
						>{/if}
				</Card.Footer>
			</Card.Root>
		</form>
	{/if}
{:else if plan}
	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">{planLabel(plan.starts_on)}</Card.Title>
			<Card.Description>{planSpan(plan.starts_on)}</Card.Description>
		</Card.Header>
		<form
			method="POST"
			action="?/updatePlan"
			use:enhance={() =>
				async ({ update }) =>
					update({ reset: false })}
		>
			<input type="hidden" name="plan_id" value={plan.id} />
			<fieldset disabled={!s.canWrite} class="contents">
				<Card.Content class="space-y-4">
					<div class="grid gap-4 sm:grid-cols-3">
						<div class="space-y-2">
							<Label for="name-a" class="flex items-center gap-1.5 text-xs">
								<span class={`size-2.5 rounded-sm ${PERSON_COLOR.a.swatch}`}></span>Name
							</Label>
							<Input
								id="name-a"
								name="person_a_name"
								value={plan.person_a_name}
								placeholder="Person 1"
							/>
							<Label for="pay-a" class="text-xs">Monthly take-home pay</Label>
							<Input
								id="pay-a"
								name="pay_a"
								inputmode="decimal"
								value={plainAmount(plan.pay_a)}
								required
							/>
						</div>
						<div class="space-y-2">
							<Label for="name-b" class="flex items-center gap-1.5 text-xs">
								<span class={`size-2.5 rounded-sm ${PERSON_COLOR.b.swatch}`}></span>Name
							</Label>
							<Input
								id="name-b"
								name="person_b_name"
								value={plan.person_b_name}
								placeholder="Person 2"
							/>
							<Label for="pay-b" class="text-xs">Monthly take-home pay</Label>
							<Input
								id="pay-b"
								name="pay_b"
								inputmode="decimal"
								value={plainAmount(plan.pay_b)}
								required
							/>
						</div>
						<div class="space-y-2">
							<Label for="goal" class="text-xs">Savings goal for the year</Label>
							<Input
								id="goal"
								name="goal"
								inputmode="decimal"
								value={plainAmount(plan.goal)}
								required
							/>
						</div>
					</div>
					<label class="flex cursor-pointer items-start gap-2.5 text-sm">
						<input
							type="checkbox"
							name="catch_up"
							checked={plan.catch_up}
							class="mt-1 accent-foreground"
						/>
						<span>
							Keep us on track
							<span class="block text-xs text-muted-foreground">
								If a month comes in over or under plan, the months left go down or up to make up the
								difference.
							</span>
						</span>
					</label>
					<p class="text-xs text-muted-foreground">
						Pay is per savings year: change it here after a raise. Payments already recorded stay as
						they were.
					</p>
					{#if generalError}<p class="text-sm text-destructive">{generalError}</p>{/if}
					{#if form && 'updated' in form && form.updated}<p
							class="text-sm text-emerald-700 dark:text-emerald-400"
						>
							Saved.
						</p>{/if}
				</Card.Content>
				{#if s.canWrite}
					<Card.Footer class="pt-4">
						<Button type="submit" size="sm">Save</Button>
					</Card.Footer>
				{/if}
			</fieldset>
		</form>
	</Card.Root>

	{#if s.canWrite}
		{@const nextKey = addMonths(plan.starts_on, 12)}
		{@const next = s.plans.find((p) => p.starts_on === nextKey)}
		<Card.Root>
			<Card.Header>
				<Card.Title class="text-base">Years</Card.Title>
			</Card.Header>
			<Card.Content class="space-y-4">
				<div class="flex flex-wrap items-center gap-3">
					{#if next}
						<Button variant="outline" size="sm" href={`/finance/savings?plan=${next.id}`}>
							Go to {planLabel(next.starts_on)}
						</Button>
					{:else}
						<form method="POST" action="?/nextYear" use:enhance>
							<input type="hidden" name="plan_id" value={plan.id} />
							<Button type="submit" size="sm">Start {planLabel(nextKey)}</Button>
						</form>
						<span class="text-sm text-muted-foreground">
							Copies this year's pay, goal and monthly pattern. You can change them after.
						</span>
					{/if}
					<Button variant="link" size="sm" href={`/finance/savings/setup?plan=${plan.id}&new=1`}>
						Plan a different year
					</Button>
				</div>

				{#if s.isOwner}
					<form
						method="POST"
						action="?/deletePlan"
						use:enhance
						class="flex flex-wrap items-center gap-3 border-t pt-4"
					>
						<input type="hidden" name="plan_id" value={plan.id} />
						<label class="flex items-center gap-2 text-sm">
							<input
								type="checkbox"
								name="confirm"
								bind:checked={confirmDelete}
								class="accent-foreground"
							/>
							Delete the {planLabel(plan.starts_on)} plan
						</label>
						<Button type="submit" variant="destructive" size="sm" disabled={!confirmDelete}
							>Delete plan</Button
						>
						<span class="w-full text-xs text-muted-foreground">
							Recorded payments are kept in Payments. Only the monthly plan goes.
						</span>
						{#if errorFor('delete')}<p class="text-sm text-destructive">
								{errorFor('delete')}
							</p>{/if}
					</form>
				{/if}
			</Card.Content>
		</Card.Root>
	{/if}
{/if}

{#if s.isOwner}
	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Who else can see this</Card.Title>
			<Card.Description class="max-w-prose">
				Give your partner access so they can record their own payments. They need an Almanac account
				first: they sign in once with their email, and then you add that email here. They see only
				your savings plan, payments and investments, nothing else in your Almanac.
			</Card.Description>
		</Card.Header>
		<Card.Content class="space-y-4">
			{#if s.sharedWith.length > 0}
				<ul class="divide-y divide-border rounded-md border text-sm">
					{#each s.sharedWith as sh (sh.id)}
						<li class="flex items-center gap-3 px-3 py-2">
							<span class="font-medium">{sh.name}</span>
							<Badge variant="outline"
								>{sh.perms.includes('write') ? 'Can record and edit' : 'View only'}</Badge
							>
							<form method="POST" action="?/unshare" use:enhance class="ml-auto">
								<input type="hidden" name="id" value={sh.id} />
								<Button type="submit" size="xs" variant="ghost">Remove access</Button>
							</form>
						</li>
					{/each}
				</ul>
			{/if}
			<form
				method="POST"
				action="?/share"
				use:enhance
				class="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end"
			>
				<div class="space-y-1">
					<Label for="share-email" class="text-xs">Their email</Label>
					<Input id="share-email" name="email" type="email" autocomplete="off" required />
				</div>
				<div class="space-y-1">
					<Label for="share-access" class="text-xs">Access</Label>
					<select
						id="share-access"
						name="access"
						class="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
					>
						<option value="write">Can record and edit</option>
						<option value="read">View only</option>
					</select>
				</div>
				<Button type="submit">Give access</Button>
			</form>
			{#if errorFor('share')}<p class="text-sm text-destructive">{errorFor('share')}</p>{/if}
			{#if shareSent}<p class="text-sm text-emerald-700 dark:text-emerald-400">
					Done. They'll see Savings next time they open Almanac.
				</p>{/if}
		</Card.Content>
	</Card.Root>
{/if}
