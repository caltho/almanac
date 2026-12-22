import { fail } from '@sveltejs/kit';
import type { Actions } from './$types';
import { unchanged, writeError } from '$lib/savings/actions.server';

function fields(form: FormData) {
	return {
		name: String(form.get('name') ?? '').trim(),
		asset_id: String(form.get('asset_id') ?? '') || null,
		notes: String(form.get('notes') ?? '').trim() || null
	};
}

export const actions: Actions = {
	create: async ({ request, locals }) => {
		const form = await request.formData();
		const ownerId = String(form.get('owner_id') ?? '');
		const f = fields(form);
		if (!ownerId) return fail(400, { error: 'Missing household.', formKey: 'new' });
		if (!f.name) return fail(400, { error: 'Give it a name.', formKey: 'new' });
		const { error } = await locals.supabase
			.from('savings_investments')
			.insert({ owner_id: ownerId, ...f });
		if (error) return writeError(error, { formKey: 'new' });
		return { created: true, formKey: 'new' };
	},

	update: async ({ request, locals }) => {
		const form = await request.formData();
		const id = String(form.get('id') ?? '');
		const f = fields(form);
		if (!id) return fail(400, { error: 'Missing investment.', formKey: id });
		if (!f.name) return fail(400, { error: 'Give it a name.', formKey: id });
		const refused = unchanged(
			await locals.supabase.from('savings_investments').update(f).eq('id', id).select('id'),
			{ formKey: id }
		);
		if (refused) return refused;
		return { updated: true, formKey: id };
	},

	// Archive rather than delete: past payments keep pointing at it.
	archive: async ({ request, locals }) => {
		const form = await request.formData();
		const id = String(form.get('id') ?? '');
		const restore = form.get('restore') === '1';
		if (!id) return fail(400, { error: 'Missing investment.', formKey: 'list' });
		const refused = unchanged(
			await locals.supabase
				.from('savings_investments')
				.update({ archived_at: restore ? null : new Date().toISOString() })
				.eq('id', id)
				.select('id'),
			{ formKey: 'list' }
		);
		if (refused) return refused;
		return { archived: !restore };
	}
};
