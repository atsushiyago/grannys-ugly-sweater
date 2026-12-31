// Run by a Sprites automation every hour: Granny knits for everyone whose clock says 10pm.
// Uses node:http because fetch gives up after five minutes, and Granny does not hurry.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const data = process.env.DATA_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');
const token = await readFile(path.join(data, 'nightly-token'), 'utf8');
const req = http.request({ host: '127.0.0.1', port: process.env.PORT || 8080, path: '/api/nightly', method: 'POST', headers: { 'x-nightly-token': token } }, async (res) => {
  let out = '';
  for await (const c of res) out += c;
  console.log(res.statusCode, out);
  if (res.statusCode !== 200) process.exitCode = 1;
});
req.on('error', (e) => { console.error(e.message); process.exitCode = 1; });
req.end();
