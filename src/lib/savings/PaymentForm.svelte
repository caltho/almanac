<script lang="ts">
	// Records one payment. Used on This month (person and month fixed) and on
	// Payments (everything chosen, for back-filling history).
	import { enhance } from '$app/forms';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import type { Person, SavingsInvestment } from './plan';
	import { plainAmount, today } from './format';

	let {
		formKey,
		ownerId,
		investments,
		names,
		person = null,
		period = null,
		defaultAmount = 0,
		defaultInvestment = null,
		showNote = false,
		submitLabel = 'Add payment',
		form = null
	}: {
		formKey: string;
		ownerId: string;
		investments: SavingsInvestment[];
		names: Record<Person, string>;
		/** Fixed person, or null to choose. */
		person?: Person | null;
		/** Fixed month key (YYYY-MM-01), or null to choose. */
		period?: string | null;
		defaultAmount?: number;
		defaultInvestment?: string | null;
		showNote?: boolean;
		submitLabel?: string;
		form?: { formKey?: string; error?: string } | null;
	} = $props();

	const active = $derived(investments.filter((i) => !i.archived_at));
	const uid = $derived(formKey.replace(/[^a-z0-9]/gi, '-'));

	// Writable deriveds: they re-seed whenever the numbers behind them change
	// (after a payment lands, the remaining amount and last-used investment
	// move), and the person can still type over them in between.
	let amount = $derived(defaultAmount > 0 ? plainAmount(defaultAmount) : '');
	let investment = $derived(defaultInvestment ?? active[0]?.id ?? '__new');
	let paidOn = $state(today());
	let month = $state(today().slice(0, 7));
	let who = $state<Person>('a');
	let submitting = $state(false);

	const error = $derived(form?.formKey === formKey ? form?.error : null);
</script>

<form
	method="POST"
	action="?/addPayment"
	class="grid gap-3"
	use:enhance={() => {
		submitting = true;
		return async ({ update }) => {
			await update({ reset: false });
			submitting = false;
		};
	}}
>
	<input type="hidden" name="form_key" value={formKey} />
	<input type="hidden" name="owner_id" value={ownerId} />
	{#if person}
		<input type="hidden" name="person" value={person} />
	{/if}
	{#if period}
		<input type="hidden" name="period" value={period} />
	{/if}

	<div class="grid gap-3 sm:grid-cols-2">
		{#if !person}
			<div class="space-y-1">
				<Label for={`${uid}-person`} class="text-xs">Who paid</Label>
				<select
					id={`${uid}-person`}
					name="person"
					bind:value={who}
					class="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
				>
					<option value="a">{names.a}</option>
					<option value="b">{names.b}</option>
				</select>
			</div>
		{/if}
		<div class="space-y-1">
			<Label for={`${uid}-amount`} class="text-xs">Amount</Label>
			<div class="relative">
				<span
					class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground"
					>$</span
				>
				<Input
					id={`${uid}-amount`}
					name="amount"
					inputmode="decimal"
					autocomplete="off"
					class="pl-6"
					bind:value={amount}
					required
				/>
			</div>
		</div>
		<div class="space-y-1">
			<Label for={`${uid}-investment`} class="text-xs">Went to</Label>
			<select
				id={`${uid}-investment`}
				name="investment_id"
				bind:value={investment}
				class="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs"
			>
				{#each active as inv (inv.id)}
					<option value={inv.id}>{inv.name}</option>
				{/each}
				<option value="">Not sure / no investment</option>
				<option value="__new">New investment…</option>
			</select>
		</div>
		{#if investment === '__new'}
			<div class="space-y-1">
				<Label for={`${uid}-new-inv`} class="text-xs">New investment name</Label>
				<Input
					id={`${uid}-new-inv`}
					name="new_investment"
					placeholder="e.g. Vanguard ETF, offset account"
					autocomplete="off"
				/>
			</div>
		{/if}
		<div class="space-y-1">
			<Label for={`${uid}-paid-on`} class="text-xs">Paid on</Label>
			<Input id={`${uid}-paid-on`} name="paid_on" type="date" bind:value={paidOn} required />
		</div>
		{#if !period}
			<div class="space-y-1">
				<Label for={`${uid}-period`} class="text-xs">Counts toward</Label>
				<Input id={`${uid}-period`} name="period" type="month" bind:value={month} required />
			</div>
		{/if}
		{#if showNote}
			<div class="space-y-1 sm:col-span-2">
				<Label for={`${uid}-note`} class="text-xs">Note (optional)</Label>
				<Input id={`${uid}-note`} name="note" autocomplete="off" />
			</div>
		{/if}
	</div>

	{#if error}
		<p class="text-sm text-destructive">{error}</p>
	{/if}
	<div>
		<Button type="submit" size="sm" disabled={submitting}>
			{submitting ? 'Saving…' : submitLabel}
		</Button>
	</div>
</form>
