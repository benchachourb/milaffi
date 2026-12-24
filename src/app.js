import { swap } from '../assets/moves.js';
import { $, download, el, icon, start } from '../assets/base.js';
import { clean, findCorners, sheetSize, straighten } from '../assets/image.js';
import { fitSize, HARD_TO_READ, LEVELS, makePdf } from './pdf.js';

const TEXTS = {
  ar: { title: 'ملفّي', heading: 'صوّر وثائقك، وخذ ملف PDF بالحجم المطلوب', intro: 'يقصّ الورقة، ويعدّل ميلها، ويزيل الظل، ثم يجمع كل الصور في ملف واحد لا يتجاوز الحد الذي تختاره. وثائقك لا تغادر هاتفك.', camera: 'تصوير', choose: 'اختيار صور', sample: 'وثيقة تجريبية', dropHint: 'أو اسحب الصور إلى هنا',
    pages: 'الصفحات', corners: 'تعديل الحواف', rotate: 'تدوير', earlier: 'إلى الأمام', later: 'إلى الخلف', remove: 'حذف', mode: 'النوع', scan: 'وثيقة بالألوان', ink: 'نص بالأبيض والأسود', photo: 'صورة أو بطاقة (كما هي)',
    limit: 'الحد الأقصى للحجم', none: 'بلا حد (أفضل جودة)', custom: 'حجم آخر…', kb: 'الحجم بالكيلوبايت', paper: 'الورق', a4: 'A4', fit: 'بحجم الصورة', format: 'نوع الملف', pdf: 'PDF واحد', jpg: 'صور JPG', name: 'اسم الملف', defaultName: 'ملفي', make: 'أنشئ الملف', working: 'جارٍ التحضير…',
    ready: 'ملفك جاهز', readyMany: 'الصور جاهزة', size: 'الحجم', save: 'تنزيل', share: 'مشاركة', blurry: 'صُغّرت الصفحات كثيرًا لتناسب الحد. تأكد أن النص الصغير مقروء، أو قلّل عدد الصفحات.', tooSmall: 'لم أستطع بلوغ هذا الحد. أصغر حجم ممكن:', tooSmallHelp: 'احذف صفحة أو قسّم الملف.',
    crop: 'ضع النقاط على زوايا الورقة', whole: 'الصورة كلها', apply: 'تطبيق', cancel: 'إلغاء', corner: 'زاوية', unreadable: 'تعذر فتح هذه الصور:', unreadableHelp: 'استعمل JPG أو PNG. في iPhone اختر «الأكثر توافقًا» من إعدادات الكاميرا.',
    private: 'كل شيء يحدث داخل المتصفح. الملف الناتج لا يحمل مكان التصوير ولا اسم الهاتف. إذا أغلقت الصفحة ضاعت الصور، فنزّل ملفك أولًا.' },
  en: { title: 'Milaffi', heading: 'Photograph your documents, get a PDF of the right size', intro: 'It crops the sheet, straightens it and removes shadows, then puts every photo in one file under the limit you choose. Your documents never leave your phone.', camera: 'Take a photo', choose: 'Choose photos', sample: 'Sample document', dropHint: 'or drop photos here',
    pages: 'Pages', corners: 'Adjust edges', rotate: 'Rotate', earlier: 'Move earlier', later: 'Move later', remove: 'Remove', mode: 'Type', scan: 'Document in colour', ink: 'Black and white text', photo: 'Photo or card (as it is)',
    limit: 'Largest size allowed', none: 'No limit (best quality)', custom: 'Another size…', kb: 'Size in kilobytes', paper: 'Paper', a4: 'A4', fit: 'Size of the picture', format: 'File type', pdf: 'One PDF', jpg: 'JPG pictures', name: 'File name', defaultName: 'my-documents', make: 'Create the file', working: 'Working…',
    ready: 'Your file is ready', readyMany: 'Your pictures are ready', size: 'Size', save: 'Download', share: 'Share', blurry: 'The pages were shrunk a lot to fit. Check that small text is readable, or use fewer pages.', tooSmall: 'This limit could not be reached. Smallest possible size:', tooSmallHelp: 'Remove a page or split the file.',
    crop: 'Put the points on the corners of the sheet', whole: 'Whole picture', apply: 'Apply', cancel: 'Cancel', corner: 'Corner', unreadable: 'These pictures could not be opened:', unreadableHelp: 'Use JPG or PNG. On iPhone, choose “Most Compatible” in the camera settings.',
    private: 'Everything happens inside the browser. The file does not contain the place or the phone. Closing the page discards the photos, so download your file first.' },
};
const WHOLE = [[0, 0], [1, 0], [1, 1], [0, 1]], MAX = LEVELS[0][0];
const LIMITS = [0, 200, 500, 1000, 2000, 5000]; // in kilobytes of 1,000 bytes, so the file also fits where 1 KB means 1,024
let t, pages = [], failed = [], result = null, working = false;
const options = { limit: '2000', custom: '300', paper: 'a4', format: 'pdf', name: '' };

