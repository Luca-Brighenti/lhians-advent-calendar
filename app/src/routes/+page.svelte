<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { whoami, join, book, friendlyError, type BookEntry, type Role } from '#lib/api.ts';
	import Photo from '#lib/components/Photo.svelte';

	let role = $state<Role | undefined>(undefined);
	let entries = $state<BookEntry[]>([]);
	let code = $state('');
	let error = $state('');
	let busy = $state(false);

	const filled = $derived(entries.filter((e) => e.stages > 0 && e.done >= e.stages).length);
	const latest = $derived([...entries].reverse().find((e) => e.open) ?? null);
	const todayReady = $derived(latest ? !(latest.stages > 0 && latest.done >= latest.stages) : false);

	onMount(async () => {
		try {
			role = await whoami();
			if (role) entries = await book();
		} catch (e) {
			error = friendlyError(e);
			role = null;
		}
	});

	async function useCode(ev: SubmitEvent) {
		ev.preventDefault();
		busy = true;
		error = '';
		try {
			role = await join(code);
			entries = await book();
		} catch (e) {
			error = friendlyError(e);
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>Lhian's scrapbook</title></svelte:head>

<main class="shell cover-shell">
	<div class="book" aria-hidden={role === undefined}>
		<div class="pages" aria-hidden="true"></div>
		<div class="kraft front">
			<div class="spine" aria-hidden="true"></div>
			<div class="stitch" aria-hidden="true"></div>

			{#if role}
				<figure class="print back-print" style="transform: rotate(8deg)">
					<div class="photo"><Photo path="book/cover/2.jpg" alt="" /></div>
					<div style="height: 22px"></div>
				</figure>
				<figure class="print main-print" style="transform: rotate(-4deg)">
					<span class="tape pink" style="left: -22px; top: -11px; transform: rotate(-30deg)" aria-hidden="true"></span>
					<span class="tape mint" style="right: -24px; top: -6px; transform: rotate(26deg)" aria-hidden="true"></span>
					<div class="photo tall"><Photo path="book/cover/1.jpg" alt="Lhian and Luca" /></div>
					<figcaption class="cap" style="color: var(--her)">us.</figcaption>
				</figure>
			{:else}
				<div class="print main-print blank" style="transform: rotate(-4deg)">
					<div class="photo tall empty"></div>
					<div style="height: 44px"></div>
					<span class="tape pink" style="left: -22px; top: -11px; transform: rotate(-30deg)" aria-hidden="true"></span>
					<span class="tape mint" style="right: -24px; top: -6px; transform: rotate(26deg)" aria-hidden="true"></span>
				</div>
			{/if}

			<span class="label-tape names">LHIAN + LUCA</span>
			<h1 class="hand title">our year,</h1>
			<p class="hand sub">one page a day</p>
			<span class="stamp date">DEC 2026</span>
			<svg class="heart" width="46" height="42" viewBox="0 0 46 42" aria-hidden="true"><path d="M23 38C9 28 4 21 4 13.5 4 8 8.2 4 13.3 4c3.9 0 7.4 2.2 9.7 5.6C25.3 6.2 28.8 4 32.7 4 37.8 4 42 8 42 13.5 42 21 37 28 23 38Z" fill="#E4476B" stroke="#FFFDF8" stroke-width="4" stroke-linejoin="round" /></svg>
			<div class="band" aria-hidden="true"></div>
		</div>
	</div>

	{#if role === undefined}
		<p class="type status">Opening the book…</p>
	{:else if role}
		<p class="type status">
			{filled} of 25 pages filled.
			{#if latest && todayReady}Today's page is ready.{/if}
		</p>
		{#if latest}
			<a class="btn light wide" href="/page/{latest.n}">{todayReady ? "Open today's page" : 'Open the latest page'}</a>
		{/if}
		<a class="more" href="/book">See every page</a>
		{#if role === 'admin'}<a class="more" href="/studio">Studio</a>{/if}
	{:else}
		<form class="join" onsubmit={useCode}>
			<label class="type status" for="code">This book is locked. Type the code from your first card.</label>
			<div class="row">
				<input id="code" class="field" bind:value={code} autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Code" required />
				<button class="btn light" disabled={busy}>Open</button>
			</div>
		</form>
	{/if}
	{#if error}<p class="feedback bad err" role="alert">{error}</p>{/if}
</main>

<style>
	.cover-shell { align-items: center; padding-top: 34px; }
	.book { position: relative; width: min(322px, 86vw); aspect-ratio: 322 / 480; transform: rotate(-1.5deg); }
	.pages { position: absolute; left: 10px; right: -7px; top: 7px; bottom: -8px; border-radius: 4px 12px 12px 4px; background: #f2ede0 repeating-linear-gradient(0deg, rgba(120, 104, 70, 0.28) 0 1px, transparent 1px 3px); box-shadow: 0 30px 50px rgba(6, 22, 16, 0.6), 0 8px 14px rgba(6, 22, 16, 0.4); }
	.front { position: absolute; inset: 0; border-radius: 4px 12px 12px 4px; overflow: hidden; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.3), inset 0 -2px 0 rgba(60, 36, 10, 0.3), inset -2px 0 0 rgba(60, 36, 10, 0.18); }
	.spine { position: absolute; left: 0; top: 0; bottom: 0; width: 7.5%; background: linear-gradient(90deg, rgba(60, 36, 10, 0.5), rgba(60, 36, 10, 0.22) 70%, rgba(255, 255, 255, 0.14)); border-right: 1px solid rgba(60, 36, 10, 0.35); }
	.stitch { position: absolute; left: 9%; top: 3%; bottom: 3%; width: 2px; background: repeating-linear-gradient(180deg, #f6eedc 0 9px, transparent 9px 16px); opacity: 0.85; box-shadow: 1px 1px 0 rgba(60, 36, 10, 0.4); }
	.main-print { position: absolute; left: 14%; top: 10%; width: 61%; padding: 10px 10px 0; margin: 0; }
	.main-print .tall { aspect-ratio: 176 / 168; }
	.main-print .cap { min-height: 40px; font-size: 30px; }
	.empty { background: #d9d4ca !important; }
	.back-print { position: absolute; left: 47%; top: 5%; width: 43%; padding: 7px 7px 0; margin: 0; }
	.names { position: absolute; left: 14%; top: 64%; transform: rotate(-1deg); }
	.title { position: absolute; left: 13.5%; top: 70%; margin: 0; font-size: clamp(50px, 16vw, 62px); line-height: 0.82; color: var(--cream); transform: rotate(-3deg); }
	.sub { position: absolute; left: 15.5%; top: 81%; margin: 0; font-size: clamp(34px, 11vw, 42px); line-height: 0.9; color: var(--cream); transform: rotate(-2deg); }
	.date { position: absolute; left: 14%; bottom: 3.5%; transform: rotate(-5deg); border-color: #7a1f47; color: #7a1f47; font-size: 16px; }
	.heart { position: absolute; right: 19%; bottom: 4%; transform: rotate(12deg); filter: drop-shadow(0 2px 2px rgba(40, 22, 6, 0.4)); }
	.band { position: absolute; right: 9%; top: 0; bottom: 0; width: 13px; background: #1b1c20 linear-gradient(90deg, rgba(255, 255, 255, 0.22), rgba(255, 255, 255, 0) 40%, rgba(0, 0, 0, 0.35)); box-shadow: 3px 0 5px rgba(40, 22, 6, 0.4), -1px 0 2px rgba(40, 22, 6, 0.3); }
	.status { margin: 34px 0 0; font-size: 14px; color: var(--mint-text); text-align: center; line-height: 1.5; }
	.wide { margin-top: 14px; width: 100%; max-width: 360px; }
	.more { margin-top: 16px; color: #fbfaf6; font-weight: 500; font-size: 15px; }
	.join { width: 100%; max-width: 360px; }
	.join .row { margin-top: 12px; display: flex; gap: 10px; }
	.join .field { flex: 1; text-transform: uppercase; letter-spacing: 0.12em; }
	.err { color: #ffd2d6; text-align: center; }
</style>
