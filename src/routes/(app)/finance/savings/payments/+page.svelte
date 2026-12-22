<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import * as Card from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Label } from '$lib/components/ui/label';
	import X from '@lucide/svelte/icons/x';
	import PaymentForm from '$lib/savings/PaymentForm.svelte';
	import { BOTH, monthLong, personName, type Person } from '$lib/savings/plan';
	import { dollars, PERSON_COLOR } from '$lib/savings/format';

	let { data, form } = $props();

	const s = $derived(data.savings);
	// Names come from the latest plan; history before any plan uses them too.
	const namePlan = $derived(s.plan ?? s.plans[s.plans.length - 1] ?? null);
	const names = $derived({
		a: namePlan ? personName(namePlan, 'a') : 'Person 1',
		b: namePlan ? personName(namePlan, 'b') : 'Person 2'
	});
	const invName = $derived(new Map(s.investments.map((i) => [i.id, i.name])));

	const filters = $derived({
		year: page.url.searchParams.get('year') ?? '',
		who: page.url.searchParams.get('who') ?? '',
		inv: page.url.searchParams.get('inv') ?? ''
	});

	const years = $derived(
		[...new Set(s.payments.map((p) => p.period.slice(0, 4)))].sort().reverse()
	);

	const filtered = $derived(
		s.payments.filter((p) => {
			if (filters.year && !p.period.startsWith(filters.year)) return false;
			if (filters.who && p.person !== filters.who) return false;
			if (filters.inv === 'none' && p.investment_id) return false;
			if (filters.inv && filters.inv !== 'none' && p.investment_id !== filters.inv) return false;
			return true;
		})
	);

	const totals = $derived.by(() => {
		const t = { a: 0, b: 0, all: 0 };
		for (const p of filtered) {
			t[p.person] += p.amount;
			t.all += p.amount;
		}
		return t;
	});

	// Group by the month each payment counts toward (already newest first).
	const groups = $derived.by(() => {
		const out: { key: string; items: typeof filtered; total: number }[] = [];
		for (const p of filtered) {
			let g = out[out.length - 1];
			if (!g || g.key !== p.period) {
				g = { key: p.period, items: [], total: 0 };
				out.push(g);
			}
			g.items.push(p);
			g.total += p.amount;
		}
		return out;
	});

	function setFilter(key: string, value: string) {
		const params = new URLSearchParams(page.url.searchParams);
		if (value) params.set(key, value);
		else params.delete(key);
		const qs = params.toString();
		void goto(qs ? `?${qs}` : page.url.pathname, { keepFocus: true, noScroll: true });
	}

	const fmtDay = (d: string) =>
		new Date(`${d}T00:00:00`).toLocaleDateString('en-AU', {
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		});
	const who = (p: Person) => names[p];
</script>

<div class="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-3">
	<div class="space-y-0.5 bg-card p-4">
		<p class="text-xs text-muted-foreground">
			{filters.year || filters.who || filters.inv ? 'Shown below' : 'Saved in total'}
		</p>
		<p class="text-2xl font-semibold tabular-nums">{dollars(totals.all)}</p>
		<p class="text-xs text-muted-foreground">
			{filtered.length} payment{filtered.length === 1 ? '' : 's'}
		</p>
	</div>
	{#each BOTH as p (p)}
		<div class="space-y-0.5 bg-card p-4">
			<p class="flex items-center gap-1.5 text-xs text-muted-foreground">
				<span class={`size-2.5 rounded-sm ${PERSON_COLOR[p].swatch}`}></span>
				{names[p]}
			</p>
			<p class="text-2xl font-semibold tabular-nums">{dollars(totals[p])}</p>
		</div>
	{/each}
</div>

{#if s.canWrite}
	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">Record a payment</Card.Title>
			<Card.Description>
				For anything already paid, including months before you started using this. "Counts toward"
				is the month it was saving for, which can differ from the day it went through.
			</Card.Description>
		</Card.Header>
		<Card.Content>
			<PaymentForm
				formKey="history"
				ownerId={s.ownerId}
				investments={s.investments}
				{names}
				showNote
				{form}
			/>
		</Card.Content>
	</Card.Root>
{/if}

<section class="space-y-3">
	<div class="flex flex-wrap items-end gap-3">
		<div class="space-y-1">
			<Label for="f-year" class="text-xs">Year</Label>
			<select
				id="f-year"
				class="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
				value={filters.year}
				onchange={(e) => setFilter('year', e.currentTarget.value)}
			>
				<option value="">All years</option>
				{#each years as y (y)}<option value={y}>{y}</option>{/each}
			</select>
		</div>
		<div class="space-y-1">
			<Label for="f-who" class="text-xs">Who</Label>
			<select
				id="f-who"
				class="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
				value={filters.who}
				onchange={(e) => setFilter('who', e.currentTarget.value)}
			>
				<option value="">Both</option>
				<option value="a">{names.a}</option>
				<option value="b">{names.b}</option>
			</select>
		</div>
		<div class="space-y-1">
			<Label for="f-inv" class="text-xs">Investment</Label>
			<select
				id="f-inv"
				class="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
				value={filters.inv}
				onchange={(e) => setFilter('inv', e.currentTarget.value)}
			>
				<option value="">All</option>
				{#each s.investments as i (i.id)}<option value={i.id}>{i.name}</option>{/each}
				<option value="none">No investment</option>
			</select>
		</div>
	</div>

	{#if groups.length === 0}
		<p class="text-sm text-muted-foreground">
			{s.payments.length === 0 ? 'No payments recorded yet.' : 'No payments match these filters.'}
		</p>
	{:else}
		<div class="space-y-4">
			{#each groups as g (g.key)}
				<div class="space-y-1.5">
					<h3 class="flex items-baseline justify-between text-sm font-semibold">
						<span>{monthLong(g.key)}</span>
						<span class="text-muted-foreground tabular-nums">{dollars(g.total)}</span>
					</h3>
					<ul class="divide-y divide-border rounded-md border text-sm">
						{#each g.items as p (p.id)}
							<li class="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
								<span class="inline-flex min-w-28 items-center gap-1.5">
									<span class={`size-2.5 rounded-sm ${PERSON_COLOR[p.person].swatch}`}></span>
									{who(p.person)}
								</span>
								<span class="w-24 font-medium tabular-nums">{dollars(p.amount)}</span>
								<span class="text-muted-foreground">
									to {p.investment_id
										? (invName.get(p.investment_id) ?? 'an investment')
										: 'no investment'}
								</span>
								<span class="text-muted-foreground">paid {fmtDay(p.paid_on)}</span>
								{#if p.note}<span class="text-muted-foreground italic">{p.note}</span>{/if}
								{#if p.created_by && p.created_by !== s.viewerId}
									<span class="text-xs text-muted-foreground">
										added by {s.people[p.created_by] || 'someone else'}
									</span>
								{/if}
								{#if s.canWrite}
									<form
										method="POST"
										action="?/deletePayment"
										class="ml-auto"
										use:enhance={({ cancel }) => {
											if (!confirm(`Remove ${who(p.person)}'s ${dollars(p.amount)} payment?`))
												cancel();
										}}
									>
										<input type="hidden" name="id" value={p.id} />
										<Button
											type="submit"
											variant="ghost"
											size="icon-xs"
											aria-label={`Remove ${who(p.person)}'s ${dollars(p.amount)} payment`}
										>
											<X />
										</Button>
									</form>
								{/if}
							</li>
						{/each}
					</ul>
				</div>
			{/each}
		</div>
	{/if}
</section>
