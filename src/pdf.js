// A small PDF writer: one JPEG per page. It writes no author, no device name and no location.

/** pages: [{ jpeg: Uint8Array, width, height }]. `paper` is 'a4' or 'fit' (the page takes the picture's shape). */
export function makePdf(pages, paper = 'a4') {
  const encoder = new TextEncoder(), parts = [], offsets = [];
  let length = 0;
  const add = (part) => { const bytes = typeof part === 'string' ? encoder.encode(part) : part; parts.push(bytes); length += bytes.length; };
  const object = (n, ...body) => { offsets[n] = length; add(`${n} 0 obj\n`); body.forEach(add); add('\nendobj\n'); };
  add('%PDF-1.4\n'); add(new Uint8Array([37, 200, 201, 202, 203, 10]));
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  pages.forEach(({ jpeg, width, height }, i) => {
    const n = 3 + i * 3, wide = width > height, long = 841.89, short = 595.28;
    let [pw, ph] = wide ? [long, short] : [short, long];
    if (paper === 'fit') { const k = long / Math.max(width, height); [pw, ph] = [width * k, height * k]; }
    const k = Math.min(pw / width, ph / height), w = width * k, h = height * k, f = (v) => v.toFixed(2);
    const draw = `q ${f(w)} 0 0 ${f(h)} ${f((pw - w) / 2)} ${f((ph - h) / 2)} cm /Im Do Q`;
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(pw)} ${f(ph)}] /Resources << /XObject << /Im ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`);
    object(n + 1, `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream');
    object(n + 2, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  });
  const start = length, count = 3 + pages.length * 3;
  add(`xref\n0 ${count}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  const out = new Uint8Array(length);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** From the best picture to the smallest: [longest side in pixels, JPEG quality]. */
export const LEVELS = [[2200, 0.86], [2000, 0.8], [1800, 0.74], [1650, 0.68], [1500, 0.62], [1350, 0.56], [1200, 0.5], [1050, 0.45], [900, 0.4], [750, 0.35], [600, 0.3]];
export const HARD_TO_READ = 7; // from this level, small text may be unclear

/** Finds the best level whose file is within the limit. `build(level)` returns the bytes. */
export async function fitSize(build, limit) {
  let low = 0, high = LEVELS.length - 1, best = null, smallest = null;
  if (!limit) return { level: 0, file: await build(0), fits: true };
  while (low <= high) {
    const level = (low + high) >> 1, file = await build(level);
    if (!smallest || file.length < smallest.file.length) smallest = { level, file };
    if (file.length <= limit) { best = { level, file }; high = level - 1; } else low = level + 1;
  }
  return best ? { ...best, fits: true } : { ...smallest, fits: false };
}
