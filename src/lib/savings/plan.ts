// Savings plan maths. Pure and browser-safe: pages, form actions and demo
// fixtures all use it, so the numbers agree everywhere.
//
// The model (see CLAUDE.md in this folder for the reasoning):
//   - Each person saves the same percentage of their own take-home pay.
//   - A plan covers 12 months from `starts_on`. Each month has an annual
//     saving *rate* (80,000 = saving as if putting away $80k a year, so
//     $6,667 that month). A null rate is a "balance" month: the balance
//     months share whatever the goal still needs after the fixed months.
//   - Payments are the record of what was actually put aside. A month's
//     `period` is the month a payment counts toward.
//   - Months before the current calendar month are "past": they count what
//     was actually paid. With catch-up on, any gap between what past months
//     paid and what they planned is spread over the months still to come,
//     in proportion to each month's plan.

export type Person = 'a' | 'b';
/** Both people, for looping in templates. */
export const BOTH: readonly Person[] = ['a', 'b'];
export type Preset = 'step' | 'ramp' | 'steady';

export const PRESETS: { value: Preset; label: string; hint: string }[] = [
	{
		value: 'step',
		label: 'Step up by quarter',
		hint: "First 3 months at 80% of the goal's pace, last 3 at 120%, the middle balances."
	},
	{
		value: 'ramp',
		label: 'Gradual climb',
		hint: 'A little more every month, from 80% to 120% of the pace.'
	},
	{ value: 'steady', label: 'Same every month', hint: 'One twelfth of the goal each month.' }
];

export interface SavingsPlan {
	id: string;
	owner_id: string;
	starts_on: string;
	goal: number;
	person_a_name: string;
	person_b_name: string;
	pay_a: number;
	pay_b: number;
	rates: (number | null)[];
	preset: Preset | null;
	catch_up: boolean;
}

export interface SavingsPayment {
	id: string;
	owner_id: string;
	person: Person;
	amount: number;
	paid_on: string;
	period: string;
	investment_id: string | null;
	note: string | null;
	created_by: string | null;
	created_at: string;
}

export interface SavingsInvestment {
	id: string;
	owner_id: string;
	name: string;
	asset_id: string | null;
	notes: string | null;
	archived_at: string | null;
	created_at: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];
export const MONTH_NAMES = FULL;

const num = (x: unknown, dflt = 0) => {
	const n = typeof x === 'string' ? Number(x) : x;
	return typeof n === 'number' && Number.isFinite(n) ? n : dflt;
};

// --- rows -> typed objects ---------------------------------------------------

export function normalizeRates(raw: unknown): (number | null)[] {
	if (!Array.isArray(raw) || raw.length !== 12) return Array(12).fill(null);
	return raw.map((r) => (typeof r === 'number' && Number.isFinite(r) ? r : null));
}

export function toPlan(row: Record<string, unknown>): SavingsPlan {
	const preset = row.preset;
	return {
		id: String(row.id),
		owner_id: String(row.owner_id),
		starts_on: String(row.starts_on).slice(0, 10),
		goal: Math.max(0, num(row.goal)),
		person_a_name: typeof row.person_a_name === 'string' ? row.person_a_name : '',
		person_b_name: typeof row.person_b_name === 'string' ? row.person_b_name : '',
		pay_a: Math.max(0, num(row.pay_a)),
		pay_b: Math.max(0, num(row.pay_b)),
		rates: normalizeRates(row.rates),
		preset: preset === 'step' || preset === 'ramp' || preset === 'steady' ? preset : null,
		catch_up: row.catch_up !== false
	};
}

export function toPayment(row: Record<string, unknown>): SavingsPayment {
	return {
		id: String(row.id),
		owner_id: String(row.owner_id),
		person: row.person === 'b' ? 'b' : 'a',
		amount: num(row.amount),
		paid_on: String(row.paid_on).slice(0, 10),
		period: String(row.period).slice(0, 10),
		investment_id: (row.investment_id as string | null) ?? null,
		note: (row.note as string | null) ?? null,
		created_by: (row.created_by as string | null) ?? null,
		created_at: String(row.created_at ?? '')
	};
}

