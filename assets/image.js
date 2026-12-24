// Document clean-up on raw RGBA pixels. No page code here, so it can be tested with Node.

const luma = (d, i) => (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;

/** Otsu's method: the brightness that best separates two groups of pixels. */
export function threshold(gray) {
  const count = new Array(256).fill(0);
  for (const v of gray) count[v]++;
  const total = gray.length, sum = count.reduce((s, n, v) => s + n * v, 0);
  let below = 0, belowSum = 0, best = -1, first = 127, last = 127;
  for (let v = 0; v < 255; v++) {
    below += count[v]; belowSum += count[v] * v;
    if (!below || below === total) continue;
    const spread = below * (total - below) * (belowSum / below - (sum - belowSum) / (total - below)) ** 2;
    if (spread > best) { best = spread; first = last = v; } else if (spread === best) last = v;
  }
  return (first + last) >> 1; // the middle of a flat top
}

const area = (q) => Math.abs(q.reduce((s, [x, y], i) => { const [a, b] = q[(i + 1) % 4]; return s + x * b - a * y; }, 0)) / 2;

/** Finds a bright sheet on a darker background. Returns 4 corners from 0 to 1 (top left, then clockwise), or null. */
export function findCorners(data, width, height) {
  const step = Math.max(1, Math.ceil(Math.max(width, height) / 320)), w = Math.floor(width / step), h = Math.floor(height / step);
  const gray = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // average each block, which also removes noise
    let sum = 0;
    for (let j = 0; j < step; j++) for (let i = 0; i < step; i++) sum += luma(data, ((y * step + j) * width + x * step + i) * 4);
    gray[y * w + x] = sum / (step * step);
  }
  // A shadow can hide a corner from one threshold, so try several and keep the shape whose four sides are real edges.
  const middle = threshold(gray), tries = [1.15, 1, 0.88, 0.77, 0.67, 0.58, 0.5].map((k) => gray.map((v) => v > middle * k));
  // The last try splits the picture where brightness changes suddenly, for a table as bright as the shaded paper.
  tries.push(gray.map((_, i) => {
    const x = i % w, y = (i - x) / w;
    let low = 255, high = 1;
    for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) { const v = gray[b * w + a]; low = Math.min(low, v); high = Math.max(high, v); }
    return high - low < 0.2 * high;
  }));
  let best = null, bestScore = 1.12; // paper must be at least 12% brighter than what is just outside it
  for (const mask of tries) for (const quad of shapes(mask, w, h)) {
    const score = edgeStrength(gray, w, h, quad);
    if (score > bestScore) { best = quad; bestScore = score; }
  }
  return best?.map(([x, y]) => [Math.min(1, (x + 0.5) / w), Math.min(1, (y + 0.5) / h)]) ?? null;
}

/** The four corners of each connected area that is large enough to be a sheet. */
function shapes(mask, w, h) {
  const seen = new Uint8Array(w * h), found = [];
  for (let s = 0; s < seen.length; s++) {
    if (seen[s] || !mask[s]) continue;
    const stack = [s], first = [s % w, Math.floor(s / w)];
    let size = 0, tl = first, tr = first, br = first, bl = first;
    seen[s] = 1;
    while (stack.length) {
      const i = stack.pop(), x = i % w, y = (i - x) / w;
      size++;
      if (x + y < tl[0] + tl[1]) tl = [x, y];
      if (x + y > br[0] + br[1]) br = [x, y];
      if (x - y > tr[0] - tr[1]) tr = [x, y];
      if (x - y < bl[0] - bl[1]) bl = [x, y];
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const n = ny * w + nx;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && !seen[n] && mask[n]) { seen[n] = 1; stack.push(n); }
      }
    }
    const quad = [tl, tr, br, bl], covered = area(quad), share = covered / (w * h);
    if (share > 0.15 && share < 0.97 && size / covered > 0.3 && size / covered < 1.15) found.push(quad); // text makes holes in the sheet
  }
  return found;
}

/** Brightness just inside divided by just outside, for the weakest of the four sides. */
function edgeStrength(gray, w, h, quad) {
  const at = (x, y) => gray[Math.min(h - 1, Math.max(0, Math.round(y))) * w + Math.min(w - 1, Math.max(0, Math.round(x)))];
  return Math.min(...quad.map(([ax, ay], i) => {
    const [bx, by] = quad[(i + 1) % 4], length = Math.hypot(bx - ax, by - ay) || 1, nx = (-(by - ay) / length) * 3, ny = ((bx - ax) / length) * 3, ratios = [];
    for (let t = 0.04; t < 0.97; t += 0.04) { const x = ax + (bx - ax) * t, y = ay + (by - ay) * t; ratios.push(at(x + nx, y + ny) / Math.max(1, at(x - nx, y - ny))); }
    return ratios.sort((a, b) => a - b)[Math.floor(ratios.length * 0.2)]; // most of the side must be an edge, not only half
  }));
}

