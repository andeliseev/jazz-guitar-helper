// Tests for src/theory.js: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BASS_RANGE,
  CIRCLE,
  DROPS,
  KEYS,
  MAX_SPAN,
  PRESETS,
  QUALITIES,
  SCALES,
  TUNING,
  chordName,
  chordNotes,
  chordScale,
  chordSymbol,
  chordTones,
  circlePlace,
  defaultScale,
  degreeLabel,
  fretText,
  guessKey,
  keyChords,
  keyName,
  keyShift,
  keySignature,
  lengthName,
  scaleChoices,
  scaleName,
  scaleNotes,
  scaleOnNeck,
  staffStep,
  inversionName,
  notesOnNeck,
  parseChord,
  parseChords,
  presetChords,
  shiftVoicing,
  suggestChords,
  transposeChords,
  transposeKey,
  voiceLead,
  voicings,
  walkingBass,
} from '../src/theory.js';

function chord(text) {
  const c = parseChord(text);
  assert.ok(c, `reads ${text}`);
  return c;
}
const notes = (text) => chordTones(chord(text)).map((t) => t.name).join(' ');
const shapes = (text, drop, set, options) => voicings(chord(text), drop, set, options).map(fretText);

test('spells chord tones from the root', () => {
  assert.equal(notes('Dm7'), 'D F A C');
  assert.equal(notes('G7'), 'G B D F');
  assert.equal(notes('Cmaj7'), 'C E G B');
  assert.equal(notes('Bbmaj7'), 'B♭ D F A');
  assert.equal(notes('F#m7b5'), 'F♯ A C E');
  assert.equal(notes('Dbmaj7'), 'D♭ F A♭ C');
  assert.equal(notes('C#7'), 'C♯ E♯ G♯ B');
  assert.equal(notes('Abm6'), 'A♭ C♭ E♭ F');
  // B♭♭ and D♭♭ read as the notes they sound as.
  assert.equal(notes('Ebdim7'), 'E♭ G♭ A C');
});

test('labels intervals', () => {
  const labels = (text) => chordTones(chord(text)).map((t) => t.label).join(' ');
  assert.equal(labels('Cmaj7'), 'R 3 5 7');
  assert.equal(labels('Cm7b5'), 'R ♭3 ♭5 ♭7');
  assert.equal(labels('Cdim7'), 'R ♭3 ♭5 ♭♭7');
  assert.equal(labels('C7sus4'), 'R 4 5 ♭7');
  assert.equal(labels('Cm6'), 'R ♭3 5 6');
  assert.equal(labels('C7#5'), 'R 3 ♯5 ♭7');
});

test('reads the usual ways of writing each chord', () => {
  const cases = {
    'CΔ7': 'Cmaj7', 'CΔ': 'Cmaj7', 'C^7': 'Cmaj7', 'CM7': 'Cmaj7', 'Cma7': 'Cmaj7', 'CMaj7': 'Cmaj7', 'Cj7': 'Cmaj7',
    'C7': 'C7',
    'C-7': 'Cm7', 'Cmin7': 'Cm7', 'Cmi7': 'Cm7', 'Cm7': 'Cm7',
    'Cø': 'Cm7♭5', 'Cø7': 'Cm7♭5', 'Cm7-5': 'Cm7♭5', 'Cm7(b5)': 'Cm7♭5', 'C-7b5': 'Cm7♭5',
    'Co7': 'C°7', 'C°7': 'C°7', 'C°': 'C°7', 'Cdim': 'C°7', 'Cdim7': 'C°7',
    'C6': 'C6', 'C-6': 'Cm6', 'Cm6': 'Cm6',
    'Cm(maj7)': 'Cm(maj7)', 'C-Δ7': 'Cm(maj7)', 'CmM7': 'Cm(maj7)', 'CminMaj7': 'Cm(maj7)',
    'C7sus4': 'C7sus4', 'C7sus': 'C7sus4',
    'C7b5': 'C7♭5', 'C7(♭5)': 'C7♭5',
    'C7#5': 'C7♯5', 'C+7': 'C7♯5', 'Caug7': 'C7♯5', 'C7+': 'C7♯5',
    'CΔ#5': 'Cmaj7♯5', 'Cmaj7#5': 'Cmaj7♯5', 'C+maj7': 'Cmaj7♯5',
    'B♭7': 'B♭7', 'Bb7': 'B♭7', 'F♯m7': 'F♯m7', 'F#m7': 'F♯m7', 'ebm7': 'E♭m7',
  };
  for (const [text, name] of Object.entries(cases)) {
    const c = chord(text);
    assert.equal(chordName(c), name, text);
    assert.equal(c.approx, false, `${text} is exactly ${name}`);
  }
});

