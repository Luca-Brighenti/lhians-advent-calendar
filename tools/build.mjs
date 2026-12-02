// Builds days.js from a PRIVATE content file that must never be committed.
//   node tools/build.mjs ../advent-private/days.mjs days.js
//
// What ends up public in days.js:
//   - titles, intros, prompts, hints and quiz options (she needs these to play)
//   - salted hashes of accepted answers (to check what she types)
//   - each day's reward + letter, AES-GCM encrypted with a key that only the
//     correct answers produce. Reading the page source gives nothing away.
//
// The build is deterministic (everything derives from cfg.secret), so
// rebuilding doesn't invalidate progress she has already saved.

import { webcrypto as crypto, createHmac } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [, , srcArg, outArg = 'days.js'] = process.argv;
if (!srcArg) {
  console.error('Usage: node tools/build.mjs <private/days.mjs> [out/days.js]');
  process.exit(1);
}

const cfg = (await import(pathToFileURL(path.resolve(srcArg)).href)).default;
const enc = new TextEncoder();
const b64 = (u8) => Buffer.from(u8).toString('base64');

// Must match norm() in app.js exactly.
export function norm(s) {
  return String(s ?? '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9./]/g, '');
}

if (!cfg.secret || cfg.secret.length < 16) throw new Error('cfg.secret must be a long random string');
const hmac = (label) => createHmac('sha256', cfg.secret).update(label).digest();
const sha = async (str) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(str)));
const aesKey = (raw, usage) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [usage]);
async function encrypt(rawKey, iv, bytes) {
  const key = await aesKey(rawKey, 'encrypt');
  return new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
}

// ---- the message the bulbs spell -------------------------------------------
const words = cfg.phrase.toUpperCase().split(/\s+/).map((w) => w.replace(/[^A-Z]/g, '')).filter(Boolean);
const letters = words.join('');
if (letters.length !== 25) {
  throw new Error(`phrase must have exactly 25 letters (has ${letters.length}): "${cfg.phrase}"`);
}
const shape = words.map((w) => w.length);

// Which bulb (slot) each day lights. Seeded shuffle so it is stable between builds.
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(cfg.seed ?? 2026);
const dayForSlot = Array.from({ length: 25 }, (_, i) => i + 1);
for (let i = dayForSlot.length - 1; i > 0; i--) {
  const j = Math.floor(rand() * (i + 1));
  [dayForSlot[i], dayForSlot[j]] = [dayForSlot[j], dayForSlot[i]];
}
const slotForDay = {};
dayForSlot.forEach((d, slot) => { slotForDay[d] = slot; });

// ---- days -------------------------------------------------------------------
const out = {
  year: cfg.year ?? 2026,
  shape,
  dayForSlot,
  preview: b64(await sha('p|' + cfg.previewKey)),
  days: {},
};

for (let d = 1; d <= 25; d++) {
  const day = cfg.days?.[d];
  if (!day) { out.days[d] = null; continue; }
  if (!day.stages?.length) throw new Error(`day ${d} needs at least one stage`);

  const secrets = [];
  const stages = [];
  for (const [i, st] of day.stages.entries()) {
    const S = hmac(`S|${d}|${i}`);
    secrets.push(S);
    const salt = b64(hmac(`salt|${d}|${i}`).subarray(0, 12));

    let accepted;
    if (st.options) {
      if (!Number.isInteger(st.answer)) throw new Error(`day ${d} stage ${i + 1}: quiz needs a numeric "answer" index`);
      accepted = [String(st.answer)];
    } else {
      accepted = [...new Set((st.answers ?? []).map(norm).filter(Boolean))];
      if (!accepted.length) throw new Error(`day ${d} stage ${i + 1}: needs "answers"`);
    }

    const v = [];
    for (const a of accepted) {
      const check = b64(await sha('h|' + salt + a));
      const keyRaw = await sha('k|' + salt + a);
      const iv = hmac(`iv|${d}|${i}|${a}`).subarray(0, 12);
      v.push({ c: check, iv: b64(iv), w: b64(await encrypt(keyRaw, iv, S)) });
    }
    // Shuffle variants so their order says nothing.
    v.sort((x, y) => (x.c < y.c ? -1 : 1));

    stages.push({
      prompt: st.prompt ?? '',
      ...(st.image ? { image: st.image, alt: st.alt ?? '' } : {}),
      ...(st.options ? { options: st.options } : {}),
      ...(st.hint ? { hint: st.hint } : {}),
      ...(st.placeholder ? { placeholder: st.placeholder } : {}),
      salt,
      v,
    });
  }

  const reward = {
    letter: letters[slotForDay[d]],
    html: day.reward ?? '',
    gift: day.gift ?? `Gift ${d} is yours. It's the one tagged ${d}.`,
    files: day.files ?? [],
  };
  const rewardBytes = enc.encode(JSON.stringify(reward));
  const rewardKey = await sha(secrets.map((s) => b64(s)).join('|'));
  const rewardIv = hmac(`riv|${d}|${b64(await sha(JSON.stringify(reward)))}`).subarray(0, 12);

  out.days[d] = {
    title: day.title,
    intro: day.intro ?? '',
    stages,
    reward: { iv: b64(rewardIv), ct: b64(await encrypt(rewardKey, rewardIv, rewardBytes)) },
  };
}

const banner = `// Generated by tools/build.mjs — do not edit by hand.\n`;
writeFileSync(outArg, banner + 'window.ADVENT = ' + JSON.stringify(out, null, 1) + ';\n');

const written = Object.entries(out.days).filter(([, v]) => v).map(([d]) => d);
console.log(`Wrote ${outArg}`);
console.log(`Message: ${words.join(' ')}  (shape ${shape.join('-')})`);
console.log(`Days with content: ${written.join(', ') || 'none'}`);
console.log('Letter each day reveals:');
console.log(Array.from({ length: 25 }, (_, i) => `${i + 1}:${letters[slotForDay[i + 1]]}`).join('  '));
