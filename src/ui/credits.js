// Whose recordings are heard. The menu, the opening line and the player all read this list; CREDITS.md repeats it for the repository.
export const MUSIC = {
  by: 'Chris Zabriskie', title: 'Preludes', source: 'https://chriszabriskie.bandcamp.com/album/preludes', note: 'Levelled and compressed for streaming.',
  licence: { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
  files: Array.from({ length: 23 }, (_, i) => `prelude-${String(i + 1).padStart(2, '0')}.m4a`),
};
export const WATER = {
  by: 'Benjamin Burns', title: 'Shoreline, Schull, Co. Cork, Ireland - Lapping Waves and Boats', source: 'https://archive.org/details/aporee_48964_55753', note: 'Cut into five calm stretches, evened out, softened and compressed.',
  licence: { name: 'CC BY 3.0', url: 'https://creativecommons.org/licenses/by/3.0/' },
  files: Array.from({ length: 5 }, (_, i) => `shore-${i + 1}.m4a`),
};
export const SOUND = true;
