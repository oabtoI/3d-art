// The scenes draw as sharply as the screen's devicePixelRatio says. On a big screen that is too much work to stay smooth,
// so they are told a ratio that keeps the whole picture to about 1.5 million dots. Small screens keep their full sharpness.
{ const real = devicePixelRatio, dots = 1.5e6;
  Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => Math.min(real, Math.max(.75, Math.sqrt(dots / Math.max(1, innerWidth * innerHeight)))) }); }
// If one of the scene's files gets lost on the way, load the scene again (up to three times) instead of leaving it stuck
addEventListener('error', e => { if (e.target.tagName !== 'SCRIPT') return; const n = +(window.name.match(/^again(\d)$/)?.[1] ?? 0); if (n < 3) { window.name = 'again' + (n + 1); setTimeout(() => location.reload(), 300 * (n + 1)); } }, true);
