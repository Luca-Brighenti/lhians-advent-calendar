<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { join, friendlyError } from '#lib/api.ts';

	let error = $state('');

	onMount(async () => {
		try {
			await join(page.params.code ?? '');
			goto('/', { replaceState: true });
		} catch (e) {
			error = friendlyError(e);
		}
	});
</script>

<main class="shell" style="align-items: center; justify-content: center; text-align: center">
	{#if error}
		<p class="type" style="color: var(--mint-text)">{error}</p>
		<a class="btn light" href="/">Back to the cover</a>
	{:else}
		<p class="type" style="color: var(--mint-text)">Unlocking your book…</p>
	{/if}
</main>