test('shows other chords as the nearest one it voices', () => {
  const cases = {
    'Cmaj9': 'Cmaj7', 'CΔ7#11': 'Cmaj7', 'C69': 'C6', 'C': 'C6', 'Cadd9': 'C6',
    'Cm': 'Cm7', 'Cm9': 'Cm7', 'Cm11': 'Cm7', 'C-9': 'Cm7', 'Cm69': 'Cm6',
    'C9': 'C7', 'C13': 'C7', 'C7b9': 'C7', 'C7#9': 'C7', 'C7alt': 'C7', 'C7(b9,#11)': 'C7',
    'C9sus4': 'C7sus4', 'C11': 'C7sus4', 'Csus': 'C7sus4', 'C+': 'C7♯5', 'C9b5': 'C7♭5',
    'C/E': 'C6', 'Dm7/G': 'Dm7',
  };
  for (const [text, name] of Object.entries(cases)) {
    const c = chord(text);
    assert.equal(chordName(c), name, text);
    assert.equal(c.approx, true, `${text} is shown as ${name}`);
  }
});

test('suggests chords for what is being typed', () => {
  const texts = (token) => suggestChords(token).map((s) => s.text);
  // A root alone: every chord the app voices.
  assert.equal(suggestChords('D').length, 12);
  assert.equal(texts('D')[0], 'Dmaj7');
  // A lone m is minor: no maj chords, and the nearby ones come after.
  assert.deepEqual(texts('Dm'), ['Dm7', 'Dm7♭5', 'Dm6', 'Dm(maj7)', 'Dm9', 'Dm11']);
  assert.deepEqual(texts('G7b'), ['G7♭5', 'G7♭9', 'G7♭13']);
  assert.deepEqual(texts('C+'), ['C7♯5', 'Cmaj7♯5']);
  assert.deepEqual(texts('Bø'), ['Bm7♭5']);
  assert.deepEqual(texts('bbΔ'), ['B♭maj7', 'B♭maj7♯5', 'B♭maj9', 'B♭maj7♯11']);
  assert.deepEqual(texts('F#°'), ['F♯°7']);
  assert.deepEqual(texts('H7'), []);
  assert.deepEqual(texts(''), []);
  // What each one is, and how a nearby one shows.
  const [dm7] = suggestChords('Dm7');
  assert.deepEqual(dm7, { text: 'Dm7', quality: 'm7', desc: 'minor 7th · D–7', approx: false });
  const g9 = suggestChords('G9')[0];
  assert.equal(g9.desc, 'voiced as G7');
  assert.equal(g9.approx, true);
  // Every suggestion reads back as the chord it says.
  for (const token of ['D', 'Dm', 'G7', 'Cmaj', 'Esus', 'A9']) {
    for (const s of suggestChords(token)) {
      const c = parseChord(s.text);
      assert.ok(c, s.text);
      assert.equal(c.quality, s.quality, s.text);
      assert.equal(c.approx, s.approx, s.text);
    }
  }
});

test('reads a list of chords and says what it could not read', () => {
  const { chords, bad } = parseChords('Dm7 G7 | Cmaj7, % H7 C5');
  assert.deepEqual(chords.map(chordName), ['Dm7', 'G7', 'Cmaj7']);
  assert.deepEqual(bad, ['H7', 'C5']);
});

test('finds every drop 2 voicing on the middle strings', () => {
  assert.deepEqual(shapes('Cmaj7', 'drop2', '5432'), [
    'x 2 2 0 1 x',
    'x 3 5 4 5 x',
    'x 7 9 5 8 x',
    'x 10 10 9 12 x',
    'x 14 14 12 13 x',
  ]);
  assert.deepEqual(shapes('Cmaj7', 'drop2', '5432', { openStrings: false }).length, 4);
});

test('finds the familiar shapes', () => {
  // The open Dm7 and G7 chords are drop 2 voicings on the top strings.
  assert.ok(shapes('Dm7', 'drop2', '4321').includes('x x 0 2 1 1'));
  assert.ok(shapes('G7', 'drop2', '4321').includes('x x 0 0 0 1'));
  assert.ok(shapes('G7', 'drop2', '4321').includes('x x 3 4 3 3'));
  // Drop 3 with the root on the low E string, the 5th string muted.
  assert.ok(shapes('Cmaj7', 'drop3', '6432').includes('8 x 9 9 8 x'));
  assert.ok(shapes('G7', 'drop3', '6432').includes('3 x 3 4 3 x'));
  // Drop 2&4 with the root on the low E string.
  assert.ok(shapes('Cmaj7', 'drop24', '6532').includes('8 10 x 9 12 x'));
});

