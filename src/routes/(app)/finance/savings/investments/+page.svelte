<script lang="ts">
	import { enhance } from '$app/forms';
	import * as Card from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Badge } from '$lib/components/ui/badge';
	import { useUserData } from '$lib/stores/userData.svelte';
	import { personName, planMonths } from '$lib/savings/plan';
	import { dollars, PERSON_COLOR, savingsHref } from '$lib/savings/format';

	let { data, form } = $props();

	const userData = useUserData();
	const s = $derived(data.savings);
	const namePlan = $derived(s.plan ?? s.plans[s.plans.length - 1] ?? null);
	const names = $derived({
		a: namePlan ? personName(namePlan, 'a') : 'Person 1',
		b: namePlan ? personName(namePlan, 'b') : 'Person 2'
	});

	// Stuff assets that can sit behind an investment. Only assets the viewer
	// can read show up (their own, or ones shared with them).
	const linkable = $derived(
		userData.assets.filter((a) => ['investment', 'cash', 'property'].includes(a.kind))
	);
	const assetById = $derived(new Map(userData.assets.map((a) => [a.id, a])));

	const planKeys = $derived(new Set(s.plan ? planMonths(s.plan.starts_on) : []));
	const rows = $derived(
		[...s.investments]
			.sort((x, y) => Number(!!x.archived_at) - Number(!!y.archived_at))
			.map((inv) => {
				const t = { a: 0, b: 0, all: 0, year: 0, count: 0, last: '' };
				for (const p of s.payments) {
					if (p.investment_id !== inv.id) continue;
					t[p.person] += p.amount;
					t.all += p.amount;
					t.count++;
					if (planKeys.has(p.period)) t.year += p.amount;
					if (p.paid_on > t.last) t.last = p.paid_on;
				}
				return { inv, t, asset: inv.asset_id ? (assetById.get(inv.asset_id) ?? null) : null };
			})
	);
	const unassigned = $derived(
		s.payments.filter((p) => !p.investment_id).reduce((sum, p) => sum + p.amount, 0)
	);

	let editing = $state<string | null>(null);
	const errorFor = (key: string) =>
		form && 'formKey' in form && form.formKey === key ? form.error : null;
</script>

