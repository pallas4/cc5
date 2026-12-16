<script lang="ts">
	import type { PageData } from './$types';
	import { applyMods } from '$lib/functions/statHelpers';
	import { pruneExtraEnemies } from '$lib/functions/enemyHelpers';
	import EnemyWaves from '$lib/components/EnemyWaves.svelte';
	import EnemyCount from '$lib/components/EnemyCount.svelte';
	import EnemyStatDisplay from '$lib/components/EnemyStatDisplay.svelte';
	import { GameConfig } from '$lib/components/StageSimulator/objects/GameConfig';
	import { onDestroy, onMount } from 'svelte';
	import contractsData from '$lib/data/cc5/contracts.json';
	import {
		eliteMode,
		statMods,
		specialMods,
		difficulty,
		otherBuffsList,
		enabledHiddenGroups,
		contractEffects,
		selectedHighlandPosition,
		selectedHighlandStampIndex
	} from '../stores';

	export let data: PageData;

	type Contract = {
		id: string;
		name: string;
		score: number;
		description: string;
		hiddenGroup?: string;
		effects?: unknown[];
		unsupported?: string;
		exclusiveGroup?: string;
		costRecovery?: number;
	};
	type ContractGroup = { name: string; note?: string; contracts: Contract[] };

	$: contractGroups = ((contractsData as Record<string, { groups: ContractGroup[] }>)[
		data.mapConfig?.levelId
	]?.groups ?? []) as ContractGroup[];
	// PRTS Map (map.ark-nights.com) page for each stage file.
	const PRTS_MAP_URLS: Record<string, string> = {
		'level_crisis_v2_05-01':
			'https://map.ark-nights.com/map/level_crisis_v2_05-01_crisis_v2_season_5_1'
	};
	$: prtsMapUrl = PRTS_MAP_URLS[data.mapConfig?.levelId];
	$: contractById = new Map(contractGroups.flatMap((g) => g.contracts).map((c) => [c.id, c]));

	let selectedContractIds: string[] = [];

	// Selected contracts drive both which hidden enemy groups spawn and the
	// enemy stat effects.
	$: if (contractGroups.length) {
		const selected = selectedContractIds.map((id) => contractById.get(id)).filter(Boolean);
		enabledHiddenGroups.set(
			[...new Set(selected.map((c) => c.hiddenGroup).filter(Boolean))].sort() as string[]
		);
		contractEffects.set(selected.flatMap((c) => c.effects ?? []));
	}
	$: selectedScore = selectedContractIds.reduce(
		(sum, id) => sum + (contractById.get(id)?.score ?? 0),
		0
	);

	function toggleContractId(id: string) {
		if (selectedContractIds.includes(id)) {
			selectedContractIds = selectedContractIds.filter((c) => c !== id);
			return;
		}
		// Tiered contracts (e.g. 孤軍奮闘I〜III) are mutually exclusive in game.
		const exclusive = contractById.get(id)?.exclusiveGroup;
		selectedContractIds = [
			...selectedContractIds.filter(
				(c) => !exclusive || contractById.get(c)?.exclusiveGroup !== exclusive
			),
			id
		];
	}

	// Natural cost recovery rate (1 = normal, 1 cost per costIncreaseTime).
	$: costRecoveryMultiplier = Math.max(
		0,
		1 +
			selectedContractIds.reduce((sum, id) => sum + (contractById.get(id)?.costRecovery ?? 0), 0)
	);
	$: GameConfig.setValue('costRecoveryMultiplier', costRecoveryMultiplier);
	onDestroy(() => GameConfig.setValue('costRecoveryMultiplier', 1));

	// PRTS (map.ark-nights.com) tile names, verified on this stage
	// (hole=B3/C3/D3, out=F2, air=C10, in=C12): mapData.map[0] gets the last
	// letter, columns are numbered from 1.
	function tileLabel(position: { row: number; col: number }) {
		const numRows = data.mapConfig?.mapData?.map?.length ?? 0;
		const letter = String.fromCharCode(65 + (numRows - 1 - position.row));
		return `${letter}${position.col + 1}`;
	}

	// Reset per-attempt choices whenever the player navigates to a different
	// stage file (stores.js is a shared module, so state would otherwise leak
	// between stage files).
	let lastLevelId: string | undefined;
	$: if (data.mapConfig?.levelId !== lastLevelId) {
		lastLevelId = data.mapConfig?.levelId;
		selectedContractIds = [];
		enabledHiddenGroups.set([]);
		contractEffects.set([]);
		const defaultHighland = (data.mapConfig?.characterTiles ?? []).find(
			(t) => t.type === 'Highland'
		);
		selectedHighlandPosition.set(defaultHighland?.position ?? null);
		selectedHighlandStampIndex.set(0);
	}

	// Stamp schedule: first at triggerTime, then every interval seconds.
	$: stampTiming = data.mapConfig?.terrainEventTiming;
	$: stampTimes = !stampTiming
		? []
		: stampTiming.interval
		? Array.from({ length: 8 }, (_, i) => stampTiming.triggerTime + i * stampTiming.interval)
		: [stampTiming.triggerTime];
	// Time the chosen stamp creates the mountain.
	$: mountainTime = stampTimes[$selectedHighlandStampIndex] ?? stampTimes[0];

	// Feed the player's choice into the simulator (GameManager/GameSimManager
	// both read GameConfig.terrainEventOverride when constructed).
	$: GameConfig.setValue(
		'terrainEventOverride',
		$selectedHighlandPosition && stampTiming
			? {
					position: $selectedHighlandPosition,
					triggerTime: mountainTime,
					interval: stampTiming.interval ?? null,
					stampStartTime: stampTiming.triggerTime
			  }
			: null
	);

	let elapsed = 0;
	let unsubscribeElapsed: () => unknown = () => undefined;
	onMount(() => {
		elapsed = GameConfig.scaledElapsedTime;
		unsubscribeElapsed = GameConfig.subscribe('scaledElapsedTime', (value: number) => {
			elapsed = value;
		});
	});
	onDestroy(() => unsubscribeElapsed());

	function nextStampIn(time: number) {
		if (!stampTiming) return null;
		if (time < stampTiming.triggerTime) return stampTiming.triggerTime - time;
		if (!stampTiming.interval) return null;
		const passed = Math.floor((time - stampTiming.triggerTime) / stampTiming.interval) + 1;
		return stampTiming.triggerTime + passed * stampTiming.interval - time;
	}
	$: nextStamp = nextStampIn(elapsed);

	$: moddedEnemies = applyMods(data.enemies, $statMods, $specialMods);

	function toggleHiddenGroup(group: string) {
		enabledHiddenGroups.update((list) =>
			list.includes(group) ? list.filter((g) => g !== group) : [...list, group]
		);
	}

	function selectHighlandTile(event: Event) {
		const value = (event.target as HTMLSelectElement).value;
		selectedHighlandPosition.set(value ? JSON.parse(value) : null);
	}

	function selectHighlandStamp(event: Event) {
		selectedHighlandStampIndex.set(Number((event.target as HTMLSelectElement).value));
	}