test('names inversions after the bass note', () => {
  const found = voicings(chord('Cmaj7'), 'drop2', '5432');
  const byFrets = Object.fromEntries(found.map((v) => [fretText(v), inversionName(v)]));
  assert.equal(byFrets['x 3 5 4 5 x'], 'Root position');
  assert.equal(byFrets['x 7 9 5 8 x'], '1st inversion, 3 in the bass');
  assert.equal(byFrets['x 10 10 9 12 x'], '2nd inversion, 5 in the bass');
  assert.equal(byFrets['x 2 2 0 1 x'], '3rd inversion, 7 in the bass');
});

test('every chord has all four inversions on every string set, within the stretch limit', () => {
  for (const quality of Object.keys(QUALITIES)) {
    const c = { root: { letter: 0, acc: 0 }, quality };
    const pcs = chordTones(c).map((t) => t.pc).sort((a, b) => a - b);
    for (const [drop, { sets }] of Object.entries(DROPS)) {
      for (const set of sets) {
        const found = voicings(c, drop, set, { frets: 24 });
        const label = `${chordName(c)} ${drop} ${set}`;
        assert.deepEqual([...new Set(found.map((v) => v.inversion))].sort(), [0, 1, 2, 3], label);
        for (const v of found) {
          assert.deepEqual(v.notes.map((n) => n.string), [...set].map(Number), label);
          assert.deepEqual(v.notes.map((n) => ((n.pitch % 12) + 12) % 12).sort((a, b) => a - b), pcs, label);
          for (let i = 1; i < 4; i++) assert.ok(v.notes[i].pitch > v.notes[i - 1].pitch, `${label} rises`);
          for (const n of v.notes) assert.equal(n.pitch, TUNING[n.string] + n.fret, label);
          assert.ok(v.span <= MAX_SPAN, label);
        }
      }
    }
  }
});

test('drop voicings move the right voice down an octave', () => {
  // Root position C E G B: Drop 2 lowers G, Drop 3 lowers E, Drop 2&4 lowers G and C.
  const lowToHigh = (drop, set) =>
    voicings(chord('Cmaj7'), drop, set, { frets: 24 })
      .filter((v) => v.notes[3].tone.label === '7')
      .map((v) => v.notes.map((n) => n.tone.label).join(' '));
  assert.ok(lowToHigh('drop2', '4321').includes('5 R 3 7'));
  assert.ok(lowToHigh('drop3', '6432').includes('3 R 5 7'));
  assert.ok(lowToHigh('drop24', '6532').includes('R 5 3 7'));
});

test('finds every note of a chord on the neck', () => {
  const notes = notesOnNeck(chord('Cmaj7'));
  const onHighE = notes.filter((n) => n.string === 1).map((n) => n.fret);
  assert.deepEqual(onHighE, [0, 3, 7, 8, 12, 15]); // E G B C E G
  assert.ok(notes.every((n) => [0, 4, 7, 11].includes(n.pitch % 12) && n.pitch === TUNING[n.string] + n.fret));
  assert.deepEqual([...new Set(notes.map((n) => n.string))], [1, 2, 3, 4, 5, 6]);
  assert.ok(notesOnNeck(chord('Cmaj7'), { openStrings: false }).every((n) => n.fret > 0));
  assert.ok(notesOnNeck(chord('Cmaj7'), { frets: 24 }).some((n) => n.fret === 24));
});

