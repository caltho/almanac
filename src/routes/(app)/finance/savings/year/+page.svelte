<script lang="ts">
	import { enhance } from '$app/forms';
	import * as Card from '$lib/components/ui/card';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import {
		BOTH,
		computePlan,
		monthLong,
		monthShort,
		parseMoney,
		personName,
		planHealth,
		planLabel,
		PRESETS
	} from '$lib/savings/plan';
	import { dollars, percent, plainAmount, PERSON_COLOR, savingsHref } from '$lib/savings/format';

	let { data, form } = $props();

	const s = $derived(data.savings);
	const plan = $derived(s.plan);

	// Typed rates, seeded from the saved plan. Empty = balance month. The
	// preview below recomputes as you type; Save writes them.
	let draft = $derived(plan ? plan.rates.map((x) => (x === null ? '' : plainAmount(x))) : []);
	function setDraft(i: number, v: string) {
		const next = [...draft];
		next[i] = v;
		draft = next;
	}
	const draftRates = $derived(
		draft.map((v) => {
			if (!v.trim()) return null;
			const n = parseMoney(v);
			return Number.isFinite(n) ? n : null;
		})
	);
	const dirty = $derived(
		plan
			? draftRates.some(
					(x, i) =>
						(x === null ? null : Math.round(x)) !==
						(plan.rates[i] === null ? null : Math.round(plan.rates[i] as number))
				)
			: false
	);
	const preview = $derived(plan ? { ...plan, rates: draftRates } : null);
	const r = $derived(preview ? computePlan(preview, s.payments) : null);
	const health = $derived(preview && r ? planHealth(preview, r, dollars) : null);
	const names = $derived({
		a: plan ? personName(plan, 'a') : 'Person 1',
		b: plan ? personName(plan, 'b') : 'Person 2'
	});

	const chart = $derived.by(() => {
		if (!r || !plan) return null;
		const steady = plan.goal / 12;
		const max = Math.max(steady, ...r.months.map((m) => m.out), 1) * 1.12;
		return { steady, max };
	});

	let saving = $state(false);
	const toneClass = {
		ok: 'bg-emerald-600/10 text-emerald-700 dark:text-emerald-400',
		warn: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
		bad: 'bg-destructive/10 text-destructive'
	};
</script>

