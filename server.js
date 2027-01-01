import http from 'node:http';
import { readFile, writeFile, rename, mkdir, readdir } from 'node:fs/promises';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { knitRow, demoState, newTask, cleanText, localTime, bedtimeNow, stuckTask, addIdea, MAX_TASKS } from './lib/sweater.js';
import { wakeGranny, grannyLook, scripted, say, spoken, status, wakeVoice, VOICES, tidyVoice, chosenVoice, chooseVoice } from './lib/granny.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.DATA_DIR || path.join(ROOT, 'data');
const PORT = Number(process.env.PORT) || 8080;
const DAILY_AI_CALLS = Number(process.env.DAILY_AI_CALLS) || 300; // the demo is public: cap the bill
const MAX_SWEATERS = 2000;
const BEDTIME = process.env.GRANNY_BEDTIME || ''; // e.g. "10pm your time"; set it only where nightly.js is scheduled
await mkdir(path.join(DATA, 'sweaters'), { recursive: true });
await mkdir(path.join(DATA, 'audio'), { recursive: true });
const NIGHTLY_TOKEN = randomBytes(24).toString('hex');
await writeFile(path.join(DATA, 'nightly-token'), NIGHTLY_TOKEN, { mode: 0o600 });

const today = () => new Date().toISOString().slice(0, 10);
const spent = { day: '', brain: 0, voice: 0 };
function allow(kind) {
  if (spent.day !== today()) Object.assign(spent, { day: today(), brain: 0, voice: 0 });
  return spent[kind]++ < DAILY_AI_CALLS;
}

