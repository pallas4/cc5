import { prepareStage } from '$lib/server/stageLoad';
import { error } from '@sveltejs/kit';
import type { Language } from '$lib/types';
import type { PageServerLoad } from './$types';

const DIFFICULTIES = ['05-01'];

export const load = (async ({ params }) => {
	const language = params.lang as Language;
	const difficulty = params.difficulty;
	if (!DIFFICULTIES.includes(difficulty)) {
		throw error(404, `Unknown Contingency Contract difficulty: ${difficulty}`);
	}
	const data = await import(
		`../../../../../lib/data/stages/ro_stage_data/level_crisis_v2_${difficulty}.json`
	);
	const { mapConfig, enemies, traps } = prepareStage(data.default, language);
	return { mapConfig, enemies, traps, language, difficulty };
}) satisfies PageServerLoad;
