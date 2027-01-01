import { draw, size, hit, DAYS } from '/sweater.js';
import { wakeAudio, audioContext, decode, elderly } from '/voice.js';
import { knitting } from '/sounds.js';
const $ = (id) => document.getElementById(id);
const canvas = $('sweater'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const id = localStorage.sweater ??= newId();
function newId() { // randomUUID needs https or localhost
  const b = crypto.getRandomValues(new Uint8Array(16)), h = [...b].map((v) => v.toString(16).padStart(2, '0')).join('');
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
}
let state = { rows: [], tasks: [] }, page = 0, knitStart = 0, busy = false, audio = null, wool = null, turn = 0;
let muted = localStorage.muted === '1';

for (let i = 0; i < 26; i++) {
  const l = document.createElement('i');
  l.style.cssText = `--c:${['#ff3b3b', '#ffd23f', '#4dff88', '#4dc3ff', '#ff6fd8'][i % 5]};--d:${(i % 4) * -0.45}s`;
  $('lights').append(l);
}

async function api(path, body) {
  const res = await fetch(`/api/${path}`, { method: body ? 'POST' : 'GET', headers: { 'x-sweater': id, 'x-timezone': Intl.DateTimeFormat().resolvedOptions().timeZone ?? '', 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const v = await res.json();
  if (!res.ok) throw new Error(v.error);
  return v;
}
async function act(path, body = {}) {
  $('error').textContent = '';
  try { state = await api(path, body); show(); return true; }
  catch (e) { $('error').textContent = e.message || 'Granny did not hear you.'; return false; }
}

const pages = () => Math.max(1, Math.ceil(state.rows.length / DAYS));
const visible = () => state.rows.slice(page * DAYS, (page + 1) * DAYS);

function show() {
  page = Math.min(page, pages() - 1);
  const rows = visible(), last = state.rows.at(-1);
  $('count').textContent = `Sweater ${page + 1} of ${pages()}, day ${rows.length} of ${DAYS}`;
  $('prev').disabled = page === 0; $('next').disabled = page >= pages() - 1;
  $('comment').textContent = last?.comment ?? 'Fresh wool! Give me a list, dear, and I will judge it.';
  $('face').setAttribute('class', last?.mood ?? 'proud');
  $('again').hidden = !last;
  const s = state.status;
  if (s) $('auto').textContent = s.bedtime ? `Forget, and she knits by herself at ${s.bedtime}.` : '';
  if (s) $('status').textContent = `Granny's brain: ${s.brain}. Granny's voice: ${s.voice}.`;
  $('tasks').replaceChildren(...state.tasks.map((t) => {
    const li = document.createElement('li'), label = document.createElement('label'), box = document.createElement('input'), text = document.createElement('span'), x = document.createElement('button');
    li.className = t.done ? 'done' : '';
    box.type = 'checkbox'; box.checked = t.done; box.onchange = () => act('toggle', { taskId: t.id });
    text.textContent = t.text; const what = document.createElement('div'); what.append(text); label.append(box, what); li.append(label);
    if (t.by === 'granny') { const em = document.createElement('em'); em.className = 'idea'; em.textContent = "Granny's idea"; what.append(em); }
    if (t.missed) { const em = document.createElement('em'); em.textContent = `missed ${t.missed}×`; li.append(em); }
    x.textContent = '✕'; x.setAttribute('aria-label', `Remove ${t.text}`); x.onclick = () => act('remove', { taskId: t.id });
    li.append(x); return li;
  }));
  const holes = rows.flatMap((r) => r.stitches).filter((s) => !s.done && !s.patched).length;
  canvas.setAttribute('aria-label', `Sweater with ${rows.length} knitted bands and ${holes} holes`);
}

const KNIT_MS = calm ? 1 : 3200;
function frame(t) {
  const p = knitStart ? Math.min(1, (t - knitStart) / KNIT_MS) : 1;
  if (p === 1) knitStart = 0;
  draw(canvas, visible(), { progress: p, time: calm ? 0 : t });
  // Idle lights need few frames; knitting gets them all.
  if (knitStart) requestAnimationFrame(frame); else setTimeout(() => requestAnimationFrame(frame), calm ? 400 : 120);
}

// Browser voices vary a lot, so take the least robotic English one on offer.
function browserVoice() {
  const all = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
  return [/natural|neural|premium|enhanced|siri/i, /google uk english female/i, /moira|karen|samantha|female/i].map((re) => all.find((v) => re.test(v.name))).find(Boolean);
}

const talk = (on) => $('face').classList.toggle('talking', on);
function hush() { turn++; audio?.pause(); audio = null; wool?.stop(); wool = null; window.speechSynthesis?.cancel(); talk(false); waiting(false); }

// Keeps the button the same size while the voice is made, so nothing jumps to a second line.
function waiting(on) {
  const b = $('again');
  if (on && !b.disabled) b.style.minWidth = `${b.getBoundingClientRect().width}px`;
  if (!on) b.style.minWidth = '';
  b.disabled = on; b.textContent = on ? '🔊 Ahem…' : '🔊 Say it again';
}

// Fetches the voice straight away, but lets the knitting noises finish first.
async function speak(sounds = null) {
  const row = state.rows.length - 1; if (row < 0) return;
  hush(); wool = sounds;
  const mineTurn = turn;
  const quiet = () => new Promise((r) => setTimeout(r, sounds ? Math.max(0, sounds.end - audioContext().currentTime) * 1000 : 0));
  try {
    waiting(true);
    const res = await fetch(`/api/voice?row=${row}`, { headers: { 'x-sweater': id } }).finally(() => { if (turn === mineTurn) waiting(false); });
    if (res.status === 200) {
      wakeAudio();
      const clip = await decode(await res.arrayBuffer());
      await quiet(); if (turn !== mineTurn) return;
      const mine = audio = elderly(clip, state.status.sound);
      talk(true); mine.play(() => { if (audio === mine) talk(false); });
      return;
    }
  } catch (e) { console.warn('Falling back to the browser voice', e); }
  await quiet(); if (!window.speechSynthesis || turn !== mineTurn) return;
  const u = new SpeechSynthesisUtterance(state.rows[row].comment);
  const v = browserVoice(); if (v) u.voice = v;
  u.lang = v?.lang ?? 'en-GB'; u.rate = 0.82; u.pitch = 0.9;
  u.onstart = () => talk(true); u.onend = u.onerror = () => talk(false);
  speechSynthesis.speak(u);
}

$('add').onsubmit = async (e) => { e.preventDefault(); if (await act('add', { text: $('text').value })) $('text').value = ''; $('text').focus(); };
$('knit').onclick = async () => {
  if (busy) return; busy = true; wakeAudio(); // audio must be unlocked by the click itself
  const b = $('knit'), label = b.textContent; b.disabled = true; b.textContent = 'Granny is judging you…';
  if (await act('knit')) { page = pages() - 1; show(); knitStart = performance.now(); hush(); if (!muted) speak(knitting(audioContext(), state.rows.at(-1), calm ? 0 : KNIT_MS / 1000)); }
  b.textContent = label; b.disabled = false; busy = false;
};
$('fresh').onclick = () => { if (confirm('Unravel every sweater? This cannot be undone.')) { page = 0; act('fresh'); } };
$('again').onclick = () => { wakeAudio(); speak(); };
const showMute = () => { $('noisy').hidden = muted; $('mute').textContent = muted ? '🔕 Sound is off' : '🔔 Sound is on'; $('mute').setAttribute('aria-pressed', String(muted)); $('mute').setAttribute('aria-label', 'Mute knitting sounds and Granny'); };
$('mute').onclick = () => { muted = !muted; localStorage.muted = muted ? '1' : '0'; if (muted) hush(); showMute(); };
showMute();
$('prev').onclick = () => { page--; show(); };
$('next').onclick = () => { page++; show(); };
$('photo').onclick = () => {
  const out = document.createElement('canvas'), g = out.getContext('2d');
  out.width = canvas.width; out.height = canvas.height + 90;
  g.fillStyle = '#f7e3c4'; g.fillRect(0, 0, out.width, out.height); g.drawImage(canvas, 0, 0);
  g.fillStyle = '#2b1b3d'; g.textAlign = 'center'; g.font = '44px "Chalkboard SE","Comic Sans MS",cursive';
  g.fillText("Granny's Ugly Sweater", out.width / 2, out.height - 40);
  const a = document.createElement('a'); a.download = 'ugly-sweater.png'; a.href = out.toDataURL('image/png'); a.click();
};
const words = { done: 'Pom-pom: you did', hole: 'Hole: you skipped', patched: 'Patch: you finally did' };
canvas.onpointermove = canvas.onpointerdown = (e) => {
  const q = hit(canvas, visible(), e);
  if (q) $('hint').textContent = `${words[q.state]} "${q.s.text}"`;
};

size(canvas);
try { state = await api('sweater'); page = pages() - 1; show(); } catch (e) { $('error').textContent = e.message; }
requestAnimationFrame(frame);