/** The 8 numbers of the perspective change that takes each point of `from` to the same point of `to`. */
export function homography(from, to) {
  const m = from.flatMap(([x, y], i) => { const [u, v] = to[i]; return [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]]; });
  for (let c = 0; c < 8; c++) {
    let pivot = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[pivot][c])) pivot = r;
    if (Math.abs(m[pivot][c]) < 1e-12) return null;
    [m[c], m[pivot]] = [m[pivot], m[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const k = m[r][c] / m[c][c]; for (let j = c; j < 9; j++) m[r][j] -= k * m[c][j]; }
  }
  return m.map((row, i) => row[8] / row[i]);
}

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The size of the straightened sheet, in pixels, with its longest side at most `max`. */
export function sheetSize(corners, width, height, max) {
  const [a, b, c, d] = corners.map(([x, y]) => [x * width, y * height]);
  const w = Math.max(distance(a, b), distance(d, c), 1), h = Math.max(distance(a, d), distance(b, c), 1), k = Math.min(1, max / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}

/** Straightens the area inside the corners into a w × h picture. */
export function straighten(data, width, height, corners, w, h) {
  const out = new Uint8ClampedArray(w * h * 4);
  const t = homography([[0, 0], [w, 0], [w, h], [0, h]], corners.map(([x, y]) => [x * width, y * height]));
  if (!t) return out.fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x + 0.5, py = y + 0.5, k = t[6] * px + t[7] * py + 1;
    const sx = Math.min(width - 1, Math.max(0, (t[0] * px + t[1] * py + t[2]) / k - 0.5)), sy = Math.min(height - 1, Math.max(0, (t[3] * px + t[4] * py + t[5]) / k - 0.5));
    const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
    const i = (y0 * width + x0) * 4, right = x0 + 1 < width ? 4 : 0, down = y0 + 1 < height ? width * 4 : 0, o = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) out[o + c] = (data[i + c] * (1 - fx) + data[i + right + c] * fx) * (1 - fy) + (data[i + down + c] * (1 - fx) + data[i + down + right + c] * fx) * fy;
    out[o + 3] = 255;
  }
  return out;
}

/** Removes shadows and makes the paper white. 'scan' keeps colours, 'ink' gives grey text on white, 'photo' changes nothing. */
export function clean(data, w, h, mode) {
  if (mode === 'photo') return data;
  const size = Math.max(16, Math.round(Math.max(w, h) / 24)), cols = Math.ceil(w / size), rows = Math.ceil(h / size);
  // How bright the paper is around each place: the 85th percentile of each block.
  let paper = new Float32Array(cols * rows * 3);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) for (let ch = 0; ch < 3; ch++) {
    const values = [];
    for (let y = r * size; y < Math.min(h, (r + 1) * size); y += 3) for (let x = c * size; x < Math.min(w, (c + 1) * size); x += 3) values.push(data[(y * w + x) * 4 + ch]);
    values.sort((a, b) => a - b);
    paper[(r * cols + c) * 3 + ch] = values[Math.floor(values.length * 0.85)];
  }
  // A dark picture or stamp is not a shadow: a block cannot be much darker than its brightest neighbour.
  paper = paper.map((v, i) => {
    const ch = i % 3, cell = (i - ch) / 3, c = cell % cols, r = (cell - c) / cols;
    let top = v;
    for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(cols - 1, c + 1); x++) top = Math.max(top, paper[(y * cols + x) * 3 + ch]);
    return Math.max(v, top * 0.8, 60);
  });
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) {
    const gy = Math.min(rows - 1, Math.max(0, (y + 0.5) / size - 0.5)), r0 = Math.floor(gy), r1 = Math.min(rows - 1, r0 + 1), fy = gy - r0;
    for (let x = 0; x < w; x++) {
      const gx = Math.min(cols - 1, Math.max(0, (x + 0.5) / size - 0.5)), c0 = Math.floor(gx), c1 = Math.min(cols - 1, c0 + 1), fx = gx - c0, i = (y * w + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const p = (r, c) => paper[(r * cols + c) * 3 + ch];
        const white = (p(r0, c0) * (1 - fx) + p(r0, c1) * fx) * (1 - fy) + (p(r1, c0) * (1 - fx) + p(r1, c1) * fx) * fy;
        out[i + ch] = ((data[i + ch] / white) * 255 - 20) * 1.12; // a little contrast, so light grey paper becomes white
      }
      if (mode === 'ink') { const g = Math.max(0, Math.min(255, (luma(out, i) - 70) * 1.7)); out[i] = out[i + 1] = out[i + 2] = g; }
      out[i + 3] = 255;
    }
  }
  return out;
}

/** How many degrees the lines of text lean, from -15 to 15. Straight lines give the sharpest change between text rows and gaps. */
export function tiltOf(data, width, height) {
  const step = Math.max(1, Math.round(Math.max(width, height) / 800)), dark = [];
  const w = Math.floor(width / step), h = Math.floor(height / step), gray = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) gray[y * w + x] = luma(data, (y * step * width + x * step) * 4);
  // A dark dot is one much darker than the paper a few pixels above or below, so shadows do not count.
  for (let y = 6; y < h - 6; y++) for (let x = 0; x < w; x++) if (gray[y * w + x] < 0.7 * Math.max(gray[(y - 6) * w + x], gray[(y + 6) * w + x])) dark.push(x - w / 2, y - h / 2);
  if (dark.length < 400) return 0;
  const sharpness = (degrees) => {
    const sin = Math.sin((degrees * Math.PI) / 180), cos = Math.cos((degrees * Math.PI) / 180), rows = new Float64Array(w + h);
    for (let i = 0; i < dark.length; i += 2) rows[Math.round(dark[i + 1] * cos - dark[i] * sin + (w + h) / 2)]++;
    let sum = 0;
    for (let i = 1; i < rows.length; i++) sum += (rows[i] - rows[i - 1]) ** 2;
    return sum;
  };
  let best = 0, top = sharpness(0) * 1.05; // turn only for a clear gain
  for (const [from, to, by] of [[-15, 15, 1], [-0.8, 0.8, 0.2]]) { const middle = by === 1 ? 0 : best; for (let d = middle + from; d <= middle + to + 1e-9; d += by) { const v = sharpness(d); if (v > top) { top = v; best = d; } } }
  return best;
}
