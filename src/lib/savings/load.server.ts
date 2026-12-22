// Loads one household's savings for the /finance/savings pages.
//
// A household is identified by its owner. The viewer sees their own household
// if they have set one up (or have nothing shared with them), otherwise the
// first household someone has shared with them through a 'savings' share.
// RLS decides what is readable; this file only picks which owner to show.

import type { SupabaseServerClient } from '$lib/db/server';
import {
	toInvestment,
	toPayment,
	toPlan,
	todayKey,
	monthsBetween,
	type SavingsInvestment,
	type SavingsPayment,
	type SavingsPlan
} from './plan';

export interface SavingsData {
	viewerId: string;
	ownerId: string;
	isOwner: boolean;
	canWrite: boolean;
	ownerName: string | null;
	plans: SavingsPlan[];
	plan: SavingsPlan | null;
	payments: SavingsPayment[];
	investments: SavingsInvestment[];
	/** Display names for people who added payments, by user id. */
	people: Record<string, string>;
	/** Outgoing 'savings' shares (owner only): who else can see this household. */
	sharedWith: { id: string; name: string; perms: string[] }[];
}

export async function loadSavings(
	supabase: SupabaseServerClient,
	viewerId: string,
	requestedPlanId: string | null
): Promise<SavingsData> {
	const [ownPlans, incoming] = await Promise.all([
		supabase.from('savings_plans').select('id').eq('owner_id', viewerId).limit(1),
		supabase
			.from('shares')
			.select('owner_id, perms, created_at')
			.eq('grantee_id', viewerId)
			.eq('resource_type', 'savings')
			.order('created_at', { ascending: true })
	]);

	const shares = incoming.data ?? [];
	const hasOwn = (ownPlans.data ?? []).length > 0;

	let ownerId = viewerId;
	if (requestedPlanId) {
		const { data } = await supabase
			.from('savings_plans')
			.select('owner_id')
			.eq('id', requestedPlanId)
			.maybeSingle();
		if (data?.owner_id) ownerId = data.owner_id;
	} else if (!hasOwn && shares.length > 0) {
		ownerId = shares[0].owner_id;
	}

	const isOwner = ownerId === viewerId;
	const share = shares.find((s) => s.owner_id === ownerId);
	const canWrite = isOwner || !!share?.perms?.includes('write');

	const [plansRes, paymentsRes, investmentsRes, outgoingRes] = await Promise.all([
		supabase
			.from('savings_plans')
			.select('*')
			.eq('owner_id', ownerId)
			.order('starts_on', { ascending: true }),
		supabase
			.from('savings_payments')
			.select('*')
			.eq('owner_id', ownerId)
			.order('period', { ascending: false })
			.order('paid_on', { ascending: false })
			.limit(5000),
		supabase
			.from('savings_investments')
			.select('*')
			.eq('owner_id', ownerId)
			.order('created_at', { ascending: true }),
		isOwner
			? supabase
					.from('shares')
					.select('id, grantee_id, perms')
					.eq('owner_id', viewerId)
					.eq('resource_type', 'savings')
			: Promise.resolve({ data: [] as { id: string; grantee_id: string; perms: string[] }[] })
	]);

	const plans = (plansRes.data ?? []).map((r) => toPlan(r as Record<string, unknown>));
	const payments = (paymentsRes.data ?? []).map((r) => toPayment(r as Record<string, unknown>));
	const investments = (investmentsRes.data ?? []).map((r) =>
		toInvestment(r as Record<string, unknown>)
	);
	const outgoing = outgoingRes.data ?? [];

	// Default plan: the one covering today, else the latest.
	const today = todayKey();
	let plan = plans.find((p) => p.id === requestedPlanId) ?? null;
	if (!plan) {
		plan =
			plans.find((p) => {
				const d = monthsBetween(p.starts_on, today);
				return d >= 0 && d < 12;
			}) ??
			plans[plans.length - 1] ??
			null;
	}

	const ids = new Set<string>();
	payments.forEach((p) => p.created_by && ids.add(p.created_by));
	outgoing.forEach((s) => ids.add(s.grantee_id));
	ids.add(ownerId);
	const profiles = ids.size
		? await supabase
				.from('profiles')
				.select('id, display_name')
				.in('id', [...ids])
		: { data: [] };
	const people: Record<string, string> = {};
	for (const p of profiles.data ?? []) people[p.id] = p.display_name ?? '';

	return {
		viewerId,
		ownerId,
		isOwner,
		canWrite,
		ownerName: isOwner ? null : people[ownerId] || 'Someone',
		plans,
		plan,
		payments,
		investments,
		people,
		sharedWith: outgoing.map((s) => ({
			id: s.id,
			name: people[s.grantee_id] || 'Someone',
			perms: (s.perms ?? []) as string[]
		}))
	};
}
