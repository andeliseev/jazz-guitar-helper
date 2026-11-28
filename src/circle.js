// The circle of fifths in the sidebar (renderCircle in app.js): twelve places in three rings, the
// major keys outside, their relative minors in the middle, and inside the half-diminished chord the
// two share. The presets' key is tinted, its seven chords named by their roman numerals; the
// progression's chords are outlined in their colors, the one playing filled. Markup only, as
// staff.js and fretboard.js make; the places and names come from theory.js.

import { CIRCLE, keyName, keySignature } from './theory.js';

// The rings, outside in, as shares of the radius: where each starts and ends, and where in between
// its names sit; their size in px; and in the presets' key, how far up a name moves and how far down
// its numeral goes, in px, so the two stand one over the other all round the circle.
const RINGS = [
  { from: 0.74, to: 1, at: 0.87, size: 13.5, up: 5.5, down: 8 },
  { from: 0.5, to: 0.74, at: 0.62, size: 12, up: 5, down: 7.5 },
  { from: 0.31, to: 0.5, at: 0.405, size: 10.5, up: 4.5, down: 6.5 },
];
// How far inside its place a chord's outline runs, in px.
const OUTLINE_INSET = 2;

const round = (n) => Math.round(n * 10) / 10;

/** A point `r` px from the middle, `deg` degrees clockwise from the top. */
function point(c, r, deg) {
  const a = (deg * Math.PI) / 180;
  return `${round(c + r * Math.sin(a))} ${round(c - r * Math.cos(a))}`;
}

/** A place: the ring between `r0` and `r1` px, around `index` (30° each), `inset` px inside its edges. */
function sector(c, r0, r1, index, inset = 0) {
  const inner = r0 + inset;
  const outer = r1 - inset;
  // The same width in px at each radius: more degrees near the middle.
  const side = (r) => ((inset / r) * 180) / Math.PI;
  const [a0, a1] = [index * 30 - 15, index * 30 + 15];
  return (
    `M${point(c, outer, a0 + side(outer))} A${round(outer)} ${round(outer)} 0 0 1 ${point(c, outer, a1 - side(outer))} ` +
    `L${point(c, inner, a1 - side(inner))} A${round(inner)} ${round(inner)} 0 0 0 ${point(c, inner, a0 + side(inner))}Z`
  );
}

/** What a place says under the mouse. */
function placeTitle(ring, place) {
  const click = '. Click to move the progression to this key; the presets come in it too. Shift-click to name it the key without moving the chords.';
  if (ring === 0) return `${keyName(place.key)}${signature(keySignature(place.key))}${click}`;
  if (ring === 1) return `${keyName(place.minorKey, true)}${signature(keySignature(place.minorKey, true))}${click}`;
  return `${place.half}: the vii of ${keyName(place.key)}, the ii of ${keyName(place.minorKey, true)}`;
}

const signature = (sig) => (sig ? `, ${sig}` : ', no sharps or flats');

/**
 * The circle, `size` px across. `key` is the key and `minor` whether it's its minor, `guessed` when
 * it was guessed from the chords (said in the middle); `keys` its seven places (keyChords); `marks`
 * the places of the progression's chords, the first chord's color on each ({ ring, index, cls });
 * `playing` the place of the chord playing, and `next` the key it goes to as it starts again (a
 * key clicked while playing), or null.
 */
export function circleMarkup(size, { key, minor, guessed, keys, marks, playing, next }) {
  const c = size / 2;
  const R = size / 2 - 1;
  const inKey = new Map(keys.map((k) => [`${k.ring} ${k.index}`, k]));
  const out = [];
  RINGS.forEach((ring, r) => {
    out.push(`<g class="ring ring-${r}">`);
    CIRCLE.forEach((place, i) => {
      const k = inKey.get(`${r} ${i}`);
      const now = playing && playing.ring === r && playing.index === i;
      const classes = ['place', r < 2 ? 'pick' : '', k ? 'in-key' : '', k?.tonic ? 'tonic' : '', now ? `playing ${playing.cls}` : ''].filter(Boolean);
      const name = [place.major, place.minor, place.half][r];
      const angle = (i * 30 * Math.PI) / 180;
      const x = round(c + ring.at * R * Math.sin(angle));
      const y = c - ring.at * R * Math.cos(angle);
      out.push(
        `<g class="${classes.join(' ')}" data-ring="${r}" data-index="${i}"><title>${placeTitle(r, place)}</title>`,
        `<path class="seg" d="${sector(c, ring.from * R, ring.to * R, i)}"/>`,
        `<text class="name" x="${x}" y="${round(k ? y - ring.up : y)}" font-size="${ring.size}">${name}</text>`,
        k ? `<text class="numeral" x="${x}" y="${round(y + ring.down)}">${k.numeral}</text>` : '',
        '</g>',
      );
    });
    out.push('</g>');
  });
  // The progression's chords, outlined inside their places, over the places' own edges.
  for (const m of marks) {
    const ring = RINGS[m.ring];
    out.push(`<path class="mark ${m.cls}" d="${sector(c, ring.from * R, ring.to * R, m.index, OUTLINE_INSET)}"/>`);
  }
  // Where it's going next: dashed, on the edge of its place.
  if (next) {
    const ring = RINGS[next.ring];
    out.push(`<path class="next" d="${sector(c, ring.from * R, ring.to * R, next.index, 0.5)}"/>`);
  }
  const sig = keySignature(key, minor);
  const up = guessed ? 7 : 0;
  out.push(
    `<text class="center-key" x="${round(c)}" y="${round(c - 8 - up)}">${keyName(key, minor)}</text>`,
    `<text class="center-sig" x="${round(c)}" y="${round(c + 10 - up)}">${sig || 'no ♯ or ♭'}</text>`,
  );
  if (guessed) out.push(`<text class="center-sig" x="${round(c)}" y="${round(c + 17)}">guessed</text>`);
  return out.join('');
}
