<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { whoami, adminOverview, adminPutDay, adminResetDay, uploadPhoto, friendlyError } from '#lib/api.ts';

	let data = $state<any>(null);
	let error = $state('');
	let sel = $state(1);
	let form = $state({ opens_on: '', title: '', page: '', checks: '', reward: '' });
	let status = $state('');
	let folder = $state('cover');
	let uploaded = $state<string[]>([]);

	onMount(async () => {
		try {
			if ((await whoami()) !== 'admin') return goto('/', { replaceState: true });
			await refresh();
			pick(1);
		} catch (e) {
			error = friendlyError(e);
		}
	});

	async function refresh() {
		data = await adminOverview();
	}

	function pick(n: number) {
		sel = n;
		const d = data?.days?.find((x: any) => x.n === n);
		form = {
			opens_on: d?.opens_on ?? `2026-12-${String(n).padStart(2, '0')}`,
			title: d?.title ?? '',
			page: JSON.stringify(d?.page ?? { draft: true }, null, 2),
			checks: JSON.stringify(d?.checks ?? [], null, 2),
			reward: JSON.stringify(d?.reward ?? {}, null, 2)
		};
		status = '';
	}

	async function save() {
		try {
			await adminPutDay({
				n: sel,
				opens_on: form.opens_on,
				title: form.title,
				page: JSON.parse(form.page),
				checks: JSON.parse(form.checks),
				reward: JSON.parse(form.reward)
			});
			await refresh();
			status = `Saved page ${sel}.`;
		} catch (e) {
			status = e instanceof SyntaxError ? `That isn't valid JSON: ${e.message}` : friendlyError(e);
		}
	}

	async function reset() {
		await adminResetDay(sel);
		await refresh();
		status = `Cleared her progress on page ${sel}.`;
	}

	async function upload(ev: Event) {
		const files = Array.from((ev.currentTarget as HTMLInputElement).files ?? []);
		for (const f of files) {
			try {
				uploaded = [await uploadPhoto('book', folder, f), ...uploaded];
			} catch (e) {
				status = friendlyError(e);
			}
		}
	}

	const doneOf = (n: number) => (data?.progress ?? []).filter((p: any) => p.day === n).length;
</script>

<svelte:head><title>Studio · Lhian's scrapbook</title></svelte:head>

<main class="studio">
	<header><h1 class="hand">studio</h1><a href="/">Back to the cover</a></header>
	{#if error}<p class="feedback bad">{error}</p>{/if}

	{#if data}
		<section>
			<h2>Pages</h2>
			<ol class="days">
				{#each Array(25) as _, i}
					{@const n = i + 1}
					{@const d = data.days?.find((x: any) => x.n === n)}
					<li>
						<button type="button" class:on={sel === n} onclick={() => pick(n)}>
							<b>{n}</b>
							<span>{d ? d.title || '(untitled)' : '(empty)'}</span>
							<small>{d ? `${doneOf(n)}/${d.checks.length}` : ''}{d?.page?.draft ? ' draft' : ''}</small>
						</button>
					</li>
				{/each}
			</ol>
		</section>

		<section class="editor">
			<h2>Page {sel} <a href="/page/{sel}">preview</a></h2>
			<label>Opens on <input class="field" type="date" bind:value={form.opens_on} /></label>
			<label>Title <input class="field" bind:value={form.title} /></label>
			<label>Page (note, photos, stages) <textarea rows="12" bind:value={form.page}></textarea></label>
			<label>Checks (the answers; never sent to her) <textarea rows="8" bind:value={form.checks}></textarea></label>
			<label>Reward (gift line, note, files) <textarea rows="5" bind:value={form.reward}></textarea></label>
			<div class="actions">
				<button class="btn" type="button" onclick={save}>Save page {sel}</button>
				<button class="btn ghost" type="button" onclick={reset}>Clear her progress</button>
			</div>
			{#if status}<p class="feedback">{status}</p>{/if}
		</section>

		<section>
			<h2>Photos</h2>
			<label>Folder <input class="field" bind:value={folder} /></label>
			<input type="file" accept="image/*" multiple onchange={upload} />
			<ul class="paths">{#each uploaded as p}<li><code>{p}</code></li>{/each}</ul>
		</section>

		<section>
			<h2>Her last attempts</h2>
			<ul class="paths">
				{#each data.attempts as a}
					<li>{new Date(a.at).toLocaleString('en-AU')} · page {a.day} clue {a.stage + 1} · {a.ok ? 'right' : 'wrong'} · <code>{a.guess ?? ''}</code></li>
				{/each}
			</ul>
		</section>
	{/if}
</main>

<style>
	.studio { max-width: 760px; margin: 0 auto; padding: 18px 16px 60px; color: var(--ink); background: var(--paper); min-height: 100dvh; }
	header { display: flex; align-items: baseline; justify-content: space-between; }
	h1 { margin: 0; font-size: 56px; }
	h2 { margin: 26px 0 10px; font-size: 18px; }
	h2 a { font-size: 14px; font-weight: 500; margin-left: 10px; }
	.days { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 6px; }
	.days button { width: 100%; text-align: left; padding: 8px 10px; border-radius: 10px; border: 1px solid #ddd5c4; background: #fff; display: grid; gap: 2px; cursor: pointer; }
	.days button.on { border-color: var(--pen); box-shadow: 0 0 0 2px var(--pen) inset; }
	.days span { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.days small { color: var(--muted); }
	.editor label, section > label { display: grid; gap: 4px; margin-top: 10px; font-size: 14px; font-weight: 600; }
	textarea { width: 100%; font-family: ui-monospace, monospace; font-size: 13px; padding: 10px; border-radius: 10px; border: 1px solid #d8d0bf; background: #fffdf8; }
	.actions { display: flex; gap: 10px; margin-top: 12px; flex-wrap: wrap; }
	.paths { font-size: 13px; padding-left: 18px; }
</style>
