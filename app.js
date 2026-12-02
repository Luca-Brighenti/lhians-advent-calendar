(() => {
  'use strict';

  const A = window.ADVENT;
  const TZ = 'Australia/Sydney';
  const BASE_KEY = `lhian-advent-${A.year}`;
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const $ = (id) => document.getElementById(id);
  const board = $('board');
  const tag = $('tag');
  const tagBody = $('tag-body');

  // ---------- small helpers ----------

  const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const toB64 = (u8) => btoa(String.fromCharCode(...u8));
  const sha = async (str) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(str)));
  const shaB64 = async (str) => toB64(await sha(str));

  // Must match norm() in tools/build.mjs exactly.
  function norm(s) {
    return String(s ?? '')
      .normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/&/g, 'and')
      .replace(/[^a-z0-9./]/g, '');
  }

  async function aesDecrypt(rawKey, ivB64, ctB64) {
    const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(ivB64) }, key, fromB64(ctB64)));
  }

  let toastTimer;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('is-shown');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-shown'), 3200);
  }

  // ---------- time ----------

  const params = new URLSearchParams(location.search);
  let preview = false;
  let previewDate = null;

  function sydneyToday() {
    // en-CA gives YYYY-MM-DD
    return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  const today = () => previewDate || sydneyToday();
  const dayKey = (d) => `${A.year}-12-${String(d).padStart(2, '0')}`;
  const isOpen = (d) => (preview && !previewDate) || dayKey(d) <= today();

  function openDateLabel(d) {
    const dt = new Date(Date.UTC(A.year, 11, d, 12));
    return dt.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  }

  // ---------- saved progress ----------

  let storeKey = BASE_KEY;
  let state = { stages: {}, solved: {} };

  function load() {
    try {
      const raw = localStorage.getItem(storeKey);
      if (raw) {
        const s = JSON.parse(raw);
        state = { stages: s.stages || {}, solved: s.solved || {} };
      }
    } catch (_) { /* private mode etc. — play without saving */ }
  }
  function save() {
    try { localStorage.setItem(storeKey, JSON.stringify(state)); } catch (_) {}
  }

  // ---------- answer checking ----------

  async function tryStage(stage, input) {
    const n = norm(input);
    if (!n) return null;
    const check = await shaB64('h|' + stage.salt + n);
    const hit = stage.v.find((v) => v.c === check);
    if (!hit) return null;
    const keyRaw = await sha('k|' + stage.salt + n);
    return toB64(await aesDecrypt(keyRaw, hit.iv, hit.w));
  }

  async function unlockReward(day, secrets) {
    const rewardKey = await sha(secrets.join('|'));
    const bytes = await aesDecrypt(rewardKey, A.days[day].reward.iv, A.days[day].reward.ct);
    return JSON.parse(dec.decode(bytes));
  }

  // ---------- the string of lights ----------

  const bulbSvg = `
    <svg viewBox="0 0 44 66" aria-hidden="true" focusable="false">
      <rect class="socket" x="16.5" y="1" width="11" height="13" rx="2.5"/>
      <path class="glass" d="M22 13.5C34.5 13.5 37.5 30 33.2 42.5 30.2 51.5 25 59.5 22 63.5 19 59.5 13.8 51.5 10.8 42.5 6.5 30 9.5 13.5 22 13.5Z"/>
      <ellipse class="shine" cx="16" cy="28" rx="2.6" ry="7" transform="rotate(-14 16 28)"/>
    </svg>
    <span class="label"></span>`;

  function wireSvg(n) {
    const W = n * 44;
    let d = `M0 3 Q11 10 22 8`;
    for (let i = 1; i < n; i++) {
      const x0 = 44 * (i - 1) + 22;
      const x1 = 44 * i + 22;
      d += ` Q${(x0 + x1) / 2} 17 ${x1} 8`;
    }
    d += ` Q${W - 11} 10 ${W} 3`;
    return `<svg class="wire" viewBox="0 0 ${W} 22" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" vector-effect="non-scaling-stroke"/></svg>`;
  }

  const bulbs = {}; // day -> button

  function buildBoard() {
    board.innerHTML = '';
    let slot = 0;
    for (const len of A.shape) {
      const strand = document.createElement('div');
      strand.className = 'strand';
      strand.innerHTML = wireSvg(len);
      for (let i = 0; i < len; i++, slot++) {
        const day = A.dayForSlot[slot];
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'bulb';
        b.dataset.day = day;
        b.dataset.hue = slot % 5;
        b.innerHTML = bulbSvg;
        b.addEventListener('click', () => openDoor(day));
        strand.appendChild(b);
        bulbs[day] = b;
      }
      board.appendChild(strand);
    }
  }

  function latestOpenDay() {
    let latest = 0;
    for (let d = 1; d <= 25; d++) if (isOpen(d)) latest = d;
    return latest;
  }

  function paint() {
    const latest = latestOpenDay();
    let lit = 0;
    for (let d = 1; d <= 25; d++) {
      const b = bulbs[d];
      const solved = state.solved[d];
      const open = isOpen(d);
      b.classList.toggle('is-lit', !!solved);
      b.classList.toggle('is-open', open && !solved);
      b.classList.toggle('is-today', open && !solved && d === latest);
      b.querySelector('.label').textContent = solved ? solved.letter : d;
      b.setAttribute('aria-label',
        solved ? `Door ${d}, solved, letter ${solved.letter}`
          : open ? `Door ${d}, open`
            : `Door ${d}, opens ${openDateLabel(d)}`);
      if (solved) lit++;
    }
    board.classList.toggle('is-complete', lit === 25);
    $('count').textContent =
      lit === 25 ? 'All 25 lit. Read the lights.'
        : lit === 0 ? 'No bulbs lit yet.'
          : `${lit} of 25 lit.`;
  }

  // ---------- gift tag ----------

  let currentDay = null;
  let justSolved = null;

  function hueOf(day) {
    const v = getComputedStyle(bulbs[day]).getPropertyValue('--c').trim();
    return v || 'var(--red)';
  }

  function openDoor(day) {
    if (!isOpen(day)) {
      toast(`Door ${day} opens on ${openDateLabel(day)}.`);
      return;
    }
    if (!A.days[day]) {
      toast(`Door ${day} isn't wrapped yet. Check back a bit later.`);
      return;
    }
    currentDay = day;
    $('tag-num').textContent = day;
    $('tag-title').textContent = A.days[day].title;
    tag.style.setProperty('--hue', hueOf(day));
    renderTag();
    if (!tag.open) tag.showModal();
    const input = tagBody.querySelector('input[type="text"]');
    if (input && matchMedia('(pointer: fine)').matches) input.focus();
  }

  function renderTag() {
    const day = currentDay;
    const D = A.days[day];
    if (state.solved[day]) return renderSolved(day);

    const done = state.stages[day] || [];
    const idx = done.length;
    const stage = D.stages[idx];
    const total = D.stages.length;

    let html = D.intro ? `<div class="intro">${D.intro}</div>` : '';
    if (total > 1) {
      html += `<p class="step-count">Clue ${idx + 1} of ${total}${idx ? ` (${idx} solved)` : ''}</p>`;
    }
    html += `<div class="stage">`;
    if (stage.image) html += `<img src="${stage.image}" alt="${stage.alt || ''}">`;
    html += stage.prompt;
    html += `<form class="answer-form" novalidate>`;
    if (stage.options) {
      html += `<div class="options" role="radiogroup">` + stage.options.map((o, i) =>
        `<label class="option"><input type="radio" name="opt" value="${i}"><span>${o}</span></label>`).join('') + `</div>`;
      html += `<div class="answer-row"><button class="btn" type="submit">Check answer</button></div>`;
    } else {
      html += `<div class="answer-row">
        <input type="text" name="answer" autocomplete="off" autocapitalize="off" spellcheck="false"
               placeholder="${stage.placeholder || 'Your answer'}" aria-label="Your answer">
        <button class="btn" type="submit">Check answer</button>
      </div>`;
    }
    html += `<p class="feedback" aria-live="polite"></p></form>`;
    if (stage.hint) {
      html += `<button type="button" class="link-btn hint-btn">Show a hint</button><p class="hint" hidden>${stage.hint}</p>`;
    }
    html += `</div>`;
    tagBody.innerHTML = html;

    const form = tagBody.querySelector('form');
    const feedback = form.querySelector('.feedback');
    const btn = form.querySelector('button[type="submit"]');
    const hintBtn = tagBody.querySelector('.hint-btn');
    if (hintBtn) hintBtn.addEventListener('click', () => {
      tagBody.querySelector('.hint').hidden = false;
      hintBtn.remove();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const value = stage.options
        ? form.querySelector('input[name="opt"]:checked')?.value
        : form.querySelector('input[name="answer"]').value;
      if (value == null || value === '') {
        feedback.className = 'feedback is-wrong';
        feedback.textContent = stage.options ? 'Pick one of the options first.' : 'Type an answer first.';
        return;
      }
      btn.disabled = true;
      const secret = await tryStage(stage, value).catch(() => null);
      btn.disabled = false;

      if (!secret) {
        feedback.className = 'feedback is-wrong';
        feedback.textContent = 'Not quite. Try again.';
        const target = form.querySelector('.answer-row input, .options');
        if (target) {
          target.classList.remove('shake'); void target.offsetWidth; target.classList.add('shake');
          if (target.select) target.select();
        }
        return;
      }

      state.stages[day] = [...done, secret];
      save();

      if (state.stages[day].length < total) {
        toast(`Correct. Clue ${state.stages[day].length + 1} of ${total}.`);
        renderTag();
        const next = tagBody.querySelector('input[type="text"]');
        if (next) next.focus();
        return;
      }

      try {
        const reward = await unlockReward(day, state.stages[day]);
        state.solved[day] = reward;
        delete state.stages[day];
        save();
        justSolved = day;
        paint();
        renderSolved(day);
      } catch (_) {
        // The door was edited after she started it. Start this door again.
        delete state.stages[day];
        save();
        renderTag();
        const fb = tagBody.querySelector('.feedback');
        fb.className = 'feedback is-wrong';
        fb.textContent = 'This door was updated since you started it. Enter your answers again.';
      }
    });
  }

  function renderSolved(day) {
    const r = state.solved[day];
    const files = (r.files || []).length
      ? `<ul class="files">${r.files.map((f) => `<li><a href="${f.href}" download>${f.label}</a></li>`).join('')}</ul>`
      : '';
    tagBody.innerHTML = `
      <div class="reward">
        ${r.html || ''}
        <div class="reveal">
          <span class="reveal-letter" aria-hidden="true">${r.letter}</span>
          <div>
            <p class="gift-line">${r.gift}</p>
            <p>Your letter is ${r.letter}. Its bulb is lit now.</p>
          </div>
        </div>
        ${files}
      </div>
      <div class="answer-row"><button type="button" class="btn" id="done-btn">Back to the lights</button></div>`;
    $('done-btn').addEventListener('click', () => tag.close());
  }

  tag.addEventListener('close', () => {
    if (justSolved && bulbs[justSolved]) {
      const b = bulbs[justSolved];
      b.classList.remove('just-lit'); void b.offsetWidth; b.classList.add('just-lit');
      setTimeout(() => b.classList.remove('just-lit'), 1200);
    }
    justSolved = null;
    currentDay = null;
  });
  $('tag-close').addEventListener('click', () => tag.close());
  tag.addEventListener('click', (e) => { if (e.target === tag) tag.close(); });

  // ---------- start ----------

  async function start() {
    const key = params.get('preview');
    if (key && (await shaB64('p|' + key)) === A.preview) {
      preview = true;
      storeKey = BASE_KEY + '-preview';
      const d = params.get('date');
      if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) previewDate = d;
      $('preview-bar').hidden = false;
      $('preview-text').textContent = previewDate
        ? `Preview: pretending it's ${previewDate} in Sydney. Progress is kept separate.`
        : 'Preview: every door is unlocked and progress is kept separate.';
      $('preview-reset').addEventListener('click', () => {
        state = { stages: {}, solved: {} };
        save();
        paint();
        toast('Preview progress cleared.');
      });
    }
    load();
    buildBoard();
    paint();

    // Roll over at midnight Sydney time without a reload.
    let last = today();
    setInterval(() => {
      if (today() !== last) { last = today(); paint(); }
    }, 30000);
  }

  start();
})();
