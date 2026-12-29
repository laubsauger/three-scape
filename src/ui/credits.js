import { icon } from './icons.js';

// Who made the tank, and whose recordings are heard. The menu and the player all read this list; CREDITS.md repeats it for the repository.
export const MAKER = { name: 'floflup', url: 'https://www.instagram.com/floflup/' };
/** The maker's name behind a small glass disc. The opening and the menu show the same piece. */
export function maker() {
  const a = Object.assign(document.createElement('a'), { className: 'maker', href: MAKER.url, target: '_blank', rel: 'noopener', innerHTML: `<i>${icon('camera')}</i>` });
  a.append(MAKER.name); a.setAttribute('aria-label', `Made by ${MAKER.name}, on Instagram`); return a;
}
export const MUSIC = {
  by: 'Chris Zabriskie', title: 'Preludes', source: 'https://chriszabriskie.bandcamp.com/album/preludes', note: 'Levelled and compressed for streaming.',
  licence: { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
  files: Array.from({ length: 23 }, (_, i) => `prelude-${String(i + 1).padStart(2, '0')}.m4a`),
  // A visit always opens with one of the quietest. The four with the busiest hands wait until somebody asks for them.
  openers: ['prelude-08.m4a', 'prelude-10.m4a', 'prelude-17.m4a', 'prelude-22.m4a'], busy: ['prelude-02.m4a', 'prelude-14.m4a', 'prelude-15.m4a', 'prelude-16.m4a'],
};
export const WATER = {
  by: 'Benjamin Burns', title: 'Shoreline, Schull, Co. Cork, Ireland - Lapping Waves and Boats', source: 'https://archive.org/details/aporee_48964_55753', note: 'Cut into five calm stretches, evened out, softened and compressed.',
  licence: { name: 'CC BY 3.0', url: 'https://creativecommons.org/licenses/by/3.0/' },
  files: Array.from({ length: 5 }, (_, i) => `shore-${i + 1}.m4a`),
};
export const SOUND = true;
