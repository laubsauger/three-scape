// The opening: the tank seen through a pane fogged with condensation. It plays and clears by itself while the world loads.
// Drawn by a worker (opening.worker.js), because this thread is busy building the tank for seconds at a time.
// First paint is the blurred still in index.html; the pictures come from scripts/stills.mjs.
const files = import.meta.glob('./stills/*.webp', { eager: true, query: '?url', import: 'default' });
// hour, still, light of the lamps. Between two rows the stills are blended.
const STOPS = [[0, 0, [0.45, 0.6, 1]], [5.2, 0, [0.45, 0.6, 1]], [7, 1, [1, 0.72, 0.45]], [11, 2, [1, 0.93, 0.82]], [15.5, 2, [1, 0.93, 0.82]], [18.5, 3, [1, 0.62, 0.32]], [21, 4, [0.8, 0.78, 0.9]], [22.3, 0, [0.45, 0.6, 1]], [24, 0, [0.45, 0.6, 1]]];
let api = null;
export const createOpening = () => (api ??= start());

function start() {
  const load = document.querySelector('#load'), line = load.querySelector('p'), cls = document.body.classList, q = new URLSearchParams(location.search);
  if (q.has('shot')) return { progress() {}, done: async () => {}, fail(m) { load.style.display = ''; line.textContent = m; line.classList.add('on'); } };
  const now = new Date(), hour = ((Number(q.get('hour') ?? now.getHours() + now.getMinutes() / 60) % 24) + 24) % 24;
  let worker = null, over = null, resolve;
  const end = () => { if (!resolve) return; worker?.terminate(); load.remove(); cls.remove('opening'); resolve(); resolve = null; };
  const quiet = () => { worker?.terminate(); worker = null; load.querySelectorAll('canvas,iframe').forEach((e) => e.remove()); load.classList.add('quiet'); load.firstElementChild.style.visibility = ''; if (over) fade(); };
  const fade = () => { load.classList.add('gone'); setTimeout(end, 1700); };
  const size = () => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio });

  const canvas = document.createElement('canvas');
  if (!canvas.transferControlToOffscreen || !load.glow || matchMedia('(prefers-reduced-motion: reduce)').matches) quiet();
  else {
    let i = 0; while (hour >= STOPS[i + 1][0]) i++;
    const a = STOPS[i], b = STOPS[i + 1], t = (hour - a[0]) / (b[0] - a[0]), g = load.glow, url = (k) => new URL(files[`./stills/${k}.webp`], location.href).href;
    worker = new Worker(new URL('./opening.worker.js', import.meta.url), { type: 'module' });
    worker.onerror = quiet;
    worker.onmessage = ({ data }) => { if (data === 'clear') end(); else if (data === 'none') quiet(); };
    load.append(canvas);
    const off = canvas.transferControlToOffscreen();
    worker.postMessage({ canvas: off, ...size(), sharp: g.sharp, wide: g.wide, tiny: [g.tiny[a[1]], g.tiny[b[1]]], still: [url(a[1]), url(b[1])], mix: t * t * (3 - 2 * t), lamp: a[2].map((v, k) => v + (b[2][k] - v) * t) }, [off]);
    addEventListener('resize', () => worker?.postMessage(size()));
    // A finger drawn over the glass wipes it. Browsers give a sandboxed frame its own thread, so this works even while this one is blocked.
    const pad = document.createElement('iframe'); pad.sandbox = 'allow-scripts'; pad.tabIndex = -1; pad.ariaHidden = 'true';
    pad.srcdoc = '<style>html{height:100%;background:transparent;cursor:none;touch-action:none}</style><script>onmessage=e=>{const p=e.ports[0],f=q=>{if(q.buttons)p.postMessage({wipe:q.getCoalescedEvents?.().map(c=>[c.clientX,c.clientY])??[],down:q.type=="pointerdown"&&[q.clientX,q.clientY]})};onpointermove=onpointerdown=f;onpointerup=()=>p.postMessage({lift:1})}</' + 'script>';
    pad.onload = () => { const c = new MessageChannel(); worker?.postMessage({ port: c.port1 }, [c.port1]); pad.contentWindow?.postMessage(0, '*', [c.port2]); };
    load.append(pad);
  }
  return {
    /** How much of the tank is there, 0 to 1. The fog draws back with it. */
    progress(p) { worker?.postMessage({ progress: p }); },
    /** The live tank is on screen, in the hero view. Resolves when the glass is clear and the opening is gone. */
    done() {
      return (over ??= new Promise((r) => {
        resolve = r; load.style.pointerEvents = 'none';
        if (!worker) return fade();
        load.firstElementChild.style.visibility = 'hidden';
        worker.postMessage({ done: true }); setTimeout(end, 12000); // a hidden page draws nothing: do not wait for ever
      }));
    },
    /** The tank cannot be shown: the fog stays, with one sentence on it. */
    fail(message) { if (over) return; worker?.postMessage({ progress: 0 }); line.textContent = message; load.append(line); line.classList.add('on'); },
  };
}

createOpening(); // on import, long before the tank's own code has arrived

// ---- until main.js calls the API itself (then delete this block, and #step in index.html) ----
{
  const load = document.querySelector('#load'), step = load.querySelector('#step'), seen = { 'Setting stone and wood': 0.06, 'Planting the bed': 0.24, 'Greening the bank': 0.34, 'Waking the fish': 0.44, 'Letting the water settle': 0.54 };
  new MutationObserver(() => { const t = step.textContent; if (t in seen) api.progress(seen[t]); else if (t) api.fail('The tank could not be filled. Reload the page to try again.'); }).observe(step, { childList: true, characterData: true, subtree: true });
  new MutationObserver(() => { if (load.classList.contains('done')) { load.classList.remove('done'); api.done(); } }).observe(load, { attributeFilter: ['class'] });
  new MutationObserver(() => { if (document.body.classList.contains('no-gpu')) api.fail('This tank needs a browser with WebGPU, such as a current Chrome, Edge or Safari.'); }).observe(document.body, { attributeFilter: ['class'] });
}
