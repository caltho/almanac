import { fail, redirect } from '@sveltejs/kit';
import type { Actions } from './$types';
import {
	addMonths,
	isMonthKey,
	parseMoney,
	presetRates,
	toMonthKey,
	toPlan,
	type Preset
} from '$lib/savings/plan';
import { unchanged, writeError } from '$lib/savings/actions.server';

const PRESETS: Preset[] = ['step', 'ramp', 'steady'];

function planFields(form: FormData) {
	const goal = parseMoney(form.get('goal'));
	const payA = parseMoney(form.get('pay_a'));
	const payB = parseMoney(form.get('pay_b'));
	return {
		person_a_name: String(form.get('person_a_name') ?? '')
			.trim()
			.slice(0, 40),
		person_b_name: String(form.get('person_b_name') ?? '')
			.trim()
			.slice(0, 40),
		goal,
		pay_a: payA,
		pay_b: payB,
		catch_up: form.get('catch_up') === 'on'
	};
}

function checkFields(f: ReturnType<typeof planFields>) {
	if (!(f.goal > 0)) return 'Set a savings goal for the year, like 100,000.';
	if (!(f.pay_a > 0) || !(f.pay_b > 0)) return 'Add both monthly take-home pays.';
	return null;
}

export const actions: Actions = {
	createPlan: async ({ request, locals }) => {
		const form = await request.formData();
		const ownerId = String(form.get('owner_id') ?? '') || locals.user!.id;
		const startRaw = String(form.get('starts_on') ?? '');
		const startsOn = startRaw ? toMonthKey(startRaw) : '';
		const preset = String(form.get('preset') ?? 'step') as Preset;
		const f = planFields(form);

		if (!isMonthKey(startsOn)) return fail(400, { error: 'Pick the month the year starts.' });
		const problem = checkFields(f);
		if (problem) return fail(400, { error: problem });
		if (!PRESETS.includes(preset)) return fail(400, { error: 'Pick how the year climbs.' });

		const { data, error } = await locals.supabase
			.from('savings_plans')
			.insert({
				owner_id: ownerId,
				starts_on: startsOn,
				...f,
				rates: presetRates(preset, f.goal),
				preset
			})
			.select('id')
			.single();
		if (error) {
			if (error.code === '23505') {
				return fail(409, { error: 'There is already a plan starting that month.' });
			}
			return writeError(error);
		}
		redirect(303, `/finance/savings?plan=${data.id}`);
	},

	updatePlan: async ({ request, locals }) => {
		const form = await request.formData();
		const planId = String(form.get('plan_id') ?? '');
		const f = planFields(form);
		if (!planId) return fail(400, { error: 'Missing plan.' });
		const problem = checkFields(f);
		if (problem) return fail(400, { error: problem });

		const { data: current, error: readError } = await locals.supabase
			.from('savings_plans')
			.select('*')
			.eq('id', planId)
			.single();
		if (readError) return writeError(readError);
		const plan = toPlan(current as Record<string, unknown>);

		// A preset is defined relative to the goal, so it follows a goal change.
		const patch: typeof f & { rates?: (number | null)[] } = { ...f };
		if (plan.preset && f.goal !== plan.goal) patch.rates = presetRates(plan.preset, f.goal);

		const refused = unchanged(
			await locals.supabase.from('savings_plans').update(patch).eq('id', planId).select('id')
		);
		if (refused) return refused;
		return { updated: true };
	},

	nextYear: async ({ request, locals }) => {
		const form = await request.formData();
		const planId = String(form.get('plan_id') ?? '');
		const { data: current, error: readError } = await locals.supabase
			.from('savings_plans')
			.select('*')
			.eq('id', planId)
			.single();
		if (readError) return writeError(readError);
		const plan = toPlan(current as Record<string, unknown>);

		const { data, error } = await locals.supabase
			.from('savings_plans')
			.insert({
				owner_id: plan.owner_id,
				starts_on: addMonths(plan.starts_on, 12),
				goal: plan.goal,
				person_a_name: plan.person_a_name,
				person_b_name: plan.person_b_name,
				pay_a: plan.pay_a,
				pay_b: plan.pay_b,
				rates: plan.rates,
				preset: plan.preset,
				catch_up: plan.catch_up
			})
			.select('id')
			.single();
		if (error) {
			if (error.code === '23505') return fail(409, { error: 'Next year already has a plan.' });
			return writeError(error);
		}
		redirect(303, `/finance/savings/setup?plan=${data.id}`);
	},

	// Payments are kept: they are the record of what was paid, plan or not.
	deletePlan: async ({ request, locals }) => {
		const form = await request.formData();
		const planId = String(form.get('plan_id') ?? '');
		if (form.get('confirm') !== 'on') {
			return fail(400, { error: 'Tick the box to confirm.', formKey: 'delete' });
		}
		const refused = unchanged(
			await locals.supabase.from('savings_plans').delete().eq('id', planId).select('id'),
			{ formKey: 'delete' },
			'Only the person who set up these savings can delete a plan.'
		);
		if (refused) return refused;
		redirect(303, '/finance/savings');
	},

	share: async ({ request, locals }) => {
		const form = await request.formData();
		const email = String(form.get('email') ?? '')
			.trim()
			.toLowerCase();
		const access = String(form.get('access') ?? 'write');
		const bad = (error: string, status = 400) => fail(status, { error, formKey: 'share', email });

		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad('Enter a valid email address.');
		const { data: granteeId, error: lookupError } = await locals.supabase.rpc(
			'find_user_by_email',
			{ p_email: email }
		);
		if (lookupError) return bad(lookupError.message, 500);
		if (!granteeId) {
			return bad(
				"There's no Almanac account with that email yet. Ask them to sign in once with it, then try again.",
				404
			);
		}
		if (granteeId === locals.user!.id) return bad("That's you.");

		const { error } = await locals.supabase.from('shares').insert({
			owner_id: locals.user!.id,
			grantee_id: granteeId,
			resource_type: 'savings',
			resource_id: null,
			perms: access === 'read' ? ['read'] : ['read', 'write']
		});
		if (error) {
			if (error.code === '23505') return bad('They already have access.', 409);
			return bad(error.message, 500);
		}
		return { shared: true, formKey: 'share' };
	},

	unshare: async ({ request, locals }) => {
		const form = await request.formData();
		const id = String(form.get('id') ?? '');
		const refused = unchanged(
			await locals.supabase
				.from('shares')
				.delete()
				.eq('id', id)
				.eq('resource_type', 'savings')
				.select('id'),
			{ formKey: 'share' },
			'Only the person who set up these savings can change who has access.'
		);
		if (refused) return refused;
		return { unshared: true, formKey: 'share' };
	}
};
