<script lang="ts">
	let { label, prev = null, next = null }: { label: string; prev?: string | null; next?: string | null } = $props();
</script>

<nav class="bar" aria-label="Book navigation">
	<a href="/book" class="ico" aria-label="Every page">
		<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>
	</a>
	<span class="type lbl">{label}</span>
	<span class="pair">
		{#if prev}
			<a href={prev} class="ico" aria-label="Previous page"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg></a>
		{:else}<span class="ico off" aria-hidden="true"></span>{/if}
		{#if next}
			<a href={next} class="ico" aria-label="Next page"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg></a>
		{:else}<span class="ico off" aria-hidden="true"></span>{/if}
	</span>
</nav>

<style>
	.bar { height: 44px; margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between; color: #f2f6f3; }
	.lbl { font-size: 15px; letter-spacing: 0.04em; padding-top: 3px; }
	.pair { display: flex; }
	.ico { width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; color: #f2f6f3; }
</style>