const ID = /^[0-9a-f-]{36}$/;
const file = (id) => path.join(DATA, 'sweaters', `${id}.json`);
async function load(id) {
  try { return JSON.parse(await readFile(file(id), 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
async function save(id, s) {
  await writeFile(`${file(id)}.tmp`, JSON.stringify(s));
  await rename(`${file(id)}.tmp`, file(id));
}
// One change at a time per sweater, so quick clicks cannot overwrite each other.
const queue = new Map();
function locked(id, fn) {
  const p = (queue.get(id) ?? Promise.resolve()).catch(() => {}).then(fn);
  queue.set(id, p);
  const clear = () => { if (queue.get(id) === p) queue.delete(id); };
  p.then(clear, clear);
  return p;
}

const fail = (code, msg) => Object.assign(new Error(msg), { code });
async function knit(s) {
  const look = allow('brain') ? await grannyLook(s) : scripted(s);
  const stuck = stuckTask(s);
  knitRow(s, look, localTime(s.tz).day);
  if (stuck) addIdea(s, stuck.id, look.small_step);
}

const actions = {
  add(s, b) {
    if (!cleanText(b.text)) throw fail(400, 'Granny cannot knit an empty task.');
    if (s.tasks.length >= MAX_TASKS) throw fail(400, `${MAX_TASKS} tasks is plenty for one day, dear.`);
    s.tasks.push(newTask(b.text));
  },
  toggle(s, b) { const t = s.tasks.find((t) => t.id === b.taskId); if (t) t.done = !t.done; },
  remove(s, b) { s.tasks = s.tasks.filter((t) => t.id !== b.taskId); },
  knit,
  fresh(s) { s.tasks = []; s.rows = []; },
};

async function body(req) {
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > 4096) throw fail(413, 'Too much yarn.'); }
  try { return raw ? JSON.parse(raw) : {}; } catch { throw fail(400, 'Bad JSON.'); }
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const AUDITION = process.env.GRANNY_AUDITION === '1'; // local only: lets the page change Granny's voice
const STATIC = { '/': 'index.html', '/app.js': 'app.js', '/voice.js': 'voice.js', '/sounds.js': 'sounds.js', '/sweater.js': 'sweater.js', '/style.css': 'style.css' };

if (AUDITION) STATIC['/audition'] = 'audition.html';
const LINE = 'Oh, sweetheart. You skipped the gym again. That is four nights, dear. Mm-hm. I left a hole there, so you can feel the draught, and think about it.';

const server = http.createServer(async (req, res) => {
  const json = (code, v) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(v)); };
  try {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'GET' && Object.hasOwn(STATIC, url.pathname)) {
      const f = STATIC[url.pathname];
      const buf = await readFile(path.join(ROOT, 'public', f));
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)], 'Cache-Control': 'no-cache' });
      return res.end(buf);
    }
    if (req.method === 'POST' && url.pathname === '/api/nightly') {
      const got = Buffer.from(String(req.headers['x-nightly-token'] ?? ''));
      const want = Buffer.from(NIGHTLY_TOKEN);
      if (got.length !== want.length || !timingSafeEqual(got, want)) throw fail(403, 'Granny is asleep.');
      let knitted = 0;
      for (const f of await readdir(path.join(DATA, 'sweaters'))) {
        const id = f.replace(/\.json$/, '');
        if (!ID.test(id)) continue;
        let rest = false;
        await locked(id, async () => {
          const s = await load(id);
          // Ignored lists still get knitted (that is the point), but not for visitors who left days ago.
          const away = Date.now() - (s?.seen ?? 0) > 3 * 86_400_000;
          if (!s?.tasks.length || away || !bedtimeNow(s)) return;
          await knit(s); await save(id, s); knitted++; rest = true;
        });
        if (rest) await new Promise((r) => setTimeout(r, 4500)); // free Gemini allows 15 requests a minute
      }
      return json(200, { knitted });
    }
    if (!url.pathname.startsWith('/api/')) return json(404, { error: 'Not found' });

    const id = String(req.headers['x-sweater'] ?? '');
    if (!ID.test(id)) throw fail(400, 'Missing sweater id.');

    const tz = String(req.headers['x-timezone'] ?? '').slice(0, 60);

    if (req.method === 'GET' && url.pathname === '/api/sweater') {
      const s = await locked(id, async () => {
        const old = await load(id);
        if (old) { Object.assign(old, { seen: Date.now(), tz }); await save(id, old); return old; }
        if ((await readdir(path.join(DATA, 'sweaters'))).length >= MAX_SWEATERS) throw fail(503, 'Granny is out of yarn. Try later.');
        const fresh = { ...demoState(), seen: Date.now(), tz }; await save(id, fresh); return fresh;
      });
      return json(200, { ...s, status: { ...status(s.tz), bedtime: BEDTIME } });
    }
    if (req.method === 'GET' && url.pathname === '/api/voice') {
      const row = (await load(id))?.rows[Number(url.searchParams.get('row'))];
      if (!row) throw fail(404, 'No such band.');
      const cached = path.join(DATA, 'audio', createHash('sha256').update(`${status().voice} ${spoken(row.comment)}`).digest('hex') + '.mp3');
      let clip = await readFile(cached).catch(() => null);
      if (!clip && status().voice !== 'browser' && allow('voice')) {
        clip = await say(row.comment).catch((e) => (console.error('Voice failed:', e.message), null));
        if (clip) await writeFile(cached, clip);
      }
      if (!clip) { res.writeHead(204); return res.end(); } // the page uses the browser voice instead
      res.writeHead(200, { 'Content-Type': 'audio/mpeg' });
      return res.end(clip);
    }
    if (AUDITION && url.pathname === '/api/audition') {
      const heard = (v) => path.join(DATA, 'audio', createHash('sha256').update(`${v.voice} ${v.speed} ${LINE}`).digest('hex') + '.mp3');
      if (req.method === 'POST') return json(200, chooseVoice(await body(req)));
      if (!url.searchParams.has('voice')) return json(200, { ready: await wakeVoice(), voices: VOICES, chosen: chosenVoice(), line: LINE });
      const v = tidyVoice(Object.fromEntries(url.searchParams));
      const cached = heard(v);
      let clip = await readFile(cached).catch(() => null);
      if (!clip) {
        if (!(await wakeVoice())) throw fail(400, 'No Deepgram key yet.');
        clip = await say(LINE, v).catch((e) => { throw fail(502, e.message); });
        await writeFile(cached, clip);
      }
      res.writeHead(200, { 'Content-Type': 'audio/mpeg' });
      return res.end(clip);
    }
    const action = url.pathname.slice('/api/'.length);
    if (req.method === 'POST' && Object.hasOwn(actions, action)) {
      const b = await body(req);
      const s = await locked(id, async () => {
        const s = await load(id);
        if (!s) throw fail(404, 'No sweater yet.');
        s.tz = tz;
        await actions[action](s, b);
        s.seen = Date.now();
        await save(id, s);
        return s;
      });
      return json(200, { ...s, status: { ...status(s.tz), bedtime: BEDTIME } });
    }
    json(404, { error: 'Not found' });
  } catch (e) {
    const known = Number.isInteger(e.code);
    if (!known) console.error(e);
    if (!res.headersSent) json(known ? e.code : 500, { error: known ? e.message : 'Granny dropped a stitch.' });
    else res.end();
  }
});

console.log('Granny is awake:', await wakeGranny());
server.listen(PORT, '0.0.0.0', () => console.log(`Knitting on http://localhost:${PORT}`));