test('reads every note a chord symbol asks for', () => {
  const notes = (text) => {
    const all = chordNotes(chord(text));
    return `${all.map((t) => t.name).join(' ')} / ${all.map((t) => t.label).join(' ')}`;
  };
  // Voiced as the nearest chord, named and spelled as written.
  const g = chord('G7#5b9');
  assert.equal(chordName(g), 'G7♯5');
  assert.equal(chordSymbol(g), 'G7♯5♭9');
  assert.equal(notes('G7#5b9'), 'G B D♯ F A♭ / R 3 ♯5 ♭7 ♭9');
  assert.equal(notes('G7alt'), 'G B F A♭ A♯ C♯ E♭ / R 3 ♭7 ♭9 ♯9 ♯11 ♭13');
  assert.equal(notes('Cmaj9'), 'C E G B D / R 3 5 7 9');
  assert.equal(notes('C13'), 'C E G B♭ D A / R 3 5 ♭7 9 13');
  assert.equal(notes('Dm11'), 'D F A C E G / R ♭3 5 ♭7 9 11');
  assert.equal(notes('Dm13'), 'D F A C E G B / R ♭3 5 ♭7 9 11 13');
  // A dominant 11th without its 3rd, as jazz players read it: C9sus4.
  assert.equal(notes('C11'), 'C G B♭ D F / R 5 ♭7 9 11');
  assert.equal(notes('C6/9'), 'C E G A D / R 3 5 6 9');
  assert.equal(notes('C69'), notes('C6/9'));
  assert.equal(notes('B♭7♯11'), 'B♭ D F A♭ E / R 3 5 ♭7 ♯11');
  assert.equal(notes('Bø9'), 'B D F A C♯ / R ♭3 ♭5 ♭7 9');
  assert.equal(notes('G13b9'), 'G B D F A♭ E / R 3 5 ♭7 ♭9 13');
  assert.equal(notes('C13sus4'), 'C F G B♭ D A / R 4 5 ♭7 9 13');
  assert.equal(notes('E7(b9,#11)'), 'E G♯ B D F A♯ / R 3 5 ♭7 ♭9 ♯11');
  // Triads stay triads, though they're voiced as four-note chords.
  assert.equal(notes('C'), 'C E G / R 3 5');
  assert.equal(notes('Cm'), 'C E♭ G / R ♭3 5');
  assert.equal(notes('C+'), 'C E G♯ / R 3 ♯5');
  assert.equal(notes('Csus'), 'C F G / R 4 5');
  assert.equal(notes('Cadd9'), 'C E G D / R 3 5 9');
  // A slash chord's bass is one of its notes.
  assert.equal(notes('Dm7/G'), 'D F A C G / R ♭3 5 ♭7 4');
  assert.equal(notes('C/E'), 'C E G / R 3 5');
  // A chord voiced as written, or a ready-made one, has its four tones; so does a suffix the app
  // voices as the nearest but can't read in full.
  assert.deepEqual(chordNotes(chord('F♯ø')), chordTones(chord('F♯ø')));
  const [ii] = presetChords('ii-V-I', 'C');
  assert.deepEqual(chordNotes(ii), chordTones(ii));
  assert.equal(notes('Cm7?'), 'C E♭ G B♭ / R ♭3 5 ♭7');
  // Every note that reads also comes out as one note per pitch.
  for (const text of ['G7alt', 'C13#11', 'C7#5b13', 'Bb7b5#11']) {
    const pcs = chordNotes(chord(text)).map((t) => t.pc);
    assert.equal(new Set(pcs).size, pcs.length, `${text} has each note once`);
  }
  // Written with proper signs.
  assert.equal(chordSymbol(chord('bb-9')), 'B♭–9');
  assert.equal(chordSymbol(chord('C^9')), 'CΔ9');
  assert.equal(chordSymbol(chord('Bb7/Ab')), 'B♭7/A♭');
  assert.equal(chordSymbol(chord('Dm7')), 'Dm7');
  // All notes and Chord tones find every one of them on the neck: ♭9 of G7♯5♭9 is A♭.
  assert.ok(notesOnNeck(chord('G7#5b9')).some((n) => n.string === 1 && n.fret === 4 && n.tone.label === '♭9'));
});

