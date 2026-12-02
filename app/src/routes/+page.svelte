<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { whoami, join, book, friendlyError, type BookEntry } from '#lib/api.ts';
	import Photo from '#lib/components/Photo.svelte';

	// loading → sealed → unlocking → ready → opening
	type Phase = 'loading' | 'sealed' | 'unlocking' | 'ready' | 'opening';
	let phase = $state<Phase>('loading');
	let isAdmin = $state(false);
	let entries = $state<BookEntry[]>([]);
	let code = $state('');
	let error = $state('');
	let busy = $state(false);
	let shake = $state(false);
	let input = $state<HTMLInputElement>();

	const filled = $derived(entries.filter((e) => e.stages > 0 && e.done >= e.stages).length);
	const latest = $derived([...entries].reverse().find((e) => e.open) ?? null);
	const latestDone = $derived(!!latest && latest.stages > 0 && latest.done >= latest.stages);

	const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const wait = (ms: number) => new Promise((r) => setTimeout(r, reduced ? 0 : ms));

	onMount(async () => {
		try {
			const role = await whoami();
			const fromLink = page.url.searchParams.get('code');
			if (role) {
				isAdmin = role === 'admin';
				entries = await book();
				phase = 'ready';
				if (fromLink) history.replaceState(history.state, '', '/');
				return;
			}
			phase = 'sealed';
			if (fromLink) {
				history.replaceState(history.state, '', '/');
				await wait(900);
				for (const ch of fromLink.toUpperCase()) {
					code += ch;
					await wait(85);
				}
				await wait(350);
				await unlock();
			} else {
				await tick();
				input?.focus({ preventScroll: true });
			}
		} catch (e) {
			error = friendlyError(e);
			phase = 'sealed';
		}
	});

	async function unlock(ev?: SubmitEvent) {
		ev?.preventDefault();
		if (!code.trim() || busy) return;
		busy = true;
		error = '';
		try {
			const role = await join(code);
			isAdmin = role === 'admin';
			const loaded = book();
			phase = 'unlocking';
			entries = await loaded;
			await wait(1100);
			phase = 'ready';
		} catch (e) {
			error = friendlyError(e);
			shake = false;
			requestAnimationFrame(() => (shake = true));
		} finally {
			busy = false;
		}
	}

	async function openBook() {
		if (!latest) return goto('/book');
		phase = 'opening';
		await wait(1050);
		goto(`/page/${latest.n}`);
	}

	const showPrints = $derived(phase === 'unlocking' || phase === 'ready' || phase === 'opening');
	const sealedLook = $derived(phase === 'loading' || phase === 'sealed' || phase === 'unlocking');
</script>

<svelte:head><title>Lhian's scrapbook</title></svelte:head>

