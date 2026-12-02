<script lang="ts">
	import { goto } from '$app/navigation';
	import { page as route } from '$app/state';
	import { getPage, saveNote, whoami, stampDate, longDate, friendlyError, book, type Page, type Reward } from '#lib/api.ts';
	import TopBar from '#lib/components/TopBar.svelte';
	import Print from '#lib/components/Print.svelte';
	import StageCard from '#lib/components/StageCard.svelte';
	import { arrange, shapeOf } from '#lib/layout.ts';

	const n = $derived(Number(route.params.n));
	let pg = $state<Page | null>(null);
	let lockedOn = $state<string | null>(null);
	let error = $state('');
	let caption = $state('');
	let savedCaption = $state('');
	let saving = $state(false);
	let justFinished = $state(false);

	const complete = $derived(!!pg && pg.stages > 0 && pg.done >= pg.stages);
	const stages = $derived(pg?.page.stages ?? []);
	const photos = $derived(pg?.page.photos ?? []);

	$effect(() => {
		const day = n;
		pg = null;
		lockedOn = null;
		error = '';
		justFinished = false;
		load(day);
	});

	async function load(day: number) {
		try {
			if (!(await whoami())) return goto('/', { replaceState: true });
			const p = await getPage(day);
			pg = p;
			caption = savedCaption = p.notes?.caption ?? '';
		} catch (e) {
			const m = e instanceof Error ? e.message : '';
			if (m.includes('not_open_yet')) {
				const entry = (await book().catch(() => [])).find((b: { n: number }) => b.n === day);
				lockedOn = entry?.opens_on ?? '';
			} else error = friendlyError(e);
		}
	}

	function progress(done: number, reward: Reward | null) {
		if (!pg) return;
		pg.done = done;
		if (reward) {
			pg.reward = reward;
			justFinished = true;
			// Pick up her uploaded photo, if this page had one.
			getPage(pg.n).then((p: Page) => (pg = p)).catch(() => {});
		}
	}

	async function keepCaption() {
		if (!pg) return;
		saving = true;
		try {
			await saveNote(pg.n, caption.trim());
			savedCaption = caption.trim();
		} catch (e) {
			error = friendlyError(e);
		} finally {
			saving = false;
		}
	}

	const slots = $derived(arrange(photos));
	const tapeSets = [['mint', 'pink'], ['', 'yellow'], ['yellow', '']];
</script>

<svelte:head><title>Page {n} · Lhian's scrapbook</title></svelte:head>

