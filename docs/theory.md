# Music theory

Everything here is in [`src/theory.js`](../src/theory.js): plain functions with no DOM, tested by [`tests/theory.test.mjs`](../tests/theory.test.mjs) (`npm test`).

## Chords

A chord is `{ root: { letter, acc }, quality }`: `letter` 0–6 for C–B, `acc` −1 for a flat and 1 for a sharp. Each quality in `QUALITIES` is four tones, each as `[interval number, semitones above the root]`, in the chord's own order: root, 3rd (or 4th), 5th, then 7th (or 6th). That order names the inversions.

| Key | Symbol | Tones |
| --- | --- | --- |
| `maj7` | maj7 | R 3 5 7 |
| `dom7` | 7 | R 3 5 ♭7 |
| `m7` | m7 | R ♭3 5 ♭7 |
| `m7b5` | m7♭5 | R ♭3 ♭5 ♭7 |
| `dim7` | °7 | R ♭3 ♭5 ♭♭7 |
| `maj6` | 6 | R 3 5 6 |
| `m6` | m6 | R ♭3 5 6 |
| `mMaj7` | m(maj7) | R ♭3 5 7 |
| `sus4` | 7sus4 | R 4 5 ♭7 |
| `dom7b5` | 7♭5 | R 3 ♭5 ♭7 |
| `aug7` | 7♯5 | R 3 ♯5 ♭7 |
| `augMaj7` | maj7♯5 | R 3 ♯5 7 |

The keys are stored in the saved state, so don't rename them.

## Spelling

Notes are spelled from the root's letter: the tone with interval number *n* takes the letter *n − 1* steps above the root's, and the accidental is whatever makes the pitch right (`spell`). So B♭maj7 is B♭ D F A, F♯m7♭5 is F♯ A C E, C♯7 is C♯ E♯ G♯ B and A♭m6 is A♭ C♭ E♭ F.

Double flats and sharps would be correct but nobody calls the notes that, so `noteName` gives the note they sound as: E♭°7 is E♭ G♭ A C, not E♭ G♭ B♭♭ D♭♭. Intervals keep their real name, so that A is labeled ♭♭7.

Interval labels (`intervalLabel`) compare the size with the natural one of that number: a 3rd of 3 semitones is ♭3, a 5th of 8 is ♯5. The root is R.

## Drop voicings

Close position stacks the four tones within an octave. Counting the voices down from the top (voice 1 is the highest), a drop voicing moves one or two of them down an octave:

| Drop | Voices lowered | From C E G B (low to high) | String sets |
| --- | --- | --- | --- |
| Drop 2 | 2 | G C E B | 4-3-2-1, 5-4-3-2, 6-5-4-3 |
| Drop 3 | 3 | E C G B | 6-4-3-2, 5-3-2-1 |
| Drop 2&4 | 2 and 4 | C G E B | 6-5-3-2, 5-4-2-1 |

`DROPS[drop].order` is the result from low to high, as indexes into the close voicing. Drop 2 spans a little over an octave and fits four strings next to each other. Drop 3 and Drop 2&4 span about two octaves, so they skip a string: Drop 3 between the bass and the rest, Drop 2&4 in the middle.

Each of the four close positions (starting from each tone in turn) gives a drop voicing with a different tone in the bass: the four **inversions**. Root position has the root in the bass, 1st inversion the 3rd, 2nd the 5th, 3rd the 7th (or 6th). This is how most method books name drop voicings.

## On the neck

`voicings(chord, drop, set, { frets, openStrings })` finds every place a voicing fits on a string set:

1. For each inversion, the drop voicing's tones from low to high.
2. The bass goes on the set's lowest string, at every fret from 0 to `frets` where that string plays the bass tone.
3. Each higher voice is the nearest note above the one below it, on the next string of the set. In a drop voicing no two neighboring voices are an octave or more apart, so this is always the right note.
4. It's dropped if a note falls outside the frets, if it uses an open string and open strings are off, or if its fretted notes stretch more than `MAX_SPAN` (4) frets. Open strings don't count toward the stretch.

Every drop voicing of every quality stretches at most 4 frets (a test checks that all four inversions appear on every string set), so the limit removes nothing today; it's a guard for chords added later. It also means that with 12 or more frets every shape shows at least once.

