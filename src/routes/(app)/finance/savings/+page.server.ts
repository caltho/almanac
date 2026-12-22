import type { Actions } from './$types';
import { addPayment, deletePayment } from '$lib/savings/actions.server';

// Data comes from ../savings/+layout.server.ts.
export const actions: Actions = {
	addPayment: (event) => addPayment(event),
	deletePayment: (event) => deletePayment(event)
};
