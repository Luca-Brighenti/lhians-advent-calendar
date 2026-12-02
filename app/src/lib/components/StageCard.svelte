<script lang="ts">
	import { submit, uploadPhoto, friendlyError, type Stage, type Reward } from '#lib/api.ts';
	import Photo from './Photo.svelte';

	let {
		n,
		stage,
		index,
		total,
		onprogress
	}: {
		n: number;
		stage: Stage;
		index: number;
		total: number;
		onprogress: (done: number, reward: Reward | null) => void;
	} = $props();

	let answer = $state('');
	let choice = $state<number | null>(null);
	let busy = $state(false);
	let msg = $state('');
	let bad = $state(false);
	let showHint = $state(false);
	let metres = $state<number | null>(null);
	let shaking = $state(false);
	let nfcState = $state<'idle' | 'scanning' | 'unsupported'>('idle');
	let fileInput = $state<HTMLInputElement>();

	const hasNfc = typeof window !== 'undefined' && 'NDEFReader' in window;

	function distanceText(m: number) {
		return m >= 1000 ? `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} km away` : `${Math.max(1, Math.round(m))} m away`;
	}

	async function send(payload: Record<string, unknown>) {
		busy = true;
		msg = '';
		try {
			const r = await submit(n, payload);
			if (r.metres != null) metres = r.metres;
			if (r.ok) {
				bad = false;
				answer = '';
				choice = null;
				showHint = false;
				onprogress(r.done, r.reward);
			} else {
				bad = true;
				msg = stage.kind === 'gps' ? 'Not there yet. Keep going.' : 'Not quite. Try again.';
				shaking = false;
				requestAnimationFrame(() => (shaking = true));
			}
		} catch (e) {
			bad = true;
			msg = friendlyError(e);
		} finally {
			busy = false;
		}
	}

	function checkIn() {
		if (!('geolocation' in navigator)) {
			bad = true;
			msg = "This phone can't share its location.";
			return;
		}
		busy = true;
		msg = 'Finding you…';
		bad = false;
		navigator.geolocation.getCurrentPosition(
			(p) => send({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
			(err) => {
				busy = false;
				bad = true;
				msg = err.code === 1 ? 'Allow location for this site in Chrome, then try again.' : "Couldn't get a GPS fix. Step outside and try again.";
			},
			{ enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
		);
	}

	async function scanTag() {
		try {
			// @ts-expect-error Web NFC is Chrome-on-Android only.
			const reader = new NDEFReader();
			await reader.scan();
			nfcState = 'scanning';
			msg = 'Hold the top of your phone against the tag.';
			bad = false;
			reader.onreading = (ev: any) => {
				const dec = new TextDecoder();
				let found = '';
				for (const rec of ev.message.records) {
					const s = dec.decode(rec.data);
					found = rec.recordType === 'url' ? (s.split('/').filter(Boolean).pop() ?? s) : s;
				}
				nfcState = 'idle';
				send({ answer: found });
			};
		} catch {
			nfcState = 'unsupported';
			msg = 'Tapping didn’t work. Type the code printed on the tag instead.';
		}
	}

	async function onPhoto(ev: Event) {
		const file = (ev.currentTarget as HTMLInputElement).files?.[0];
		if (!file) return;
		busy = true;
		msg = 'Taping it in…';
		bad = false;
		try {
			const path = await uploadPhoto('her', String(n), file);
			await send({ path });
		} catch (e) {
			busy = false;
			bad = true;
			msg = friendlyError(e);
		}
	}
</script>

<section class="stage" aria-label="Clue {index + 1} of {total}">
	{#if total > 1}
		<div class="pips" aria-hidden="true">
			{#each Array(total) as _, i}<span class:on={i < index} class:now={i === index}></span>{/each}
			<span class="type of">clue {index + 1} of {total}</span>
		</div>
	{/if}

	{#if stage.kind !== 'photo' && stage.kind !== 'open' && stage.image}
		<figure class="print clue" style="transform: rotate(1.6deg)">
			<span class="tape yellow" style="left: 34%; top: -12px; transform: rotate(-3deg)" aria-hidden="true"></span>
			<div class="photo"><Photo path={stage.image} alt="Clue photo" /></div>
			<figcaption class="cap">{stage.prompt ?? ''}</figcaption>
		</figure>
	{:else if stage.prompt}
		<p class="hand prompt">{@html stage.prompt}</p>
	{/if}

	{#if stage.kind === 'text' || (stage.kind === 'tap' && nfcState === 'unsupported') || (stage.kind === 'tap' && !hasNfc)}
		<form class="row" class:shake={shaking} onsubmit={(e) => { e.preventDefault(); if (answer.trim()) send({ answer }); }}>
			<input class="field" bind:value={answer} placeholder={('placeholder' in stage && stage.placeholder) || 'Your answer'} aria-label="Your answer" autocomplete="off" autocapitalize="off" spellcheck="false" />
			<button class="btn" disabled={busy || !answer.trim()}>Check</button>
		</form>
	{/if}

	{#if stage.kind === 'tap' && hasNfc && nfcState !== 'unsupported'}
		<button class="btn wide" type="button" onclick={scanTag} disabled={busy || nfcState === 'scanning'}>
			{nfcState === 'scanning' ? 'Waiting for the tag…' : 'Tap the tag on your gift'}
		</button>
	{/if}

	{#if stage.kind === 'choice'}
		<div class="options" class:shake={shaking} role="radiogroup" aria-label="Answers">
			{#each stage.options as opt, i}
				<label class="opt" class:picked={choice === i}>
					<input type="radio" name="opt-{n}-{index}" value={i} bind:group={choice} />
					<span>{opt}</span>
				</label>
			{/each}
		</div>
		<button class="btn wide" type="button" disabled={busy || choice === null} onclick={() => send({ answer: String(choice) })}>Check</button>
	{/if}

	{#if stage.kind === 'gps'}
		<div class="ticket type" class:shake={shaking}>
			<div class="stub"><span class="small">CLUE</span><span class="frac">{index + 1}/{total}</span></div>
			<div class="body">
				<div class="dist">{metres != null ? distanceText(metres) : (stage.place ?? 'Somewhere out there')}</div>
				<div class="small">Check in when you think you're standing on it.</div>
			</div>
		</div>
		<button class="btn wide" type="button" onclick={checkIn} disabled={busy}>I'm here: check in</button>
	{/if}

	{#if stage.kind === 'photo'}
		<input bind:this={fileInput} type="file" accept="image/*" capture="environment" onchange={onPhoto} hidden />
		<button class="btn wide" type="button" onclick={() => fileInput?.click()} disabled={busy}>Take or choose a photo</button>
	{/if}

	{#if stage.kind === 'open'}
		<button class="btn wide" type="button" onclick={() => send({})} disabled={busy}>{stage.button ?? 'Open it'}</button>
	{/if}

	<p class="feedback" class:bad={bad && !!msg} class:quiet={!bad} role="status">{msg}</p>

	{#if 'hint' in stage && stage.hint}
		{#if showHint}
			<p class="hint hand">{stage.hint}</p>
		{:else}
			<button class="linkish" type="button" onclick={() => (showHint = true)}>Show a hint</button>
		{/if}
	{/if}
</section>

<style>
	.stage { margin-top: 18px; }
	.pips { display: flex; align-items: center; gap: 6px; margin-bottom: 10px; }
	.pips span:not(.of) { width: 10px; height: 10px; border-radius: 50%; border: 1.5px solid #9aa0b4; }
	.pips span.on { background: var(--pen); border-color: var(--pen); }
	.pips span.now { border-color: var(--pen); border-width: 2px; }
	.pips .of { margin-left: 6px; font-size: 12px; color: var(--muted); }
	.prompt { margin: 0 0 12px; font-size: 27px; line-height: 1; }
	.prompt :global(.big) { display: block; margin-top: 8px; font-family: var(--type); font-size: 21px; letter-spacing: 0.08em; color: var(--ink); }
	.clue { width: min(240px, 78%); margin: 4px auto 16px; padding: 10px 10px 0; }
	.row { display: flex; gap: 8px; }
	.row .field { flex: 1; min-width: 0; }
	.wide { width: 100%; margin-top: 12px; }
	.options { display: grid; gap: 8px; }
	.opt { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: 12px; border: 2px solid #e2d8c6; background: #fffdf8; cursor: pointer; }
	.opt.picked { border-color: var(--pen); }
	.opt input { margin-top: 4px; accent-color: var(--pen); }
	.ticket { display: flex; transform: rotate(-1deg); background: #f1dfa8 linear-gradient(180deg, rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0) 30%); border-radius: 5px; box-shadow: 0 1px 1px rgba(0, 0, 0, 0.14), 0 6px 12px rgba(24, 16, 6, 0.2); color: #3a2c10; }
	.stub { width: 70px; padding: 12px 6px 8px; border-right: 2px dashed rgba(58, 44, 16, 0.45); text-align: center; display: flex; flex-direction: column; gap: 4px; }
	.frac { font-size: 26px; }
	.body { flex: 1; padding: 11px 14px 8px; }
	.dist { font-size: 26px; line-height: 1.1; }
	.small { font-size: 12px; letter-spacing: 0.04em; line-height: 1.35; }
	.feedback.quiet { color: var(--muted); }
	.hint { margin: 4px 0 0; font-size: 25px; line-height: 1; color: var(--her); }
	.linkish { padding: 0; border: 0; background: none; color: var(--muted); text-decoration: underline; text-underline-offset: 4px; cursor: pointer; font-size: 15px; }
</style>