<main class="shell">
	<TopBar label="PAGE {n} OF 25" prev={n > 1 ? `/page/${n - 1}` : null} next={n < 25 ? `/page/${n + 1}` : null} />

	<article class="sheet paper">
		<span class="hole" style="top: 70px" aria-hidden="true"></span>
		<span class="hole" style="top: 46%" aria-hidden="true"></span>
		<span class="hole" style="bottom: 70px" aria-hidden="true"></span>

		{#if error}
			<p class="feedback bad" role="alert">{error}</p>
		{:else if lockedOn !== null}
			<div class="locked">
				<span class="stamp">SEALED</span>
				<p class="hand lockline">not yet. this page opens on {lockedOn ? longDate(lockedOn).toLowerCase() : 'a later day'}.</p>
				<a class="btn ghost" href="/book">Back to every page</a>
			</div>
		{:else if !pg}
			<p class="type loading">Turning the page…</p>
		{:else}
			<header class="head">
				<h1 class="hand title">{pg.title}</h1>
				<span class="stamp when">{stampDate(pg.opens_on)}</span>
			</header>

			{#if pg.page.draft}
				<p class="hand note">still wrapping this one. check back a bit later today.</p>
			{:else}
				{#if pg.page.note}<p class="hand note">{pg.page.note}</p>{/if}

				{#if photos.length}
					<div class="prints">
						{#each photos.slice(0, 3) as ph, i}
							{@const L = slots[i]}
							<Print
								path={ph.path}
								caption={ph.caption ?? ''}
								alt={ph.alt ?? ''}
								shape={shapeOf(ph)}
								focus={ph.focus ?? ''}
								rotate={L.r}
								style="grid-column: {L.col}; grid-row: {L.row}; margin-top: {L.mt}cqw; z-index: {L.z}"
								tapes={tapeSets[i]}
							/>
						{/each}
					</div>
				{/if}

				{#if !complete && stages[pg.done]}
					{#key pg.done}
						<StageCard {n} stage={stages[pg.done]} index={pg.done} total={pg.stages} onprogress={progress} />
					{/key}
				{/if}

				{#if complete && pg.reward}
					<section class="reward" class:fresh={justFinished}>
						{#if pg.notes?.photo_path}
							<Print path={pg.notes.photo_path} caption={savedCaption} alt="Lhian's photo for this page" shape="auto" rotate={-2} width="70%" style="margin: 8px auto 0; max-width: 300px" tapes={['pink', '']} her />
						{/if}

						{#if pg.reward.note}<p class="hand note">{pg.reward.note}</p>{/if}

						{#if pg.reward.gift}
							<div class="kraft gift type">
								<span class="eyelet" aria-hidden="true"></span>
								<span class="giftno">GIFT {pg.n}</span>
								<span>{pg.reward.gift}</span>
							</div>
						{/if}

						<label class="hand her yours" for="cap-{pg.n}">your turn. write on this page:</label>
						<textarea id="cap-{pg.n}" class="hand her capbox" rows="2" maxlength="280" bind:value={caption} placeholder="…"></textarea>
						{#if caption.trim() !== savedCaption}
							<button class="btn" type="button" onclick={keepCaption} disabled={saving}>{saving ? 'Saving…' : 'Keep it on the page'}</button>
						{/if}
					</section>
				{/if}
			{/if}
		{/if}
	</article>
</main>

<style>
	.head { display: flex; align-items: flex-end; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
	.title { margin: 0; font-size: clamp(50px, 15vw, 64px); line-height: 0.82; transform: rotate(-1.5deg); transform-origin: left bottom; }
	.when { transform: rotate(4deg); }
	.note { margin: 12px 0 0; font-size: 27px; line-height: 0.98; }
	.prints { margin-top: 18px; display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); align-items: start; container-type: inline-size; padding: 4px 6px 0 0; }
	.reward { margin-top: 18px; display: flex; flex-direction: column; gap: 6px; }
	.reward.fresh { animation: settle 0.6s cubic-bezier(0.2, 0.9, 0.3, 1.2); }
	@keyframes settle { from { opacity: 0; transform: translateY(14px) rotate(-1deg); } to { opacity: 1; transform: none; } }
	.gift { position: relative; align-self: flex-start; margin-top: 14px; display: flex; align-items: baseline; gap: 10px; padding: 11px 16px 8px 32px; color: #2a1f14; clip-path: polygon(14px 0, 100% 0, 100% 100%, 14px 100%, 0 50%); transform: rotate(1.5deg); font-size: 15px; line-height: 1.3; }
	.giftno { letter-spacing: 0.08em; white-space: nowrap; }
	.eyelet { position: absolute; left: 14px; top: 50%; width: 9px; height: 9px; margin-top: -5px; border-radius: 50%; background: var(--paper); box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.5); }
	.yours { margin-top: 18px; font-size: 25px; line-height: 1; }
	.capbox { width: 100%; border: 0; border-bottom: 2px dashed rgba(178, 58, 110, 0.45); background: transparent; font-size: 29px; line-height: 1.05; resize: none; padding: 4px 2px; }
	.capbox:focus { outline: none; border-bottom-color: var(--her); }
	.locked { margin: auto 0; display: flex; flex-direction: column; align-items: flex-start; gap: 16px; }
	.lockline { margin: 0; font-size: 34px; line-height: 0.95; }
	.loading { color: var(--muted); }
</style>
