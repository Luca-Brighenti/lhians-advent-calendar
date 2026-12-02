import type { Print, Shape } from './api.ts';

/** Where one print sits in the 12-column collage. mt is a top offset in % of the collage width. */
export type Slot = { col: string; row: number; mt: number; r: number; z: number };

const s = (col: string, row: number, mt: number, r: number, z = 1): Slot => ({ col, row, mt, r, z });

const single: Record<Shape, Slot> = {
	land: s('2 / 12', 1, 0, -2.5),
	tall: s('3 / 11', 1, 0, -2),
	strip: s('5 / 9', 1, 0, 2)
};

// Two prints: overlap at an edge, tilted against each other.
const pairs: Record<string, Slot[]> = {
	'land+land': [s('1 / 10', 1, 0, -3), s('6 / 13', 2, -16, 5, 2)],
	'tall+tall': [s('1 / 8', 1, 0, -4), s('7 / 13', 1, 16, 4, 2)],
	'land+tall': [s('1 / 9', 1, 0, -3), s('8 / 13', 1, 22, 4, 2)],
	'tall+land': [s('1 / 6', 1, 22, -4, 2), s('5 / 13', 1, 0, 3)],
	'land+strip': [s('1 / 10', 1, 14, -3), s('9 / 13', 1, 0, 5, 2)],
	'strip+land': [s('1 / 5', 1, 0, -5, 2), s('4 / 13', 1, 14, 3)],
	'tall+strip': [s('1 / 9', 1, 6, -3), s('9 / 13', 1, 0, 4, 2)],
	'strip+tall': [s('1 / 5', 1, 0, -4, 2), s('5 / 13', 1, 6, 3)],
	'strip+strip': [s('2 / 6', 1, 0, -3), s('7 / 11', 1, 10, 3, 2)]
};

const triples: Record<string, Slot[]> = {
	'land+land+land': [s('1 / 11', 1, 0, -2.5), s('7 / 13', 2, -6, 5, 2), s('1 / 7', 2, 14, -6, 3)],
	'tall+tall+tall': [s('1 / 8', 1, 0, -4), s('6 / 13', 1, 14, 4, 2), s('3 / 10', 2, -16, -2, 3)]
};

const third: Record<Shape, Slot> = {
	land: s('2 / 10', 2, -10, -3, 3),
	tall: s('3 / 9', 2, -12, -3, 3),
	strip: s('5 / 9', 2, -12, -3, 3)
};

export const shapeOf = (p: Print): Shape => (p.shape === 'tall' || p.shape === 'strip' ? p.shape : 'land');

/** Lay out up to three prints so they overlap like they were taped in by hand. */
export function arrange(photos: Print[]): Slot[] {
	const shapes = photos.slice(0, 3).map(shapeOf);
	const key = shapes.join('+');
	let slots: Slot[];
	if (shapes.length === 1) slots = [single[shapes[0]]];
	else if (shapes.length === 2) slots = pairs[key];
	else slots = triples[key] ?? [...pairs[`${shapes[0]}+${shapes[1]}`], third[shapes[2]]];
	// Manual overrides from the page content win.
	return slots.map((sl, i) => {
		const p = photos[i];
		return { ...sl, col: p.col ?? sl.col, mt: p.mt ?? sl.mt, r: p.rotate ?? sl.r };
	});
}
