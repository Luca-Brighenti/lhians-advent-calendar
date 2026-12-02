<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { book, whoami, friendlyError, longDate, type BookEntry } from '#lib/api.ts';
	import Photo from '#lib/components/Photo.svelte';

	let entries = $state<BookEntry[] | null>(null);
	let error = $state('');
	let toast = $state('');
	let t: ReturnType<typeof setTimeout>;

	const WD = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
	const dayLabel = (iso: string) => {
		const [y, m, d] = iso.split('-').map(Number);
		return `${WD[new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay()]}`;
	};
	const isDone = (e: BookEntry) => e.stages > 0 && e.done >= e.stages;
	const filled = $derived(entries ? entries.filter(isDone).length : 0);
	const latestOpen = $derived(entries ? Math.max(0, ...entries.filter((e) => e.open).map((e) => e.n)) : 0);
	const tilts = [-3, 2, -1.5, 3, -2, 1.5, -2.5, 2.5];
	const tapes = ['pink', 'mint', 'yellow'];

	onMount(async () => {
		try {
			if (!(await whoami())) return goto('/', { replaceState: true });
			entries = await book();
		} catch (e) {
			error = friendlyError(e);
		}
	});

	function sealed(e: BookEntry) {
		toast = `Page ${e.n} opens on ${longDate(e.opens_on)}.`;
		clearTimeout(t);
		t = setTimeout(() => (toast = ''), 3000);
	}
</script>

<svelte:head><title>Every page · Lhian's scrapbook</title></svelte:head>

<main class="shell">
	<h1 class="hand heading">the book so far</h1>
	<p class="type count">{entries ? `${filled} of 25 pages filled` : 'Opening…'}</p>

	{#if error}<p class="feedback bad" role="alert" style="color: #ffd2d6">{error}</p>{/if}

	{#if entries}
		<ol class="grid">
			{#each entries as e (e.n)}
				<li>
					{#if isDone(e)}
						<a class="tile print-tile" href="/page/{e.n}" aria-label="Page {e.n}, filled" style="transform: rotate({tilts[e.n % tilts.length]}deg)">
							<span class="mini">{#if e.cover}<Photo path={e.cover} alt="" />{/if}</span>
							<span class="type num">{e.n}</span>
							<span class="tape {tapes[e.n % 3]} small" aria-hidden="true"></span>
						</a>
					{:else if e.open}
						<a class="tile paper today" class:latest={e.n === latestOpen} href="/page/{e.n}" aria-label="Page {e.n}, open">
							<span class="type big">{e.n}</span>
							<span class="hand word">{e.n === latestOpen ? 'today' : 'open'}</span>
						</a>
					{:else}
						<button class="tile kraft envelope" type="button" onclick={() => sealed(e)} aria-label="Page {e.n}, opens {longDate(e.opens_on)}">
							<span class="flap" aria-hidden="true"></span>
							<span class="seal" aria-hidden="true"></span>
							<span class="type num dark">{e.n}</span>
							<span class="type wd">{dayLabel(e.opens_on)}</span>
						</button>
					{/if}
				</li>
			{/each}
		</ol>
	{/if}

	<a class="close" href="/">Close the book</a>
	{#if toast}<div class="toast" role="status">{toast}</div>{/if}
</main>

<style>
	.heading { margin: 14px 0 0; font-size: 60px; line-height: 0.8; color: var(--cream); transform: rotate(-2deg); transform-origin: left; }
	.count { margin: 8px 0 0; font-size: 14px; color: var(--mint-text); }
	.grid { list-style: none; margin: 22px 0 0; padding: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 16px 10px; }
	.tile { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; width: 100%; aspect-ratio: 62 / 80; border: 0; padding: 0; text-decoration: none; cursor: pointer; }
	.print-tile { background: var(--print); padding: 4px 4px 0; justify-content: flex-start; box-shadow: 0 1px 1px rgba(0, 0, 0, 0.2), 0 6px 10px rgba(6, 22, 16, 0.45); }
	.mini { display: block; width: 100%; aspect-ratio: 1; overflow: hidden; background: #2a2a2a; }
	.mini :global(img) { width: 100%; height: 100%; object-fit: cover; }
	.num { font-size: 13px; line-height: 22px; color: var(--ink); }
	.num.dark { font-size: 15px; line-height: 1; color: #2a1f14; position: relative; }
	.small { width: 32px !important; height: 11px !important; left: 30%; top: -6px; }
	.today { justify-content: center; box-shadow: 0 6px 12px rgba(6, 22, 16, 0.45); }
	.today.latest { box-shadow: 0 0 0 3px var(--cream), 0 0 0 6px var(--pen), 0 8px 14px rgba(6, 22, 16, 0.5); }
	.big { font-size: 20px; color: var(--pen); line-height: 1; }
	.word { font-size: 26px; line-height: 0.9; }
	.envelope { border-radius: 2px; overflow: hidden; padding-bottom: 7px; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.3), 0 1px 1px rgba(0, 0, 0, 0.2), 0 5px 8px rgba(6, 22, 16, 0.4); }
	.flap { position: absolute; left: 0; right: 0; top: 0; height: 44%; background: rgba(70, 42, 12, 0.24); clip-path: polygon(0 0, 100% 0, 50% 100%); }
	.seal { position: absolute; top: 31%; width: 15px; height: 15px; border-radius: 50%; background: #a82c5c radial-gradient(circle at 35% 30%, rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0) 45%); box-shadow: 0 1px 2px rgba(40, 10, 20, 0.6); }
	.wd { position: relative; font-size: 10px; line-height: 1.4; color: #3a2a18; }
	.close { margin: 34px auto 0; color: #f2f6f3; font-weight: 500; }
</style>
