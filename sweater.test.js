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