Standard tuning (`TUNING`, MIDI note numbers) is E2 A2 D3 G3 B3 E4. String 1 is the high E.

A voicing is `{ id, drop, set, notes, inversion, span, low, high }`, `notes` from low to high as `{ string, fret, pitch, tone }`. `fretText` writes it the usual way, from the low E string: `x x 0 2 1 1`. Its `id` (`drop2.4321.0-2-1-1`) is what a pin saves.

`notesOnNeck(chord, { frets, openStrings })` gives every place on the neck where one of the chord's tones is, on all six strings, for All notes: the whole arpeggio the voicings are taken from.

Shapes players know make good checks: the open Dm7 (`x x 0 2 1 1`) and G7 (`x x 0 0 0 1`) are Drop 2 voicings on the top strings, `8 x 9 9 8 x` is Cmaj7 Drop 3, `x 3 5 4 5 x` is Cmaj7 Drop 2 in root position.

## Voice leading

`closest(from, candidates)` picks, among the voicings on the same strings, the one whose voices move least: the sum over the four strings of how far each note moves, in semitones (`movement`). A tie goes to the smaller largest move, then to the voicing nearer on the neck.

`voiceLead(lists, anchor, voicing)` starts from the pinned voicing of one chord and walks both ways through the progression, each chord taking the voicing closest to its neighbor's. It's greedy, one step at a time: the path you'd find by hand from that voicing, not the best path over the whole progression. A chord with no voicing on those strings (its string set isn't shown) breaks the path there.

From the open Dm7 on the top strings this gives Dm7 `x x 0 2 1 1` → G7 `x x 0 0 0 1` → Cmaj7 `x x 2 4 1 3`.

## Reading chord symbols

`parseChord` reads a root (A–G, upper or lower case, with `#`, `b`, `♯` or `♭`, at most two), then the rest as a suffix. `normalize` writes the many spellings one way: `Δ`, `^`, `M`, `Ma`, `j` mean maj; `-`, `min`, `mi` mean m; `ø` is m7♭5; `°` and `o` are dim; parentheses and spaces go; a slash bass (`C/E`) is dropped.

A suffix that means one of the qualities exactly (`EXACT`) gives that quality. Anything else that's still a chord gives the nearest quality the app voices, with `approx: true`; the chord keeps what was typed (`text`), which gives its name and all its notes (see [Every note of a chord](#every-note-of-a-chord)), and its voicings say "voiced as Cmaj7":

| Written | Voiced as |
| --- | --- |
| `C`, `Cadd9`, `C69` | C6 |
| `Cm`, `Cm9`, `Cm11` | Cm7 |
| `Cmaj9`, `CΔ7♯11` | Cmaj7 |
| `C9`, `C13`, `C7♭9`, `C7♯9`, `C7alt` | C7 |
| `C9sus4`, `C11`, `Csus` | C7sus4 |
| `C+` | C7♯5 |
| `Dm7/G` | Dm7 |

A plain major triad becomes a 6 chord because that's how jazz players usually voice a C on a chart; a plain minor triad becomes m7, which fits any minor function. Power chords (`C5`) and unknown roots (`H7`) don't read.

`parseChords` splits a line on spaces, commas, semicolons and bar lines (`|`), keeps commas inside parentheses (`C7(♭9, ♯11)`), skips repeat signs (`%`), and returns what didn't read in `bad`.

### Suggestions

`suggestChords(token)` is what Add chords suggests while a symbol is typed. It reads the root as `parseChord` does, normalizes what follows it, and lists:

1. Each quality with a way of writing it (`EXACT`) that starts with what's typed, in `QUALITIES` order: `Dm7`, described as "minor 7th · D–7". The short form (`SHORTHAND`) is added only where it teaches a sign: Δ, –, ø, o, sus, +.
2. Once something follows the root, common chords the app voices as the nearest one (`NEARBY`: maj9, maj7♯11, 9, 13, 7♭9, 7♯9, 7♯11, 7♭13, 7alt, 7♯5♭9, 7♯5♯9, 13♭9, 9♯11, m9, m11, 69, 9sus4, add9), with `approx: true` and what they're voiced as: `Dm9`, "voiced as Dm7".

A lone `m` means minor, so it doesn't suggest maj chords. At most 12 (`limit`). Every suggestion reads back with `parseChord` as the quality and `approx` it was listed with; the tests check that.