const canvasOf = (w, h) => el('canvas', { width: w, height: h });
const sizeText = (bytes) => (bytes < 1e6 ? `${Math.ceil(bytes / 1000)} KB` : `${(Math.ceil(bytes / 1e4) / 100).toFixed(2)} MB`);
const pause = () => new Promise((done) => setTimeout(done)); // lets the page draw between slow steps

async function open(file) {
  const bitmap = await createImageBitmap(file); // applies the camera's rotation
  const k = Math.min(1, 2600 / Math.max(bitmap.width, bitmap.height)), source = canvasOf(Math.round(bitmap.width * k), Math.round(bitmap.height * k));
  source.getContext('2d', { willReadFrequently: true }).drawImage(bitmap, 0, 0, source.width, source.height);
  bitmap.close();
  const { data } = source.getContext('2d').getImageData(0, 0, source.width, source.height);
  const page = { source, corners: findCorners(data, source.width, source.height) ?? WHOLE, turn: 0, mode: 'scan' };
  develop(page);
  return page;
}

/** Makes page.out: the straight, clean and turned page at the best size. */
function develop(page) {
  const { width, height } = page.source, [w, h] = sheetSize(page.corners, width, height, MAX);
  const { data } = page.source.getContext('2d').getImageData(0, 0, width, height);
  const flat = canvasOf(w, h);
  flat.getContext('2d').putImageData(new ImageData(clean(straighten(data, width, height, page.corners, w, h), w, h, page.mode), w, h), 0, 0);
  const side = page.turn % 2, out = canvasOf(side ? h : w, side ? w : h), ctx = out.getContext('2d');
  ctx.translate(out.width / 2, out.height / 2); ctx.rotate((page.turn * Math.PI) / 2); ctx.drawImage(flat, -w / 2, -h / 2);
  page.out = out;
}

async function addFiles(files) {
  working = true; failed = []; result = null; render();
  for (const file of files) { await pause(); try { pages.push(await open(file)); } catch { failed.push(file.name); } }
  working = false; render();
}

async function jpeg(page, level) {
  const [max, quality] = LEVELS[level], k = Math.min(1, max / Math.max(page.out.width, page.out.height));
  const small = canvasOf(Math.round(page.out.width * k), Math.round(page.out.height * k)), ctx = small.getContext('2d');
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(page.out, 0, 0, small.width, small.height);
  const blob = await new Promise((done) => small.toBlob(done, 'image/jpeg', quality));
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), width: small.width, height: small.height };
}

