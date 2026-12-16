import { writable, derived } from 'svelte/store';
import { compileSpecialMods } from '$lib/functions/statHelpers';

export const eliteMode = writable(false);
export const runes = writable(null);
export const difficulty = writable(0);
export const otherBuffsList = writable([]);

// Hidden (ambush/bonus) enemy groups from the stage's wave data that are
// switched on. On stages with contract data these follow the selected
// contracts; otherwise the player toggles them directly.
export const enabledHiddenGroups = writable([]);

// Enemy stat effects of the selected contracts, in the mods-effect format
// ({ targets, mods }) used by applyMods.
export const contractEffects = writable([]);

// CC5 05-01 "印字" mechanic: which of the 16 character tiles the player wants
// to treat as the eventual highland tile. Null until the user picks one.
export const selectedHighlandPosition = writable(null);
// Which stamp (0 = first) turns the chosen tile into the mountain.
export const selectedHighlandStampIndex = writable(0);

// Routes enabled hidden groups into compileHiddenGroups via
// level_hidden_group_enable, which both spawns and counts their enemies.
export const allMods = derived([enabledHiddenGroups], ([$enabledHiddenGroups]) =>
	$enabledHiddenGroups.length
		? [
				{
					targets: ['system'],
					mods: $enabledHiddenGroups.map((g) => ({ key: 'level_hidden_group_enable', valueStr: g }))
				}
		  ]
		: null
);

// stackType 'add' makes same-stat percentages add up rather than multiply,
// matching the in-game contract summary (火力I +40% and 火力II +60% = +100%).
export const statMods = derived(
	[eliteMode, runes, allMods, contractEffects],
	([$eliteMode, $runes, $allMods, $contractEffects]) => ({
		runes: { key: $eliteMode ? 'elite_ops' : 'combat_ops', mods: [$runes, $allMods] },
		diff: { key: 'difficulty', mods: [], stackType: 'add' },
		others: $contractEffects.length
			? [{ key: 'cc_contract', mods: [$contractEffects], stackType: 'add' }]
			: []
	})
);

export const specialMods = derived([runes, allMods], ([$runes, $allMods]) =>
	compileSpecialMods([$runes, $allMods])
);