## Every note of a chord

A chord is voiced as one of the twelve four-note qualities, but has all the notes its symbol asks for. `chordNotes(chord)` gives them, in the chord's order: root, 3rd (or a sus chord's 2nd or 4th), 5th, 6th or 7th, then the tensions low to high, each pitch once. For a chord voiced as written, or a ready-made one, they're its four tones (`chordTones`); for one voiced as the nearest, `suffixTones` reads them from what was typed:

| Written | Notes in C | Intervals |
| --- | --- | --- |
| `C`, `Cm`, `C+`, `Csus` | C E G, C E♭ G, C E G♯, C F G | Triads stay triads, though they're voiced as C6, Cm7, C7♯5 and C7sus4 |
| `Cmaj9`, `C69` | C E G B D, C E G A D | R 3 5 7 9, R 3 5 6 9 |
| `C7♯5♭9` | C E G♯ B♭ D♭ | R 3 ♯5 ♭7 ♭9 |
| `C13` | C E G B♭ D A | R 3 5 ♭7 9 13: a 13th has the 9th, and skips the 11th, which clashes with the 3rd |
| `Cm13` | C E♭ G B♭ D F A | R ♭3 5 ♭7 9 11 13: on a minor chord the 11th stays |
| `C11` | C G B♭ D F | R 5 ♭7 9 11: a dominant 11th without its 3rd, as jazz players read it (C9sus4) |
| `C13♭9`, `C9♯11` | C E G B♭ D♭ A, C E G B♭ D F♯ | An altered tension takes the place of the one the number brings |
| `C7alt` | C E B♭ D♭ D♯ F♯ A♭ | R 3 ♭7 ♭9 ♯9 ♯11 ♭13: the 5th gives way to ♯11 and ♭13, as in the altered scale |
| `Dm7/G` | D F A C G | R ♭3 5 ♭7 4: a slash chord's bass, when it isn't one of the notes already |

`b`, `-`, `#` and `+` before 5, 9, 11 or 13 alter it; `add`, `sus`, `sus2`, `no3` and `no5` do what they say, and a `+` at the end makes the 5th sharp (`C7+`). A suffix the app voices as the nearest but can't read in full (`Cm7?`) has the four tones it's voiced with. `notesOnNeck` finds all of them on the neck, which is what All notes and Chord tones draw.

`chordSymbol(chord)` names a chord as written: what was typed, with `♭` and `♯` for `b`, `#`, `-` and `+` before a number, `–` for a leading `-`, and `Δ` for `^` (`Bb-9` is B♭–9). A chord voiced as written keeps its own name (`chordName`).

## Scales over chords

`SCALES` holds the scales to improvise over a chord, each as [interval number, semitones] from the root: the seven modes, Locrian ♮2, melodic and harmonic minor, Lydian augmented, Lydian dominant, Mixolydian ♭13, Phrygian dominant, altered, half-whole and whole-half diminished, whole tone, major and minor pentatonic, blues. Modes keep their proper names; the others are lower case after the root ("G altered").

`scaleChoices(chord)` offers the ones that fit its quality, the usual first: Ionian, Lydian or major pentatonic for a major 7th or 6th; Dorian, Aeolian, Phrygian, minor pentatonic or blues for a minor 7th; Mixolydian, Lydian dominant, Mixolydian ♭13, Phrygian dominant, altered, half-whole diminished, whole tone or blues for a dominant 7th; Locrian or Locrian ♮2 for a half-diminished; whole-half diminished for a diminished 7th; and so on.

`defaultScale(chord)` is the first, unless tensions written in the chord say otherwise: `7alt`, or a ♯9 with another altered tension, is altered; ♭9 with ♭13 Phrygian dominant; another ♭9 or ♯9 half-whole diminished; ♯11 Lydian dominant (Lydian on a major chord); ♭13 Mixolydian ♭13; a 7♯5 with ♭9 or ♯9 altered, without them whole tone; a half-diminished with a 9th (`Bø9`) Locrian ♮2. `chordScale(chord)` is the chord's own `scale` while it's one of its choices, else the default. Ready-made progressions give each chord the scale for its place in the key: Dorian for a ii, Mixolydian for a V, Ionian for a I, Phrygian for a iii, Aeolian for a vi, Locrian for a iiø, Phrygian dominant for the V of a minor key and for a VI7, melodic minor for a minor i.

