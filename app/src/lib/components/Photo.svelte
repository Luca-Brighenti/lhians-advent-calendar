<script lang="ts">
	import { photoUrl } from '#lib/api.ts';

	let { path, alt = '' }: { path: string; alt?: string } = $props();
	let src = $state<string | null>(null);

	$effect(() => {
		let live = true;
		src = null;
		photoUrl(path).then((u: string) => live && (src = u)).catch(() => {});
		return () => (live = false);
	});
</script>

{#if src}
	<img {src} {alt} loading="lazy" decoding="async" />
{/if}
