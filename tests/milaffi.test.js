import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clean as cleanImage, findCorners, homography, sheetSize, straighten } from '../assets/image.js';
import { fitSize, makePdf } from '../src/pdf.js';

/** A white sheet with these corners on a dark table, with a shadow and dark lines of text. */
function photo(w, h, corners, shade = 0.35) {
  const d = new Uint8ClampedArray(w * h * 4), inside = (x, y) => corners.every(([ax, ay], i) => { const [bx, by] = corners[(i + 1) % 4]; return (bx - ax) * w * (y - ay * h) - (by - ay) * h * (x - ax * w) >= 0; });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = inside(x, y) ? (y % 40 < 4 && x % 9 < 6 ? 60 : 230) * (1 - (shade * (x / w + y / h)) / 2) : 45; d.set([v, v, v, 255], (y * w + x) * 4); }
  return d;
}
test('finds a tilted sheet, and gives up when there is none', () => {
  const corners = [[0.2, 0.1], [0.85, 0.16], [0.8, 0.9], [0.12, 0.82]], found = findCorners(photo(600, 800, corners), 600, 800);
  found.forEach(([x, y], i) => assert.ok(Math.hypot(x - corners[i][0], y - corners[i][1]) < 0.02, `${i}: ${x} ${y}`));
  findCorners(photo(600, 800, corners, 0.75), 600, 800).forEach(([x, y], i) => assert.ok(Math.hypot(x - corners[i][0], y - corners[i][1]) < 0.02, `shadow ${i}`));
  assert.equal(findCorners(new Uint8ClampedArray(400 * 400 * 4).fill(200), 400, 400), null);
});
test('straightens the sheet and removes the shadow', () => {
  const corners = [[0.2, 0.1], [0.85, 0.16], [0.8, 0.9], [0.12, 0.82]], [w, h] = sheetSize(corners, 600, 800, 500);
  assert.equal(Math.max(w, h), 500);
  const flat = straighten(photo(600, 800, corners), 600, 800, corners, w, h), at = (d, x, y) => d[(Math.floor(y * h) * w + Math.floor(x * w)) * 4];
  assert.ok([[0.03, 0.03], [0.97, 0.03], [0.97, 0.97], [0.03, 0.97]].every(([x, y]) => at(flat, x, y) > 50)); // no table left
  const white = (d) => { let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 235) n++; return n / (d.length / 4); };
  assert.ok(white(flat) < 0.01 && white(cleanImage(flat, w, h, 'scan')) > 0.7 && white(cleanImage(flat, w, h, 'ink')) > 0.7);
  assert.equal(cleanImage(flat, w, h, 'photo'), flat);
  const p = homography([[0, 0], [1, 0], [1, 1], [0, 1]], [[3, 4], [9, 5], [8, 11], [2, 10]]), k = p[6] + p[7] + 1;
  assert.ok(Math.abs((p[0] + p[1] + p[2]) / k - 8) < 1e-9 && Math.abs((p[3] + p[4] + p[5]) / k - 11) < 1e-9);
});
test('the PDF index points at every object', () => {
  const file = makePdf([{ jpeg: new Uint8Array([1, 2, 3]), width: 100, height: 200 }, { jpeg: new Uint8Array(500), width: 200, height: 100 }]), text = Buffer.from(file).toString('latin1');
  const rows = [...text.slice(text.lastIndexOf('xref\n0')).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  assert.equal(rows.length, 8);
  rows.forEach((offset, i) => assert.ok(text.startsWith(`${i + 1} 0 obj`, offset)));
  assert.ok(text.startsWith('xref', Number(/startxref\n(\d+)/.exec(text)[1])) && text.includes('/MediaBox [0 0 595.28 841.89]') && text.includes('/MediaBox [0 0 841.89 595.28]'));
});
test('picks the best quality under the limit', async () => {
  const build = async (level) => new Uint8Array(1000 - level * 80);
  assert.equal((await fitSize(build, 500)).level, 7);
  assert.equal((await fitSize(build, 5000)).level, 0);
  const no = await fitSize(build, 100);
  assert.ok(!no.fits && no.file.length === 200);
});
