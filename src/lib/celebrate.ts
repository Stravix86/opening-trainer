import { getSettings } from './settings';

/**
 * A short burst of colour for the good moments: a clean puzzle, a finished lesson, a full
 * session, an achievement. Plain DOM + Web Animations, no library; it cleans up after itself,
 * respects "reduce motion" and can be switched off in Settings.
 */
const COLOURS = ['#3fa57c', '#d9853b', '#8a63d2', '#3b82c4', '#2aa3a3', '#e4c35a', '#c95684'];

export function celebrate(size: 'small' | 'big' = 'small', from?: Element | null) {
  if (typeof window === 'undefined' || !document.body.animate) return;
  if (!getSettings().celebrate) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  // Burst from the middle of the board if there is one, else the middle of the screen.
  const anchor = from ?? document.querySelector('main .cg-wrap');
  const r = anchor?.getBoundingClientRect();
  const x = r && r.width ? r.left + r.width / 2 : window.innerWidth / 2;
  const y = r && r.height ? r.top + r.height / 2 : window.innerHeight / 2;

  const layer = document.createElement('div');
  layer.className = 'celebrate-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);

  const n = size === 'big' ? 70 : 34;
  const reach = Math.min(window.innerWidth, 520) * (size === 'big' ? 0.62 : 0.42);
  let left = n;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    const round = Math.random() < 0.35;
    const w = 6 + Math.random() * 6;
    p.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${round ? w : w * 0.45}px;background:${COLOURS[i % COLOURS.length]};border-radius:${round ? '50%' : '2px'}`;
    layer.appendChild(p);
    const angle = Math.random() * Math.PI * 2;
    const dist = reach * (0.35 + Math.random() * 0.65);
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist - reach * 0.25;
    const spin = (Math.random() - 0.5) * 720;
    const time = 750 + Math.random() * 550;
    p.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.4) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(calc(-50% + ${dx * 1.1}px), calc(-50% + ${dy + reach * 0.45}px)) scale(0.9) rotate(${spin}deg)`, opacity: 0 },
      ],
      { duration: time, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' },
    ).onfinish = () => {
      if (--left === 0) layer.remove();
    };
  }
  // Belt and braces: never leave the layer behind.
  setTimeout(() => layer.remove(), 2500);
}
