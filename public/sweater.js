// Draws the sweater stitch by stitch on a canvas.
export const DAYS = 9;
const BAND = 9, RIB = 4, COLS = 92, ROWS = DAYS * BAND + RIB, CW = 11, CH = 9, PAD = 46;
const BODY = [22, 70]; // torso columns
export const YARN = {
  cranberry: ['#b3122e', '#fff3d6', '#1f8a4c'], swamp: ['#5b6b1f', '#ff9ecb', '#ffd23f'],
  mustard: ['#d99a00', '#5a1846', '#00a3a3'], bubblegum: ['#ff6fb5', '#fff8e1', '#7a1fa2'],
  radioactive: ['#8fe000', '#e0218a', '#1b1b6b'], grape: ['#5e2a8c', '#ffc400', '#38d9a9'],
  traffic_cone: ['#ff6a00', '#0b3d91', '#fff3d6'], dentist: ['#7fd6cf', '#d7263d', '#fffdf5'],
};
const ART = {
  reindeer: ['#...#.#...#', '.##.#.#.##.', '..#######..', '...##+##...', '....###....', '....#+#....', '.....#.....'],
  tree: ['.....+.....', '....###....', '...#+###...', '....###....', '..###+###..', '.#+#####+#.', '.....#.....'],
  snowflake: ['..#..#..#..', '...#.#.#...', '....+++....', '.####+####.', '....+++....', '...#.#.#...', '..#..#..#..'],
  heart: ['..##...##..', '.####.####.', '.#+#######.', '..#######..', '...#####...', '....###....', '.....#.....'],
  cat: ['..#.....#..', '..##...##..', '..#######..', '..#+###+#..', '..###+###..', '...#####...', '....###....'],
  skull: ['...#####...', '..#######..', '..#++#++#..', '..#++#++#..', '...##+##...', '....###....', '....#.#....'],
  candycane: ['....###....', '...+...#...', '.......+...', '.......#...', '.......+...', '.......#...', '.......+...'],
  present: ['...##.##...', '....###....', '.####+####.', '.####+####.', '.+++++++++.', '.####+####.', '.####+####.'],
};
const FUN = ['#ffd23f', '#ff4fa3', '#33d6ff', '#7dff5a', '#ff7a00', '#ffffff'];
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; return (Math.imul(h, 2246822519) ^ (h >>> 13)) >>> 0; };

function part(c, r) { // 0 = no wool, 1 = torso, 2 = sleeve; r counts from the top
  if (c >= BODY[0] && c < BODY[1]) {
    const mid = (BODY[0] + BODY[1] - 1) / 2, d = Math.abs(c - mid);
    if (r < 9 && (d / 11) ** 2 + (r / 9) ** 2 < 1) return 0;
    return r >= (d - 11) * 0.32 ? 1 : 0;
  }
  const d = c < BODY[0] ? BODY[0] - 1 - c : c - BODY[1], t = r - 5;
  if (t < 0 || r > 66) return 0;
  const out = Math.min(4 + t * 0.55, 21), inn = Math.max(0, (t - 20) * 0.22);
  return d <= out && d >= inn && d <= inn + 15 ? 2 : 0;
}
const x = (c) => PAD + c * CW, y = (r) => PAD + r * CH;

// Where each task sits on its band. Even spacing keeps them from overlapping.
export function spots(rows) {
  const out = [];
  rows.forEach((row, i) => {
    const n = row.stitches.length, w = (BODY[1] - BODY[0] - 6) / Math.max(n, 1);
    row.stitches.forEach((s, k) => {
      const h = hash(s.taskId + i), jitter = ((h % 100) / 100 - 0.5) * Math.max(0, w - 9);
      let c = BODY[0] + 3 + w * (k + 0.5) + jitter;
      const r = ROWS - RIB - i * BAND - BAND / 2;
      if (r < 13 && Math.abs(c - 45.5) < 14) c = c < 45.5 ? 28 : 63; // keep clear of the neck
      out.push({ s, i, c, r, h, state: s.done ? 'done' : s.patched ? 'patched' : 'hole' });
    });
  });
  return out;
}

function stitch(g, c, r, color) {
  const X = x(c), Y = y(r);
  g.strokeStyle = '#0004'; g.lineWidth = 6.4; g.beginPath();
  g.moveTo(X + 1.6, Y); g.lineTo(X + CW / 2, Y + CH - 0.5); g.lineTo(X + CW - 1.6, Y); g.stroke();
  g.strokeStyle = color; g.lineWidth = 4.6; g.stroke();
  g.strokeStyle = '#ffffff3a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(X + 2, Y); g.lineTo(X + CW / 2, Y + CH - 2); g.stroke();
}

function colorAt(row, i, c, r) {
  const [bg, fg, ac] = YARN[row.yarn] ?? YARN.cranberry;
  const up = ROWS - RIB - 1 - r - i * BAND; // 0 = bottom of the band
  if (up === 0) return c % 2 ? ac : bg;
  if (up === BAND - 1) return c % 4 < 2 ? ac : fg;
  const ch = (ART[row.motif] ?? ART.heart)[BAND - 2 - up][(c + 4 + i * 5) % 13] ?? '.';
  return ch === '#' ? fg : ch === '+' ? ac : bg;
}

export function size(canvas) { canvas.width = PAD * 2 + COLS * CW; canvas.height = PAD * 2 + ROWS * CH; }