test('offers scales to improvise over each chord', () => {
  const notes = (text, scale) => {
    const c = chord(text);
    const all = scaleNotes(c, scale ?? chordScale(c));
    return `${all.map((t) => t.name).join(' ')} / ${all.map((t) => t.label).join(' ')}`;
  };
  assert.equal(chordScale(chord('Dm7')), 'dorian');
  // The chord's own notes keep their labels; the others are tensions above the octave.
  assert.equal(notes('Dm7'), 'D E F G A B C / R 9 ♭3 11 5 13 ♭7');
  assert.equal(chordScale(chord('G7')), 'mixolydian');
  assert.equal(notes('G7', 'altered'), 'G A♭ A♯ B C♯ E♭ F / R ♭9 ♯9 3 ♯11 ♭13 ♭7');
  assert.equal(notes('C7', 'blues'), 'C E♭ F G♭ G B♭ / R ♭3 11 ♭5 5 ♭7');
  // Tensions written in a chord choose its scale, and keep the chord's names in it: D♯ is its ♯5.
  assert.equal(chordScale(chord('G7#5b9')), 'altered');
  assert.equal(notes('G7#5b9'), 'G A♭ A♯ B C♯ D♯ F / R ♭9 ♯9 3 ♯11 ♯5 ♭7');
  assert.equal(chordScale(chord('G7alt')), 'altered');
  assert.equal(chordScale(chord('G13b9')), 'halfWhole');
  assert.equal(chordScale(chord('G7b9b13')), 'phrygianDominant');
  assert.equal(chordScale(chord('G7#11')), 'lydianDominant');
  assert.equal(chordScale(chord('Cmaj7#11')), 'lydian');
  assert.equal(chordScale(chord('Bø9')), 'locrian2');
  assert.equal(chordScale(chord('F♯ø')), 'locrian');
  assert.equal(chordScale(chord('E°7')), 'wholeHalf');
  // Every quality has scales, its default among them, each with every note once.
  for (const quality of Object.keys(QUALITIES)) {
    const c = { root: { letter: 0, acc: 0 }, quality };
    assert.ok(scaleChoices(c).includes(defaultScale(c)), `${quality}'s default is offered`);
    for (const s of scaleChoices(c)) {
      const pcs = scaleNotes(c, s).map((t) => t.pc);
      assert.equal(new Set(pcs).size, pcs.length, `${quality} ${s} has each note once`);
    }
  }
  // A scale chosen for another chord gives way to the default.
  assert.equal(chordScale({ ...chord('Dm7'), scale: 'altered' }), 'dorian');
  assert.equal(chordScale({ ...chord('G7'), scale: 'altered' }), 'altered');
  // Ready-made progressions bring their scales and lengths.
  const [iii, VI] = presetChords('iii-VI-ii-V', 'C');
  assert.equal(scaleName(iii, chordScale(iii)), 'E Phrygian');
  assert.equal(scaleName(VI, chordScale(VI)), 'A Phrygian dominant');
  assert.deepEqual(presetChords('ii-V-I', 'C').map((c) => c.beats), [4, 4, 8]);
  assert.deepEqual([2, 4, 8].map(lengthName), ['½ bar', '1 bar', '2 bars']);
  // On the neck: D Dorian on the high E string.
  const onHighE = scaleOnNeck(chord('Dm7'), 'dorian', { frets: 12 }).filter((n) => n.string === 1);
  assert.deepEqual(onHighE.map((n) => n.fret), [0, 1, 3, 5, 7, 8, 10, 12]); // E F G A B C D E
});

test('numbers a scale by its degrees, within the octave', () => {
  const degrees = (text, scale) => {
    const c = chord(text);
    return scaleNotes(c, scale ?? chordScale(c)).map((t) => degreeLabel(t.label)).join(' ');
  };
  // A pentatonic box as it's learned, the 4 that tensions call the 11. The pentatonics and the blues
  // scale are always numbered this way; the others when Scale notes says so.
  assert.deepEqual(Object.keys(SCALES).filter((s) => SCALES[s].degrees), ['majorPentatonic', 'minorPentatonic', 'blues']);
  assert.equal(degrees('Am7', 'minorPentatonic'), 'R ♭3 4 5 ♭7');
  assert.equal(degrees('Cmaj7', 'majorPentatonic'), 'R 2 3 5 6');
  assert.equal(degrees('C7', 'blues'), 'R ♭3 4 ♭5 5 ♭7');
  assert.equal(degrees('Dm7'), 'R 2 ♭3 4 5 6 ♭7');
  assert.equal(degrees('G7', 'altered'), 'R ♭2 ♯2 3 ♯4 ♭6 ♭7');
  // A tension of the chord's own is numbered the same way: Dm9's E is its 2.
  assert.equal(degrees('Dm9'), 'R 2 ♭3 4 5 6 ♭7');
  assert.equal(degrees('G7#5b9'), 'R ♭2 ♯2 3 ♯4 ♯5 ♭7');
  assert.deepEqual(['R', '♭3', '♭♭7', '9', '♭9', '♯9', '11', '♯11', '13', '♭13'].map(degreeLabel), ['R', '♭3', '♭♭7', '2', '♭2', '♯2', '4', '♯4', '6', '♭6']);
  // Every scale over every quality, in every key: each note a degree from 1 to 7, and named once.
  for (const quality of Object.keys(QUALITIES)) {
    for (const key of KEYS) {
      const c = { root: chord(key).root, quality };
      for (const s of scaleChoices(c)) {
        const labels = scaleNotes(c, s).map((t) => degreeLabel(t.label));
        for (const label of labels) assert.match(label, /^(R|[♭♯]{0,2}[2-7])$/, `${chordName(c)} ${s}: ${label}`);
        assert.equal(new Set(labels).size, labels.length, `${chordName(c)} ${s} names each note once`);
      }
    }
  }
});

test('places notes on the staff', () => {
  // Steps of the scale from C0: C4 is 28, E4 (the treble staff's bottom line) 30, B4 34.
  const [c, e, b] = chordTones(chord('Cmaj7')).filter((t) => [0, 4, 11].includes(t.pc));
  assert.equal(staffStep(c, 60), 28);
  assert.equal(staffStep(e, 64), 30);
  assert.equal(staffStep(b, 71), 34);
  // Spelled notes sit on their own letter: B♯3 (MIDI 60) is a step under C4, C♭5 (71) a step over B4.
  assert.equal(staffStep({ letter: 6, acc: 1 }, 60), 27);
  assert.equal(staffStep({ letter: 0, acc: -1 }, 71), 35);
});

