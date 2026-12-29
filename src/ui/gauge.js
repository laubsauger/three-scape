// How the picture is doing, in plain words: frames per second, how large it is drawn, and whether that is being lowered just now.
const STEP = 500, KEEP = 10; // counted in half seconds, kept for five
const LEVEL = { low: 'Light', medium: 'Light', high: 'High', ultra: 'Finest' };

export function createGauge(el) {
  const rows = Object.fromEntries(['Frames', 'Drawn', 'Screen', 'Sharpness', 'Quality'].map((k) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; el.append(dt, dd); return [k, dd]; }));
  const put = (k, text) => { if (rows[k].textContent !== text) rows[k].textContent = text; };
  let from = 0, last = 0, frames = 0, past = [];
  return {
    show(on) { el.hidden = !on; past = []; from = 0; },
    update(now) {
      if (el.hidden) return;
      // A pause of the page (another tab in front) is not a slow picture.
      if (!from || now - last > 1000) { from = last = now; frames = 0; return; }
      last = now; frames++;
      if (now - from < STEP) return;
      past.push((frames * 1000) / (now - from)); if (past.length > KEEP) past.shift(); from = now; frames = 0;
      const s = window.__dio.stats(), size = ([w, h]) => `${w} × ${h}`;
      put('Frames', `${Math.round(past.at(-1))} per second, lowest ${Math.round(Math.min(...past))}`);
      put('Drawn', size(s.drawn)); put('Screen', size(s.screen));
      put('Sharpness', { idle: 'full', trying: `trying ${Math.round(s.scale * 100)} % to run smoother`, lowered: `lowered to ${Math.round(s.scale * 100)} % to run smoother` }[s.governor]);
      put('Quality', LEVEL[s.tier] ?? s.tier);
    },
  };
}
