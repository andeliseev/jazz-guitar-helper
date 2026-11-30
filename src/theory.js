// Music theory for drop voicings: chord symbols, note names, voicings on the fretboard and voice
// leading. Plain functions with no DOM, so tests/theory.test.mjs runs them in Node.
// docs/theory.md explains the rules.

export const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
// The pitch class of each natural note, C = 0.
const NATURAL = [0, 2, 4, 5, 7, 9, 11];

// Standard tuning as MIDI note numbers, by string number: 1 is the high E, 6 the low E.
export const TUNING = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 };
export const STRING_NAMES = { 1: 'e', 2: 'B', 3: 'G', 4: 'D', 5: 'A', 6: 'E' };

// The widest a voicing may stretch: frets between its lowest and highest fretted note (open
// strings don't count). Every drop voicing of the chords below fits (the tests check), so with
// 12 or more frets each shape shows at least once.
export const MAX_SPAN = 4;

const mod = (n, m) => ((n % m) + m) % m;

// Four-note chords. Each tone is [interval number, semitones above the root], in the chord's own
// order (root, 3rd, 5th, then 7th or 6th): the inversions are named after it.
export const QUALITIES = {
  maj7: { suffix: 'maj7', name: 'Major 7th', tones: [[1, 0], [3, 4], [5, 7], [7, 11]] },
  dom7: { suffix: '7', name: 'Dominant 7th', tones: [[1, 0], [3, 4], [5, 7], [7, 10]] },
  m7: { suffix: 'm7', name: 'Minor 7th', tones: [[1, 0], [3, 3], [5, 7], [7, 10]] },
  m7b5: { suffix: 'm7♭5', name: 'Half-diminished', tones: [[1, 0], [3, 3], [5, 6], [7, 10]] },
  dim7: { suffix: '°7', name: 'Diminished 7th', tones: [[1, 0], [3, 3], [5, 6], [7, 9]] },
  maj6: { suffix: '6', name: 'Major 6th', tones: [[1, 0], [3, 4], [5, 7], [6, 9]] },
  m6: { suffix: 'm6', name: 'Minor 6th', tones: [[1, 0], [3, 3], [5, 7], [6, 9]] },
  mMaj7: { suffix: 'm(maj7)', name: 'Minor-major 7th', tones: [[1, 0], [3, 3], [5, 7], [7, 11]] },
  sus4: { suffix: '7sus4', name: 'Dominant 7th sus4', tones: [[1, 0], [4, 5], [5, 7], [7, 10]] },
  dom7b5: { suffix: '7♭5', name: 'Dominant 7th ♭5', tones: [[1, 0], [3, 4], [5, 6], [7, 10]] },
  aug7: { suffix: '7♯5', name: 'Augmented 7th', tones: [[1, 0], [3, 4], [5, 8], [7, 10]] },
  augMaj7: { suffix: 'maj7♯5', name: 'Augmented major 7th', tones: [[1, 0], [3, 4], [5, 8], [7, 11]] },
};

// Close position, from low to high, is voices 4 3 2 1, counted down from the top voice. A drop
// voicing moves voice 2, voice 3, or voices 2 and 4 down an octave. `order` is the result from low
// to high, as indexes into the close voicing (0 = its lowest note). `sets` are the strings it's
// played on, low to high: four next to each other for Drop 2, with one skipped for the others.
export const DROPS = {
  drop2: { name: 'Drop 2', order: [2, 0, 1, 3], sets: ['4321', '5432', '6543'] },
  drop3: { name: 'Drop 3', order: [1, 0, 2, 3], sets: ['6432', '5321'] },
  drop24: { name: 'Drop 2&4', order: [0, 2, 1, 3], sets: ['6532', '5421'] },
};

// Named after the chord tone in the bass: root, 3rd, 5th, 7th (or 6th).
export const INVERSIONS = ['Root position', '1st inversion', '2nd inversion', '3rd inversion'];

// Keys for the ready-made progressions, as they're written in jazz.
export const KEYS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
// Minor keys go by their usual names: C♯ minor, not D♭ minor.
const MINOR_KEYS = { 'D♭': 'C♯', 'A♭': 'G♯' };
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];

// Ready-made progressions: [scale degree, quality, roman numeral, beats, scale] per chord. The scale
// is the usual one for the chord's place in the key (Phrygian for a iii, Aeolian for a vi).
export const PRESETS = [
  { id: 'ii-V-I', name: 'ii–V–I', chords: [[2, 'm7', 'ii', 4, 'dorian'], [5, 'dom7', 'V', 4, 'mixolydian'], [1, 'maj7', 'I', 8, 'ionian']] },
  {
    id: 'ii-V-i',
    name: 'ii–V–i',
    minor: true,
    chords: [[2, 'm7b5', 'iiø', 4, 'locrian'], [5, 'dom7', 'V', 4, 'phrygianDominant'], [1, 'm6', 'i', 8, 'melodicMinor']],
  },
  {
    id: 'I-vi-ii-V',
    name: 'I–vi–ii–V',
    chords: [[1, 'maj7', 'I', 4, 'ionian'], [6, 'm7', 'vi', 4, 'aeolian'], [2, 'm7', 'ii', 4, 'dorian'], [5, 'dom7', 'V', 4, 'mixolydian']],
  },
  {
    id: 'iii-VI-ii-V',
    name: 'iii–VI–ii–V',
    chords: [[3, 'm7', 'iii', 4, 'phrygian'], [6, 'dom7', 'VI', 4, 'phrygianDominant'], [2, 'm7', 'ii', 4, 'dorian'], [5, 'dom7', 'V', 4, 'mixolydian']],
  },
];

// How long a chord lasts, in beats of 4/4: half a bar to four bars.
export const LENGTHS = [2, 4, 8, 12, 16];
export const DEFAULT_BEATS = 4;

/** "½ bar", "1 bar", "2 bars". */
export function lengthName(beats) {
  return beats === 2 ? '½ bar' : `${beats / 4} bar${beats === 4 ? '' : 's'}`;
}