test('stays within the frets shown', () => {
  for (const v of voicings(chord('F7'), 'drop2', '6543', { frets: 12 })) {
    assert.ok(v.high <= 12 && v.low >= 0);
  }
});

test('leads voices to the nearest voicing on the same strings', () => {
  const lists = ['Dm7', 'G7', 'Cmaj7'].map((t) => voicings(chord(t), 'drop2', '4321'));
  const start = lists[0].find((v) => fretText(v) === 'x x 0 2 1 1');
  assert.deepEqual(voiceLead(lists, 0, start).map(fretText), ['x x 0 2 1 1', 'x x 0 0 0 1', 'x x 2 4 1 3']);
  // From the middle chord, both ways.
  const g7 = lists[1].find((v) => fretText(v) === 'x x 3 4 3 3');
  const path = voiceLead(lists, 1, g7);
  assert.equal(fretText(path[1]), 'x x 3 4 3 3');
  assert.ok(path.every((v) => v && v.set === '4321'));
});

test('leaves chords with no voicing on those strings out of the path', () => {
  const dm7 = voicings(chord('Dm7'), 'drop2', '4321');
  const g7Elsewhere = voicings(chord('G7'), 'drop2', '5432');
  const cmaj7 = voicings(chord('Cmaj7'), 'drop2', '4321');
  const path = voiceLead([dm7, g7Elsewhere, cmaj7], 0, dm7[0]);
  assert.equal(path[1], null);
  assert.equal(path[2], null);
});

test('builds progressions in any key', () => {
  const names = (id, key) => presetChords(id, key).map(chordName).join(' ');
  assert.equal(names('ii-V-I', 'C'), 'Dm7 G7 Cmaj7');
  assert.equal(names('ii-V-I', 'B♭'), 'Cm7 F7 B♭maj7');
  assert.equal(names('ii-V-I', 'F♯'), 'G♯m7 C♯7 F♯maj7');
  assert.equal(names('ii-V-I', 'D♭'), 'E♭m7 A♭7 D♭maj7');
  assert.equal(names('ii-V-i', 'C'), 'Dm7♭5 G7 Cm6');
  assert.equal(names('ii-V-i', 'D♭'), 'D♯m7♭5 G♯7 C♯m6');
  assert.equal(names('I-vi-ii-V', 'F'), 'Fmaj7 Dm7 Gm7 C7');
  assert.equal(names('iii-VI-ii-V', 'E♭'), 'Gm7 C7 Fm7 B♭7');
  assert.deepEqual(presetChords('ii-V-I', 'C').map((c) => c.role), ['ii', 'V', 'I']);
});

test('lays out the circle of fifths', () => {
  assert.equal(CIRCLE.map((p) => p.major).join(' '), 'C G D A E B F♯ D♭ A♭ E♭ B♭ F');
  assert.equal(CIRCLE.map((p) => p.minor).join(' '), 'Am Em Bm F♯m C♯m G♯m E♭m B♭m Fm Cm Gm Dm');
  assert.equal(CIRCLE.map((p) => p.half).join(' '), 'Bø F♯ø C♯ø G♯ø D♯ø A♯ø Fø Cø Gø Dø Aø Eø');
  // A minor's tonic as KEYS names it, for the presets: C♯ minor is D♭.
  assert.deepEqual([CIRCLE[4].minorKey, CIRCLE[6].minorKey], ['D♭', 'E♭']);
});

test('places chords on the circle', () => {
  const place = (text) => {
    const p = circlePlace(chord(text));
    return `${p.ring} ${p.index}`;
  };
  // Major and dominant chords at their root, outside.
  assert.equal(place('Cmaj7'), '0 0');
  assert.equal(place('G7'), '0 1');
  assert.equal(place('Ab7'), '0 8');
  assert.equal(place('C7alt'), '0 0');
  // Minor ones beside their relative major: Dm7 at F, C♯m7 at E.
  assert.equal(place('Dm7'), '1 11');
  assert.equal(place('C#m7'), '1 4');
  assert.equal(place('Cm9'), '1 9');
  // Half-diminished ones at the key they're the vii of: Bø in C, F♯ø in G.
  assert.equal(place('Bm7b5'), '2 0');
  assert.equal(place('F#ø'), '2 1');
});