<Card.Root>
	<Card.Header>
		<Card.Title class="text-base">Where the money goes</Card.Title>
		<Card.Description class="max-w-prose">
			Each payment can go to one investment. Link an investment to something in
			<a class="underline" href="/finance/assets">Stuff</a> to see what it's worth now next to what you've
			put in.
		</Card.Description>
	</Card.Header>
	<Card.Content>
		{#if rows.length === 0}
			<p class="text-sm text-muted-foreground">
				No investments yet. Add one below, or when recording a payment.
			</p>
		{:else}
			<ul class="divide-y divide-border rounded-md border">
				{#each rows as { inv, t, asset } (inv.id)}
					<li class={`space-y-2 p-4 ${inv.archived_at ? 'opacity-60' : ''}`}>
						<div class="flex flex-wrap items-center gap-2">
							<span class="font-medium">{inv.name}</span>
							{#if inv.archived_at}<Badge variant="outline">Archived</Badge>{/if}
							{#if asset}
								<a
									href={`/finance/assets/${asset.id}`}
									class="text-xs text-muted-foreground underline-offset-2 hover:underline"
								>
									Linked to {asset.name} in Stuff
								</a>
							{/if}
							<span class="ml-auto text-lg font-semibold tabular-nums">{dollars(t.all)}</span>
						</div>
						<div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
							<span class="inline-flex items-center gap-1.5">
								<span class={`size-2.5 rounded-sm ${PERSON_COLOR.a.swatch}`}></span>{names.a}: {dollars(
									t.a
								)}
							</span>
							<span class="inline-flex items-center gap-1.5">
								<span class={`size-2.5 rounded-sm ${PERSON_COLOR.b.swatch}`}></span>{names.b}: {dollars(
									t.b
								)}
							</span>
							{#if s.plan}<span>This savings year: {dollars(t.year)}</span>{/if}
							<span>
								{t.count} payment{t.count === 1 ? '' : 's'}{t.last
									? `, last on ${new Date(`${t.last}T00:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}`
									: ''}
							</span>
							{#if asset && typeof asset.value === 'number'}
								<span>Worth {dollars(asset.value)} now, per Stuff</span>
							{/if}
							<a
								class="underline-offset-2 hover:underline"
								href={savingsHref('/finance/savings/payments', s.plan?.id ?? null, { inv: inv.id })}
							>
								See payments
							</a>
						</div>
						{#if inv.notes}<p class="text-sm text-muted-foreground">{inv.notes}</p>{/if}

						{#if s.canWrite}
							{#if editing === inv.id}
								<form
									method="POST"
									action="?/update"
									class="grid gap-3 pt-2 sm:grid-cols-3"
									use:enhance={() =>
										async ({ result, update }) => {
											await update({ reset: false });
											if (result.type === 'success') editing = null;
										}}
								>
									<input type="hidden" name="id" value={inv.id} />
									<div class="space-y-1">
										<Label for={`name-${inv.id}`} class="text-xs">Name</Label>
										<Input id={`name-${inv.id}`} name="name" value={inv.name} required />
									</div>
									<div class="space-y-1">
										<Label for={`asset-${inv.id}`} class="text-xs">Linked Stuff item</Label>
										<select
											id={`asset-${inv.id}`}
											name="asset_id"
											value={inv.asset_id ?? ''}
											class="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
										>
											<option value="">Not linked</option>
											{#each linkable as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
										</select>
									</div>
									<div class="space-y-1">
										<Label for={`notes-${inv.id}`} class="text-xs">Notes</Label>
										<Input id={`notes-${inv.id}`} name="notes" value={inv.notes ?? ''} />
									</div>
									{#if errorFor(inv.id)}<p class="text-sm text-destructive sm:col-span-3">
											{errorFor(inv.id)}
										</p>{/if}
									<div class="flex gap-2 sm:col-span-3">
										<Button type="submit" size="sm">Save</Button>
										<Button type="button" size="sm" variant="ghost" onclick={() => (editing = null)}
											>Cancel</Button
										>
									</div>
								</form>
							{:else}
								<div class="flex gap-2">
									<Button size="xs" variant="outline" onclick={() => (editing = inv.id)}
										>Edit</Button
									>
									<form method="POST" action="?/archive" use:enhance>
										<input type="hidden" name="id" value={inv.id} />
										{#if inv.archived_at}<input type="hidden" name="restore" value="1" />{/if}
										<Button type="submit" size="xs" variant="ghost">
											{inv.archived_at ? 'Restore' : 'Archive'}
										</Button>
									</form>
								</div>
							{/if}
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
		{#if unassigned > 0}
			<p class="mt-3 text-sm text-muted-foreground">
				{dollars(unassigned)} of payments aren't assigned to an investment.
			</p>
		{/if}
	</Card.Content>
</Card.Root>

{#if s.canWrite}
	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Add an investment</Card.Title>
		</Card.Header>
		<form method="POST" action="?/create" use:enhance>
			<input type="hidden" name="owner_id" value={s.ownerId} />
			<Card.Content class="grid gap-3 sm:grid-cols-3">
				<div class="space-y-1">
					<Label for="inv-name" class="text-xs">Name</Label>
					<Input id="inv-name" name="name" placeholder="e.g. Vanguard ETF" required />
				</div>
				<div class="space-y-1">
					<Label for="inv-asset" class="text-xs">Linked Stuff item (optional)</Label>
					<select
						id="inv-asset"
						name="asset_id"
						class="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
					>
						<option value="">Not linked</option>
						{#each linkable as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
					</select>
				</div>
				<div class="space-y-1">
					<Label for="inv-notes" class="text-xs">Notes (optional)</Label>
					<Input id="inv-notes" name="notes" />
				</div>
				{#if errorFor('new')}<p class="text-sm text-destructive sm:col-span-3">
						{errorFor('new')}
					</p>{/if}
			</Card.Content>
			<Card.Footer class="pt-3">
				<Button type="submit" size="sm">Add investment</Button>
			</Card.Footer>
		</form>
	</Card.Root>
{/if}