// progress: 0..1 for the newest band while it is being knitted; time drives the lights.
export function draw(canvas, rows, { progress = 1, time = 0 } = {}) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const all = spots(rows), last = rows.length - 1, edge = progress * BAND * COLS;
  let tip = null;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const p = part(c, r); if (!p) continue;
    const from = ROWS - 1 - r;
    let i = Math.floor((from - RIB) / BAND), color;
    if (from < RIB) { if (!rows.length) { ghost(g, c, r); continue; } const [a, , b] = YARN[rows[0].yarn] ?? YARN.cranberry; color = c % 4 < 2 ? a : b; i = 0; }
    else if (i > last) { ghost(g, c, r); continue; }
    else {
      if (i === last && progress < 1) {
        const up = from - RIB - i * BAND, n = up * COLS + (up % 2 ? COLS - c : c);
        if (n > edge) { ghost(g, c, r); continue; }
        if (!tip || n > tip.n) tip = { n, c, r };
      }
      color = colorAt(rows[i], i, c, r);
      if (p === 2 && r > 63) color = (YARN[rows[i].yarn] ?? YARN.cranberry)[2];
      const wob = (hash(`${c},${r}`) % 10) / 14;
      if (p === 1 && all.some((q) => q.state === 'hole' && q.i === i && ((c + 0.5 - q.c) / 4.1) ** 2 + ((r + 0.5 - q.r) / 3.5) ** 2 < 0.75 + wob * 0.5)) continue;
    }
    stitch(g, c, r, color);
  }
  if (rows.length >= DAYS && progress >= 1) collar(g, rows.at(-1));
  for (const q of all) if (q.i < last || progress > 0.97) decorate(g, q, time);
  if (tip) needles(g, x(tip.c), y(tip.r));
}
const ghost = (g, c, r) => { if ((c + r) % 2) return; g.fillStyle = '#8a6a3a55'; g.beginPath(); g.arc(x(c) + CW / 2, y(r) + CH / 2, 1.5, 0, 7); g.fill(); };

function collar(g, row) {
  g.strokeStyle = (YARN[row.yarn] ?? YARN.cranberry)[2]; g.lineWidth = 15; g.beginPath();
  g.ellipse(x(46), y(0), 11.4 * CW, 9.6 * CH, 0, 0, Math.PI); g.stroke();
}

function decorate(g, q, time) {
  const X = x(q.c), Y = y(q.r), pick = (n) => FUN[(q.h >>> n) % FUN.length];
  if (q.state === 'hole') {
    g.lineWidth = 3.5; g.strokeStyle = (YARN.mustard)[0];
    g.strokeStyle = pick(3); g.beginPath(); g.moveTo(X - 18, Y + 14);
    g.bezierCurveTo(X - 26, Y + 46, X + 14, Y + 34, X - 2 + (q.h % 14), Y + 66); g.stroke();
    g.strokeStyle = '#3b1d1d99'; g.lineWidth = 3;
    for (let a = 0; a < 6.28; a += 0.62) { g.beginPath(); g.arc(X + Math.cos(a) * 39, Y + Math.sin(a) * 27, 5, a + 1.7, a + 4.6); g.stroke(); }
  } else if (q.state === 'patched') {
    g.save(); g.translate(X, Y); g.rotate(((q.h % 30) - 15) / 60);
    g.fillStyle = pick(2); g.fillRect(-38, -29, 76, 58);
    g.fillStyle = pick(5) === pick(2) ? '#d7263d' : pick(5);
    for (let i = -38; i < 38; i += 19) for (let j = -29; j < 29; j += 14.5) if ((Math.round((i + 38) / 19) + Math.round((j + 29) / 14.5)) % 2) g.fillRect(i, j, 19, 14.5);
    g.strokeStyle = '#2b1b3d'; g.lineWidth = 3.5; g.setLineDash([9, 7]); g.strokeRect(-34, -25, 68, 50); g.restore();
  } else {
    const col = pick(4), eyes = q.h % 3 === 0;
    if (eyes) for (const dx of [-15, 15]) {
      g.fillStyle = '#fff'; g.strokeStyle = '#222'; g.lineWidth = 2.5; g.beginPath(); g.arc(X + dx, Y, 14, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#111'; g.beginPath(); g.arc(X + dx + Math.sin(time / 700 + q.h) * 5, Y + 5, 6.5, 0, 7); g.fill();
    } else {
      const on = Math.sin(time / 350 + (q.h % 7)) > 0;
      if (on) { g.fillStyle = col + '44'; g.beginPath(); g.arc(X, Y, 33, 0, 7); g.fill(); }
      g.strokeStyle = col; g.lineWidth = 4;
      for (let a = 0; a < 6.28; a += 0.21) { const l = 18 + (hash(q.s.taskId + a.toFixed(1)) % 7); g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l); g.stroke(); }
      g.strokeStyle = '#0002'; g.lineWidth = 2; for (let a = 0; a < 6.28; a += 0.63) { g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * 17, Y + Math.sin(a) * 17); g.stroke(); }
    }
  }
}

function needles(g, X, Y) {
  for (const [dx, col] of [[-1, '#d4a017'], [1, '#c0c7d1']]) {
    g.strokeStyle = '#0005'; g.lineWidth = 11; g.beginPath(); g.moveTo(X - dx * 12, Y + 12); g.lineTo(X + dx * 110, Y - 90); g.stroke();
    g.strokeStyle = col; g.lineWidth = 8; g.stroke();
    g.fillStyle = '#d7263d'; g.beginPath(); g.arc(X + dx * 110, Y - 90, 11, 0, 7); g.fill();
  }
}

export function hit(canvas, rows, ev) {
  const b = canvas.getBoundingClientRect(), k = Math.min(b.width / canvas.width, b.height / canvas.height);
  const X = (ev.clientX - b.left - (b.width - canvas.width * k) / 2) / k, Y = (ev.clientY - b.top - (b.height - canvas.height * k) / 2) / k;
  return spots(rows).find((q) => Math.abs(X - x(q.c)) < 42 && Math.abs(Y - y(q.r)) < 34);
}
