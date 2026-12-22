<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import * as Card from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Badge } from '$lib/components/ui/badge';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import X from '@lucide/svelte/icons/x';
	import PaymentForm from '$lib/savings/PaymentForm.svelte';
	import {
		BOTH,
		computePlan,
		monthLong,
		monthShort,
		monthsBetween,
		personName,
		toMonthKey,
		type Person
	} from '$lib/savings/plan';
	import {
		dollars,
		percent,
		PERSON_COLOR,
		STATUS_CLASS,
		STATUS_LABEL,
		savingsHref
	} from '$lib/savings/format';

	let { data, form } = $props();

	const s = $derived(data.savings);
	const plan = $derived(s.plan);
	const r = $derived(plan ? computePlan(plan, s.payments) : null);

	const idx = $derived.by(() => {
		if (!plan || !r) return 0;
		const q = page.url.searchParams.get('month');
		if (q && /^\d{4}-\d{2}$/.test(q)) {
			const d = monthsBetween(plan.starts_on, toMonthKey(q));
			if (d >= 0 && d < 12) return d;
		}
		return Math.min(11, Math.max(0, r.currentIndex));
	});
	const m = $derived(r ? r.months[idx] : null);

	const names = $derived({
		a: plan ? personName(plan, 'a') : 'Person 1',
		b: plan ? personName(plan, 'b') : 'Person 2'
	});
	const invName = $derived(new Map(s.investments.map((i) => [i.id, i.name])));
	const monthPayments = $derived(m ? s.payments.filter((p) => p.period === m.key) : []);

	function lastInvestment(who: Person): string | null {
		const activeIds = new Set(s.investments.filter((i) => !i.archived_at).map((i) => i.id));
		const p = s.payments.find(
			(x) => x.person === who && x.investment_id && activeIds.has(x.investment_id)
		);
		return p?.investment_id ?? null;
	}

	function monthHref(i: number) {
		if (!r) return '#';
		return savingsHref('/finance/savings', plan?.id ?? null, {
			month: r.months[i].key.slice(0, 7)
		});
	}

	const lede = $derived.by(() => {
		if (!r || !m) return '';
		if (r.pay <= 0) return 'Add both take-home pays in Setup to see what each of you puts aside.';
		const both = m.statusA === 'done' && m.statusB === 'done';
		if (both) {
			return `Done. You put aside ${dollars(m.paidA + m.paidB)} together this month (the plan was ${dollars(m.plan)}).`;
		}
		let t = `Together: ${dollars(m.plan)}, which is ${percent(m.pct)} of the ${dollars(r.pay)} you both take home.`;
		if (!m.past && Math.abs(m.adjust) >= 1) {
			t +=
				m.adjust > 0
					? ` That includes ${dollars(m.adjust)} extra to catch up.`
					: ` That's ${dollars(-m.adjust)} less than the original plan, because you're ahead.`;
		}
		return t;
	});

	// Progress through the year.
	const progress = $derived.by(() => {
		if (!plan || !r) return null;
		const goal = plan.goal || 1;
		const upto = Math.min(r.currentIndex, 11);
		let plannedToDate = 0;
		for (let k = 0; k <= upto; k++) plannedToDate += r.months[k].base;
		const fa = Math.min(100, (100 * r.savedA) / goal);
		const fb = Math.min(100 - fa, (100 * r.savedB) / goal);
		let text: string;
		if (r.saved >= plan.goal && plan.goal > 0) {
			text = `You've reached the goal of ${dollars(plan.goal)}. Anything more is a bonus.`;
		} else if (r.nPast === 0) {
			text =
				r.saved > 0
					? `${dollars(r.saved)} put aside so far. Ahead or behind shows up once the first month is over.`
					: 'Nothing recorded yet. Add each payment as you make it and this keeps count.';
		} else {
			const d = r.delta;
			text = `Across the ${r.nPast === 1 ? 'month' : `${r.nPast} months`} gone so far, you're ${
				Math.abs(d) < 1
					? 'right on plan.'
					: `${dollars(Math.abs(d))} ${d > 0 ? 'ahead of' : 'behind'} plan.`
			}`;
			if (Math.abs(d) >= 1 && r.nOpen > 0) {
				text += plan.catch_up
					? d < 0
						? ` The months left share the extra ${dollars(-d)}, so you still reach ${dollars(plan.goal)}.`
						: ` The months left need ${dollars(d)} less between them.`
					: ` At this rate you'll finish at ${dollars(r.projected)}. Turn on "Keep us on track" in Setup to make it up automatically.`;
			}
		}
		return {
			fa,
			fb,
			marker: r.currentIndex >= 0 ? Math.min(100, (100 * plannedToDate) / goal) : null,
			plannedToDate,
			uptoKey: r.months[Math.max(0, upto)].key,
			text
		};
	});

	const behind = $derived(
		r
			? r.months.filter(
					(x) =>
						x.past &&
						(x.statusA === 'missed' ||
							x.statusA === 'short' ||
							x.statusB === 'missed' ||
							x.statusB === 'short')
				)
			: []
	);