export function toInvestment(row: Record<string, unknown>): SavingsInvestment {
	return {
		id: String(row.id),
		owner_id: String(row.owner_id),
		name: String(row.name ?? ''),
		asset_id: (row.asset_id as string | null) ?? null,
		notes: (row.notes as string | null) ?? null,
		archived_at: (row.archived_at as string | null) ?? null,
		created_at: String(row.created_at ?? '')
	};
}

// --- months ------------------------------------------------------------------

/** First-of-month key, `YYYY-MM-01`. `month` is 0-based and may overflow. */
export function monthKey(year: number, month: number): string {
	const d = new Date(year, month, 1);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function parseKey(key: string): { year: number; month: number } {
	const [y, m] = key.split('-').map(Number);
	return { year: y, month: m - 1 };
}

export function addMonths(key: string, n: number): string {
	const { year, month } = parseKey(key);
	return monthKey(year, month + n);
}

/** Whole months from `a` to `b` (both month keys). */
export function monthsBetween(a: string, b: string): number {
	const x = parseKey(a);
	const y = parseKey(b);
	return (y.year - x.year) * 12 + (y.month - x.month);
}

export function todayKey(now = new Date()): string {
	return monthKey(now.getFullYear(), now.getMonth());
}

/** Any `YYYY-MM-DD` or `YYYY-MM` string to its month key. */
export function toMonthKey(date: string): string {
	return `${date.slice(0, 7)}-01`;
}

export function isMonthKey(s: string): boolean {
	return /^\d{4}-(0[1-9]|1[0-2])-01$/.test(s);
}

export function planMonths(startsOn: string): string[] {
	return Array.from({ length: 12 }, (_, i) => addMonths(startsOn, i));
}

export function monthShort(key: string): string {
	return MONTHS[parseKey(key).month];
}

export function monthLong(key: string): string {
	const { year, month } = parseKey(key);
	return `${FULL[month]} ${year}`;
}

/** "2027", "FY 2026-27" (a July start), or "Mar 2027 to Feb 2028". */
export function planLabel(startsOn: string): string {
	const { year, month } = parseKey(startsOn);
	if (month === 0) return String(year);
	if (month === 6) return `FY ${year}-${String((year + 1) % 100).padStart(2, '0')}`;
	const end = parseKey(addMonths(startsOn, 11));
	return `${MONTHS[month]} ${year} to ${MONTHS[end.month]} ${end.year}`;
}

export function planSpan(startsOn: string): string {
	return `${monthLong(startsOn)} to ${monthLong(addMonths(startsOn, 11))}`;
}

export function personName(
	plan: Pick<SavingsPlan, 'person_a_name' | 'person_b_name'>,
	who: Person
) {
	const n = (who === 'a' ? plan.person_a_name : plan.person_b_name).trim();
	return n || (who === 'a' ? 'Person 1' : 'Person 2');
}

// --- presets -----------------------------------------------------------------

export function presetRates(kind: Preset, goal: number): (number | null)[] {
	if (kind === 'step') {
		return [0.8, 0.8, 0.8, null, null, null, null, null, null, 1.2, 1.2, 1.2].map((x) =>
			x === null ? null : Math.round(x * goal)
		);
	}
	if (kind === 'ramp') {
		// Whole dollars, with the last month absorbing the rounding so the
		// year still averages exactly to the goal.
		const rates = Array.from({ length: 12 }, (_, i) => Math.round(goal * (0.8 + (0.4 * i) / 11)));
		rates[11] += Math.round(goal * 12 - rates.reduce((s, r) => s + r, 0));
		return rates;
	}
	return Array(12).fill(null);
}

// --- the plan ----------------------------------------------------------------

export type PersonStatus = 'done' | 'part' | 'todo' | 'upcoming' | 'short' | 'missed';

export interface MonthResult {
	i: number;
	key: string;
	/** Annual rate in force (fixed, or the balance months' shared rate). */
	rate: number;
	pinned: boolean;
	/** The original plan for the month: rate / 12. */
	base: number;
	/** What to save together this month, after any catch-up. */
	plan: number;
	adjust: number;
	/** Share of pay: the same percentage for both people. */
	pct: number | null;
	planA: number;
	planB: number;
	paidA: number;
	paidB: number;
	/** Expected contribution: actual for past months, max(paid, plan) otherwise. */
	outA: number;
	outB: number;
	out: number;
	past: boolean;
	current: boolean;
	statusA: PersonStatus;
	statusB: PersonStatus;
}

export interface PlanResult {
	months: MonthResult[];
	pay: number;
	nAuto: number;
	autoRate: number | null;
	baseTotal: number;
	/** Past months: paid minus planned. Positive means ahead. */
	delta: number;
	nPast: number;
	nOpen: number;
	savedA: number;
	savedB: number;
	saved: number;
	yearA: number;
	yearB: number;
	projected: number;
	/** Index of today's month in the plan; below 0 or above 11 when outside it. */
	currentIndex: number;
}

/** Within 1% (or 50 cents) of the plan counts as done; the exact gap still feeds catch-up. */
export const DONE_TOLERANCE = 0.01;

function statusFor(paid: number, planned: number, past: boolean, current: boolean): PersonStatus {
	if (paid > 0 && paid >= planned * (1 - DONE_TOLERANCE) - 0.5) return 'done';
	if (paid > 0) return past ? 'short' : 'part';
	if (past) return 'missed';
	return current ? 'todo' : 'upcoming';
}

export function computePlan(
	plan: SavingsPlan,
	payments: Pick<SavingsPayment, 'period' | 'person' | 'amount'>[],
	today = todayKey()
): PlanResult {
	const keys = planMonths(plan.starts_on);
	const pay = plan.pay_a + plan.pay_b;
	const currentIndex = monthsBetween(plan.starts_on, today);

	let pinnedSum = 0;
	let nAuto = 0;
	for (const r of plan.rates) {
		if (r === null) nAuto++;
		else pinnedSum += r;
	}
	const autoRate = nAuto ? (12 * plan.goal - pinnedSum) / nAuto : null;

	const paid = new Map<string, { a: number; b: number }>();
	for (const p of payments) {
		const k = toMonthKey(p.period);
		const cur = paid.get(k) ?? { a: 0, b: 0 };
		cur[p.person] += p.amount;
		paid.set(k, cur);
	}

	const base = keys.map((key, i) => {
		const r = plan.rates[i];
		const rate = r === null ? (autoRate ?? 0) : r;
		return { key, rate, pinned: r !== null, base: rate / 12, past: i < currentIndex };
	});

	let delta = 0;
	let baseOpen = 0;
	let nPast = 0;
	let nOpen = 0;
	let baseTotal = 0;
	for (const m of base) {
		baseTotal += m.base;
		const p = paid.get(m.key) ?? { a: 0, b: 0 };
		if (m.past) {
			delta += p.a + p.b - m.base;
			nPast++;
		} else {
			baseOpen += m.base;
			nOpen++;
		}
	}
	const target = Math.max(0, baseOpen - delta);
	const scale = plan.catch_up && nPast > 0 && nOpen > 0 && baseOpen > 0 ? target / baseOpen : 1;

	const result: PlanResult = {
		months: [],
		pay,
		nAuto,
		autoRate,
		baseTotal,
		delta,
		nPast,
		nOpen,
		savedA: 0,
		savedB: 0,
		saved: 0,
		yearA: 0,
		yearB: 0,
		projected: 0,
		currentIndex
	};

	base.forEach((m, i) => {
		const p = paid.get(m.key) ?? { a: 0, b: 0 };
		const planned = m.past ? m.base : m.base * scale;
		const pct = pay > 0 ? planned / pay : null;
		const planA = pct === null ? 0 : pct * plan.pay_a;
		const planB = pct === null ? 0 : pct * plan.pay_b;
		const outA = m.past ? p.a : Math.max(p.a, planA);
		const outB = m.past ? p.b : Math.max(p.b, planB);
		const current = i === currentIndex;
		result.months.push({
			i,
			key: m.key,
			rate: m.rate,
			pinned: m.pinned,
			base: m.base,
			plan: planned,
			adjust: planned - m.base,
			pct,
			planA,
			planB,
			paidA: p.a,
			paidB: p.b,
			outA,
			outB,
			out: outA + outB,
			past: m.past,
			current,
			statusA: statusFor(p.a, planA, m.past, current),
			statusB: statusFor(p.b, planB, m.past, current)
		});
		result.savedA += p.a;
		result.savedB += p.b;
		result.yearA += outA;
		result.yearB += outB;
	});
	result.saved = result.savedA + result.savedB;
	result.projected = result.yearA + result.yearB;
	return result;
}

/** One-line check on the plan's shape, for the Year page. */
export function planHealth(
	plan: SavingsPlan,
	r: PlanResult,
	fmt: (n: number) => string
): { tone: 'ok' | 'warn' | 'bad'; text: string } {
	let tone: 'ok' | 'warn' | 'bad' = 'ok';
	let text: string;
	if (r.pay <= 0) {
		return { tone: 'warn', text: 'Add both take-home pays in Setup to see who saves what.' };
	}
	if (r.nAuto === 0) {
		const diff = r.baseTotal - plan.goal;
		if (Math.abs(diff) < 1) text = `The 12 months add up to exactly ${fmt(plan.goal)}.`;
		else {
			tone = 'warn';
			text = `The months add up to ${fmt(r.baseTotal)}, which is ${fmt(Math.abs(diff))} ${
				diff < 0 ? 'short of' : 'over'
			} the goal. Set a month back to balance, or change some rates.`;
		}
	} else if ((r.autoRate ?? 0) < 0) {
		tone = 'bad';
		text =
			'The fixed months already save more than the goal, so the balance months would go negative. Lower a fixed month or raise the goal.';
	} else {
		text = `Adds up to ${fmt(plan.goal)}. ${
			r.nAuto === 1 ? 'The balance month is' : `The ${r.nAuto} balance months are each`
		} set to ${fmt(r.autoRate ?? 0)} a year.`;
	}
	if (r.nPast > 0 && r.nOpen > 0 && Math.abs(r.delta) >= 1) {
		text += ` So far you're ${fmt(Math.abs(r.delta))} ${r.delta > 0 ? 'ahead' : 'behind'}${
			plan.catch_up ? ', and the months left have been adjusted to make it up.' : '.'
		}`;
	}
	const over = r.months.filter((m) => !m.past && m.pct !== null && m.pct > 1);
	if (over.length) {
		tone = 'bad';
		text += ` In ${over.map((m) => monthShort(m.key)).join(', ')} the plan asks for more than you earn together.`;
	}
	return { tone, text };
}

/** Parse "9,500", "$9.5k" or "1.2m". NaN when it isn't a number. */
export function parseMoney(str: unknown): number {
	let t = String(str ?? '')
		.trim()
		.toLowerCase()
		.replace(/[$,\s]/g, '');
	if (!t) return NaN;
	let mult = 1;
	if (t.endsWith('k')) {
		mult = 1e3;
		t = t.slice(0, -1);
	} else if (t.endsWith('m')) {
		mult = 1e6;
		t = t.slice(0, -1);
	}
	const n = Number(t);
	return Number.isFinite(n) ? n * mult : NaN;
}