</script>

<svelte:head>
	<title>{data.mapConfig?.name_ja} / tomimi.dev</title>
</svelte:head>

<main class="bg-neutral-800 text-near-white min-h-screen pb-32 pt-8">
	<div class="max-w-5xl mx-auto px-2">
		<div class="flex items-baseline justify-between flex-wrap gap-2 px-2 mb-4">
			<h1 class="text-xl font-bold">{data.mapConfig?.name_ja}</h1>
			{#if prtsMapUrl}
				<a
					href={prtsMapUrl}
					target="_blank"
					rel="noopener noreferrer"
					class="text-sm text-blue-400 hover:text-blue-300 underline"
					>PRTS Map でこのステージを見る ↗</a
				>
			{/if}
		</div>

		{#if contractGroups.length}
			<div class="mb-4 px-2">
				<div class="flex items-baseline justify-between flex-wrap gap-2 mb-1">
					<h2 class="font-bold">試験指標（敵・コスト回復に関係するもの）</h2>
					<div class="text-sm">
						選択中の評価値: <span class="font-bold text-red-400">▲{selectedScore}</span>
						{#if selectedContractIds.length}
							<button
								class="ml-2 text-xs text-blue-400 hover:text-blue-300"
								on:click={() => (selectedContractIds = [])}>全て解除</button
							>
						{/if}
					</div>
				</div>
				<p class="text-xs text-neutral-400 mb-3">
					出典: wikiru「危機契約BATTLEPLAN＃5」試験指標一覧。同じ種類の効果は足し算で重なります（例: 火力I+II＝攻撃力+100%）。
					<span class="text-amber-300">表示のみ</span>の指標は、効果がシミュレーターとステータス表に反映されません。
				</p>
				<div class="space-y-3">
					{#each contractGroups as group}
						<div class="rounded bg-neutral-900/60 p-2">
							<h3 class="font-bold text-sm mb-1">指標グループ：{group.name}</h3>
							{#if group.note}
								<p class="text-xs text-neutral-400 mb-1">{group.note}</p>
							{/if}
							<div class="grid gap-1 sm:grid-cols-2">
								{#each group.contracts as contract}
									<label
										class="flex items-start gap-2 rounded px-2 py-1 cursor-pointer select-none hover:bg-neutral-700 {selectedContractIds.includes(
											contract.id
										)
											? 'bg-red-950/70'
											: ''}"
									>
										<input
											class="mt-1"
											type="checkbox"
											checked={selectedContractIds.includes(contract.id)}
											on:change={() => toggleContractId(contract.id)}
										/>
										<span class="text-sm leading-snug">
											<span class="text-red-400 font-bold">▲{contract.score}</span>
											<span class="font-bold">{contract.name}</span>
											{#if contract.hiddenGroup}
												<span class="text-xs text-sky-300">［敵が追加出現］</span>
											{/if}
											{#if contract.costRecovery}
												<span class="text-xs text-emerald-300">［コスト回復に反映］</span>
											{/if}
											{#if contract.unsupported && !contract.effects && !contract.hiddenGroup}
												<span class="text-xs text-amber-300">［表示のみ］</span>
											{/if}
											<br /><span class="text-xs text-neutral-300">{contract.description}</span>
											{#if contract.unsupported && (contract.effects || contract.hiddenGroup)}
												<br /><span class="text-xs text-amber-300/80">※{contract.unsupported}</span>
											{/if}
										</span>
									</label>
								{/each}
							</div>
						</div>
					{/each}
				</div>
			</div>
		{:else if data.mapConfig?.hiddenGroupOptions?.length}
			<div class="mb-4 px-2">
				<h2 class="font-bold mb-2">追加出現する敵グループ</h2>
				<p class="text-xs text-neutral-400 mb-2">
					このステージの指標データは未登録のため、ウェーブデータ内の伏兵グループを直接切り替えます（敵のステータスは変化しません）。
				</p>
				<div class="flex flex-wrap gap-3">
					{#each data.mapConfig.hiddenGroupOptions as group}
						<label
							class="flex items-center gap-1.5 bg-neutral-700 px-3 py-1.5 rounded cursor-pointer select-none"
						>
							<input
								type="checkbox"
								checked={$enabledHiddenGroups.includes(group)}
								on:change={() => toggleHiddenGroup(group)}
							/>
							{group}
						</label>
					{/each}
				</div>
			</div>
		{/if}

		{#if data.mapConfig?.characterTiles?.length}
			<div class="mb-4 px-2">
				<h2 class="font-bold mb-2">山(高台)になるマス</h2>
				<select
					class="bg-neutral-700 rounded px-2 py-1"
					value={JSON.stringify($selectedHighlandPosition)}
					on:change={selectHighlandTile}
				>
					<option value="">なし</option>
					{#each data.mapConfig.characterTiles as tile}
						<option value={JSON.stringify(tile.position)}>
							{tileLabel(tile.position)} ({tile.type})
						</option>
					{/each}
				</select>
				{#if stampTimes.length > 1}
					<label class="ml-3 text-sm">
						作成する判子:
						<select
							class="bg-neutral-700 rounded px-2 py-1 ml-1"
							value={String($selectedHighlandStampIndex)}
							on:change={selectHighlandStamp}
						>
							{#each stampTimes as time, i}
								<option value={String(i)}>{i + 1}回目（{time}秒）</option>
							{/each}
						</select>
					</label>
				{/if}
				<p class="text-xs text-neutral-400 mt-1">
					マス名はPRTS Mapと同じ表記です（例: C2）。このシミュレーターの画面上では下の行がA、上の行がHになります。実際の戦闘では16マス全てに判子が一定間隔で落ちますが、このシミュレーターでは山(高台)になるマスを1つと、山を作る判子の回を指定して再現します。
					選択したマスにはカウントダウンと水色の輪郭（予告）が表示され、開始{mountainTime}秒後に実際の山(茶色のマーカー)へ変わります。地上の敵は迂回できる場合は山を避け、迂回路がない場合はそのマスを通り抜けます。
				</p>
				<p class="text-xs text-amber-300 mt-1">
					※実際のゲームでは、＜抜山＞が山のマスとつながった字枠マスのどこかにいると印字が不発になり、山は作られません。攻略では減速などで抜山をそのマスに入れないことが前提のため、このシミュレーターでは抜山がいても指定した判子で山を作成します。
					また、＜雲中墨賊・蝕＞による文字の回収、＜挟潮・来＞による「兵」の書き込み、味方オペレーターによる不発も再現していません。
				</p>
			</div>
		{/if}

		{#if stampTimes.length}
			<div class="mb-4 px-2">
				<h2 class="font-bold mb-1">判子のタイミング</h2>
				<p class="text-sm">
					次の判子まで:
					<span class="font-bold text-amber-400"
						>{nextStamp === null ? '-' : `${nextStamp.toFixed(1)}秒`}</span
					>
					<span class="text-neutral-400 text-xs ml-2">(経過 {elapsed.toFixed(1)}秒)</span>
				</p>
				<p class="text-xs text-neutral-400 mt-1">
					{stampTimes
						.map(
							(t, i) =>
								`${i + 1}回目 ${t}秒${
									$selectedHighlandPosition && i === $selectedHighlandStampIndex ? '（山を作成）' : ''
								}`
						)
						.join(' / ')}{stampTiming?.interval
						? ` / 以降${stampTiming.interval}秒ごと`
						: ''}。判子が落ちた瞬間、マップ上の16マスのラベルがオレンジ色に光ります。
				</p>
				<p class="text-xs text-neutral-500 mt-1">
					時刻は環境ルールの印字ゲージ（初期値18・満タン38、1秒に1溜まると仮定）から算出しています。
				</p>
			</div>
		{/if}

		{#key `${data.mapConfig?.levelId}:${JSON.stringify($enabledHiddenGroups)}:${JSON.stringify(
			[...selectedContractIds].sort()
		)}:${JSON.stringify($selectedHighlandPosition)}:${$selectedHighlandStampIndex}`}
			<EnemyWaves
				mapConfig={data.mapConfig}
				enemies={moddedEnemies}
				rogueTopic={null}
				language={data.language}
				eliteMode={$eliteMode}
				otherStores={{}}
				{specialMods}
				difficulty={$difficulty}
			/>
		{/key}
		<EnemyCount
			mapConfig={data.mapConfig}
			enemies={pruneExtraEnemies(moddedEnemies, data.mapConfig?.levelId)}
			eliteMode={$eliteMode}
			language={data.language}
			rogueTopic={null}
		/>
		<EnemyStatDisplay
			enemies={pruneExtraEnemies(moddedEnemies, data.mapConfig?.levelId)}
			language={data.language}
			{statMods}
			{specialMods}
			{otherBuffsList}
			mapConfig={data.mapConfig}
		/>
	</div>
</main>