</script>

{#if !plan || !r || !m}
	<Card.Root>
		<Card.Header>
			<Card.Title class="text-base">No savings plan yet</Card.Title>
			<Card.Description>
				Set the yearly goal and your two take-home pays, and this works out what each of you puts
				aside every month. You both save the same percentage of your own pay.
			</Card.Description>
		</Card.Header>
		<Card.Footer class="flex flex-wrap gap-3">
			{#if s.canWrite}
				<Button href={savingsHref('/finance/savings/setup', null)}>Set up a plan</Button>
			{/if}
			<Button variant="outline" href={savingsHref('/finance/savings/payments', null)}>
				Record past payments
			</Button>
		</Card.Footer>
	</Card.Root>
{:else}
	<section class="space-y-2">
		<div class="flex flex-wrap items-center gap-2">
			<Button
				variant="outline"
				size="icon-sm"
				href={idx > 0 ? monthHref(idx - 1) : undefined}
				disabled={idx === 0}
				aria-label="Previous month"
			>
				<ChevronLeft />
			</Button>
			<h3 class="text-2xl font-semibold tracking-tight">{monthLong(m.key)}</h3>
			<Button
				variant="outline"
				size="icon-sm"
				href={idx < 11 ? monthHref(idx + 1) : undefined}
				disabled={idx === 11}
				aria-label="Next month"
			>
				<ChevronRight />
			</Button>
			{#if m.current}
				<Badge>This month</Badge>
			{:else}
				<Badge variant="outline">Month {idx + 1} of 12</Badge>
			{/if}
		</div>
		<p class="max-w-prose text-sm text-muted-foreground">{lede}</p>
	</section>

	<div class="grid gap-4 md:grid-cols-2">
		{#each BOTH as who (who)}
			{@const planned = who === 'a' ? m.planA : m.planB}
			{@const paid = who === 'a' ? m.paidA : m.paidB}
			{@const status = who === 'a' ? m.statusA : m.statusB}
			{@const pay = who === 'a' ? plan.pay_a : plan.pay_b}
			{@const mine = monthPayments.filter((p) => p.person === who)}
			{@const remaining = Math.max(0, planned - paid)}
			<Card.Root>
				<Card.Header class="space-y-2">
					<div class="flex items-center gap-2">
						<span class={`size-2.5 rounded-sm ${PERSON_COLOR[who].swatch}`} aria-hidden="true"
						></span>
						<span class="truncate font-medium">{names[who]}</span>
						<span
							class={`ml-auto rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[status]}`}
						>
							{STATUS_LABEL[status]}
						</span>
					</div>
					<div class="text-4xl font-semibold tracking-tight tabular-nums">{dollars(planned)}</div>
					<Card.Description>
						{percent(m.pct)} of {dollars(pay)} take-home pay.
						{#if paid > 0}
							{dollars(paid)} paid{remaining >= 1 ? `, ${dollars(remaining)} to go.` : '.'}
						{/if}
					</Card.Description>
				</Card.Header>
				<Card.Content class="space-y-4">
					{#if mine.length > 0}
						<ul class="divide-y divide-border rounded-md border text-sm">
							{#each mine as p (p.id)}
								<li class="flex items-center gap-2 px-3 py-2">
									<span class="font-medium tabular-nums">{dollars(p.amount)}</span>
									<span class="truncate text-muted-foreground">
										to {p.investment_id
											? (invName.get(p.investment_id) ?? 'an investment')
											: 'no investment'},
										{new Date(`${p.paid_on}T00:00:00`).toLocaleDateString('en-AU', {
											day: 'numeric',
											month: 'short'
										})}
									</span>
									{#if s.canWrite}
										<form
											method="POST"
											action="?/deletePayment"
											class="ml-auto"
											use:enhance={({ cancel }) => {
												if (!confirm(`Remove the ${dollars(p.amount)} payment?`)) cancel();
											}}
										>
											<input type="hidden" name="id" value={p.id} />
											<Button
												type="submit"
												variant="ghost"
												size="icon-xs"
												aria-label={`Remove the ${dollars(p.amount)} payment`}
											>
												<X />
											</Button>
										</form>
									{/if}
								</li>
							{/each}
						</ul>
					{/if}

					{#if s.canWrite}
						{#if status === 'done'}
							<details>
								<summary class="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
									Add another payment
								</summary>
								<div class="pt-3">
									<PaymentForm
										formKey={`month-${who}`}
										ownerId={s.ownerId}
										investments={s.investments}
										{names}
										person={who}
										period={m.key}
										defaultInvestment={lastInvestment(who)}
										{form}
									/>
								</div>
							</details>
						{:else}
							<PaymentForm
								formKey={`month-${who}`}
								ownerId={s.ownerId}
								investments={s.investments}
								{names}
								person={who}
								period={m.key}
								defaultAmount={remaining}
								defaultInvestment={lastInvestment(who)}
								submitLabel={paid > 0 ? 'Add payment' : 'Mark as paid'}
								{form}
							/>
						{/if}
					{/if}
				</Card.Content>
			</Card.Root>
		{/each}
	</div>

	{#if progress}
		<Card.Root>
			<Card.Header>
				<Card.Title class="flex flex-wrap items-center gap-2 text-base">
					The year so far
					<Badge variant="outline">{dollars(r.saved)} of {dollars(plan.goal)}</Badge>
				</Card.Title>
			</Card.Header>
			<Card.Content class="space-y-3">
				<div class="relative py-1.5">
					<div class="flex h-3.5 overflow-hidden rounded-full bg-muted">
						<div class={PERSON_COLOR.a.bar} style={`width:${progress.fa}%`}></div>
						<div class={PERSON_COLOR.b.bar} style={`width:${progress.fb}%`}></div>
					</div>
					{#if progress.marker !== null}
						<div
							class="absolute inset-y-0 w-0.5 rounded bg-foreground"
							style={`left:calc(${progress.marker}% - 1px)`}
						></div>
					{/if}
				</div>
				<div class="flex flex-wrap gap-4 text-xs text-muted-foreground">
					<span class="inline-flex items-center gap-1.5">
						<span class={`size-2.5 rounded-sm ${PERSON_COLOR.a.swatch}`}></span>
						{names.a}: {dollars(r.savedA)}
					</span>
					<span class="inline-flex items-center gap-1.5">
						<span class={`size-2.5 rounded-sm ${PERSON_COLOR.b.swatch}`}></span>
						{names.b}: {dollars(r.savedB)}
					</span>
					{#if progress.marker !== null}
						<span class="inline-flex items-center gap-1.5">
							<span class="h-3 w-0.5 bg-foreground"></span>
							Plan by end of {monthShort(progress.uptoKey)}: {dollars(progress.plannedToDate)}
						</span>
					{/if}
				</div>
				<p class="max-w-prose text-sm">{progress.text}</p>
			</Card.Content>
		</Card.Root>
	{/if}

	{#if behind.length > 0}
		<Card.Root>
			<Card.Header>
				<Card.Title class="text-base">Months that came in short</Card.Title>
				<Card.Description>
					If a payment was made but not recorded, open the month and add it.
				</Card.Description>
			</Card.Header>
			<Card.Content>
				<ul class="flex flex-wrap gap-2">
					{#each behind as b (b.key)}
						{@const short = [
							b.statusA === 'done' ? null : names.a,
							b.statusB === 'done' ? null : names.b
						].filter(Boolean)}
						<li>
							<a
								href={monthHref(b.i)}
								class="inline-block rounded-full border px-3 py-1 text-sm hover:border-foreground"
							>
								{monthShort(b.key)}: {short.join(' and ')}
							</a>
						</li>
					{/each}
				</ul>
			</Card.Content>
		</Card.Root>
	{/if}
{/if}
