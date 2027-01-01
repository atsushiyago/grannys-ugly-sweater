import test from 'node:test';
import assert from 'node:assert/strict';
import { knitRow, newTask, demoState, cleanText } from './lib/sweater.js';
import { scripted } from './lib/granny.js';
const look = { motif: 'cat', yarn: 'swamp', mood: 'proud', comment: 'x', by: 'scripted' };

test('unfinished tasks carry over and leave a hole', () => {
  const s = { rows: [], tasks: [{ ...newTask('a'), done: true }, newTask('b')] };
  const row = knitRow(s, look, 'd1');
  assert.deepEqual(row.stitches.map((x) => x.done), [true, false]);
  assert.deepEqual(s.tasks.map((t) => [t.text, t.missed]), [['b', 1]]);
});
test('finishing a missed task darns every old hole', () => {
  const s = { rows: [], tasks: [newTask('b')] };
  knitRow(s, look, 'd1'); knitRow(s, look, 'd2');
  s.tasks[0].done = true;
  assert.deepEqual(knitRow(s, look, 'd3').patched, ['b']);
  assert.ok(s.rows[0].stitches[0].patched && s.rows[1].stitches[0].patched);
  assert.equal(s.tasks.length, 0);
});
test('demo state and scripted lines work', () => {
  const s = demoState();
  assert.equal(s.rows.length, 4);
  assert.match(scripted(s).comment, /gym/);
  assert.ok(scripted({ rows: [], tasks: [] }).comment);
});
test('task text is cleaned', () => assert.equal(cleanText('  a\n\u0000b '.padEnd(200, 'z')).length, 80));
import { geminiAllowed } from './lib/granny.js';
test('Gemini free tier is kept away from EEA, UK, Switzerland and unknown zones', () => {
  for (const tz of ['Europe/London', 'Europe/Zurich', 'Atlantic/Reykjavik', 'Atlantic/Canary', 'Asia/Nicosia', 'UTC', '', undefined]) assert.equal(geminiAllowed(tz), false);
  for (const tz of ['Asia/Tokyo', 'America/Los_Angeles', 'Australia/Sydney']) assert.equal(geminiAllowed(tz), true);
});
import { bedtimeNow } from './lib/sweater.js';
test('bedtime is 10pm on each visitor\'s own clock, once a day', () => {
  const at = new Date('2027-01-04T04:05:00Z'); // 10pm on the 3rd in Chicago, 1pm on the 4th in Tokyo
  assert.equal(bedtimeNow({ tz: 'America/Chicago', rows: [] }, at), true);
  assert.equal(bedtimeNow({ tz: 'America/Chicago', rows: [{ date: '2027-01-03' }] }, at), false);
  assert.equal(bedtimeNow({ tz: 'Asia/Tokyo', rows: [] }, at), false);
  assert.equal(bedtimeNow({ tz: 'nonsense', rows: [] }, new Date('2027-01-04T22:05:00Z')), true);
});
test('scripted Granny never teases about illness or loss', () => {
  const say = (text, done, missed) => scripted({ rows: [], tasks: [{ text, done, missed }, { text: 'Go to the gym', done: false, missed: 4 }] }).comment;
  for (const c of [say('Visit Dad in hospital', false, 3), say('Plan the funeral', true, 2)]) assert.doesNotMatch(c, /Tsk|hole|net|skipped|patch|gym/);
  assert.match(say('Buy milk', false, 0), /gym/);
});
import { stuckTask, addIdea, MAX_TASKS } from './lib/sweater.js';
test('Granny meddles once per stuck task, one idea at a time', () => {
  const s = { rows: [], tasks: [{ ...newTask('Go to the gym'), missed: 2 }, { ...newTask('Learn Spanish'), missed: 1 }] };
  const night = () => { const t = stuckTask(s); knitRow(s, look, 'd'); return t && addIdea(s, t.id, 'Put your gym shoes by the door.'); };
  assert.equal(night().text, 'Put your gym shoes by the door');
  assert.deepEqual(s.tasks.map((t) => [t.text, t.missed, t.by]).at(-1), ['Put your gym shoes by the door', 0, 'granny']);
  assert.equal(stuckTask(s), null); // her idea is still open
  s.tasks = s.tasks.filter((t) => t.by !== 'granny'); // the visitor deletes it
  assert.equal(stuckTask(s).text, 'Learn Spanish'); // and she does not nag about the gym again
});
test('Granny does not meddle with heavy days, fresh tasks or a full list', () => {
  const t = (text, missed) => ({ ...newTask(text), missed });
  assert.equal(stuckTask({ tasks: [t('Visit Dad in hospital', 5), t('Go to the gym', 5)] }), null);
  assert.equal(stuckTask({ tasks: [t('Go to the gym', 1)] }), null);
  assert.equal(stuckTask({ tasks: Array.from({ length: MAX_TASKS }, (_, i) => t(`x${i}`, 4)) }), null);
  assert.equal(addIdea({ tasks: [t('a', 3)] }, 'nope', 'b'), null);
});
import { honest } from './lib/granny.js';
test('what Granny says matches what she adds', () => {
  const s = { rows: [], tasks: [{ ...newTask('Clean the garage'), missed: 4 }] };
  assert.ok(honest({ small_step: 'Open the side door', comment: 'I added a job to your list. Open the side door.' }, s));
  assert.ok(!honest({ small_step: 'Open the side door', comment: 'I put your gym shoes by the door.' }, s));
  assert.ok(!honest({ small_step: '', comment: 'I added a job to your list.' }, s));
  assert.ok(!honest({ small_step: 'Open it', comment: 'Open it' }, { rows: [], tasks: [] }));
});
