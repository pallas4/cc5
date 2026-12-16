import { writable } from 'svelte/store';

export class GameConfig {
	static mode = 'wave_normal';
	static levelId = '';
	static gridSize = 100;
	static speedFactor = 4;
	static baseZIndex = 0;
	static isPaused = false;
	static FrustumSize = 900;
	static showAllRange = true;
	static showAllTimers = true;
	static showTimeline = writable(true);
	static scaledElapsedTime = 0;
	static waveElapsedTime = 0;
	static state = 'loading';
	static subscribers = new Set();
	static tokenCard = null;
	static tokensDisabled = false;
	static totalDeductedCost = 0;
	// Multiplier on natural cost recovery (CC contracts such as 孤軍奮闘).
	static costRecoveryMultiplier = 1;
	static tokenCooldownDuration = 0;
	static tokenCooldownRemaining = 0;
	static eliteMode = false;
	static cameraLock = true;
	static currentWaveIndex = 0;
	static specialMods = {};
	static stagePhaseIndex = 0;
	static steeringEnabled = true;
	// CC5 05-01 "印字" mechanic: which of the 16 character tiles the player has
	// chosen to become the (permanent, from triggerTime onward) highland
	// obstacle. Null means no stage-scripted terrain event is active.
	// Path weight of the 「山」 tile once stamped. Finite (same as player
	// roadblocks) so ground enemies detour around it when another route
	// exists, but walk through it when it sits on a path they must take.
	static MOUNTAIN_PATH_WEIGHT = 1000;
	static terrainEventOverride: {
		position: { row: number; col: number };
		// Time the mountain is created (the chosen stamp).
		triggerTime: number;
		interval?: number | null;
		// Time of the first stamp; stamps before triggerTime still flash.
		stampStartTime?: number;
	} | null = null;

	static subscribe(key: string, callback) {
		const subscriber = { key, callback };
		this.subscribers.add(subscriber);
		return () => this.subscribers.delete(subscriber);
	}

	static setValue(key: string, value: unknown) {
		this[key] = value;
		this.subscribers.forEach(({ key: cbKey, callback }) => cbKey === key && callback(value));
	}

	static getValue(key) {
		return this[key];
	}
}
