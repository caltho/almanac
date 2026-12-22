import type { LayoutServerLoad } from './$types';
import { loadSavings } from '$lib/savings/load.server';

// Savings data is cold (not in the userData store): it is only needed under
// /finance/savings, and a household's whole history is small. Form actions'
// `update()` re-runs this load, so every page sees fresh numbers after a write.
export const load: LayoutServerLoad = async ({ locals, url, depends }) => {
	depends('almanac:savings');
	return {
		savings: await loadSavings(locals.supabase, locals.user!.id, url.searchParams.get('plan'))
	};
};