test('names keys, their signatures and their chords', () => {
  assert.equal(keyName('G'), 'G major');
  assert.equal(keyName('D♭', true), 'C♯ minor');
  assert.deepEqual(['C', 'G', 'F', 'D♭', 'F♯', 'B'].map((k) => keySignature(k)), ['', '1♯', '1♭', '5♭', '6♯', '5♯']);
  assert.deepEqual(['A', 'C', 'E♭', 'D♭', 'A♭'].map((k) => keySignature(k, true)), ['', '3♭', '6♭', '4♯', '5♯']);
  const chords = (key, minor) =>
    keyChords(key, minor)
      .map((c) => `${[CIRCLE[c.index].major, CIRCLE[c.index].minor, CIRCLE[c.index].half][c.ring]} ${c.numeral}${c.tonic ? '*' : ''}`)
      .join(', ');
  assert.equal(chords('C'), 'F IV, C I*, G V, Dm ii, Am vi, Em iii, Bø viiø');
  assert.equal(chords('G'), 'C IV, G I*, D V, Am ii, Em vi, Bm iii, F♯ø viiø');
  assert.equal(chords('A', true), 'F VI, C III, G VII, Dm iv, Am i*, Em v, Bø iiø');
});

test('transposes progressions, keeping their spelling together', () => {
  const symbols = (chords) => chords.map(chordSymbol).join(' ');
  const iiVI = parseChords('Dm7 G7 Cmaj7').chords;
  assert.equal(symbols(transposeChords(iiVI, 5)), 'Gm7 C7 Fmaj7');
  assert.equal(symbols(transposeChords(iiVI, 0)), 'Dm7 G7 Cmaj7');
  // Around the circle, a fifth down each time: every key once, with as few sharps or flats as can be.
  let chords = iiVI;
  const keys = [];
  for (let k = 0; k < 12; k++) {
    chords = transposeChords(chords, 5);
    keys.push(chordSymbol(chords[2]));
  }
  assert.equal(keys.join(' '), 'Fmaj7 B♭maj7 E♭maj7 A♭maj7 D♭maj7 G♭maj7 Bmaj7 Emaj7 Amaj7 Dmaj7 Gmaj7 Cmaj7');
  assert.equal(symbols(transposeChords(parseChords('Abm7 Db7 Gbmaj7').chords, 5)), 'C♯m7 F♯7 Bmaj7');
  // A slash chord's bass moves along, and so does a chord voiced as the nearest one.
  const [slash, altered] = transposeChords(parseChords('C/E G7#5b9').chords, 5);
  assert.equal(chordSymbol(slash), 'F/A');
  assert.equal(chordNotes(slash).map((t) => t.name).join(' '), 'F A C');
  assert.equal(chordSymbol(altered), 'C7♯5♭9');
  assert.equal(chordNotes(altered).map((t) => t.name).join(' '), 'C E G♯ B♭ D♭');
  // Lengths, scales and roman numerals stay.
  const moved = transposeChords(presetChords('ii-V-I', 'C'), 5);
  assert.deepEqual(
    moved.map((c) => [chordName(c), c.role, c.beats, c.scale]),
    [['Gm7', 'ii', 4, 'dorian'], ['C7', 'V', 4, 'mixolydian'], ['Fmaj7', 'I', 8, 'ionian']],
  );
  assert.deepEqual(['C', 'F♯', 'B♭', 'B'].map((k) => transposeKey(k, 5)), ['F', 'B', 'E♭', 'E']);
});

test('guesses the key a progression is in', () => {
  const guess = (text) => {
    const found = guessKey(parseChords(text).chords);
    return keyName(found.key, found.minor);
  };
  assert.equal(guess('G#m'), 'G♯ minor');
  assert.equal(guess('Am7'), 'A minor');
  assert.equal(guess('Cmaj7'), 'C major');
  assert.equal(guess('G7'), 'G major');
  assert.equal(guess('Dm7 G7'), 'C major');
  assert.equal(guess('Dm7 G7 Cmaj7'), 'C major');
  assert.equal(guess('Cmaj7 Am7 Dm7 G7'), 'C major');
  assert.equal(guess('Em7 A7 Dm7 G7'), 'C major');
  assert.equal(guess('Bm7b5 E7 Am6'), 'A minor');
  assert.equal(guess('Fmaj7 Bbmaj7'), 'F major');
  // A ii–V–I in C, then one in G: where it ends.
  assert.equal(guess('Dm7 G7 Cmaj7 Am7 D7 Gmaj7'), 'G major');
  assert.equal(guessKey([]), null);
  // Every ready-made progression, in every key, is in the key it was made in.
  for (const preset of PRESETS) {
    for (const key of KEYS) {
      assert.deepEqual(guessKey(presetChords(preset.id, key)), { key, minor: !!preset.minor }, `${preset.name} in ${key}`);
    }
  }
});