// Scales to improvise over a chord, as [interval number, semitones] from its root. Modes have their
// proper names; the others are written lower case after the root: "G altered". Those with `degrees`
// are numbered by their degrees whatever Scale notes says, as players learn the pentatonics and the
// blues scale: R ♭3 4 5 ♭7 (degreeLabel), never R ♭3 11 5 ♭7.
export const SCALES = {
  ionian: { name: 'Ionian', steps: [[1, 0], [2, 2], [3, 4], [4, 5], [5, 7], [6, 9], [7, 11]] },
  dorian: { name: 'Dorian', steps: [[1, 0], [2, 2], [3, 3], [4, 5], [5, 7], [6, 9], [7, 10]] },
  phrygian: { name: 'Phrygian', steps: [[1, 0], [2, 1], [3, 3], [4, 5], [5, 7], [6, 8], [7, 10]] },
  lydian: { name: 'Lydian', steps: [[1, 0], [2, 2], [3, 4], [4, 6], [5, 7], [6, 9], [7, 11]] },
  mixolydian: { name: 'Mixolydian', steps: [[1, 0], [2, 2], [3, 4], [4, 5], [5, 7], [6, 9], [7, 10]] },
  aeolian: { name: 'Aeolian', steps: [[1, 0], [2, 2], [3, 3], [4, 5], [5, 7], [6, 8], [7, 10]] },
  locrian: { name: 'Locrian', steps: [[1, 0], [2, 1], [3, 3], [4, 5], [5, 6], [6, 8], [7, 10]] },
  locrian2: { name: 'Locrian ♮2', steps: [[1, 0], [2, 2], [3, 3], [4, 5], [5, 6], [6, 8], [7, 10]] },
  melodicMinor: { name: 'melodic minor', steps: [[1, 0], [2, 2], [3, 3], [4, 5], [5, 7], [6, 9], [7, 11]] },
  harmonicMinor: { name: 'harmonic minor', steps: [[1, 0], [2, 2], [3, 3], [4, 5], [5, 7], [6, 8], [7, 11]] },
  lydianAugmented: { name: 'Lydian augmented', steps: [[1, 0], [2, 2], [3, 4], [4, 6], [5, 8], [6, 9], [7, 11]] },
  lydianDominant: { name: 'Lydian dominant', steps: [[1, 0], [2, 2], [3, 4], [4, 6], [5, 7], [6, 9], [7, 10]] },
  mixolydianFlat13: { name: 'Mixolydian ♭13', steps: [[1, 0], [2, 2], [3, 4], [4, 5], [5, 7], [6, 8], [7, 10]] },
  phrygianDominant: { name: 'Phrygian dominant', steps: [[1, 0], [2, 1], [3, 4], [4, 5], [5, 7], [6, 8], [7, 10]] },
  altered: { name: 'altered', steps: [[1, 0], [2, 1], [2, 3], [3, 4], [4, 6], [6, 8], [7, 10]] },
  halfWhole: { name: 'half-whole diminished', steps: [[1, 0], [2, 1], [2, 3], [3, 4], [4, 6], [5, 7], [6, 9], [7, 10]] },
  wholeHalf: { name: 'whole-half diminished', steps: [[1, 0], [2, 2], [3, 3], [4, 5], [5, 6], [6, 8], [7, 9], [7, 11]] },
  wholeTone: { name: 'whole tone', steps: [[1, 0], [2, 2], [3, 4], [4, 6], [5, 8], [7, 10]] },
  majorPentatonic: { name: 'major pentatonic', steps: [[1, 0], [2, 2], [3, 4], [5, 7], [6, 9]], degrees: true },
  minorPentatonic: { name: 'minor pentatonic', steps: [[1, 0], [3, 3], [4, 5], [5, 7], [7, 10]], degrees: true },
  blues: { name: 'blues', steps: [[1, 0], [3, 3], [4, 5], [5, 6], [5, 7], [7, 10]], degrees: true },
};

// The scales offered for each quality, the usual first.
const SCALE_CHOICES = {
  maj7: ['ionian', 'lydian', 'majorPentatonic'],
  maj6: ['ionian', 'lydian', 'majorPentatonic'],
  m7: ['dorian', 'aeolian', 'phrygian', 'minorPentatonic', 'blues'],
  m6: ['dorian', 'melodicMinor', 'minorPentatonic'],
  mMaj7: ['melodicMinor', 'harmonicMinor'],
  m7b5: ['locrian', 'locrian2'],
  dim7: ['wholeHalf'],
  dom7: ['mixolydian', 'lydianDominant', 'mixolydianFlat13', 'phrygianDominant', 'altered', 'halfWhole', 'wholeTone', 'blues'],
  sus4: ['mixolydian', 'phrygian'],
  dom7b5: ['wholeTone', 'lydianDominant', 'altered'],
  aug7: ['wholeTone', 'altered'],
  augMaj7: ['lydianAugmented'],
};

// Note names

function accidental(acc) {
  return acc < 0 ? '♭'.repeat(-acc) : '♯'.repeat(acc);
}

/**
 * A note as players call it: double flats and sharps read as the note they sound as (B♭♭ is A).
 * { letter, acc }.
 */
function plain(letter, acc) {
  if (Math.abs(acc) <= 1) return { letter, acc };
  const pc = mod(NATURAL[letter] + acc, 12);
  const natural = NATURAL.indexOf(pc);
  if (natural >= 0) return { letter: natural, acc: 0 };
  return acc < 0 ? { letter: NATURAL.indexOf(pc + 1), acc: -1 } : { letter: NATURAL.indexOf(pc - 1), acc: 1 };
}

/** A note's name from its letter (0 = C) and accidental (-1 = flat, 1 = sharp). */
export function noteName(letter, acc) {
  const note = plain(letter, acc);
  return LETTERS[note.letter] + accidental(note.acc);
}

/**
 * Where a note is on the staff, in steps of the scale (each line and space one): its octave times 7
 * plus its letter, for the note `tone` (a { letter, acc }) sounding at `midi`. C4 is 28.
 */
export function staffStep(tone, midi) {
  const octave = Math.round((midi - tone.acc - NATURAL[tone.letter]) / 12) - 1;
  return octave * 7 + tone.letter;
}

/** "♭3", "5", "♭♭7": an interval by its number and size; the root is "R". */
export function intervalLabel(deg, semis) {
  const natural = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 9: 14, 11: 17, 13: 21 }[deg];
  const diff = semis - natural;
  if (deg === 1 && diff === 0) return 'R';
  return accidental(diff) + deg;
}

/** The note `deg` steps above a root with `semis` semitones: spelled from the root's letter. */
function spell(root, deg, semis) {
  const letter = mod(root.letter + deg - 1, 7);
  const pc = mod(NATURAL[root.letter] + root.acc + semis, 12);
  return { letter, acc: mod(pc - NATURAL[letter] + 6, 12) - 6, pc };
}

export function rootName(root) {
  return LETTERS[root.letter] + accidental(root.acc);
}

export function chordName(chord) {
  return rootName(chord.root) + QUALITIES[chord.quality].suffix;
}

/** A tone of a chord on `root`: pitch class, interval label, and its spelled name, letter and accidental. */
function toneOf(root, deg, semis, index) {
  const note = spell(root, deg, semis);
  const { letter, acc } = plain(note.letter, note.acc);
  return { index, deg, semis, pc: note.pc, label: intervalLabel(deg, semis), name: LETTERS[letter] + accidental(acc), letter, acc };
}

/** The four tones the chord is voiced with, in its own order (root, 3rd, 5th, 7th or 6th). */
export function chordTones(chord) {
  return QUALITIES[chord.quality].tones.map(([deg, semis], index) => toneOf(chord.root, deg, semis, index));
}