async function make() {
  working = true; result = null; render(); await pause();
  const limit = Number(options.limit === 'custom' ? options.custom : options.limit) * 1000, name = (options.name.trim() || t.defaultName).replace(/[\\/:*?"<>|]/g, '-');
  const parts = options.format === 'pdf'
    ? [await fitSize(async (level) => makePdf(await Promise.all(pages.map((p) => jpeg(p, level))), options.paper), limit)]
    : await Promise.all(pages.map((p) => fitSize(async (level) => (await jpeg(p, level)).jpeg, limit)));
  const type = options.format === 'pdf' ? 'application/pdf' : 'image/jpeg', end = options.format === 'pdf' ? 'pdf' : 'jpg';
  result = { fits: parts.every((p) => p.fits), hard: parts.some((p) => p.level >= HARD_TO_READ), files: parts.map((p, i) => new File([p.file], `${name}${parts.length > 1 ? `-${i + 1}` : ''}.${end}`, { type })) };
  working = false; render();
  $('#result')?.scrollIntoView({ block: 'nearest' });
}

/** A drawn letter on a dark table, for people who want to try it first. */
async function sample() {
  const c = canvasOf(1200, 1600), x = c.getContext('2d'), table = x.createLinearGradient(0, 0, 1200, 1600);
  table.addColorStop(0, '#4b3a2c'); table.addColorStop(1, '#2a2019'); x.fillStyle = table; x.fillRect(0, 0, 1200, 1600);
  x.setTransform(0.93, 0.1, -0.12, 0.95, 190, 60); x.fillStyle = '#f1ece0'; x.fillRect(0, 0, 940, 1340);
  await document.fonts.load('700 52px Plex', 'ش');
  x.fillStyle = '#1b2430'; x.direction = 'rtl'; x.textAlign = 'center'; x.font = '700 52px Plex'; x.fillText('شهادة تجريبية', 470, 170);
  x.textAlign = 'right'; x.font = '30px Plex';
  ['هذه وثيقة مرسومة للتجربة فقط، وليست وثيقة حقيقية.', 'الاسم: سارة نموذج', 'المدينة: الجزائر', 'التاريخ: 01/01/2026', '', 'لاحظ كيف تُقص الورقة ويُعدَّل ميلها ويختفي الظل.'].forEach((s, i) => x.fillText(s, 860, 300 + i * 78));
  x.strokeStyle = '#1f45b8'; x.lineWidth = 7; x.beginPath(); x.arc(230, 1080, 95, 0, 7); x.stroke(); x.fillStyle = '#1f45b8'; x.textAlign = 'center'; x.fillText('نموذج', 230, 1092);
  x.setTransform(1, 0, 0, 1, 0, 0); const shade = x.createLinearGradient(1200, 0, 0, 1200); shade.addColorStop(0, '#0000'); shade.addColorStop(1, '#0007'); x.fillStyle = shade; x.fillRect(0, 0, 1200, 1600);
  await addFiles([await new Promise((done) => c.toBlob(done, 'image/jpeg', 0.92))]);
}

function editCorners(page) {
  let points = page.corners.map((p) => [...p]);
  const picture = canvasOf(page.source.width, page.source.height); picture.getContext('2d').drawImage(page.source, 0, 0);
  const shape = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), line = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
  shape.setAttribute('viewBox', '0 0 100 100'); shape.setAttribute('preserveAspectRatio', 'none'); shape.append(line);
  const place = (i, x, y) => { points[i] = [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))]; draw(); };
  const handles = points.map((_, i) => el('button', { type: 'button', 'aria-label': `${t.corner} ${i + 1}`,
    onpointerdown: (e) => { e.preventDefault(); e.target.focus(); e.target.setPointerCapture(e.pointerId); },
    onpointermove: (e) => { if (!e.target.hasPointerCapture(e.pointerId)) return; const b = box.getBoundingClientRect(); place(i, (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height); },
    onkeydown: (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); place(i, points[i][0] + d[0] * 0.005, points[i][1] + d[1] * 0.005); } } }));
  const draw = () => { line.setAttribute('points', points.map(([x, y]) => `${x * 100},${y * 100}`).join(' ')); handles.forEach((h, i) => { h.style.left = `${points[i][0] * 100}%`; h.style.top = `${points[i][1] * 100}%`; }); };
  const box = el('div', { className: 'crop' }, picture, shape, handles), dialog = $('#dialog');
  draw();
  dialog.replaceChildren(el('div', { className: 'stack' }, el('h2', { textContent: t.crop }), box, el('div', { className: 'row' },
    el('button', { type: 'button', className: 'primary', textContent: t.apply, onclick: () => { page.corners = points; develop(page); result = null; dialog.close(); render(); } }),
    el('button', { type: 'button', textContent: t.whole, onclick: () => { points = WHOLE.map((p) => [...p]); draw(); } }), el('button', { type: 'button', textContent: t.cancel, onclick: () => dialog.close() }))));
  dialog.showModal();
}

let keys = 0;
function sheet(page, i) {
  page.key ??= ++keys;
  const act = (name, label, onclick, disabled = false) => el('button', { type: 'button', title: label, 'aria-label': `${label} ${i + 1}`, onclick, disabled }, icon(name));
  const change = (fn) => () => { fn(); result = null; render(); };
  const view = canvasOf(1, 1), k = Math.min(1, 480 / Math.max(page.out.width, page.out.height));
  view.width = page.out.width * k; view.height = page.out.height * k; view.getContext('2d').drawImage(page.out, 0, 0, view.width, view.height);
  return el('li', { className: 'card sheet', 'data-id': page.key }, el('b', { textContent: i + 1 }), view,
    el('select', { 'aria-label': `${t.mode} ${i + 1}`, onchange: (e) => { page.mode = e.target.value; develop(page); result = null; render(); } }, ['scan', 'ink', 'photo'].map((m) => el('option', { value: m, textContent: t[m], selected: m === page.mode }))),
    el('div', { className: 'row' }, act('crop', t.corners, () => editCorners(page)), act('rotate', t.rotate, change(() => { page.turn = (page.turn + 1) % 4; develop(page); })),
      act('up', t.earlier, change(() => { pages.splice(i - 1, 0, ...pages.splice(i, 1)); }), i === 0), act('down', t.later, change(() => { pages.splice(i + 1, 0, ...pages.splice(i, 1)); }), i === pages.length - 1), act('trash', t.remove, change(() => { pages.splice(i, 1); }))));
}

