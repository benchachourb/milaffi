// Every movement of the site and the apps. It explains a change (a card moved, a new page) and never delays the visitor.
// All of it is skipped when the device asks for less motion.
import { animate, inView, stagger } from './motion.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const ease = [0.2, 0.7, 0.2, 1];

/** Nodes come in one after the other. */
export function enter(nodes) {
  nodes = [...nodes];
  if (calm.matches || !nodes.length) return;
  animate(nodes, { opacity: [0, 1], transform: ['translateY(14px)', 'none'] }, { duration: 0.35, delay: stagger(Math.min(0.05, 0.3 / nodes.length)), ease });
}

/** Draws a line icon as a pen would. */
export function draw(svg) {
  const path = svg?.querySelector('path');
  if (calm.matches || !path) return;
  const length = path.getTotalLength();
  path.style.strokeDasharray = length;
  animate(path, { strokeDashoffset: [length, 0] }, { duration: 0.8, ease: 'easeInOut' }).then(() => path.removeAttribute('style'));
}

/** Nodes below the fold come in when they are reached. */
export function reveal(nodes) {
  if (calm.matches) return;
  for (const node of nodes) {
    if (node.getBoundingClientRect().top < innerHeight) continue;
    node.style.opacity = 0;
    inView(node, () => { enter([node]); draw(node.querySelector('.icon')); });
  }
}

/** Bars grow from their start. */
export function grow(bars) {
  if (calm.matches || !bars.length) return;
  for (const bar of bars) bar.style.transformOrigin = document.dir === 'rtl' ? 'right' : 'left';
  animate(bars, { transform: ['scaleX(0)', 'scaleX(1)'] }, { duration: 0.5, delay: stagger(0.03), ease });
}

/** Replaces what root shows. On a new view everything comes in; on the same view, [data-id] elements slide from their old place. */
export function swap(root, nodes, view = '') {
  const places = () => new Map([...root.querySelectorAll('[data-id]')].map((node) => [node.dataset.id, node]));
  const before = new Map([...places()].map(([id, node]) => [id, node.getBoundingClientRect()]));
  const first = root.dataset.view === undefined, same = root.dataset.view === String(view);
  root.replaceChildren(...nodes);
  root.dataset.view = view;
  if (calm.matches || first) return;
  if (!same) { enter(root.children); return; }
  const added = [];
  for (const [id, node] of places()) {
    const old = before.get(id), now = node.getBoundingClientRect();
    if (!old) added.push(node);
    else if (Math.abs(old.x - now.x) + Math.abs(old.y - now.y) > 1) animate(node, { transform: [`translate(${old.x - now.x}px, ${old.y - now.y}px)`, 'none'] }, { duration: 0.3, ease });
  }
  enter(added);
}