/**
 * Every note of the chord as written, in its order: the chord tones, then the tensions, and a slash
 * chord's bass when it isn't one of them. For a chord voiced as the nearest one, read from what was
 * typed (G7♯5♭9 is G B D♯ F A♭, though it's voiced as G7♯5); otherwise its four tones.
 */
export function chordNotes(chord) {
  const written = chord.approx && chord.text ? readSymbol(chord.text) : null;
  if (!written) return chordTones(chord);
  const notes = written.tones.map(([deg, semis], index) => toneOf(chord.root, deg, semis, index));
  const { bass } = written;
  if (bass) {
    const semis = mod(NATURAL[bass.letter] + bass.acc - NATURAL[chord.root.letter] - chord.root.acc, 12);
    const deg = mod(bass.letter - chord.root.letter, 7) + 1;
    if (!notes.some((n) => mod(n.semis, 12) === semis)) notes.push(toneOf(chord.root, deg, semis, notes.length));
  }
  return notes;
}

/** The chord as written: what was typed for one voiced as the nearest, with ♭ and ♯ (G7♯5♭9). */
export function chordSymbol(chord) {
  const m = chord.approx && chord.text ? SYMBOL.exec(chord.text.trim()) : null;
  return m ? rootName(chord.root) + prettySuffix(m[3]) : chordName(chord);
}

