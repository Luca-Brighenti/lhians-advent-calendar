<script lang="ts">
	import Photo from './Photo.svelte';

	let {
		path,
		caption = '',
		alt = '',
		rotate = 0,
		width = '100%',
		tapes = ['pink', 'mint'],
		her = false,
		style = ''
	}: {
		path: string;
		caption?: string;
		alt?: string;
		rotate?: number;
		width?: string;
		tapes?: string[];
		her?: boolean;
		style?: string;
	} = $props();
</script>

<figure class="print" style="width: {width}; transform: rotate({rotate}deg); margin: 0; {style}">
	{#if tapes[0]}<span class="tape {tapes[0]}" style="left: -20px; top: -10px; transform: rotate(-30deg)" aria-hidden="true"></span>{/if}
	{#if tapes[1]}<span class="tape {tapes[1]}" style="right: -22px; top: -6px; transform: rotate(26deg)" aria-hidden="true"></span>{/if}
	<div class="photo"><Photo {path} alt={alt || caption} /></div>
	<figcaption class="cap" class:her style={her ? 'color: var(--her)' : ''}>{caption}</figcaption>
</figure>