{#if !plan || !r || !chart}
	<p class="text-sm text-muted-foreground">
		No savings plan yet. <a class="underline" href={savingsHref('/finance/savings/setup', null)}
			>Set one up</a
		>.
	</p>
{:else}
	<div
		class="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-4"
	>
		<div class="space-y-0.5 bg-card p-4">
			<p class="text-xs text-muted-foreground">Share of pay, on average</p>
			<p class="text-2xl font-semibold tabular-nums">
				{r.pay > 0 ? percent(r.projected / (12 * r.pay)) : 'n/a'}
			</p>
			<p class="text-xs text-muted-foreground">
				{#if r.pay > 0}
					{@const pcts = r.months.map((m) => m.pct ?? 0)}
					{Math.max(...pcts) - Math.min(...pcts) < 0.0005
						? 'the same every month'
						: `${percent(Math.min(...pcts))} to ${percent(Math.max(...pcts))} month to month`}
				{:else}
					add your pay in Setup
				{/if}
			</p>
		</div>
		{#each BOTH as who (who)}
			<div class="space-y-0.5 bg-card p-4">
				<p class="flex items-center gap-1.5 text-xs text-muted-foreground">
					<span class={`size-2.5 rounded-sm ${PERSON_COLOR[who].swatch}`}></span>
					{names[who]}, over the year
				</p>
				<p class="text-2xl font-semibold tabular-nums">
					{dollars(who === 'a' ? r.yearA : r.yearB)}
				</p>
				<p class="text-xs text-muted-foreground">
					{r.pay > 0 ? Math.round((100 * (who === 'a' ? plan.pay_a : plan.pay_b)) / r.pay) : 0}% of
					the total. {dollars(who === 'a' ? r.savedA : r.savedB)} paid so far
				</p>
			</div>
		{/each}
		<div class="space-y-0.5 bg-card p-4">
			<p class="text-xs text-muted-foreground">On track for</p>
			<p class="text-2xl font-semibold tabular-nums">{dollars(r.projected)}</p>
			<p class="text-xs text-muted-foreground">
				goal {dollars(plan.goal)} for {planLabel(plan.starts_on)}
			</p>
		</div>
	</div>

	{#if health}
		<p class={`rounded-md px-3 py-2 text-sm ${toneClass[health.tone]}`}>{health.text}</p>
	{/if}

	<Card.Root>
		<Card.Header class="gap-3">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<Card.Title class="text-base">Month by month</Card.Title>
				{#if s.canWrite}
					<form method="POST" action="?/saveRates" use:enhance class="flex flex-wrap gap-1.5">
						<input type="hidden" name="plan_id" value={plan.id} />
						{#each PRESETS as p (p.value)}
							<Button
								type="submit"
								name="preset"
								value={p.value}
								size="sm"
								variant={plan.preset === p.value && !dirty ? 'default' : 'outline'}
								title={p.hint}
							>
								{p.label}
							</Button>
						{/each}
					</form>
				{/if}
			</div>
			<Card.Description class="max-w-prose">
				<b>Annual rate</b> is the pace for that month: 80,000 means saving as if you were putting
				away $80k a year, so $6,667 that month. Leave a rate empty to make it a <b>balance</b> month:
				balance months share whatever the goal still needs. Bold amounts are what was actually paid.
			</Card.Description>
		</Card.Header>
		<Card.Content class="space-y-6">
			<div aria-hidden="true" class="space-y-1.5">
				<div class="flex flex-wrap gap-4 text-xs text-muted-foreground">
					<span class="inline-flex items-center gap-1.5"
						><span class={`size-2.5 rounded-sm ${PERSON_COLOR.a.swatch}`}></span>{names.a}</span
					>
					<span class="inline-flex items-center gap-1.5"
						><span class={`size-2.5 rounded-sm ${PERSON_COLOR.b.swatch}`}></span>{names.b}</span
					>
					<span class="inline-flex items-center gap-1.5"
						><span class={`size-2.5 rounded-sm ${PERSON_COLOR.a.pale}`}></span>Paler: still to pay</span
					>
					<span class="inline-flex items-center gap-1.5"
						><span class="w-4 border-t-2 border-dashed border-muted-foreground"></span>Same every
						month: {dollars(chart.steady)}</span
					>
				</div>
				<div class="relative grid h-40 grid-cols-12 items-end gap-1.5 border-b">
					<div
						class="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-muted-foreground/60"
						style={`bottom:${(100 * chart.steady) / chart.max}%`}
					></div>
					{#each r.months as m (m.key)}
						{@const paidA = Math.min(m.paidA, m.outA)}
						{@const paidB = Math.min(m.paidB, m.outB)}
						<div
							class="flex h-full flex-col-reverse"
							title={`${monthShort(m.key)}: ${dollars(m.out)}`}
						>
							<div class={PERSON_COLOR.a.bar} style={`height:${(100 * paidA) / chart.max}%`}></div>
							<div
								class={PERSON_COLOR.a.pale}
								style={`height:${(100 * Math.max(0, m.outA - paidA)) / chart.max}%`}
							></div>
							<div class={PERSON_COLOR.b.bar} style={`height:${(100 * paidB) / chart.max}%`}></div>
							<div
								class={`rounded-t-sm ${PERSON_COLOR.b.pale}`}
								style={`height:${(100 * Math.max(0, m.outB - paidB)) / chart.max}%`}
							></div>
						</div>
					{/each}
				</div>
				<div class="grid grid-cols-12 gap-1.5 text-center text-[11px] text-muted-foreground">
					{#each r.months as m (m.key)}<span>{monthShort(m.key)}</span>{/each}
				</div>
			</div>

			<form
				method="POST"
				action="?/saveRates"
				use:enhance={() => {
					saving = true;
					return async ({ update }) => {
						await update({ reset: false });
						saving = false;
					};
				}}
				class="space-y-3"
			>
				<input type="hidden" name="plan_id" value={plan.id} />
				<div class="overflow-x-auto">
					<table class="w-full min-w-[680px] text-sm tabular-nums">
						<thead>
							<tr class="border-b text-xs tracking-wide text-muted-foreground uppercase">
								<th class="py-2 pr-3 text-left font-medium">Month</th>
								<th class="px-3 py-2 text-right font-medium">Annual rate</th>
								<th class="px-3 py-2 text-right font-medium">Together</th>
								<th class="px-3 py-2 text-right font-medium">% of pay</th>
								<th class="px-3 py-2 text-right font-medium">
									<span class="inline-flex items-center gap-1.5"
										><span class={`size-2.5 rounded-sm ${PERSON_COLOR.a.swatch}`}
										></span>{names.a}</span
									>
								</th>
								<th class="py-2 pl-3 text-right font-medium">
									<span class="inline-flex items-center gap-1.5"
										><span class={`size-2.5 rounded-sm ${PERSON_COLOR.b.swatch}`}
										></span>{names.b}</span
									>
								</th>
							</tr>
						</thead>
						<tbody>
							{#each r.months as m, i (m.key)}
								<tr class={`border-b border-border/60 ${m.current ? 'bg-muted/50' : ''}`}>
									<th scope="row" class="py-1.5 pr-3 text-left font-medium">
										<a
											class="underline-offset-2 hover:underline"
											href={savingsHref('/finance/savings', plan.id, { month: m.key.slice(0, 7) })}
										>
											{monthShort(m.key)}
										</a>
										{#if m.current}<span class="text-xs font-normal text-muted-foreground">
												(now)</span
											>{/if}
									</th>
									<td class="px-3 py-1.5 text-right">
										<div class="flex items-center justify-end gap-2">
											{#if !m.pinned}
												<span class="text-[10px] tracking-wide text-muted-foreground uppercase"
													>balance</span
												>
											{/if}
											<Input
												name={`rate_${i}`}
												aria-label={`Annual rate for ${monthLong(m.key)}`}
												inputmode="decimal"
												autocomplete="off"
												placeholder={plainAmount(m.rate)}
												value={draft[i]}
												oninput={(e) => setDraft(i, e.currentTarget.value)}
												disabled={!s.canWrite}
												class="h-8 w-28 text-right"
											/>
										</div>
									</td>
									<td class="px-3 py-1.5 text-right">{dollars(m.out)}</td>
									<td
										class={`px-3 py-1.5 text-right ${!m.past && (m.pct ?? 0) > 1 ? 'font-semibold text-destructive' : ''}`}
									>
										{percent(m.pct)}
									</td>
									{#each BOTH as who (who)}
										{@const paid = who === 'a' ? m.paidA : m.paidB}
										{@const out = who === 'a' ? m.outA : m.outB}
										<td
											class={`px-3 py-1.5 text-right ${paid > 0 ? 'font-semibold' : 'text-muted-foreground'}`}
											title={paid > 0
												? `Paid. Plan was ${dollars(who === 'a' ? m.planA : m.planB)}`
												: 'Planned'}
										>
											{dollars(paid > 0 && (m.past || paid >= out - 0.5) ? paid : out)}
										</td>
									{/each}
								</tr>
							{/each}
						</tbody>
						<tfoot>
							<tr class="border-t-2 font-semibold">
								<th scope="row" class="py-2 pr-3 text-left">Year</th>
								<td></td>
								<td class="px-3 py-2 text-right">{dollars(r.projected)}</td>
								<td class="px-3 py-2 text-right"
									>{r.pay > 0 ? percent(r.projected / (12 * r.pay)) : 'n/a'}</td
								>
								<td class="px-3 py-2 text-right">{dollars(r.yearA)}</td>
								<td class="py-2 pl-3 text-right">{dollars(r.yearB)}</td>
							</tr>
						</tfoot>
					</table>
				</div>
				{#if form?.error}
					<p class="text-sm text-destructive">{form.error}</p>
				{/if}
				{#if s.canWrite}
					<div class="flex items-center gap-3">
						<Button type="submit" size="sm" disabled={!dirty || saving}>
							{saving ? 'Saving…' : 'Save rates'}
						</Button>
						{#if dirty}<span class="text-sm text-muted-foreground"
								>Unsaved changes. The numbers above are a preview.</span
							>{/if}
					</div>
				{/if}
			</form>
		</Card.Content>
	</Card.Root>
{/if}