/** A typed suffix with proper signs: ♭ and ♯ for b, #, - and + before a number, Δ for ^. */
function prettySuffix(suffix) {
  // A sign that starts the suffix is the chord's own: - is minor, + augmented.
  const lead = /^[-+]/.exec(suffix)?.[0] || '';
  const rest = suffix
    .slice(lead.length)
    .replace(/\/([A-Ga-g])([#b]?)$/, (_, letter, acc) => `/${letter.toUpperCase()}${acc.replace('b', '♭').replace('#', '♯')}`)
    .replace(/[b-](?=\d)/g, '♭')
    .replace(/\+(?=\d)/g, '♯')
    .replace(/#/g, '♯')
    .replace(/\^/g, 'Δ');
  return (lead === '-' ? '–' : lead) + rest;
}

// Voicings

/**
 * Every place on the neck where `chord` fits as a `drop` voicing on the strings of `set` ('4321' =
 * strings 4 to 1), within `frets` frets. Lowest position first.
 */
export function voicings(chord, drop, set, { frets = 15, openStrings = true } = {}) {
  const strings = [...set].map(Number);
  // The tones in rising order from the root; close position starts from each in turn.
  const rising = chordTones(chord).sort((a, b) => a.semis - b.semis);
  const found = [];
  for (let start = 0; start < 4; start++) {
    const close = rising.map((_, i) => rising[(start + i) % 4]);
    const voiced = DROPS[drop].order.map((i) => close[i]);
    const open = TUNING[strings[0]];
    for (let bass = open; bass <= open + frets; bass++) {
      if (mod(bass, 12) !== voiced[0].pc) continue;
      // Each voice is the nearest note above the one below it: in a drop voicing no two neighboring
      // voices are an octave or more apart.
      const notes = [];
      let pitch = bass;
      for (let i = 0; i < 4; i++) {
        if (i > 0) pitch += mod(voiced[i].pc - pitch, 12);
        notes.push({ string: strings[i], fret: pitch - TUNING[strings[i]], pitch, tone: voiced[i] });
      }
      if (notes.some((n) => n.fret < 0 || n.fret > frets)) continue;
      const fretted = notes.map((n) => n.fret).filter((f) => f > 0);
      if (fretted.length < 4 && !openStrings) continue;
      const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
      if (span > MAX_SPAN) continue;
      const fretList = notes.map((n) => n.fret);
      found.push({
        id: `${drop}.${set}.${fretList.join('-')}`,
        drop,
        set,
        notes,
        span,
        inversion: voiced[0].index,
        low: Math.min(...fretList),
        high: Math.max(...fretList),
      });
    }
  }
  return found.sort((a, b) => a.low - b.low || a.high - b.high);
}

/** Every place on the neck within `frets` frets where one of the chord's notes is, on every string. */
export function notesOnNeck(chord, options) {
  return onNeck(chordNotes(chord), options);
}

/** Every place on the neck where one of the notes of `scale` (a key of SCALES) over `chord` is. */
export function scaleOnNeck(chord, scale, options) {
  return onNeck(scaleNotes(chord, scale), options);
}

function onNeck(notes, { frets = 15, openStrings = true } = {}) {
  const tones = new Map(notes.map((t) => [t.pc, t]));
  const found = [];
  for (let string = 1; string <= 6; string++) {
    for (let fret = openStrings ? 0 : 1; fret <= frets; fret++) {
      const pitch = TUNING[string] + fret;
      const tone = tones.get(mod(pitch, 12));
      if (tone) found.push({ string, fret, pitch, tone });
    }
  }
  return found;
}

/** Frets from the low E string to the high one, "x" for strings not played: "x x 0 2 1 1". */
export function fretText(voicing) {
  return [6, 5, 4, 3, 2, 1]
    .map((s) => voicing.notes.find((n) => n.string === s)?.fret ?? 'x')
    .join(' ');
}

/** "Root position", or "1st inversion, ♭3 in the bass". */
export function inversionName(voicing) {
  const bass = voicing.notes[0].tone;
  return voicing.inversion === 0 ? INVERSIONS[0] : `${INVERSIONS[voicing.inversion]}, ${bass.label} in the bass`;
}

// Voice leading

/** How far the voices move from `a` to `b` (on the same strings), in semitones: total and largest. */
export function movement(a, b) {
  const moves = a.notes.map((n, i) => Math.abs(n.pitch - b.notes[i].pitch));
  return { total: moves.reduce((sum, m) => sum + m, 0), largest: Math.max(...moves) };
}

/**
 * The voicing in `candidates` on the same strings as `from` whose voices move least; on a tie, the
 * one whose largest move is smallest, then the one nearest on the neck.
 */
export function closest(from, candidates) {
  let best = null;
  let bestMove = null;
  for (const c of candidates) {
    if (c.set !== from.set) continue;
    const m = movement(from, c);
    const better =
      !best ||
      m.total < bestMove.total ||
      (m.total === bestMove.total &&
        (m.largest < bestMove.largest ||
          (m.largest === bestMove.largest && Math.abs(c.low - from.low) < Math.abs(best.low - from.low))));
    if (better) {
      best = c;
      bestMove = m;
    }
  }
  return best;
}

/**
 * From `voicing` of chord number `anchor`, the smoothest way through the other chords: each one's
 * voicing is the closest to its neighbor's toward the anchor. `lists` holds each chord's voicings;
 * a chord with none on the anchor's strings gets null, and so do those beyond it.
 */
export function voiceLead(lists, anchor, voicing) {
  const path = lists.map(() => null);
  path[anchor] = voicing;
  for (let i = anchor + 1; i < lists.length; i++) path[i] = path[i - 1] && closest(path[i - 1], lists[i]);
  for (let i = anchor - 1; i >= 0; i--) path[i] = path[i + 1] && closest(path[i + 1], lists[i]);
  return path;
}

// Chord symbols

// Suffixes, as normalize() leaves them, that mean exactly a chord above. Anything else that reads
// as a chord is shown as the nearest of them ("Cmaj9" as Cmaj7, "C" as C6), marked `approx`.
const EXACT = {
  maj7: ['maj7', 'maj'],
  dom7: ['7'],
  m7: ['m7'],
  m7b5: ['m7b5', 'm7-5'],
  dim7: ['dim7', 'dim', 'o7', 'o'],
  maj6: ['6'],
  m6: ['m6'],
  mMaj7: ['mmaj7', 'mmaj'],
  sus4: ['7sus4', '7sus'],
  dom7b5: ['7b5', '7-5'],
  aug7: ['7#5', '7+5', '7+', '+7', 'aug7'],
  augMaj7: ['maj7#5', 'maj7+5', 'maj7+', 'maj#5', '+maj7', 'augmaj7'],
};

/**
 * One spelling for the many ways chord suffixes are written. A slash chord's bass (C/E) comes off,
 * as `bass`: it isn't part of a four-note drop voicing.
 */
function normalize(suffix) {
  let s = suffix
    .replace(/♭/g, 'b')
    .replace(/♯/g, '#')
    .replace(/[Δ∆^]/g, 'maj')
    .replace(/ø7?/g, 'm7b5')
    .replace(/[°º˚]/g, 'dim')
    .replace(/[−–]/g, '-')
    .replace(/[\s()]/g, '');
  const over = /\/([A-Ga-g])([#b]?)$/.exec(s);
  const bass = over && { letter: LETTERS.indexOf(over[1].toUpperCase()), acc: accidentalValue(over[2]) };
  const slash = !!over;
  if (over) s = s.slice(0, over.index);
  s = s.replace(/^(min|mi|-)/, 'm');
  // M, Ma, MA and j mean major, also after a minor's m: CM7, CmM7, Cj7.
  s = s.replace(/^(m?)(Maj|MAJ|MA|Ma|M|j)/, (_, m) => `${m}maj`);
  s = s.toLowerCase().replace(/^ma(?!j)/, 'maj');
  return { s, slash, bass };
}

// Tensions and added notes at their natural size, in semitones.
const NATURAL_TENSION = { 2: 2, 4: 5, 9: 14, 11: 17, 13: 21 };

/**
 * Every tone a chord suffix asks for, as normalize() leaves it: [interval number, semitones] in the
 * chord's order (root, 3rd or a sus chord's 2nd or 4th, 5th, 6th or 7th, then the tensions). "maj9"
 * is R 3 5 7 9, "7#5b9" R 3 ♯5 ♭7 ♭9, "alt" R 3 ♭7 ♭9 ♯9 ♯11 ♭13. Null when it isn't a suffix the
 * app reads in full; such a chord shows the four tones it's voiced with.
 */
function suffixTones(s) {
  let rest = s;
  const take = (re) => {
    const m = re.exec(rest);
    if (m) rest = rest.slice(m[0].length);
    return m;
  };
  let minor = false;
  let dim = false;
  let fifths = [7];
  if (take(/^(dim|o)/)) {
    dim = true;
    fifths = [6];
  } else if (take(/^(aug|\+)5?/)) fifths = [8];
  else if (take(/^m(?!aj)/)) minor = true;
  let third = [3, minor || dim ? 3 : 4];
  const majorSeventh = !!take(/^maj/);
  // How far the chord goes: 6, 6/9, or a 7th up to its 9th, 11th or 13th.
  const number = take(/^(6\/9|69|6|7|9|11|13)/)?.[1];
  let sixth = false;
  let seventh = null;
  let upTo = 0;
  const tensions = [];
  if (number && number.startsWith('6')) {
    sixth = true;
    if (number !== '6') tensions.push([9, 14]);
  } else if (number || majorSeventh || dim) {
    // "maj" and "dim" alone are maj7 and °7, as EXACT has them.
    seventh = majorSeventh ? 11 : dim ? 9 : 10;
    upTo = Number(number || 7);
  }
  let alt = false;
  while (rest) {
    let m;
    if (take(/^[,/]/)) continue; // between tensions: C7(♭9,♯11)
    if ((m = take(/^(b|-|#|\+)(5|9|11|13)/))) {
      const by = m[1] === 'b' || m[1] === '-' ? -1 : 1;
      const deg = Number(m[2]);
      if (deg === 5) fifths = [...fifths.filter((f) => f !== 7), 7 + by];
      else tensions.push([deg, NATURAL_TENSION[deg] + by]);
    } else if ((m = take(/^add(2|4|9|11|13)/) || take(/^(9|11|13)/) || take(/^(2)$/))) {
      tensions.push([Number(m[1]), NATURAL_TENSION[m[1]]]);
    } else if ((m = take(/^sus(2|4)?/))) {
      third = m[1] === '2' ? [2, 2] : [4, 5];
    } else if (take(/^alt/)) {
      alt = true;
    } else if ((m = take(/^(no|omit)(3|5)/))) {
      if (m[2] === '3') third = null;
      else fifths = [];
    } else if (take(/^\+$/)) {
      fifths = [8]; // C7+
    } else {
      return null;
    }
  }
  // An altered dominant: its 5th gives way to ♯11 and ♭13, as in the altered scale.
  if (alt) {
    if (seventh == null) seventh = 10;
    fifths = [];
    tensions.push([9, 13], [9, 15], [11, 18], [13, 20]);
  }
  // A 9th, 11th or 13th chord has the tensions below its number, unless they're altered; a 13th
  // skips the 11th, which clashes with the 3rd, except on a minor chord. A dominant 11th leaves out
  // the 3rd instead, as jazz players read it: C11 is C9sus4.
  const has = (deg) => tensions.some(([d]) => d === deg);
  if (upTo >= 9 && !has(9)) tensions.push([9, 14]);
  if ((upTo === 11 || (upTo === 13 && minor)) && !has(11)) tensions.push([11, 17]);
  if (upTo === 13 && !has(13)) tensions.push([13, 21]);
  if (upTo === 11 && !minor && !majorSeventh && third?.[0] === 3) third = null;

  const tones = [[1, 0]];
  if (third) tones.push(third);
  for (const f of [...new Set(fifths)].sort((a, b) => a - b)) tones.push([5, f]);
  if (sixth) tones.push([6, 9]);
  if (seventh != null) tones.push([7, seventh]);
  // Tensions low to high, each pitch once (♯11 and ♭5 are one note).
  for (const t of tensions.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    if (!tones.some(([, semis]) => mod(semis - t[1], 12) === 0)) tones.push(t);
  }
  return tones;
}

/** What a chord symbol asks for in full: { tones, bass }, or null (suffixTones). */
function readSymbol(text) {
  const m = SYMBOL.exec(text.trim());
  if (!m) return null;
  const { s, bass } = normalize(m[3]);
  const tones = suffixTones(s);
  return tones && { tones, bass };
}

/** The quality nearest to a suffix that isn't exactly one of QUALITIES, or null. */
function nearest(s) {
  if (['', 'add9', 'add2', '2'].includes(s)) return 'maj6'; // a major triad
  if (/^mmaj/.test(s)) return 'mMaj7';
  if (/^m(?!aj)/.test(s)) {
    if (/b5|-5/.test(s)) return 'm7b5';
    if (/^m6/.test(s)) return 'm6';
    return 'm7'; // m, m9, m11, m13
  }
  if (/^maj/.test(s)) {
    if (/#5|\+5|\+$/.test(s)) return 'augMaj7';
    if (/^maj6/.test(s)) return 'maj6';
    return 'maj7'; // maj9, maj13, maj7#11
  }
  if (/^(dim|o)/.test(s)) return 'dim7';
  if (/^6/.test(s)) return 'maj6'; // 69, 6add9
  if (/^(\+|aug)/.test(s)) return /maj/.test(s) ? 'augMaj7' : 'aug7';
  if (/^sus/.test(s)) return 'sus4';
  if (/^alt/.test(s)) return 'dom7';
  if (/^(7|9|11|13)/.test(s)) {
    if (/sus/.test(s) || /^11/.test(s)) return 'sus4';
    if (/#5|\+5|\+$|aug/.test(s)) return 'aug7';
    if (/(b5|-5)(?!\d)/.test(s)) return 'dom7b5';
    return 'dom7'; // 9, 13, 7b9, 7#9, 7#11, 7b13, 7alt
  }
  return null;
}

/** Reads a root note: "C", "Bb", "F♯". */
export function parseRoot(text) {
  const m = /^([A-Ga-g])(♯♯|♭♭|##|bb|♯|♭|#|b)?$/.exec(text.trim());
  return m && { letter: LETTERS.indexOf(m[1].toUpperCase()), acc: accidentalValue(m[2]) };
}

function accidentalValue(text) {
  if (!text) return 0;
  return /[#♯]/.test(text) ? text.length : -text.length;
}

// A chord symbol: its root's letter and accidentals, then the suffix.
const SYMBOL = /^([A-Ga-g])(♯♯|♭♭|##|bb|♯|♭|#|b)?(.*)$/;

/**
 * Reads one chord symbol ("Dm7", "B♭Δ", "F♯ø", "G7alt"). Returns { root, quality, text, approx },
 * with `approx` when the chord is voiced as the nearest one the app has (chordNotes() still reads
 * all its notes from `text`), or null.
 */
export function parseChord(text) {
  const m = SYMBOL.exec(text.trim());
  if (!m) return null;
  const { s, slash } = normalize(m[3]);
  let quality = Object.keys(EXACT).find((q) => EXACT[q].includes(s));
  const approx = !quality || slash;
  quality = quality || nearest(s);
  if (!quality) return null;
  return { root: { letter: LETTERS.indexOf(m[1].toUpperCase()), acc: accidentalValue(m[2]) }, quality, text: text.trim(), approx };
}

/** Reads chord symbols separated by spaces, commas or bar lines. `bad` lists what didn't read. */
export function parseChords(text) {
  const chords = [];
  const bad = [];
  // Commas and spaces inside parentheses belong to the chord: C7(♭9, ♯11).
  const joined = text.replace(/\([^)]*\)/g, (group) => group.replace(/[\s,]/g, ''));
  for (const token of joined.split(/[\s,;|]+/)) {
    // Repeat signs and other chart marks between the chords.
    if (!token || /^[%/.:–—-]+$/.test(token)) continue;
    const chord = parseChord(token);
    if (chord) chords.push(chord);
    else bad.push(token);
  }
  return { chords, bad };
}

// The usual short way to write a chord, shown next to its suggestion: "minor 7th · D–7". Only
// where it teaches a sign; D–Δ and DΔ♯5 only combine signs shown on other rows.
const SHORTHAND = { maj7: 'Δ', m7: '–7', m7b5: 'ø', dim7: 'o7', sus4: 'sus', aug7: '+7' };
// Chords people write that the app voices as the nearest one it has, suggested once something
// follows the root.
const NEARBY = [
  'maj9', 'maj7#11', '9', '13', '7b9', '7#9', '7#11', '7b13', '7alt', '7#5b9', '7#5#9', '13b9', '9#11',
  'm9', 'm11', '69', '9sus4', 'add9',
];
const pretty = (suffix) => suffix.replace(/b/g, '♭').replace(/#/g, '♯');

/**
 * Chords to suggest while `token`, one chord symbol, is being typed: the qualities with a way of
 * writing them that starts with what follows the root, then common chords the app shows as the
 * nearest one (`approx`). [{ text, quality, desc, approx }], at most `limit`. A lone "m" is minor,
 * so it doesn't suggest maj chords.
 */
export function suggestChords(token, limit = 12) {
  const m = SYMBOL.exec(token.trim());
  if (!m) return [];
  const name = rootName({ letter: LETTERS.indexOf(m[1].toUpperCase()), acc: accidentalValue(m[2]) });
  const { s } = normalize(m[3]);
  const fits = (form) => form.startsWith(s) && !(s === 'm' && form.startsWith('maj'));
  const found = [];
  for (const [quality, forms] of Object.entries(EXACT)) {
    if (!forms.some(fits)) continue;
    const short = SHORTHAND[quality] ? ` · ${name}${SHORTHAND[quality]}` : '';
    found.push({ text: name + QUALITIES[quality].suffix, quality, desc: QUALITIES[quality].name.toLowerCase() + short, approx: false });
  }
  if (s) {
    for (const suffix of NEARBY) {
      const form = normalize(suffix).s;
      if (!fits(form)) continue;
      const quality = nearest(form);
      found.push({ text: name + pretty(suffix), quality, desc: `voiced as ${name}${QUALITIES[quality].suffix}`, approx: true });
    }
  }
  return found.slice(0, limit);
}

// Scales over chords

/** The scales offered for a chord, as keys of SCALES, the usual one first. */
export function scaleChoices(chord) {
  return SCALE_CHOICES[chord.quality];
}

/**
 * The scale to improvise over a chord unless one is chosen: the usual one for its quality, or for
 * the tensions written in it (altered for G7♯5♭9, half-whole diminished for G13♭9, Lydian for
 * Cmaj7♯11).
 */
export function defaultScale(chord) {
  const m = chord.approx && chord.text ? SYMBOL.exec(chord.text.trim()) : null;
  const s = m ? normalize(m[3]).s : '';
  const has = (re) => re.test(s);
  switch (chord.quality) {
    case 'maj7':
    case 'maj6':
      return has(/#11/) ? 'lydian' : 'ionian';
    case 'm7b5':
      return has(/(^|[^b#+-])9|11/) ? 'locrian2' : 'locrian';
    case 'sus4':
      return has(/b9/) ? 'phrygian' : 'mixolydian';
    case 'aug7':
      return has(/b9|#9|alt/) ? 'altered' : 'wholeTone';
    case 'dom7':
      if (has(/alt/) || (has(/#9/) && has(/b9|b13|#11/))) return 'altered';
      if (has(/b9/) && has(/b13/)) return 'phrygianDominant';
      if (has(/[b#]9/)) return 'halfWhole';
      if (has(/#11/)) return 'lydianDominant';
      if (has(/b13/)) return 'mixolydianFlat13';
      return 'mixolydian';
    default:
      return SCALE_CHOICES[chord.quality][0];
  }
}

/** The chord's scale: the one chosen for it if it's still one of its choices, else its default. */
export function chordScale(chord) {
  return scaleChoices(chord).includes(chord.scale) ? chord.scale : defaultScale(chord);
}

/** "D Dorian", "G altered". */
export function scaleName(chord, scale) {
  return `${rootName(chord.root)} ${SCALES[scale].name}`;
}

/**
 * The notes of `scale` over `chord`, low to high from the root, as chordNotes() gives tones: a note
 * of the chord keeps its name and label (G7♯5♭9's D♯ stays ♯5), the others are named as tensions
 * above the octave (9, 11, 13); degreeLabel() numbers them within it.
 */
export function scaleNotes(chord, scale) {
  const own = new Map(chordNotes(chord).map((t) => [t.pc, t]));
  const rootPc = mod(NATURAL[chord.root.letter] + chord.root.acc, 12);
  return SCALES[scale].steps.map(([deg, semis], index) => {
    const tone = own.get(mod(rootPc + semis, 12));
    if (tone) return { ...tone, index, semis: mod(tone.semis, 12) };
    const t = toneOf(chord.root, deg, semis, index);
    const above = { 2: 9, 4: 11, 6: 13 }[deg];
    return above ? { ...t, label: intervalLabel(above, semis + 12) } : t;
  });
}

/**
 * A label as a degree of the scale, within the octave: the tensions 9, 11 and 13 as 2, 4 and 6, with
 * their signs (♭9 is ♭2, ♯11 ♯4), the way scales are learned: a minor pentatonic is R ♭3 4 5 ♭7.
 * Other labels stay as they are.
 */
export function degreeLabel(label) {
  return label.replace(/(9|11|13)$/, (n) => ({ 9: '2', 11: '4', 13: '6' })[n]);
}

/** The key a ready-made progression is in: "C", or "C♯ minor" for a minor one in D♭. */
export function presetKey(id, key) {
  const preset = PRESETS.find((p) => p.id === id);
  return preset.minor ? `${MINOR_KEYS[key] || key} minor` : key;
}

/** The chords of a ready-made progression in `key` (one of KEYS), with their roman numerals, lengths and scales. */
export function presetChords(id, key) {
  const preset = PRESETS.find((p) => p.id === id);
  const tonic = parseRoot((preset.minor && MINOR_KEYS[key]) || key);
  return preset.chords.map(([deg, quality, role, beats, scale]) => {
    const { letter, acc } = spell(tonic, deg, MAJOR_SCALE[deg - 1]);
    return { root: { letter, acc }, quality, role, beats, scale };
  });
}

// Keys and the circle of fifths

const NATURAL_MINOR = [0, 2, 3, 5, 7, 8, 10];

/** What a minor key is called, from its name in KEYS: C♯ for D♭, G♯ for A♭, the others as they are. */
function minorName(key) {
  return MINOR_KEYS[key] || key;
}

/**
 * The circle of fifths, C at the top and a fifth higher at each place clockwise. Each place has its
 * major key, that key's relative minor and the half-diminished chord the two share (the major's
 * vii, the minor's ii), named as KEYS and presetKey name keys; `key` and `minorKey` are the major
 * and the minor tonic as KEYS has them (D♭ for C♯ minor).
 */
export const CIRCLE = Array.from({ length: 12 }, (_, i) => {
  const key = KEYS[(i * 7) % 12];
  const minorKey = KEYS[(i * 7 + 9) % 12];
  const ii = spell(parseRoot(minorName(minorKey)), 2, 2);
  return { key, minorKey, major: key, minor: `${minorName(minorKey)}m`, half: `${noteName(ii.letter, ii.acc)}ø` };
});

/** The place on the circle of a pitch class's major key: C 0, G 1, D 2 … F 11. */
const circleIndex = (pc) => mod(pc * 7, 12);

/**
 * Where a chord sits on the circle: major and dominant chords on the outer ring at their root,
 * minor ones on the middle ring beside their relative major, half-diminished and diminished ones on
 * the inner ring, at the major key they're the vii of. { ring: 0 outer, 1 middle, 2 inner, index }.
 */
export function circlePlace(chord) {
  const pc = mod(NATURAL[chord.root.letter] + chord.root.acc, 12);
  if (['m7b5', 'dim7'].includes(chord.quality)) return { ring: 2, index: circleIndex(pc + 1) };
  if (['m7', 'm6', 'mMaj7'].includes(chord.quality)) return { ring: 1, index: circleIndex(pc + 3) };
  return { ring: 0, index: circleIndex(pc) };
}

/**
 * The seven chords of a key (one of KEYS; with `minor`, its minor) on the circle, with their roman
 * numerals: three places side by side, the key's and the one on either side. In a major key IV I V
 * outside, ii vi iii in the middle and viiø inside; in a minor key VI III VII, iv i v and iiø.
 * [{ ring, index, numeral, tonic }], `tonic` on the key's own chord.
 */
export function keyChords(key, minor = false) {
  const pc = KEYS.indexOf(key);
  const at = circleIndex(minor ? pc + 3 : pc);
  const numerals = minor ? [['VI', 'III', 'VII'], ['iv', 'i', 'v'], [null, 'iiø', null]] : [['IV', 'I', 'V'], ['ii', 'vi', 'iii'], [null, 'viiø', null]];
  const found = [];
  numerals.forEach((row, ring) =>
    row.forEach((numeral, k) => {
      if (numeral) found.push({ ring, index: mod(at + k - 1, 12), numeral, tonic: numeral === 'I' || numeral === 'i' });
    }),
  );
  return found;
}

// Guessing a progression's key. Each quality's family, and the families a key's own chords have, by
// how far their root is above its tonic: in major I maj7, ii m7, iii m7, IV maj7, V7, vi m7, viiø; in
// minor i m7 (or m6), iiø, ♭III maj7, iv m7, v m7 or V7, ♭VI maj7, ♭VII7, vii°7.
const FAMILY = {
  maj7: 'maj',
  maj6: 'maj',
  augMaj7: 'maj',
  dom7: 'dom',
  sus4: 'dom',
  dom7b5: 'dom',
  aug7: 'dom',
  m7: 'min',
  m6: 'min',
  mMaj7: 'min',
  m7b5: 'half',
  dim7: 'dim',
};
const KEY_CHORDS = {
  major: { 0: ['maj'], 2: ['min'], 4: ['min'], 5: ['maj'], 7: ['dom'], 9: ['min'], 11: ['half'] },
  minor: { 0: ['min'], 2: ['half'], 3: ['maj'], 5: ['min'], 7: ['min', 'dom'], 8: ['maj'], 10: ['dom'], 11: ['dim'] },
};

/**
 * The key a progression is most likely in, of the 24 major and minor keys: the one whose own chords
 * it uses most. A chord that's one of the key's seventh chords (KEY_CHORDS) counts 2, a dominant on
 * a major key's tonic (a blues I7) 1, any other chord on a note of the key's scale ½. Its tonic chord
 * counts 1½ more first and 2 more last (half that as an I7), and a V7 going to the tonic 1 more.
 * Even scores go to major, then to fewer sharps or flats. So Dm7 G7 Cmaj7 is in C, G♯m alone in G♯
 * minor and Dm7♭5 G7 Cm6 in C minor. { key (as KEYS names it), minor }, or null with no chords.
 */
export function guessKey(chords) {
  if (!chords.length) return null;
  const rootPc = (c) => mod(NATURAL[c.root.letter] + c.root.acc, 12);
  let best = null;
  for (const minor of [false, true]) {
    const own = KEY_CHORDS[minor ? 'minor' : 'major'];
    for (let tonic = 0; tonic < 12; tonic++) {
      const at = (c) => ({ deg: mod(rootPc(c) - tonic, 12), family: FAMILY[c.quality] });
      // How much a chord is this key's tonic: 1 as its I (or i), ½ as a blues I7.
      const tonicness = (c) => {
        const { deg, family } = at(c);
        if (deg !== 0) return 0;
        return own[0].includes(family) ? 1 : !minor && family === 'dom' ? 0.5 : 0;
      };
      let score = 1.5 * tonicness(chords[0]) + 2 * tonicness(chords.at(-1));
      chords.forEach((c, i) => {
        const { deg, family } = at(c);
        if (own[deg]?.includes(family)) score += 2;
        else if (!minor && deg === 0 && family === 'dom') score += 1;
        else if (own[deg]) score += 0.5;
        if (deg === 7 && family === 'dom' && i + 1 < chords.length && tonicness(chords[i + 1]) > 0) score += 1;
      });
      const signs = Number.parseInt(keySignature(KEYS[tonic], minor), 10) || 0;
      const better = !best || score > best.score || (score === best.score && (minor < best.minor || (minor === best.minor && signs < best.signs)));
      if (better) best = { score, minor, signs, key: KEYS[tonic] };
    }
  }
  return { key: best.key, minor: best.minor };
}

/** "G major", "C♯ minor" (for D♭ with `minor`). */
export function keyName(key, minor = false) {
  return minor ? `${minorName(key)} minor` : `${key} major`;
}

/** A key's sharps or flats, "1♯" or "3♭", or "" for C major and A minor. */
export function keySignature(key, minor = false) {
  const tonic = parseRoot(minor ? minorName(key) : key);
  const accs = (minor ? NATURAL_MINOR : MAJOR_SCALE).map((semis, i) => spell(tonic, i + 1, semis).acc);
  const count = accs.reduce((sum, acc) => sum + Math.abs(acc), 0);
  return count ? `${count}${accs.some((acc) => acc > 0) ? '♯' : '♭'}` : '';
}

// Transposing

/** A key (one of KEYS) moved up `semitones`, as KEYS names it. */
export function transposeKey(key, semitones) {
  return KEYS[mod(KEYS.indexOf(key) + semitones, 12)];
}

/**
 * How far up a progression moves from one key to another, in semitones (0–11): as far apart as the
 * two are on the circle, a fifth a place, so each chord keeps its place in the key: Am7, the vi in
 * C, is Em7 in G. A major key and its relative minor share a place, so between them nothing moves.
 */
export function keyShift(from, fromMinor, to, toMinor) {
  const place = (key, minor) => circleIndex(KEYS.indexOf(key) + (minor ? 3 : 0));
  return mod(7 * (place(to, toMinor) - place(from, fromMinor)), 12);
}

/** How many sharps and flats spelling a chord takes, its slash bass's too; a double one counts twice. */
function accidentalCount(chord) {
  const written = chord.approx && chord.text ? readSymbol(chord.text) : null;
  const tones = written?.tones || QUALITIES[chord.quality].tones;
  const notes = tones.reduce((sum, [deg, semis]) => sum + Math.abs(spell(chord.root, deg, semis).acc), 0);
  return notes + Math.abs(written?.bass?.acc || 0);
}

/**
 * A chord moved up `semitones`, its root (and a slash chord's bass) by `letters` letter names, so
 * the chords of a progression keep their spelling to each other. Null when the root or the bass
 * would need a double sharp or flat.
 */
function moveChord(chord, letters, semitones) {
  const root = spell(chord.root, letters + 1, semitones);
  if (Math.abs(root.acc) > 1) return null;
  const moved = { ...chord, root: { letter: root.letter, acc: root.acc } };
  const m = chord.text ? SYMBOL.exec(chord.text.trim()) : null;
  if (!m) return moved;
  let fits = true;
  const suffix = m[3].replace(/\/([A-Ga-g])(♯|♭|#|b)?$/, (_, letter, acc) => {
    const bass = spell({ letter: LETTERS.indexOf(letter.toUpperCase()), acc: accidentalValue(acc) }, letters + 1, semitones);
    if (Math.abs(bass.acc) > 1) fits = false;
    return `/${LETTERS[bass.letter]}${accidental(bass.acc)}`;
  });
  moved.text = rootName(moved.root) + suffix;
  return fits ? moved : null;
}

/**
 * The chords moved up `semitones` (Dm7 G7 Cmaj7 up 5 is Gm7 C7 Fmaj7), spelled with as few sharps
 * and flats as they can be, all by the same letter names: A♭m7 D♭7 G♭maj7 up 5 is C♯m7 F♯7 Bmaj7,
 * not D♭m7 G♭7 C♭maj7. When sharps and flats come out even, flats. A slash chord's bass moves with
 * it (C/E to F/A); its length, scale and roman numeral stay.
 */
export function transposeChords(chords, semitones) {
  const s = mod(semitones, 12);
  if (!s) return chords.map((c) => ({ ...c, root: { ...c.root } }));
  let best = null;
  for (let letters = 0; letters < 7; letters++) {
    const moved = chords.map((c) => moveChord(c, letters, s));
    if (moved.some((c) => !c)) continue;
    const count = moved.reduce((sum, c) => sum + accidentalCount(c), 0);
    const sharps = moved.reduce((sum, c) => sum + chordNotes(c).filter((t) => t.acc > 0).length, 0);
    if (!best || count < best.count || (count === best.count && sharps < best.sharps)) best = { moved, count, sharps };
  }
  return best.moved;
}

/**
 * A voicing's id (from voicings()) moved `semitones` up the neck, with its chord: the same shape
 * that many frets higher, or an octave less lower when that doesn't fit in `frets`. The smaller
 * move when both fit; null when neither does.
 */
export function shiftVoicing(id, semitones, frets) {
  const [drop, set, list] = id.split('.');
  const at = list.split('-').map(Number);
  const s = mod(semitones, 12);
  const by = [s, s - 12]
    .filter((d) => at.every((f) => f + d >= 0 && f + d <= frets))
    .sort((a, b) => Math.abs(a) - Math.abs(b))[0];
  return by == null ? null : `${drop}.${set}.${at.map((f) => f + by).join('-')}`;
}

// Walking bass

// The notes a walking line uses, as MIDI: an upright bass's E1 to D3. A line with nothing before it
// starts on the root nearest C♯2, and drifts back toward there as it goes.
export const BASS_RANGE = [28, 50];
const BASS_HOME = 37;

/** Numbers from 0 to 1 that come out the same for the same seed (mulberry32). */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The note of pitch class `pc` in the bass's range nearest to `near`. */
function bassNear(pc, near) {
  let best = null;
  for (let m = BASS_RANGE[0]; m <= BASS_RANGE[1]; m++) {
    if (mod(m - pc, 12) === 0 && (best == null || Math.abs(m - near) < Math.abs(best - near))) best = m;
  }
  return best;
}

// What a step of the line costs, by its size in semitones: steps and thirds are the walk, a 4th or
// a 5th now and then, the tritone hardly ever.
const STEP_COST = [9, 0, 0, 0.4, 0.5, 1, 2.6, 1.3];
// Ways into the next note: [semitones from it, cost]. A half step either side, a step of the scale,
// or its 5th above or below.
const APPROACHES = [[-1, 0], [1, 0.1], [-2, 0.6], [2, 0.6], [7, 1.1], [-5, 1.2]];

/**
 * One bar (or half a bar) of the line: `length` beats from `start`, leading to `target`, the note
 * after them. The beats between walk the chord's tones and scale, by a 5th at most, a chord tone on
 * beat 3; the last leads into `target` (APPROACHES). The cheapest line wins, with a little chance.
 */
function walkTo(start, target, length, { tones, scale, random }) {
  const [low, high] = BASS_RANGE;
  const inRange = (m) => m >= low && m <= high;
  const isTone = (m) => tones.includes(mod(m, 12));
  const step = (a, b) => STEP_COST[Math.abs(a - b)] ?? 99;
  const ways = APPROACHES.map(([by, cost]) => [target + by, cost]).filter(
    ([m]) => inRange(m) && (Math.abs(m - target) !== 2 || scale.has(mod(m, 12))),
  );
  if (length < 2) return [start];
  // Notes the line may go to from `m`: the scale's, a 5th away at most, not `m` again.
  const from = (m) => {
    const found = [];
    for (let n = Math.max(low, m - 7); n <= Math.min(high, m + 7); n++) if (n !== m && scale.has(mod(n, 12))) found.push(n);
    return found;
  };
  // Going on the same way costs nothing; turning back, a little.
  const turn = (a, b, c) => (Math.sign(b - a) !== Math.sign(c - b) ? 0.5 : 0);
  let best = null;
  const consider = (notes, cost) => {
    const total = cost + random() * 2.6;
    if (!best || total < best.total) best = { notes, total };
  };
  for (const [last, wayCost] of ways) {
    if (length === 2) {
      if (last !== start && Math.abs(last - start) <= 7) consider([start, last], wayCost + step(start, last));
      continue;
    }
    for (const a of from(start)) {
      // A note outside the chord on beat 2 comes by step.
      const passing = isTone(a) ? 0 : Math.abs(a - start) > 2 ? 1.2 : 0.2;
      if (length === 3) {
        if (last !== a && Math.abs(last - a) <= 7) consider([start, a, last], wayCost + step(start, a) + step(a, last) + passing + turn(start, a, last));
        continue;
      }
      for (const b of from(a)) {
        if (!isTone(b) || last === b || Math.abs(last - b) > 7) continue;
        const cost = wayCost + step(start, a) + step(a, b) + step(b, last) + passing + turn(start, a, b) + turn(a, b, last);
        consider([start, a, b, last], cost);
      }
    }
  }
  if (best) return best.notes;
  // Nowhere to go within a 5th (a target far off at the edge of the range): half steps toward it.
  const line = [start];
  while (line.length < length) line.push(line.at(-1) + (target > line.at(-1) ? 1 : -1));
  return line;
}

/**
 * A walking bass line for the progression, a note on every beat, as MIDI numbers. Each chord starts
 * on its root; the beats after it walk through its chord tones and scale, with a chord tone on beat
 * 3; and its last beat leads into the next chord's root by a half step, a step of the scale, or the
 * root's 5th. A chord of two bars or more lands on another of its tones at each new bar (its 5th,
 * 3rd, or root an octave away). The line moves by a 5th at most and never stays on a note.
 *
 * `next` is the chord after the last one (the first again, round and round); `from`, the note the
 * line before this one led to, where this one starts; `seed` chooses among lines that fit as well,
 * so each time round can be another. { notes, landing }: `landing` is the next chord's root, where
 * the last note leads.
 */
export function walkingBass(chords, { next = chords[0], from = null, seed = 1 } = {}) {
  const random = seeded(seed);
  const notes = [];
  const rootPc = (chord) => mod(NATURAL[chord.root.letter] + chord.root.acc, 12);
  let landing = from;
  chords.forEach((chord, i) => {
    const after = chords[i + 1] || next;
    const tones = chordTones(chord).map((t) => t.pc);
    const scale = new Set([...scaleNotes(chord, chordScale(chord)).map((t) => t.pc), ...tones]);
    let down = landing != null && mod(landing - tones[0], 12) === 0 ? landing : bassNear(tones[0], landing ?? BASS_HOME);
    const cells = [];
    for (let left = chord.beats || DEFAULT_BEATS; left > 0; left -= 4) cells.push(Math.min(4, left));
    cells.forEach((length, k) => {
      // Toward the middle of the range, so the line doesn't wander off the top or the bottom.
      const toward = down + (BASS_HOME - down) * 0.35;
      let goal;
      if (k === cells.length - 1) {
        goal = bassNear(rootPc(after), toward);
      } else {
        // A new bar in the same chord: its 5th, 3rd or root, somewhere other than where it is.
        const choices = [tones[2], tones[1], tones[0]].map((pc) => bassNear(pc, toward)).filter((m) => m !== down);
        goal = choices[Math.floor(random() * choices.length)] ?? down;
      }
      notes.push(...walkTo(down, goal, length, { tones, scale, random }));
      down = goal;
    });
    landing = down;
  });
  return { notes, landing };
}