test('moves between keys as far as they are apart on the circle', () => {
  // C to G is a place clockwise, a fifth up: Am7, the vi in C, is Em7 in G.
  assert.equal(keyShift('C', false, 'G', false), 7);
  assert.equal(chordSymbol(transposeChords([chord('Am7')], keyShift('C', false, 'G', false))[0]), 'Em7');
  // Back, and further round: G to C is up a fourth; C to D♭ is 7 places, up a half step.
  assert.equal(keyShift('G', false, 'C', false), 5);
  assert.equal(keyShift('C', false, 'D♭', false), 1);
  // A key and its relative minor share a place; minor keys move as their places do.
  assert.equal(keyShift('C', false, 'A', true), 0);
  assert.equal(keyShift('A', true, 'E', true), 7);
  assert.equal(keyShift('C', false, 'E', true), 7);
  assert.equal(keyShift('D♭', true, 'E♭', true), 2);
});

test('moves a pinned voicing with its chord', () => {
  const dm7 = voicings(chord('Dm7'), 'drop2', '4321').find((v) => fretText(v) === 'x x 0 2 1 1');
  const id = shiftVoicing(dm7.id, 5, 15);
  const gm7 = voicings(transposeChords([chord('Dm7')], 5)[0], 'drop2', '4321');
  assert.equal(fretText(gm7.find((v) => v.id === id)), 'x x 5 7 6 6');
  // Past the last fret it goes the other way, an octave less; with room both ways, the nearer.
  assert.equal(shiftVoicing('drop2.4321.10-12-11-11', 5, 15), 'drop2.4321.3-5-4-4');
  assert.equal(shiftVoicing('drop2.4321.10-12-11-11', 5, 17), 'drop2.4321.15-17-16-16');
  assert.equal(shiftVoicing('drop3.6432.0-12-13-13', 5, 15), null);
});

test('walks a bass line through the changes', () => {
  const pc = (m) => ((m % 12) + 12) % 12;
  const root = (c) => chordTones(c)[0].pc;
  const check = (chords, line, next = chords[0]) => {
    const { notes, landing } = line;
    assert.equal(notes.length, chords.reduce((sum, c) => sum + c.beats, 0));
    assert.ok(notes.every((m) => m >= BASS_RANGE[0] && m <= BASS_RANGE[1]));
    // Never the same note twice in a row, never more than a 5th at a time.
    const all = [...notes, landing];
    for (let i = 1; i < all.length; i++) assert.ok([1, 2, 3, 4, 5, 6, 7].includes(Math.abs(all[i] - all[i - 1])));
    let at = 0;
    chords.forEach((c, i) => {
      const tones = chordTones(c).map((t) => t.pc);
      assert.equal(pc(notes[at]), root(c));
      for (let bar = at; bar < at + c.beats; bar += 4) {
        // A new bar in the same chord starts on one of its tones; beat 3 is one too.
        if (bar > at) assert.ok(tones.includes(pc(notes[bar])));
        if (c.beats >= 4) assert.ok(tones.includes(pc(notes[bar + 2])));
      }
      // Its last beat leads into the next root: a half step, a whole step or a 5th away.
      const into = i + 1 < chords.length ? notes[at + c.beats] : landing;
      assert.ok([1, 2, 5, 7].includes(Math.abs(into - notes[at + c.beats - 1])));
      at += c.beats;
    });
    assert.equal(pc(landing), root(next));
  };
  for (const preset of PRESETS) {
    for (const key of KEYS) {
      const chords = presetChords(preset.id, key);
      for (let seed = 1; seed <= 20; seed++) check(chords, walkingBass(chords, { seed }));
    }
  }
  // Half-bar chords: the root, then the way into the next.
  const short = parseChords('Cmaj7 A7 Dm7 G7').chords.map((c) => ({ ...c, beats: 2 }));
  check(short, walkingBass(short, { seed: 5 }));
  // Four bars of one chord, then one more, then the chord after the last.
  const long = parseChords('Fm7 Bb7').chords.map((c, i) => ({ ...c, beats: i ? 4 : 16 }));
  const next = chord('Ebmaj7');
  check(long, walkingBass(long, { next, seed: 9 }), next);
  // The same seed, the same line; other seeds, other lines.
  const ii = presetChords('ii-V-I', 'C');
  assert.deepEqual(walkingBass(ii, { seed: 3 }), walkingBass(ii, { seed: 3 }));
  assert.ok(new Set([...Array(20)].map((_, s) => walkingBass(ii, { seed: s + 1 }).notes.join())).size > 10);
  // Round and round: the next time starts where the last one led.
  const first = walkingBass(ii, { seed: 1 });
  assert.equal(walkingBass(ii, { seed: 2, from: first.landing }).notes[0], first.landing);
});
