// The opening: the tank as a soft glow that comes into focus by itself. Nothing to do, nothing to read.
// First paint is the blurred still in index.html. All motion is CSS on the compositor, because this thread is busy for
// seconds at a time while the tank is built. The stills come from scripts/stills.mjs.
export function createOpening() {
  const load = document.querySelector('#load'), line = load.querySelector('p'), cls = document.body.classList;
  let over = null;
  const say = (text) => { load.style.display = ''; line.textContent = text; line.classList.add('on'); };
  const patience = setTimeout(() => say('The water is still settling. A moment longer.'), 45000);
  const bar = load.querySelector('s > s');
  return {
    /** Draws the line of light towards `p` (0..1) over the given seconds. The browser moves it by itself, so it keeps going while this thread is busy. */
    progress(p, seconds) { if (!over) { bar.style.transitionDuration = `${seconds.toFixed(2)}s`; bar.style.transform = `scaleX(${p})`; } },
    /** The live tank is on screen, in the hero view: the glow comes into focus and is gone. */
    done(now = false) {
      return (over ??= new Promise((resolve) => {
        clearTimeout(patience); line.classList.remove('on');
        const end = () => { load.remove(); cls.remove('opening'); resolve(); };
        if (now) return end();
        load.classList.add('clear');
        setTimeout(end, 3400); // a timer, not an animation event: it also comes when the page is hidden
      }));
    },
    /** The tank cannot be shown: the glow stays, with one sentence on it. */
    fail(text) { if (!over) { clearTimeout(patience); say(text); } },
  };
}
