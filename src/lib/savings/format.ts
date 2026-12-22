// Display helpers for the savings pages. Browser-safe.

import type { Person, PersonStatus } from './plan';

const whole = new Intl.NumberFormat('en-AU', {
	style: 'currency',
	currency: 'AUD',
	maximumFractionDigits: 0
});

/** Whole dollars: savings are planned in round numbers. */
export function dollars(n: number | null | undefined): string {
	if (n === null || n === undefined || !Number.isFinite(n)) return 'n/a';
	return whole.format(Math.round(n));
}

/** "4,500" for prefilling an amount input. */
export function plainAmount(n: number): string {
	return Math.round(n).toLocaleString('en-AU');
}

export function percent(p: number | null | undefined): string {
	return p === null || p === undefined || !Number.isFinite(p) ? 'n/a' : `${(p * 100).toFixed(1)}%`;
}

/** Person colours: a swatch, a bar fill, and its paler "still to do" form. */
export const PERSON_COLOR: Record<Person, { swatch: string; bar: string; pale: string }> = {
	a: {
		swatch: 'bg-sky-600 dark:bg-sky-400',
		bar: 'bg-sky-600 dark:bg-sky-400',
		pale: 'bg-sky-600/30 dark:bg-sky-400/30'
	},
	b: {
		swatch: 'bg-amber-500 dark:bg-amber-400',
		bar: 'bg-amber-500 dark:bg-amber-400',
		pale: 'bg-amber-500/30 dark:bg-amber-400/30'
	}
};

export const STATUS_LABEL: Record<PersonStatus, string> = {
	done: 'Done',
	part: 'Part paid',
	todo: 'To do',
	upcoming: 'Coming up',
	short: 'Short',
	missed: 'Not paid'
};

export const STATUS_CLASS: Record<PersonStatus, string> = {
	done: 'border-emerald-600/40 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400',
	part: 'border-amber-600/40 bg-amber-500/10 text-amber-700 dark:text-amber-400',
	todo: 'border-border text-muted-foreground',
	upcoming: 'border-border text-muted-foreground',
	short: 'border-amber-600/40 bg-amber-500/10 text-amber-700 dark:text-amber-400',
	missed: 'border-destructive/40 bg-destructive/10 text-destructive'
};

export function today(): string {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Build a savings URL that keeps the chosen plan in the query string. */
export function savingsHref(
	path: string,
	planId: string | null,
	extra: Record<string, string> = {}
) {
	const params = new URLSearchParams();
	if (planId) params.set('plan', planId);
	for (const [k, v] of Object.entries(extra)) params.set(k, v);
	const qs = params.toString();
	return qs ? `${path}?${qs}` : path;
}
