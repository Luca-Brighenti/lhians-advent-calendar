import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Single-page app on GitHub Pages: every unknown path gets 404.html,
			// which is the app shell, so client-side routes work.
			adapter: adapter({ pages: '../dist', assets: '../dist', fallback: '404.html', strict: false })
		})
	]
});