<main class="desk">
	<!-- Things lying on the desk, for wide screens only. -->
	<div class="props" aria-hidden="true">
		<svg class="pen" viewBox="0 0 360 40" width="360" height="40">
			<defs>
				<linearGradient id="barrel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a5fd0" /><stop offset=".45" stop-color="#2338a8" /><stop offset="1" stop-color="#121c5c" /></linearGradient>
				<linearGradient id="metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f4f0" /><stop offset=".5" stop-color="#b9bcc4" /><stop offset="1" stop-color="#7c7f88" /></linearGradient>
			</defs>
			<path d="M8 20 L44 12 L44 28 Z" fill="#d9d3c3" />
			<path d="M2 20 L12 18 L12 22 Z" fill="#1e2230" />
			<rect x="44" y="11" width="56" height="18" rx="3" fill="url(#metal)" />
			<rect x="100" y="10" width="236" height="20" rx="9" fill="url(#barrel)" />
			<rect x="262" y="4" width="70" height="7" rx="3.5" fill="url(#metal)" />
			<rect x="326" y="12" width="22" height="16" rx="6" fill="url(#metal)" />
		</svg>
		<div class="roll pink"><span></span></div>
		<div class="roll mint"><span></span></div>
		<div class="loose print"><div class="blank"></div><p class="hand">dec ’26</p></div>
	</div>

	<div class="stage">
		<div class="book" class:opening={phase === 'opening'}>
			<div class="block" aria-hidden="true"></div>
			<div class="paper firstpage" aria-hidden="true">
				<p class="hand">{latest ? `page ${latest.n}` : ''}</p>
			</div>

			<div class="cover kraft">
				<div class="spine" aria-hidden="true"></div>
				<div class="stitch" aria-hidden="true"></div>

				{#if sealedLook}
					<p class="hand forher" class:fade={phase === 'unlocking'}>for lhian</p>
					<p class="hand notyet" class:fade={phase === 'unlocking'}>not to be opened before december</p>
					<span class="tape pink seal one" class:peel={phase === 'unlocking'} aria-hidden="true"></span>
					<span class="tape mint seal two" class:peel={phase === 'unlocking'} aria-hidden="true"></span>
				{/if}

				{#if showPrints}
					<figure class="print back-print drop" style="--d: 0.35s">
						<div class="photo"><Photo path="book/cover/2.jpg" alt="" /></div>
						<div class="chin"></div>
					</figure>
					<figure class="print main-print drop" style="--d: 0.6s">
						<span class="tape pink t1" aria-hidden="true"></span>
						<span class="tape mint t2" aria-hidden="true"></span>
						<div class="photo"><Photo path="book/cover/1.jpg" alt="Lhian and Luca on a red bench" /></div>
						<figcaption class="cap">us.</figcaption>
					</figure>
				{/if}

				<span class="label-tape names">LHIAN + LUCA</span>
				<h1 class="hand title">our year,</h1>
				<p class="hand sub">one page a day</p>
				<span class="stamp date">DEC 2026</span>
				<svg class="heart" viewBox="0 0 46 42" aria-hidden="true"><path d="M23 38C9 28 4 21 4 13.5 4 8 8.2 4 13.3 4c3.9 0 7.4 2.2 9.7 5.6C25.3 6.2 28.8 4 32.7 4 37.8 4 42 8 42 13.5 42 21 37 28 23 38Z" fill="#E4476B" stroke="#FFFDF8" stroke-width="4" stroke-linejoin="round" /></svg>
				<div class="band" aria-hidden="true"></div>
				<div class="inside" aria-hidden="true"></div>
			</div>
		</div>

		{#if phase === 'sealed' || phase === 'unlocking'}
			<div class="tagwrap" class:falling={phase === 'unlocking'}>
				<svg class="string" viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true"><path d="M86 0 C 80 30, 60 40, 50 60" fill="none" stroke="#efe6d2" stroke-width="2.4" stroke-linecap="round" /></svg>
				<form class="tag kraft" class:shake onsubmit={unlock}>
					<span class="eyelet" aria-hidden="true"></span>
					<p class="hand to">to lhian,</p>
					<label class="type how" for="code">Type the code from your first card.</label>
					<div class="row">
						<input id="code" bind:this={input} bind:value={code} class="codefield type" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="16" required />
						<button class="btn dark" disabled={busy || !code.trim()}>Unlock</button>
					</div>
					{#if error}<p class="err" role="alert">{error}</p>{/if}
				</form>
			</div>
		{:else if phase === 'ready' || phase === 'opening'}
			<div class="actions" class:gone={phase === 'opening'}>
				<p class="type status">
					{filled} of 25 pages filled.{#if latest && !latestDone}&nbsp;Today's page is ready.{/if}
				</p>
				{#if latest}
					<button class="btn light open" type="button" onclick={openBook}>{latestDone ? 'Open the book' : "Open today's page"}</button>
				{/if}
				<div class="links">
					<a href="/book">See every page</a>
					{#if isAdmin}<a href="/studio">Studio</a>{/if}
				</div>
			</div>
		{/if}
	</div>
</main>

<style>
	.desk { min-height: 100dvh; display: flex; justify-content: center; overflow: hidden; position: relative; }
	.stage { position: relative; z-index: 2; width: 100%; max-width: 560px; padding: max(28px, env(safe-area-inset-top)) 18px max(28px, env(safe-area-inset-bottom)); display: flex; flex-direction: column; align-items: center; }

	/* ---------- the book ---------- */
	.book { position: relative; width: clamp(270px, min(84vw, 50dvh), 430px); aspect-ratio: 322 / 480; container-type: inline-size; transform: rotate(-1.5deg); perspective: 2200px; flex: none; }
	.block { position: absolute; left: 3%; right: -2.2%; top: 1.5%; bottom: -1.7%; border-radius: 4px 12px 12px 4px; background: #f2ede0 repeating-linear-gradient(0deg, rgba(120, 104, 70, 0.28) 0 1px, transparent 1px 3px); box-shadow: 0 30px 50px rgba(6, 22, 16, 0.6), 0 8px 14px rgba(6, 22, 16, 0.4); }
	.firstpage { position: absolute; inset: 0.6% -1% 0.4% 2%; border-radius: 2px 10px 10px 2px; display: flex; align-items: flex-start; padding: 12cqw 10cqw; box-shadow: inset 8px 0 18px rgba(60, 40, 10, 0.18); }
	.firstpage p { margin: 0; font-size: 16cqw; opacity: 0; transition: opacity 0.4s 0.5s; }
	.opening .firstpage p { opacity: 1; }

	.cover { position: absolute; inset: 0; border-radius: 4px 12px 12px 4px; overflow: hidden; transform-origin: left center; transform-style: preserve-3d; transition: transform 1s cubic-bezier(0.6, 0.04, 0.28, 1); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.3), inset 0 -2px 0 rgba(60, 36, 10, 0.3), inset -2px 0 0 rgba(60, 36, 10, 0.18); }
	.opening .cover { transform: rotateY(-168deg); }
	.inside { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(50, 30, 8, 0.45), rgba(50, 30, 8, 0.25)), url('/tex/kraft.jpg') center / 350px auto; opacity: 0; transition: opacity 0.01s 0.5s; }
	.opening .inside { opacity: 1; }
	.spine { position: absolute; left: 0; top: 0; bottom: 0; width: 7.5%; background: linear-gradient(90deg, rgba(60, 36, 10, 0.5), rgba(60, 36, 10, 0.22) 70%, rgba(255, 255, 255, 0.14)); border-right: 1px solid rgba(60, 36, 10, 0.35); }
	.stitch { position: absolute; left: 9%; top: 3%; bottom: 3%; width: 2px; background: repeating-linear-gradient(180deg, #f6eedc 0 9px, transparent 9px 16px); opacity: 0.85; box-shadow: 1px 1px 0 rgba(60, 36, 10, 0.4); }
	.band { position: absolute; right: 9%; top: 0; bottom: 0; width: 4cqw; background: #1b1c20 linear-gradient(90deg, rgba(255, 255, 255, 0.22), rgba(255, 255, 255, 0) 40%, rgba(0, 0, 0, 0.35)); box-shadow: 3px 0 5px rgba(40, 22, 6, 0.4), -1px 0 2px rgba(40, 22, 6, 0.3); }

	.forher { position: absolute; left: 15%; top: 8%; margin: 0; font-size: 21cqw; line-height: 0.9; color: var(--cream); transform: rotate(-4deg); transition: opacity 0.5s; }
	.notyet { position: absolute; left: 17%; top: 22%; margin: 0; width: 62%; font-size: 9.5cqw; line-height: 0.95; color: var(--cream); opacity: 0.85; transform: rotate(-2deg); transition: opacity 0.5s; }
	.fade { opacity: 0 !important; }
	.seal { width: 92% !important; height: 8.5cqw !important; left: 6%; top: 42%; transition: transform 0.7s cubic-bezier(0.5, 0, 0.75, 0), opacity 0.7s; }
	.seal.one { transform: rotate(-14deg); }
	.seal.two { transform: rotate(13deg); top: 44%; }
	.seal.one.peel { transform: translate(-60%, -90%) rotate(-50deg); opacity: 0; }
	.seal.two.peel { transform: translate(70%, -80%) rotate(48deg); opacity: 0; transition-delay: 0.12s; }

	.print { position: absolute; margin: 0; }
	.main-print { left: 14%; top: 10%; width: 61%; padding: 3cqw 3cqw 0; transform: rotate(-4deg); }
	.main-print .photo { aspect-ratio: 176 / 168; }
	.main-print .cap { min-height: 12.5cqw; font-size: 9.5cqw; color: var(--her); padding: 0; }
	.back-print { left: 47%; top: 5%; width: 43%; padding: 2.2cqw 2.2cqw 0; transform: rotate(8deg); }
	.chin { height: 7cqw; }
	.t1 { left: -7cqw; top: -3.5cqw; width: 26cqw !important; height: 7.5cqw !important; transform: rotate(-30deg); }
	.t2 { right: -7.5cqw; top: -2cqw; width: 26cqw !important; height: 7.5cqw !important; transform: rotate(26deg); }
	.drop { animation: drop 0.55s cubic-bezier(0.2, 0.9, 0.25, 1.15) var(--d) both; }
	@keyframes drop { from { opacity: 0; translate: 0 -6cqw; scale: 1.12; } to { opacity: 1; translate: 0 0; scale: 1; } }

	.names { position: absolute; left: 14%; top: 64%; transform: rotate(-1deg); font-size: 4.3cqw; padding: 2.2cqw 3.8cqw 1.9cqw; }
	.title { position: absolute; left: 13.5%; top: 70%; margin: 0; font-size: 19cqw; line-height: 0.82; color: var(--cream); transform: rotate(-3deg); }
	.sub { position: absolute; left: 15.5%; top: 81%; margin: 0; font-size: 13cqw; line-height: 0.9; color: var(--cream); transform: rotate(-2deg); }
	.date { position: absolute; left: 14%; bottom: 3.5%; transform: rotate(-5deg); border-color: #7a1f47; color: #7a1f47; font-size: 5cqw; padding: 1.8cqw 2.8cqw 0.6cqw; }
	.heart { position: absolute; right: 19%; bottom: 4%; width: 14cqw; transform: rotate(12deg); filter: drop-shadow(0 2px 2px rgba(40, 22, 6, 0.4)); }

	/* ---------- the gift tag with the code ---------- */
	.tagwrap { position: relative; width: min(100%, 360px); margin-top: -6px; transform-origin: 70% 0; }
	.string { position: absolute; left: 0; right: 0; top: -14px; height: 50px; width: 100%; }
	.tag { position: relative; margin: 34px auto 0; width: 100%; padding: 22px 20px 18px 54px; clip-path: polygon(30px 0, 100% 0, 100% 100%, 30px 100%, 0 50%); transform: rotate(-2.5deg); color: #2a1f14; }
	.tagwrap { filter: drop-shadow(0 10px 14px rgba(6, 22, 16, 0.45)); }
	.eyelet { position: absolute; left: 22px; top: 50%; width: 14px; height: 14px; margin-top: -7px; border-radius: 50%; background: #2b5b4b; box-shadow: inset 0 2px 3px rgba(0, 0, 0, 0.55), 0 0 0 3px rgba(255, 248, 230, 0.7); }
	.to { margin: 0; font-size: 40px; line-height: 0.8; color: #2a1f14; }
	.how { display: block; margin-top: 6px; font-size: 13px; line-height: 1.4; }
	.row { margin-top: 12px; display: flex; gap: 8px; }
	.codefield { flex: 1; min-width: 0; height: 50px; padding: 0 12px; border: 0; border-radius: 6px; background: #fff8e8; box-shadow: inset 0 2px 4px rgba(60, 40, 10, 0.3); font-size: 22px; letter-spacing: 0.18em; text-transform: uppercase; color: #1e2230; }
	.codefield:focus { outline: 2px solid #2a1f14; outline-offset: 1px; }
	.tag .btn { height: 50px; padding: 0 18px; border-radius: 8px; }
	.err { margin: 10px 0 0; font-weight: 600; font-size: 14px; color: #7a1020; }
	.falling { animation: fall 0.95s cubic-bezier(0.55, 0, 0.8, 0.4) forwards; }
	@keyframes fall { 20% { transform: rotate(-6deg); } to { transform: translateY(70vh) rotate(24deg); opacity: 0; } }

	/* ---------- below the book ---------- */
	.actions { width: 100%; max-width: 380px; display: flex; flex-direction: column; align-items: center; margin-top: 30px; animation: rise 0.5s 0.25s both; transition: opacity 0.3s; }
	.actions.gone { opacity: 0; }
	@keyframes rise { from { opacity: 0; transform: translateY(10px); } }
	.status { margin: 0; font-size: 14px; color: var(--mint-text); text-align: center; line-height: 1.5; }
	.open { margin-top: 14px; width: 100%; }
	.links { margin-top: 16px; display: flex; gap: 22px; }
	.links a { color: #fbfaf6; font-weight: 500; font-size: 15px; }

	/* ---------- desk props, wide screens only ---------- */
	.props { display: none; }
	@media (min-width: 900px) {
		.props { display: block; position: absolute; inset: 0; pointer-events: none; z-index: 1; }
		.pen { position: absolute; left: calc(50% - 560px); top: 58%; width: 340px; height: auto; transform: rotate(-28deg); filter: drop-shadow(0 8px 6px rgba(4, 18, 13, 0.55)); }
		.roll { position: absolute; width: 120px; height: 120px; border-radius: 50%; box-shadow: 0 10px 18px rgba(4, 18, 13, 0.55), inset 0 0 0 1px rgba(0, 0, 0, 0.15); }
		.roll span { position: absolute; inset: 30px; border-radius: 50%; background: #e9dfc8; box-shadow: inset 0 3px 6px rgba(0, 0, 0, 0.35); }
		.roll.pink { right: calc(50% - 520px); top: 16%; background: rgba(232, 120, 146, 0.92) repeating-linear-gradient(45deg, rgba(255, 255, 255, 0.45) 0 5px, transparent 5px 11px); }
		.roll.mint { right: calc(50% - 470px); top: 33%; width: 96px; height: 96px; background: rgba(112, 196, 170, 0.95) radial-gradient(rgba(255, 255, 255, 0.75) 2px, transparent 2.5px) 0 0 / 10px 10px; }
		.roll.mint span { inset: 24px; }
		.loose { position: absolute; left: calc(50% - 470px); top: 14%; width: 150px; padding: 10px 10px 0; transform: rotate(-9deg); }
		.loose .blank { aspect-ratio: 1; background: linear-gradient(160deg, #3a3633, #191817); }
		.loose p { margin: 0; height: 42px; display: flex; align-items: center; justify-content: center; font-size: 26px; }
		.stage { padding-top: 5dvh; }
	}

	@media (prefers-reduced-motion: reduce) {
		.cover { transition: none; }
	}
</style>
