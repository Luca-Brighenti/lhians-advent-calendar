<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';

	// The cover does the unlocking, so the link lands on the sealed book.
	onMount(() => goto(`/?code=${encodeURIComponent(page.params.code ?? '')}`, { replaceState: true }));
</script>
