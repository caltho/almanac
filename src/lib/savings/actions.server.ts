// Form actions shared by several /finance/savings pages (This month and
// Payments both record payments). Every write names the household owner in
// `owner_id`; RLS (almanac.can_access_from) decides whether the viewer may
// write there, so a forged owner_id just fails.

import { fail, type RequestEvent } from '@sveltejs/kit';
import { isMonthKey, parseMoney, toMonthKey } from './plan';

type Event = Pick<RequestEvent, 'request' | 'locals'>;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Turn a PostgREST error into something a person can act on. */
export function writeError(error: { code?: string; message: string }, extra: object = {}) {
	if (error.code === '42501') return fail(403, { error: READ_ONLY, ...extra });
	if (error.code === '23505') {
		return fail(409, { error: 'That already exists.', ...extra });
	}
	return fail(500, { error: error.message, ...extra });
}

export const READ_ONLY =
	"You can see these savings but can't change them. Ask the owner for edit access.";

/**
 * RLS doesn't error on an update or delete it won't allow: it just matches no
 * rows. So every update/delete selects the ids it touched, and none means the
 * viewer lacks access (or the row was already removed). Returns a failure to
 * hand back, or null when something changed.
 */
export function unchanged(
	result: { data: unknown[] | null; error: { code?: string; message: string } | null },
	extra: object = {},
	message = READ_ONLY
) {
	if (result.error) return writeError(result.error, extra);
	if (!result.data?.length) return fail(403, { error: message, ...extra });
	return null;
}

export async function addPayment({ request, locals }: Event) {
	const form = await request.formData();
	const formKey = String(form.get('form_key') ?? '');
	const ownerId = String(form.get('owner_id') ?? '');
	const person = String(form.get('person') ?? '');
	const amount = parseMoney(form.get('amount'));
	const paidOn = String(form.get('paid_on') ?? '');
	const periodRaw = String(form.get('period') ?? '');
	const period = periodRaw ? toMonthKey(periodRaw) : DATE_RE.test(paidOn) ? toMonthKey(paidOn) : '';
	let investmentId: string | null = String(form.get('investment_id') ?? '') || null;
	const newInvestment = String(form.get('new_investment') ?? '').trim();
	const note = String(form.get('note') ?? '').trim() || null;

	const bad = (error: string) => fail(400, { error, formKey });
	if (!ownerId) return bad('Missing household. Reload the page and try again.');
	if (person !== 'a' && person !== 'b') return bad('Pick who made the payment.');
	if (!(amount > 0)) return bad('Enter the amount put aside, like 4,500.');
	if (!DATE_RE.test(paidOn)) return bad('Pick the day it was paid.');
	if (!isMonthKey(period)) return bad('Pick the month it counts toward.');

	if (investmentId === '__new') {
		if (!newInvestment) return bad('Name the new investment, or pick one from the list.');
		const { data, error } = await locals.supabase
			.from('savings_investments')
			.insert({ owner_id: ownerId, name: newInvestment })
			.select('id')
			.single();
		if (error) return writeError(error, { formKey });
		investmentId = data.id;
	}

	const { error } = await locals.supabase.from('savings_payments').insert({
		owner_id: ownerId,
		person,
		amount: Math.round(amount * 100) / 100,
		paid_on: paidOn,
		period,
		investment_id: investmentId,
		note,
		created_by: locals.user!.id
	});
	if (error) return writeError(error, { formKey });
	return { paid: true, formKey };
}

export async function deletePayment({ request, locals }: Event) {
	const form = await request.formData();
	const id = String(form.get('id') ?? '');
	if (!id) return fail(400, { error: 'Missing payment.', formKey: 'list' });
	const refused = unchanged(
		await locals.supabase.from('savings_payments').delete().eq('id', id).select('id'),
		{ formKey: 'list' }
	);
	if (refused) return refused;
	return { deleted: true, formKey: 'list' };
}