const picker = (label, name, primary, extra) => el('label', { className: `button ${primary ? 'primary' : ''}` }, icon(name), label, el('input', { type: 'file', accept: 'image/*', className: 'hidden-input', ...extra, onchange: (e) => { const files = [...e.target.files]; e.target.value = ''; void addFiles(files); } }));
function choice(label, key, values) {
  return el('label', { className: 'field' }, el('span', { textContent: label }), el('select', { onchange: (e) => { options[key] = e.target.value; result = null; render(); } }, values.map(([v, text]) => el('option', { value: v, textContent: text, selected: String(v) === options[key] }))));
}

function render() {
  const total = result?.files.reduce((s, f) => s + f.size, 0), canShare = result && navigator.canShare?.({ files: result.files });
  swap($('#app'), [
    el('div', { className: 'intro' }, el('h1', { textContent: t.heading }), el('p', { className: 'lead muted', textContent: t.intro })),
    el('section', { className: 'card drop', id: 'drop' }, el('div', { className: 'row' }, picker(t.camera, 'camera', !pages.length, { capture: 'environment' }), picker(t.choose, 'image', false, { multiple: true }), !pages.length && el('button', { type: 'button', textContent: t.sample, disabled: working, onclick: () => void sample() })), el('p', { className: 'muted small', textContent: working ? t.working : t.dropHint, role: 'status' })),
    failed.length > 0 && el('p', { className: 'bad', role: 'alert', textContent: `${t.unreadable} ${failed.join('، ')}. ${t.unreadableHelp}` }),
    pages.length > 0 && el('h2', { textContent: `${t.pages} (${pages.length})` }), pages.length > 0 && el('ol', { className: 'pages' }, pages.map(sheet)),
    pages.length > 0 && el('form', { className: 'card make', onsubmit: (e) => { e.preventDefault(); void make(); } },
      choice(t.limit, 'limit', [...LIMITS.map((kb) => [kb, kb ? (kb < 1000 ? `${kb} KB` : `${kb / 1000} MB`) : t.none]), ['custom', t.custom]]),
      options.limit === 'custom' && el('label', { className: 'field' }, el('span', { textContent: t.kb }), el('input', { type: 'number', min: 20, max: 100000, required: true, value: options.custom, oninput: (e) => { options.custom = e.target.value; } })),
      choice(t.format, 'format', [['pdf', t.pdf], ['jpg', t.jpg]]), options.format === 'pdf' && choice(t.paper, 'paper', [['a4', t.a4], ['fit', t.fit]]),
      el('label', { className: 'field' }, el('span', { textContent: t.name }), el('input', { value: options.name, maxLength: 60, placeholder: t.defaultName, oninput: (e) => { options.name = e.target.value; } })), el('button', { className: 'primary', disabled: working, textContent: working ? t.working : t.make })),
    result?.fits && el('section', { className: 'card result stack', id: 'result', role: 'status' }, el('h2', { textContent: result.files.length > 1 ? t.readyMany : t.ready }), el('p', {}, `${t.size}: `, el('strong', {}, el('bdi', { textContent: sizeText(total) }))), result.hard && el('p', { className: 'warn', textContent: t.blurry }),
      el('div', { className: 'row' }, el('button', { type: 'button', className: 'primary', onclick: () => result.files.forEach((f, i) => setTimeout(() => download(f.name, f, f.type), i * 400)) }, icon('download'), t.save), canShare && el('button', { type: 'button', textContent: t.share, onclick: () => { navigator.share({ files: result.files }).catch(() => {}); } }))),
    result && !result.fits && el('p', { className: 'card bad', id: 'result', role: 'alert' }, `${t.tooSmall} `, el('bdi', { textContent: sizeText(Math.max(...result.files.map((f) => f.size))) }), `. ${t.tooSmallHelp}`),
    el('p', { className: 'muted small', textContent: t.private }),
  ].filter(Boolean));
}

addEventListener('dragover', (e) => { e.preventDefault(); $('#drop')?.classList.add('over'); });
addEventListener('dragleave', () => $('#drop')?.classList.remove('over'));
addEventListener('drop', (e) => { e.preventDefault(); void addFiles([...e.dataTransfer.files]); });
addEventListener('beforeunload', (e) => { if (pages.length && !result) e.preventDefault(); });
start(TEXTS, (texts) => { t = texts; render(); }, '../');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
