<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { planLabel } from '$lib/savings/plan';
	import { savingsHref } from '$lib/savings/format';

	let { data, children } = $props();
	const s = $derived(data.savings);
	const planParam = $derived(page.url.searchParams.get('plan'));

	const tabs = [
		{ path: '/finance/savings', label: 'This month' },
		{ path: '/finance/savings/year', label: 'The year' },
		{ path: '/finance/savings/payments', label: 'Payments' },
		{ path: '/finance/savings/investments', label: 'Investments' },
		{ path: '/finance/savings/setup', label: 'Setup' }
	];

	function isActive(path: string) {
		return page.url.pathname === path;
	}

	function pickPlan(e: Event) {
		const id = (e.currentTarget as HTMLSelectElement).value;
		if (id === '__new') {
			void goto(savingsHref('/finance/savings/setup', planParam, { new: '1' }));
			return;
		}
		void goto(savingsHref(page.url.pathname, id), { keepFocus: true, noScroll: true });
	}
</script>

<div class="space-y-6">
	<header class="flex flex-wrap items-end justify-between gap-3">
		<div class="space-y-1">
			<h2 class="text-xl font-semibold tracking-tight">Savings</h2>
			<p class="text-sm text-muted-foreground">
				{#if s.ownerName}
					Shared with you by {s.ownerName}{s.canWrite ? '' : ' (view only)'}.
				{:else}
					What you both put aside each month, and where it goes.
				{/if}
			</p>
		</div>
		{#if s.plans.length > 0}
			<div class="space-y-1">
				<label for="savings-plan" class="text-xs text-muted-foreground">Savings year</label>
				<select
					id="savings-plan"
					class="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm font-medium shadow-xs"
					value={s.plan?.id ?? ''}
					onchange={pickPlan}
				>
					{#each s.plans as p (p.id)}
						<option value={p.id}>{planLabel(p.starts_on)}</option>
					{/each}
					{#if s.canWrite}
						<option value="__new">Plan another year…</option>
					{/if}
				</select>
			</div>
		{/if}
	</header>

	<nav aria-label="Savings sections" class="flex flex-wrap gap-1.5">
		{#each tabs as t (t.path)}
			<a
				href={savingsHref(t.path, planParam)}
				aria-current={isActive(t.path) ? 'page' : undefined}
				class={`rounded-full border px-3 py-1 text-sm transition-colors ${
					isActive(t.path)
						? 'border-foreground bg-foreground text-background'
						: 'border-border text-muted-foreground hover:text-foreground'
				}`}
			>
				{t.label}
			</a>
		{/each}
	</nav>

	<!-- Small actions with no form of their own (removing a payment) report here. -->
	{#if page.form?.formKey === 'list' && page.form?.error}
		<p
			role="alert"
			class="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
		>
			{page.form.error}
		</p>
	{/if}

	{@render children()}
</div>