`scaleNotes(chord, scale)` spells the scale from the chord's root, low to high. A note that's also the chord's keeps the chord's name and label (G7♯5♭9's D♯ is its ♯5, though the altered scale would call it E♭); the others are named as tensions above the octave: 9, 11 and 13, altered as written (♭9, ♯9, ♯11, ♭13). `scaleOnNeck` finds them on the neck, as `notesOnNeck` does a chord's notes.

`degreeLabel(label)` numbers a label within the octave instead, the way scales are learned: 9, 11 and 13 are 2, 4 and 6, keeping their signs (♭9 is ♭2, ♯11 ♯4), and other labels stay as they are. A minor pentatonic is then R ♭3 4 5 ♭7, the blues scale R ♭3 4 ♭5 5 ♭7, G altered R ♭2 ♯2 3 ♯4 ♭6 ♭7. Every scale over every quality numbers each of its notes once, from R to 7. The scales players learn by their degrees have `degrees` in `SCALES`, the two pentatonics and the blues scale, and the page always numbers them so; the others, as tensions unless Scale notes says degrees (see [ui.md](ui.md#scales)).

## Lengths

A chord lasts `beats` of 4/4, one of `LENGTHS`: 2, 4, 8, 12 or 16, half a bar to four bars (`lengthName`: "½ bar", "1 bar", "2 bars"). A new chord lasts a bar (`DEFAULT_BEATS`); a ready-made progression says each chord's (`PRESETS`: the I of ii–V–I lasts two bars).

`staffStep(tone, midi)` places a spelled note on the staff, in steps of the scale (each line and each space one): octave × 7 + letter, C4 being 28. It goes by the note's letter, so B♯3 is a step under C4 though it sounds as C4; `toneOf` gives every tone its `letter` and `acc` for it, double accidentals already read as the note they sound as (B♭♭ as A).

## Ready-made progressions

`PRESETS` are written as scale degrees, qualities, roman numerals, lengths and scales, and `presetChords(id, key)` spells them in a key from `KEYS`:

| Progression | Chords | In C | Bars | Scales |
| --- | --- | --- | --- | --- |
| ii–V–I | ii m7, V 7, I maj7 | Dm7 G7 Cmaj7 | 1 1 2 | Dorian, Mixolydian, Ionian |
| ii–V–i | iiø m7♭5, V 7, i m6 | Dm7♭5 G7 Cm6 | 1 1 2 | Locrian, Phrygian dominant, melodic minor |
| I–vi–ii–V | I maj7, vi m7, ii m7, V 7 | Cmaj7 Am7 Dm7 G7 | 1 1 1 1 | Ionian, Aeolian, Dorian, Mixolydian |
| iii–VI–ii–V | iii m7, VI 7, ii m7, V 7 | Em7 A7 Dm7 G7 | 1 1 1 1 | Phrygian, Phrygian dominant, Dorian, Mixolydian |

The keys are named as in jazz charts (D♭, E♭, F♯, A♭, B♭). A minor progression in D♭ or A♭ goes to C♯ or G♯ minor, the names those keys have (`presetKey`).

## Keys and the circle of fifths

`CIRCLE` is the circle's twelve places, C at the top and a fifth higher at each place clockwise. Each has its major key, named as `KEYS` names it (F♯, D♭); that key's relative minor, named as minor keys are (C♯, G♯ and E♭ minor); and the half-diminished chord the two share, the major's vii and the minor's ii, spelled from the minor (F♯ø where G and E minor are, Fø where F♯ and E♭ minor are). `key` and `minorKey` give the major and minor tonic as `KEYS` has them (D♭ for C♯ minor), for the presets.

`circlePlace(chord)` puts a chord on it: a major or dominant chord (any quality with a major 3rd, and sus4) on the outer ring at its root; a minor one on the middle ring beside its relative major (Dm7 at F); a half-diminished or diminished one on the inner ring, at the major key it's the vii of (Bø at C).

`keyChords(key, minor)` gives a key's seven chords with their roman numerals, which on the circle are three places side by side, the key's own and the one on either side: in a major key IV I V outside, ii vi iii in the middle and viiø inside; in a minor key VI III VII, iv i v and iiø. `keySignature(key, minor)` counts the sharps or flats of the key's scale (natural minor for a minor key), spelled from its tonic, so E♭ minor has 6♭; `keyName` says "G major" or "C♯ minor".

## Guessing the key

`guessKey(chords)` names the key typed chords are most likely in, for the circle, of the 24 major and minor keys: the one whose own chords they use most. A chord that's one of the key's seventh chords counts 2: in a major key I maj7, ii m7, iii m7, IV maj7, V7, vi m7, viiø; in a minor key i m7 (or m6, m(maj7)), iiø, ♭III maj7, iv m7, v m7 or V7, ♭VI maj7, ♭VII7, vii°7. A dominant on a major key's tonic (a blues I7) counts 1, and any other chord on a note of the key's scale ½. The tonic chord counts 1½ more first and 2 more last (half that for an I7), since progressions end, and often start, on it; a V7 followed by the tonic 1 more. Even scores go to major, then to the key with fewer sharps or flats.

So G♯m alone is in G♯ minor (its own i, first and last), G7 alone in G, Dm7 G7 in C, Dm7 G7 Cmaj7 in C, Bm7♭5 E7 Am6 in A minor, and a ii–V–I in C followed by one in G in G, where it ends; every ready-made progression in every key is in its own (the tests check). It reads a 12-bar blues in F as B♭ major, where most of its chords are at home; naming the key puts that right.

## Transposing

`transposeChords(chords, semitones)` moves a progression up. Every root, and a slash chord's bass in what was typed, moves by the same number of letter names, so the chords keep their spelling to each other. Of the seven ways to count the letters, it takes the one with the fewest sharps and flats over all the chords' notes (a double one counting twice), flats when it's even, and never one that puts a double sharp or flat on a root or bass. A ii–V–I in C taken around the circle, up a fourth each time, goes F, B♭, E♭, A♭, D♭, G♭ (A♭m7 D♭7 G♭maj7 ties with G♯m7 C♯7 F♯maj7, and flats win), B (C♯m7 F♯7 Bmaj7, not D♭m7 G♭7 C♭maj7), E, A, D, G and back to C. Lengths, scales and roman numerals stay; a chord voiced as the nearest one keeps what was typed, moved (G7♯5♭9 up a fourth is C7♯5♭9, C E G♯ B♭ D♭).

`keyShift(from, fromMinor, to, toMinor)` is how far up a progression moves from one key to another, for a key clicked on the circle: a fifth for each place the two are apart, so each chord keeps its place in the key (Am7, the vi in C, is Em7 in G; C to D♭, seven places round, is a half step up). A key and its relative minor share a place, so between them it's 0.

`transposeKey(key, semitones)` moves a key from `KEYS`. `shiftVoicing(id, semitones, frets)` moves a pinned voicing with its chord: the same shape that many frets higher, or, when that goes past the last fret, an octave less lower; the smaller move when both fit, none when neither does.

## Walking bass

`walkingBass(chords, { next, from, seed })` makes a bass line with a note on every beat, as MIDI numbers in an upright bass's range (`BASS_RANGE`, E1 to D3):

- **Each chord starts on its root**, the one nearest to where the line is (with nothing before it, near C♯2).
- **Its last beat leads into the next chord's root:** a half step below or above it, a step of the chord's scale below or above, or the root's 5th (a 5th above it or a 4th below).
- **The beats between walk** through the chord's scale (`chordScale`): beat 3 is a chord tone, and a note outside the chord on beat 2 comes by step.
- **A chord of two bars or more** starts each new bar on one of its tones, its 5th, 3rd or root, somewhere other than where the line is, and walks to it the same way.
- The line moves a 5th at most at a time, never stays on a note, and drifts back toward the middle of the range at each chord, so it doesn't wander off the top or the bottom.

Many lines fit those rules. Each one costs something: steps cost nothing, a 3rd a little, a 4th or a 5th more, a tritone most; turning back costs a little, a note outside the chord on beat 2 reached by a leap more, and a way into the next root more than a half step below it. A random amount from a seeded generator is added to each, and the cheapest wins, so the same seed gives the same line and another seed most often another. `next` is the chord after the last one (the first again, round and round), and `from` the note the last line led to, where this one starts; it returns the notes and that `landing`, the next chord's root it leads to.
