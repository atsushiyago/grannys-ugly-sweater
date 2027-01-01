// Pure sweater logic: no I/O, so it is easy to test.
import { randomUUID } from 'node:crypto';

export const MOTIFS = ['reindeer', 'tree', 'snowflake', 'heart', 'cat', 'skull', 'candycane', 'present'];
export const YARNS = ['cranberry', 'swamp', 'mustard', 'bubblegum', 'radioactive', 'grape', 'traffic_cone', 'dentist'];
export const MOODS = ['proud', 'suspicious', 'disappointed', 'scandalized'];
export const DAYS_PER_SWEATER = 9;
export const MAX_TASKS = 8;
export const MAX_TEXT = 80;

export const cleanText = (t) =>
  String(t ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);

export const newTask = (text) => ({ id: randomUUID().slice(0, 8), text: cleanText(text), done: false, missed: 0 });

// The date and hour where the visitor is. Unknown zones count as UTC.
export function localTime(tz, now = new Date()) {
  const read = (timeZone) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((p) => [p.type, p.value]));
  let p; try { p = read(tz || 'UTC'); } catch { p = read('UTC'); }
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
// Granny knits by herself at 10pm, unless the day was already knitted.
export const bedtimeNow = (s, now) => { const t = localTime(s.tz, now); return t.hour === 22 && s.rows.at(-1)?.date !== t.day; };

// Illness, loss, medicine and hardship: never teased about, never meddled with.
export const HEAVY = /hospital|hospice|funeral|memorial|cemetery|grave|grief|chemo|cancer|surgery|biopsy|oncolog|eviction|bankrupt|\b(ill|dying|died|pills?|insulin|doctor|therapy|medication|medicine)\b/i;

// Granny meddles: once a task has been skipped three nights, she may add one smaller
// first step to the list. One idea at a time, and only once per task.
export function stuckTask(state) {
  const open = state.tasks.filter((t) => !t.done);
  if (open.length >= MAX_TASKS || open.some((t) => t.by === 'granny') || state.tasks.some((t) => HEAVY.test(t.text))) return null;
  return open.filter((t) => t.missed >= 2 && !t.helped).sort((a, b) => b.missed - a.missed)[0] ?? null;
}
// Call after knitRow, so the new step is for tomorrow and not already a hole.
export function addIdea(state, taskId, step) {
  const text = cleanText(step).replace(/[.!]+$/, ''), stuck = state.tasks.find((t) => t.id === taskId);
  if (!stuck || !text || HEAVY.test(text) || state.tasks.length >= MAX_TASKS || state.tasks.some((t) => t.text.toLowerCase() === text.toLowerCase())) return null;
  stuck.helped = true;
  const idea = { ...newTask(text), by: 'granny' };
  state.tasks.push(idea);
  return idea;
}

// Close the day: finished tasks become pom-poms, unfinished ones become holes.
// Finishing a task that was missed earlier darns its old holes.
export function knitRow(state, look, date) {
  const patchedNow = [];
  for (const t of state.tasks.filter((t) => t.done && t.missed > 0)) {
    for (const row of state.rows) for (const s of row.stitches) {
      if (s.taskId === t.id && !s.done && !s.patched) { s.patched = true; patchedNow.push(t.text); }
    }
  }
  const row = {
    date, motif: look.motif, yarn: look.yarn, mood: look.mood, comment: look.comment, by: look.by,
    stitches: state.tasks.map((t) => ({ taskId: t.id, text: t.text, done: t.done, patched: false })),
    patched: [...new Set(patchedNow)],
  };
  state.rows.push(row);
  state.tasks = state.tasks.filter((t) => !t.done).map((t) => ({ ...t, missed: t.missed + 1 }));
  return row;
}

// A made-up week, so a new visitor sees a sweater and not an empty page.
export function demoState() {
  const s = { tasks: [], rows: [] };
  const day = (date, look, ...tasks) => {
    for (const [text, done] of tasks) {
      const old = s.tasks.find((t) => t.text === text);
      if (old) old.done = done; else s.tasks.push({ ...newTask(text), done });
    }
    knitRow(s, { by: 'demo', ...look }, date);
  };
  day('Mon', { motif: 'reindeer', yarn: 'cranberry', mood: 'proud', comment: 'Oh, my. Two for two, dear. I told the whole bridge club. Mm-hm. They pretended to care.' },
    ['Water the ficus', true], ['Call Mum', true]);
  day('Tue', { motif: 'cat', yarn: 'mustard', mood: 'suspicious', comment: 'Well now. No gym today. That is fine, dear. The hole, is for ventilation.' },
    ['Go to the gym', false], ['Buy cat food', true]);
  day('Wed', { motif: 'skull', yarn: 'swamp', mood: 'scandalized', comment: 'Tsk. Two holes, in one day. Your grandfather had fewer, dear, and he was in the war.' },
    ['Go to the gym', false], ['Reply to Kevin', false], ['Do laundry', true]);
  day('Thu', { motif: 'heart', yarn: 'bubblegum', mood: 'proud', comment: 'Oh, sweetheart. You answered Kevin, at last. Mm-hm. I darned that hole, dear. Nobody will notice. Well. Except everybody.' },
    ['Go to the gym', false], ['Reply to Kevin', true]);
  s.tasks.push(newTask('Fix the wobbly shelf'), newTask('Eat one vegetable'));
  return s;
}
