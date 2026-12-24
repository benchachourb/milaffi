// Shared by the home page and every app: elements, saved values, language and theme.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key in node && key !== 'list') node[key] = value;
    else if (value !== false && value != null) node.setAttribute(key, value);
  }
  node.append(...children.flat().filter((c) => c != null && c !== false));
  return node;
}
const ICONS = {
  sun: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z', image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 8.5h.01', crop: 'M7 2v15h15M2 7h15v15', rotate: 'M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6',
  pen: 'M4 20l1-4L16.5 4.5l3 3L8 19zM14 7l3 3', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6', cpu: 'M7 7h10v10H7zM10 10h4v4h-4zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4', flow: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4', curve: 'M4 4v16h16M7 16c5 0 4-9 12-10', matrix: 'M8 4H5v16h3M16 4h3v16h-3M10 9h.01M14 9h.01M10 15h.01M14 15h.01',
  open: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', code: 'M9 7l-5 5 5 5M15 7l5 5-5 5', check: 'M5 12.5l4.5 4.5L19 7.5', shield: 'M12 3l8 3v6c0 5-3.4 7.8-8 9-4.6-1.2-8-4-8-9V6z', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2', server: 'M4 5h16v6H4zM4 13h16v6H4zM8 8h.01M8 16h.01', globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
};
/** A line icon, by name or by its own path. It is hidden from screen readers, so its button needs a text or a label. */
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'icon'); svg.setAttribute('aria-hidden', 'true'); path.setAttribute('d', ICONS[name] ?? name); svg.append(path);
  return svg;
}
export const $ = (selector) => document.querySelector(selector);

export const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } },
};

export function download(name, text, type) {
  const link = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Applies a change that spreads over the page like ink, from the pressed button. */
function spread(from, change) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) { change(); return; }
  const root = document.documentElement, box = from.getBoundingClientRect();
  root.style.setProperty('--x', `${box.x + box.width / 2}px`); root.style.setProperty('--y', `${box.y + box.height / 2}px`);
  root.classList.add('ink');
  document.startViewTransition(change).finished.finally(() => root.classList.remove('ink'));
}

/** texts: { ar: {...}, en: {...} }. Fills [data-t] elements, then calls render(t, lang) at start and on every change. */
export function start(texts, render, home = '../') {
  let lang = store.get('lang', 'ar') === 'en' ? 'en' : 'ar';
  let theme = store.get('theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') === 'light' ? 'light' : 'dark'; // the device decides until the visitor does
  const langButton = el('button', { type: 'button', onclick: () => { lang = lang === 'ar' ? 'en' : 'ar'; store.set('lang', lang); apply(); } });
  const themeButton = el('button', { type: 'button', onclick: () => { theme = theme === 'dark' ? 'light' : 'dark'; store.set('theme', theme); spread(themeButton, apply); } });
  const title = el('span');
  const back = home && el('a', { href: home });
  $('header.bar').append(el('strong', {}, el('img', { src: 'assets/icon.svg', alt: '', width: 28, height: 28 }), title), back || '', langButton, themeButton);
  function apply() {
    const t = texts[lang];
    Object.assign(document.documentElement, { lang, dir: lang === 'ar' ? 'rtl' : 'ltr' });
    document.documentElement.dataset.theme = theme;
    const tint = $('meta[name=theme-color]');
    if (tint) tint.content = theme === 'dark' ? '#101513' : '#f6f8f6';
    title.textContent = t.title;
    if (home) { document.title = t.title; back.textContent = lang === 'ar' ? 'كل المشاريع' : 'All projects'; }
    langButton.textContent = lang === 'ar' ? 'English' : 'العربية';
    themeButton.replaceChildren(icon(theme === 'dark' ? 'sun' : 'moon'));
    themeButton.setAttribute('aria-label', lang === 'ar' ? 'المظهر' : 'Theme');
    document.querySelectorAll('[data-t]').forEach((n) => { n.textContent = t[n.dataset.t]; });
    document.querySelectorAll('[data-label]').forEach((n) => n.setAttribute('aria-label', t[n.dataset.label]));
    render(t, lang);
  }
  apply();
}
