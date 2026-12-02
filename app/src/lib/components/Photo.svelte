<script lang="ts">
	import { photoUrl } from '#lib/api.ts';

	let {
		path,
		alt = '',
		focus = '',
		onsize
	}: { path: string; alt?: string; focus?: string; onsize?: (w: number, h: number) => void } = $props();
	let src = $state<string | null>(null);

	$effect(() => {
		let live = true;
		src = null;
		photoUrl(path).then((u: string) => live && (src = u)).catch(() => {});
		return () => (live = false);
	});
</script>

{#if src}
	<img
		{src}
		{alt}
		loading="lazy"
		decoding="async"
		style={focus ? `object-position: ${focus}` : undefined}
		onload={(e) => onsize?.((e.currentTarget as HTMLImageElement).naturalWidth, (e.currentTarget as HTMLImageElement).naturalHeight)}
	/>
{/if}
