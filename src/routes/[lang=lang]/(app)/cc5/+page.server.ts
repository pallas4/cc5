import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Only 05-01 is included in this copy.
export const load = (({ params }) => {
	throw redirect(307, `/${params.lang}/cc5/05-01`);
}) satisfies PageServerLoad;
