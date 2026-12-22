import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';
import { parseMoney, presetRates, type Preset } from '$lib/savings/plan';
import { unchanged, writeError } from '$lib/savings/actions.server';

const PRESETS: Preset[] = ['step', 'ramp', 'steady'];

export const actions: Actions = {
	// Either applies a preset (button name="preset") or saves the 12 typed rates.
	saveRates: async ({ request, locals }) => {
		const form = await request.formData();
		const planId = String(form.get('plan_id') ?? '');
		const preset = String(form.get('preset') ?? '');
		if (!planId) return fail(400, { error: 'Missing plan.' });

		let rates: (number | null)[];
		let presetValue: Preset | null = null;
		if (preset) {
			if (!PRESETS.includes(preset as Preset)) return fail(400, { error: 'Unknown pattern.' });
			const { data: plan, error } = await locals.supabase
				.from('savings_plans')
				.select('goal')
				.eq('id', planId)
				.single();
			if (error) return writeError(error);
			presetValue = preset as Preset;
			rates = presetRates(presetValue, Number(plan.goal));
		} else {
			rates = [];
			for (let i = 0; i < 12; i++) {
				const raw = String(form.get(`rate_${i}`) ?? '').trim();
				if (!raw) {
					rates.push(null);
					continue;
				}
				const n = parseMoney(raw);
				if (!Number.isFinite(n) || n < 0) {
					return fail(400, { error: `Month ${i + 1}: "${raw}" isn't an amount.` });
				}
				rates.push(n);
			}
		}

		const refused = unchanged(
			await locals.supabase
				.from('savings_plans')
				.update({ rates, preset: presetValue })
				.eq('id', planId)
				.select('id')
		);
		if (refused) return refused;
		return { saved: true };
	}
};
