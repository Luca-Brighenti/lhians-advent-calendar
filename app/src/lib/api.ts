import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.ts';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
	auth: { persistSession: true, autoRefreshToken: true, storageKey: 'lhian-scrapbook-2026' }
});

export type Role = 'player' | 'admin' | null;

export type Stage =
	| { kind: 'text' | 'tap'; prompt?: string; image?: string; hint?: string; placeholder?: string }
	| { kind: 'choice'; prompt?: string; image?: string; options: string[]; hint?: string }
	| { kind: 'gps'; prompt?: string; image?: string; place?: string; hint?: string }
	| { kind: 'photo'; prompt?: string; hint?: string }
	| { kind: 'open'; prompt?: string; button?: string };

/** land: 4:3 print · tall: 3:4 portrait print · strip: photo-booth strip shown whole. */
export type Shape = 'land' | 'tall' | 'strip';

export type Print = {
	path: string;
	caption?: string;
	alt?: string;
	shape?: Shape;
	/** CSS object-position, e.g. "50% 30%", to choose what the crop keeps. */
	focus?: string;
	/** Optional manual placement: grid columns ("1 / 8"), top offset in % of the page width, tilt in degrees. */
	col?: string;
	mt?: number;
	rotate?: number;
};

export type PageContent = {
	note?: string;
	photos?: Print[];
	stages?: Stage[];
	draft?: boolean;
};

export type Reward = { gift?: string; note?: string; files?: { label: string; path: string }[] };

export type Page = {
	n: number;
	opens_on: string;
	title: string;
	page: PageContent;
	stages: number;
	done: number;
	reward: Reward | null;
	notes: { caption: string | null; stickers: unknown[]; photo_path: string | null } | null;
};

export type BookEntry = {
	n: number;
	opens_on: string;
	open: boolean;
	title: string | null;
	cover: string | null;
	stages: number;
	done: number;
};

let ready: Promise<void> | null = null;

/** Every visitor gets an anonymous session; membership comes from an invite code. */
export function ensureSession(): Promise<void> {
	if (!ready) {
		ready = (async () => {
			const { data } = await sb.auth.getSession();
			if (!data.session) {
				const { error } = await sb.auth.signInAnonymously();
				if (error) throw error;
			}
		})();
		ready.catch(() => (ready = null));
	}
	return ready;
}

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
	await ensureSession();
	const { data, error } = await sb.rpc(fn, args);
	if (error) throw new Error(error.message);
	return data as T;
}

export const whoami = () => rpc<Role>('whoami');
export const join = (code: string) => rpc<Role>('join_book', { code });
export const book = () => rpc<BookEntry[]>('book');
export const getPage = (n: number) => rpc<Page>('get_page', { p_day: n });
export const submit = (n: number, payload: Record<string, unknown>) =>
	rpc<{ ok: boolean; done: number; stages: number; metres: number | null; reward: Reward | null }>(
		'submit',
		{ p_day: n, p_payload: payload }
	);
export const saveNote = (n: number, caption: string, stickers: unknown[] = []) =>
	rpc<void>('save_note', { p_day: n, p_caption: caption, p_stickers: stickers });
export const adminOverview = () => rpc<any>('admin_overview');
export const adminPutDay = (d: {
	n: number;
	opens_on: string;
	title: string;
	page: unknown;
	checks: unknown;
	reward: unknown;
}) =>
	rpc<void>('admin_put_day', {
		p_n: d.n,
		p_opens_on: d.opens_on,
		p_title: d.title,
		p_page: d.page,
		p_checks: d.checks,
		p_reward: d.reward
	});
export const adminResetDay = (n: number) => rpc<void>('admin_reset_day', { p_n: n });

// ---------------------------------------------------------------- photos

const urlCache = new Map<string, Promise<string>>();

/** "book/2/aqua.jpg" or "her/6/x.jpg" → a signed URL, cached for the session. */
export function photoUrl(path: string): Promise<string> {
	if (!urlCache.has(path)) {
		const [bucket, ...rest] = path.split('/');
		const p = ensureSession().then(async () => {
			const { data, error } = await sb.storage.from(bucket).createSignedUrl(rest.join('/'), 60 * 60 * 6);
			if (error) throw error;
			return data.signedUrl;
		});
		p.catch(() => urlCache.delete(path));
		urlCache.set(path, p);
	}
	return urlCache.get(path)!;
}

/** Shrinks a phone photo to at most 1600px and uploads it. Returns the storage path. */
export async function uploadPhoto(bucket: 'her' | 'book', folder: string, file: File): Promise<string> {
	await ensureSession();
	const blob = await shrink(file, 1600, 0.85);
	const name = `${folder}/${crypto.randomUUID()}.jpg`;
	const { error } = await sb.storage.from(bucket).upload(name, blob, {
		contentType: 'image/jpeg',
		upsert: false
	});
	if (error) throw error;
	return `${bucket}/${name}`;
}

async function shrink(file: File, max: number, quality: number): Promise<Blob> {
	const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
	const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
	const c = document.createElement('canvas');
	c.width = Math.round(bmp.width * scale);
	c.height = Math.round(bmp.height * scale);
	c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
	return await new Promise((res, rej) =>
		c.toBlob((b) => (b ? res(b) : rej(new Error('Could not read that photo'))), 'image/jpeg', quality)
	);
}

// ---------------------------------------------------------------- dates

const WD = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MO = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function stampDate(iso: string): string {
	const [y, m, d] = iso.split('-').map(Number);
	const dt = new Date(Date.UTC(y, m - 1, d, 12));
	return `${WD[dt.getUTCDay()]} ${d} ${MO[m - 1]}`;
}

export function longDate(iso: string): string {
	const [y, m, d] = iso.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-AU', {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		timeZone: 'UTC'
	});
}

export function friendlyError(e: unknown): string {
	const m = e instanceof Error ? e.message : String(e);
	if (m.includes('not_open_yet')) return "This page isn't open yet.";
	if (m.includes('not_a_member')) return 'This book needs your code first.';
	if (m.includes('bad_code')) return "That code doesn't match. Check the card and try again.";
	if (m.includes('Failed to fetch') || m.includes('NetworkError')) return "Can't reach the book right now. Check your connection and try again.";
	return 'Something went wrong. Try again in a moment.';
}
