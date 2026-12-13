import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// This copy only contains the Contingency Contract #5 pages.
export const load = (({ params }) => {
	throw redirect(307, `/${params.lang}/cc5/05-01`);
}) satisfies PageServerLoad;
