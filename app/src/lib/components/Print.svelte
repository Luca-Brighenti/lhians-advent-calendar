<script lang="ts">
	import Photo from './Photo.svelte';
	import type { Shape } from '#lib/api.ts';

	let {
		path,
		caption = '',
		alt = '',
		rotate = 0,
		width = '100%',
		tapes = ['pink', 'mint'],
		her = false,
		shape = 'land',
		focus = '',
		style = ''
	}: {
		path: string;
		caption?: string;
		alt?: string;
		rotate?: number;
		width?: string;
		tapes?: string[];
		her?: boolean;
		/** 'auto' picks land or tall from the photo itself (used for her uploads). */
		shape?: Shape | 'auto';
		focus?: string;
		style?: string;
	} = $props();

	let measured = $state<Shape | null>(null);
	const kind = $derived<Shape>(shape === 'auto' ? (measured ?? 'land') : shape);
	const label = $derived(alt || caption || 'photo');

	let dlg = $state<HTMLDialogElement>();
	let open = $state(false);

	function show() {
		open = true;
		dlg?.showModal();
	}
	function size(w: number, h: number) {
		if (shape === 'auto') measured = h > w * 1.1 ? 'tall' : 'land';
	}
</script>

<figure class="print {kind}" style="width: {width}; transform: rotate({rotate}deg); margin: 0; {style}">
	{#if kind === 'strip'}
		{#if tapes[0]}<span class="tape {tapes[0]} striptape" aria-hidden="true"></span>{/if}
	{:else}
		{#if tapes[0]}<span class="tape {tapes[0]}" style="left: -20px; top: -10px; transform: rotate(-30deg)" aria-hidden="true"></span>{/if}
		{#if tapes[1]}<span class="tape {tapes[1]}" style="right: -22px; top: -6px; transform: rotate(26deg)" aria-hidden="true"></span>{/if}
	{/if}
	<button class="photo zoom" type="button" onclick={show} aria-label="Look closer: {label}">
		<Photo {path} alt={alt || caption} {focus} onsize={size} />
	</button>
	<figcaption class="cap" class:her style={her ? 'color: var(--her)' : ''}>{caption}</figcaption>
</figure>

<!-- Full-screen view. Lives in the top layer, so the print's tilt doesn't affect it. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dlg} class="lightbox {kind}" aria-label={label} onclose={() => (open = false)} onclick={() => dlg?.close()}>
	{#if open}
		<div class="frame"><Photo {path} alt={alt || caption} /></div>
		{#if caption}<p class="hand lbcap" class:her>{caption}</p>{/if}
		<button class="btn light close" type="button" onclick={() => dlg?.close()}>Close</button>
	{/if}
</dialog>

<style>
	.zoom { display: block; width: 100%; padding: 0; border: 0; cursor: zoom-in; font: inherit; color: inherit; }
	.zoom:focus-visible { outline: 3px solid var(--pen); outline-offset: 3px; }

	.striptape { left: 50%; top: -12px; width: 66px; transform: translateX(-50%) rotate(-5deg); z-index: 2; }

	.lightbox { max-width: 96vw; max-height: 96dvh; padding: 0; border: 0; background: transparent; overflow: visible; }
	.lightbox[open] { display: flex; flex-direction: column; align-items: center; gap: 10px; animation: lift 0.22s cubic-bezier(0.2, 0.9, 0.3, 1.15); }
	.lightbox::backdrop { background: rgba(8, 22, 16, 0.88); backdrop-filter: blur(3px); }
	.frame { background: var(--print); padding: 10px 10px 12px; box-shadow: 0 18px 40px rgba(0, 0, 0, 0.5); line-height: 0; }
	.lightbox.strip .frame { background: transparent; padding: 0; }
	.frame :global(img) { display: block; max-width: calc(96vw - 20px); max-height: 74dvh; width: auto; height: auto; object-fit: contain; }
	.lightbox.strip .frame :global(img) { max-height: 84dvh; }
	.lbcap { margin: 0; font-size: 30px; line-height: 1; color: #f6f1e6; text-align: center; }
	.lbcap.her { color: #f2a8c6; }
	.close { min-height: 40px; padding: 0 18px; font-size: 14px; }
	@keyframes lift { from { opacity: 0; transform: translateY(12px) scale(0.97); } to { opacity: 1; transform: none; } }
</style>
