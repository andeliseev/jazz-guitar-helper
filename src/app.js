// Jazz Guitar Helper: the page. State, rendering, the mouse and keyboard, Settings.
// Music theory is in theory.js, drawing the fretboards in fretboard.js. docs/ui.md describes it.

import {
  CIRCLE,
  DEFAULT_BEATS,
  DROPS,
  KEYS,
  LENGTHS,
  PRESETS,
  SCALES,
  STRING_NAMES,
  chordName,
  chordNotes,
  chordScale,
  chordSymbol,
  chordTones,
  circlePlace,
  degreeLabel,
  fretText,
  guessKey,
  inversionName,
  keyChords,
  keyName,
  keyShift,
  lengthName,
  notesOnNeck,
  parseChord,
  parseChords,
  presetChords,
  presetKey,
  scaleChoices,
  scaleName,
  scaleNotes,
  scaleOnNeck,
  shiftVoicing,
  staffStep,
  suggestChords,
  transposeChords,
  transposeKey,
  voiceLead,
  voicings,
  walkingBass,
} from './theory.js';
import { circleMarkup } from './circle.js';
import { BASSES, CLICKS, GROOVES, ROOM_S, SOUNDS, STEMS, STEM_COUNT, barLength, hasRoom, renderBar, renderRoom } from './sound.js';
import { boardHeight, boardMarkup, geometry, notesMarkup } from './fretboard.js';
import { staffMarkup } from './staff.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
// Chord colors .c0 to .c7 in styles.css, by the chord's place in the progression.
const COLORS = 8;
const COLOR_CLASSES = Array.from({ length: COLORS }, (_, i) => `c${i}`);
const FRET_CHOICES = [12, 15, 17, 20, 22, 24];
// Pixels between strings, which is how tall the boards are. Each view keeps its own, set with
// Height in the toolbar: a board per chord is shorter than the one board for all of them.
const GAPS = { stacked: 20, overlay: 32 };
const GAP_RANGE = [16, 44];
const BPM_RANGE = [40, 240];
// A row of fret numbers over or under the boards: none, the frets with inlays, or every fret.
const NUMBER_ROWS = ['off', 'inlays', 'all'];
const MAX_DOT_RADIUS = 14;
// The circle of fifths is as wide as the sidebar, up to this, in px.
const CIRCLE_MAX = 260;
const SAVE_DELAY_MS = 300;
const TOAST_MS = 6000;
// A press on a chord's row that moves further than this, in px, drags the row.
const DRAG_START = 4;
// Asking GitHub for a newer release: a little after launch, then this often while the app runs;
// opening Settings always asks too.
const FIRST_UPDATE_CHECK_MS = 10 * 1000;
const UPDATE_CHECK_MS = 6 * 60 * 60 * 1000;
const CHORD_HELP = 'Try symbols like Dm7, G7, Cmaj7, Bø or E♭°7.';

const tauri = window.__TAURI__;
const IS_MAC = navigator.userAgent.includes('Macintosh');
const IS_WINDOWS = navigator.userAgent.includes('Windows');

const ICONS = {
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A9.8 9.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  remove: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const mod = (n, m) => ((n % m) + m) % m;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

// Saving

// In the app, Rust keeps the state in settings.json in the app data folder and sets the window's
// theme. In a plain browser, for trying the page (docs/development.md), it's kept in localStorage
// and the theme changes only the page.
const backend = tauri
  ? {
      load: () => tauri.core.invoke('load_state'),
      saveUi: (ui) => tauri.core.invoke('save_ui', { ui }),
      setTheme: (theme) => tauri.core.invoke('set_theme', { theme }),
      openLink: (url) => tauri.core.invoke('open_external', { url }),
      checkUpdate: () => tauri.core.invoke('check_update'),
      installUpdate: () => tauri.core.invoke('install_update'),
      version: () => tauri.app.getVersion(),
    }
  : {
      load: async () => ({ theme: readLocal('theme') || 'system', ui: JSON.parse(readLocal('ui') || 'null') }),
      saveUi: async (ui) => writeLocal('ui', JSON.stringify(ui)),
      setTheme: async (theme) => writeLocal('theme', theme),
      openLink: async (url) => window.open(url, '_blank', 'noopener'),
      // A page in a browser has nothing to update.
      checkUpdate: async () => null,
      installUpdate: async () => {},
      version: async () => 'in a browser',
    };

function readLocal(key) {
  try {
    return localStorage.getItem(`jazz-guitar-helper.${key}`);
  } catch {
    return null;
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(`jazz-guitar-helper.${key}`, value);
  } catch {
    // Private windows may refuse; the page still works for this visit.
  }
}

// State

/** What the page saves: the progression, what's chosen, and the fretboard settings. */
function defaultUi() {
  return {
    chords: presetChords('ii-V-I', 'C').map((chord, i) => ({ ...chord, id: i + 1 })),
    nextId: 4,
    // The name of the preset loaded last, offered when saving (Save).
    title: 'ii–V–I in C',
    // My presets: { id, name, chords } with the chords as the progression keeps them, minus ids.
    saved: [],
    nextPresetId: 1,
    // The key: the progression's and the presets', and whether it's minor; the circle of fifths
    // shows it under the presets unless folded (`circle`). `keyFrom` says where it came from: 'set'
    // by a preset, a key clicked or named; or 'guess', from typed chords (guessKey), guessed again
    // as they change.
    key: 'C',
    minor: false,
    keyFrom: 'set',
    circle: true,
    // What the boards show: `voicings` of the drop type, or every note of each chord (`tones`).
    mode: 'tones',
    drop: 'drop2',
    sets: { drop2: ['4321'], drop3: ['6432'], drop24: ['6532'] },
    inversions: [0, 1, 2, 3],
    labels: 'intervals',
    view: 'stacked',
    heights: { ...GAPS },
    leading: false,
    // Every note of each chord on the neck, besides its voicings.
    allNotes: false,
    // Each chord's scale on the neck, outlined (the chord's `scale`, or chordScale's default), its
    // 2nd, 4th and 6th named as tensions (9, 11, 13) or as degrees (2, 4, 6: Settings → Fretboard;
    // the pentatonics and the blues scale always as degrees).
    scales: false,
    scaleLabels: 'tensions',
    // The progression on a staff above the boards: each chord's voicing or notes, or its scale.
    staff: false,
    staffShows: 'chords',
    // The metronome bar, which plays round and round: beats per minute, a bar of clicks first, and
    // while playing only that chord's board and the next one's (Follow). Around the circle (under
    // the circle of fifths), each time round is a fifth lower, in the next key.
    bpm: 100,
    countIn: false,
    follow: false,
    aroundCircle: false,
    // The click's sound (CLICKS) and how loud it is, 0–100: at first a ride cymbal, under the chords.
    click: 'ride',
    clickVolume: 40,
    // Its rhythm (GROOVES): every beat, 2 and 4, or the ride's swing, the first; and for swing,
    // where the swung eighth falls, as a share of the beat (50 straight, 67 a triplet, 75 dotted).
    groove: 'swing',
    swing: 67,
    // The chords' sound while playing (SOUNDS): off, plucked, or a pad held for a bar at a time;
    // how much reverb (`space`) and how loud (`volume`), 0–100; and the bass (BASSES): none, the
    // root an octave lower with each chord, or a walking line, a note a beat.
    sound: 'ambient',
    space: 50,
    volume: 70,
    bass: 'root',
    // The pinned voicing of each chord (chord id → voicing id), and the chord last clicked,
    // which voice leading starts from; `autoAnchor` when the app chose it (startPath).
    pins: {},
    anchor: null,
    autoAnchor: false,
    frets: 15,
    leftHanded: false,
    openStrings: true,
    // Fret numbers over and under each board (NUMBER_ROWS): the inlay frets' over, every fret's under.
    numbersAbove: 'inlays',
    numbersBelow: 'all',
    // The sound output in the app (Settings → Sound): a device's id from Rust, or '' for the system's.
    output: '',
  };
}

/** The saved state, with anything missing or out of date replaced by the defaults. */
function sanitize(saved) {
  const ui = defaultUi();
  if (!saved || typeof saved !== 'object') return ui;
  if (Array.isArray(saved.chords)) {
    ui.chords = saved.chords
      .filter((c) => Number.isInteger(c?.id))
      .map((c) => {
        const chord = cleanChord(c);
        return chord && { id: c.id, ...chord, hidden: !!c.hidden };
      })
      .filter(Boolean);
  }
  ui.nextId = Math.max(Number.isInteger(saved.nextId) ? saved.nextId : 1, ...ui.chords.map((c) => c.id + 1), 1);
  ui.title = typeof saved.title === 'string' ? saved.title : '';
  if (Array.isArray(saved.saved)) {
    ui.saved = saved.saved
      .filter((p) => p && Number.isInteger(p.id) && typeof p.name === 'string' && p.name.trim() && Array.isArray(p.chords))
      .map((p) => ({
        id: p.id,
        name: p.name.trim(),
        chords: p.chords.map(cleanChord).filter(Boolean),
        // The key it was saved in; older ones have none, and are guessed when loaded.
        ...(KEYS.includes(p.key) ? { key: p.key, minor: !!p.minor } : {}),
      }))
      .filter((p) => p.chords.length);
  }
  ui.nextPresetId = Math.max(Number.isInteger(saved.nextPresetId) ? saved.nextPresetId : 1, ...ui.saved.map((p) => p.id + 1), 1);
  if (KEYS.includes(saved.key)) ui.key = saved.key;
  ui.minor = !!saved.minor;
  if (saved.keyFrom === 'guess') ui.keyFrom = 'guess';
  ui.circle = saved.circle !== false;
  if (['tones', 'voicings'].includes(saved.mode)) ui.mode = saved.mode;
  if (DROPS[saved.drop]) ui.drop = saved.drop;
  for (const drop of Object.keys(DROPS)) {
    const sets = saved.sets?.[drop];
    const valid = Array.isArray(sets) ? sets.filter((s) => DROPS[drop].sets.includes(s)) : [];
    if (valid.length) ui.sets[drop] = valid;
  }
  if (Array.isArray(saved.inversions)) {
    const valid = saved.inversions.filter((i) => [0, 1, 2, 3].includes(i));
    if (valid.length) ui.inversions = valid;
  }
  if (saved.labels === 'notes') ui.labels = 'notes';
  if (saved.view === 'overlay') ui.view = 'overlay';
  for (const view of Object.keys(GAPS)) {
    const gap = saved.heights?.[view];
    if (Number.isInteger(gap) && gap >= GAP_RANGE[0] && gap <= GAP_RANGE[1]) ui.heights[view] = gap;
  }
  ui.leading = !!saved.leading;
  ui.allNotes = !!saved.allNotes;
  ui.scales = !!saved.scales;
  if (saved.scaleLabels === 'degrees') ui.scaleLabels = 'degrees';
  ui.staff = !!saved.staff;
  if (saved.staffShows === 'scales') ui.staffShows = 'scales';
  if (Number.isInteger(saved.bpm) && saved.bpm >= BPM_RANGE[0] && saved.bpm <= BPM_RANGE[1]) ui.bpm = saved.bpm;
  for (const key of ['countIn', 'follow', 'aroundCircle']) if (typeof saved[key] === 'boolean') ui[key] = saved[key];
  // `bass` was on or off before the walking line: on was the root.
  if (BASSES[saved.bass]) ui.bass = saved.bass;
  else if (saved.bass === false) ui.bass = 'off';
  // `click` was on or off before it had sounds: on was the tick. Saved before it had rhythms, it
  // played every beat.
  if (CLICKS[saved.click]) ui.click = saved.click;
  else if (typeof saved.click === 'boolean') ui.click = saved.click ? 'tick' : 'off';
  if (GROOVES[saved.groove]) ui.groove = saved.groove;
  else if (saved.click !== undefined) ui.groove = 'every';
  if (Number.isInteger(saved.swing) && saved.swing >= SWING_RANGE[0] && saved.swing <= SWING_RANGE[1]) ui.swing = saved.swing;
  // `sound` was on or off before there were pads: off stays off, on was the pluck.
  if (SOUNDS[saved.sound]) ui.sound = saved.sound;
  else if (typeof saved.sound === 'boolean') ui.sound = saved.sound ? 'pluck' : 'off';
  for (const key of ['space', 'volume', 'clickVolume']) if (Number.isInteger(saved[key]) && saved[key] >= 0 && saved[key] <= 100) ui[key] = saved[key];
  if (saved.pins && typeof saved.pins === 'object') {
    for (const [id, pin] of Object.entries(saved.pins)) if (typeof pin === 'string') ui.pins[id] = pin;
  }
  if (Number.isInteger(saved.anchor)) ui.anchor = saved.anchor;
  ui.autoAnchor = !!saved.autoAnchor;
  if (FRET_CHOICES.includes(saved.frets)) ui.frets = saved.frets;
  ui.leftHanded = !!saved.leftHanded;
  ui.openStrings = saved.openStrings !== false;
  for (const key of ['numbersAbove', 'numbersBelow']) if (NUMBER_ROWS.includes(saved[key])) ui[key] = saved[key];
  if (typeof saved.output === 'string') ui.output = saved.output;
  return ui;
}

/** A chord as the progression and My presets keep it, from saved data; null when it isn't one. */
function cleanChord(c) {
  if (!c?.root || !Number.isInteger(c.root.letter) || !Number.isInteger(c.root.acc)) return null;
  if (c.root.letter < 0 || c.root.letter > 6 || Math.abs(c.root.acc) > 2) return null;
  const chord = {
    root: { letter: c.root.letter, acc: c.root.acc },
    quality: c.quality,
    role: typeof c.role === 'string' ? c.role : '',
    text: typeof c.text === 'string' ? c.text : undefined,
    approx: !!c.approx,
    beats: LENGTHS.includes(c.beats) ? c.beats : DEFAULT_BEATS,
    scale: SCALES[c.scale] ? c.scale : undefined,
  };
  return chordTonesOk(chord) ? chord : null;
}

function chordTonesOk(chord) {
  try {
    return chordTones(chord).length === 4;
  } catch {
    return false;
  }
}

const state = {
  ui: defaultUi(),
  theme: 'system',
  // The chords on the fretboard (not hidden): { chord, cls, notes, voicings }, `notes` being all of
  // the chord's (chordNotes) and `voicings` none in Chord tones.
  rows: [],
  // The boards' geometry, the boards' width it was made for, and the fret under the mouse.
  geo: null,
  boardsWidth: 0,
  bandFret: -1,
  // The newer version GitHub has, if any (checkForUpdate).
  update: null,
  // The dot or line under the mouse: { keys, board, node }.
  hover: null,
};

const chordOfKey = (key) => Number(key.slice(0, key.indexOf('~')));

/** The chord's voicings for what's chosen, lowest on the neck first. */
function chordVoicings(chord) {
  const { ui } = state;
  const options = { frets: ui.frets, openStrings: ui.openStrings };
  const found = [];
  for (const set of DROPS[ui.drop].sets) {
    if (!ui.sets[ui.drop].includes(set)) continue;
    for (const v of voicings(chord, ui.drop, set, options)) {
      // `key` tells voicings of different chords apart on a board.
      if (ui.inversions.includes(v.inversion)) found.push({ ...v, key: `${chord.id}~${v.id}` });
    }
  }
  return found.sort((a, b) => a.low - b.low || a.high - b.high);
}

function computeRows() {
  const { ui } = state;
  const tones = ui.mode === 'tones';
  state.rows = [];
  ui.chords.forEach((chord, index) => {
    if (chord.hidden) return;
    state.rows.push({ chord, cls: `c${index % COLORS}`, notes: chordNotes(chord), voicings: tones ? [] : chordVoicings(chord) });
  });
  // A path whose start isn't drawn any more (another drop type, other strings, its chord hidden or
  // removed) starts again from the first chord. With nothing pinned there's no path to keep. Chord
  // tones draws no voicings, so the pins wait there for the voicings to come back.
  if (!tones && ui.leading && !relead() && Object.keys(ui.pins).length) startPath();
}

/**
 * With voice leading on: the other chords' pins follow the pinned voicing of the anchor chord.
 * False when that voicing isn't drawn, so there's nothing to lead from.
 */
function relead() {
  const { ui } = state;
  const anchor = state.rows.findIndex((row) => row.chord.id === ui.anchor);
  if (anchor < 0) return false;
  const start = state.rows[anchor].voicings.find((v) => v.id === ui.pins[ui.anchor]);
  if (!start) return false;
  const path = voiceLead(state.rows.map((row) => row.voicings), anchor, start);
  ui.pins = {};
  path.forEach((v, i) => {
    if (v) ui.pins[state.rows[i].chord.id] = v.id;
  });
  return true;
}

/** A path from the first chord's lowest voicing, for when there's no voicing to start from. */
function startPath() {
  const { ui } = state;
  const row = state.rows.find((r) => r.voicings.length);
  ui.pins = {};
  ui.anchor = row ? row.chord.id : null;
  ui.autoAnchor = !!row;
  if (!row) return;
  ui.pins[row.chord.id] = row.voicings[0].id;
  relead();
}

function pinnedVoicing(chord) {
  const row = state.rows.find((r) => r.chord === chord);
  return row?.voicings.find((v) => v.id === state.ui.pins[chord.id]) || null;
}

// Rendering

function render() {
  computeRows();
  renderSidebar();
  renderToolbar();
  renderBoards();
  renderStaff();
  renderPlayer();
  // Drawn again, so what's playing is marked again.
  markPlaying();
  scheduleSave();
}

function renderSidebar() {
  const { ui } = state;
  $('#chords').replaceChildren(...ui.chords.map((chord, index) => chordItem(chord, index)));
  $('#clear').hidden = ui.chords.length === 0;
  $('#save-preset').hidden = ui.chords.length === 0;
  $('#key').value = ui.key;
  for (const item of $$('#presets .preset')) {
    const preset = PRESETS.find((p) => p.id === item.dataset.preset);
    const title = `${preset.name} in ${presetKey(preset.id, ui.key)}`;
    item.querySelector('.load').title = `Put ${title} in place of the progression`;
    item.querySelector('.append').title = `Add ${title} to the end`;
    item.querySelector('.append').setAttribute('aria-label', `Add ${title} to the end`);
  }
  renderCircle();
  renderSaved();
}

/**
 * The circle of fifths (circle.js), as wide as the sidebar: the presets' key with its chords
 * numbered, the progression's chords outlined in their colors, the one playing filled.
 */
function renderCircle() {
  const { ui } = state;
  const box = $('#circle');
  box.hidden = !ui.circle;
  $('#circle-fold').setAttribute('aria-expanded', String(ui.circle));
  $('#around').setAttribute('aria-pressed', String(ui.aroundCircle));
  if (!ui.circle) return;
  const svg = $('#circle-svg');
  const size = Math.min(CIRCLE_MAX, Math.floor(svg.getBoundingClientRect().width));
  const marks = [];
  const seen = new Set();
  ui.chords.forEach((chord, i) => {
    const place = circlePlace(chord);
    const at = `${place.ring} ${place.index}`;
    if (seen.has(at)) return;
    seen.add(at);
    marks.push({ ...place, cls: `c${i % COLORS}` });
  });
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  // A key clicked while playing, where the progression goes as it starts again.
  const { nextKey } = player;
  const next = nextKey && {
    ring: nextKey.minor ? 1 : 0,
    index: CIRCLE.findIndex((p) => (nextKey.minor ? p.minorKey : p.key) === nextKey.key),
  };
  svg.innerHTML = circleMarkup(size, {
    key: ui.key,
    minor: ui.minor,
    guessed: ui.keyFrom === 'guess' && ui.chords.length > 0,
    keys: keyChords(ui.key, ui.minor),
    marks,
    playing: circlePlaying(),
    next,
  });
}

/** The place on the circle of the chord playing, with its color, or null. */
function circlePlaying() {
  const shown = player.playing ? player.shown : null;
  const chord = shown && shown.index >= 0 ? state.ui.chords[shown.index] : null;
  return chord ? { ...circlePlace(chord), cls: `c${shown.index % COLORS}` } : null;
}

/** My presets: a row per saved progression, its name and chords, with + and Delete under the mouse. */
function renderSaved() {
  $('#saved').replaceChildren(
    ...state.ui.saved.map((preset) => {
      const item = el('div', 'saved-item');
      item.dataset.id = preset.id;
      item.title = `Put “${preset.name}” in place of the progression`;
      item.append(el('div', 'saved-name', preset.name), el('div', 'saved-chords', preset.chords.map(chordSymbol).join(' ')));
      const actions = el('div', 'item-actions');
      actions.append(actionButton('append', ICONS.plus, 'Add to the end'), actionButton('delete', ICONS.remove, 'Delete', 'danger'));
      item.append(actions);
      return item;
    }),
  );
}

/** A small button over a row's right end; the row's click handler reads `data-action`. */
function actionButton(action, icon, title, className) {
  const b = el('button', className);
  b.dataset.action = action;
  b.innerHTML = icon;
  b.title = title;
  b.setAttribute('aria-label', title);
  return b;
}

function chordItem(chord, index) {
  const item = el('div', `chord-item c${index % COLORS}${chord.hidden ? ' off' : ''}`);
  item.dataset.id = chord.id;
  const head = el('div', 'item-head');
  const name = el('span', 'name', chordSymbol(chord));
  name.title = 'Double-click to change';
  head.append(el('span', 'dot'), name);
  if (chord.role) head.append(el('span', 'role', chord.role));
  const voiced = voicedAs(chord);
  if (voiced) head.append(el('span', 'voiced', voiced));
  // Under the row's buttons is the name; the length sits on the notes' line, at its end.
  const notes = el('div', 'notes');
  const length = el('select', 'length');
  length.dataset.lengthFor = chord.id;
  length.title = 'How long the chord lasts, for the staff and the metronome';
  length.setAttribute('aria-label', `Length of ${chordSymbol(chord)}`);
  for (const beats of LENGTHS) {
    const option = el('option', null, lengthName(beats));
    option.value = beats;
    option.selected = beats === chord.beats;
    length.append(option);
  }
  notes.append(el('span', 'note-names', chordNotes(chord).map((t) => t.name).join(' ')), length);
  item.append(head, notes);
  const pinned = pinnedVoicing(chord);
  if (pinned) {
    const frets = el('div', 'frets', fretText(pinned));
    frets.title = `${inversionName(pinned)}, pinned`;
    item.append(frets);
  }
  item.title = 'Drag to move it in the progression';
  item.append(itemActions(chord));
  return item;
}

/**
 * "voiced as Cmaj7" for a chord whose voicings are the nearest chord's (Cmaj9), while voicings show;
 * '' otherwise.
 */
function voicedAs(chord) {
  const name = chordName(chord);
  return state.ui.mode === 'voicings' && chordSymbol(chord) !== name ? `voiced as ${name}` : '';
}

function itemActions(chord) {
  const box = el('div', 'item-actions');
  box.append(
    actionButton('hide', chord.hidden ? ICONS.eyeOff : ICONS.eye, chord.hidden ? 'Show on the fretboard' : 'Hide from the fretboard'),
    actionButton('remove', ICONS.remove, 'Remove', 'danger'),
  );
  return box;
}

/**
 * Dragging a chord's row moves it in the progression. A press that moves less than DRAG_START px
 * stays a click (its fretboard comes into view; a double-click on the name edits it). The row
 * follows the pointer and an accent line shows where it will go; Esc puts it back.
 */
function initChordDrag() {
  const list = $('#chords');
  let drag = null;

  const finish = (drop) => {
    const d = drag;
    drag = null;
    if (!d?.active) return;
    // The click that ends a drag isn't one.
    state.suppressClick = true;
    document.documentElement.classList.remove('dragging-chord');
    d.line.remove();
    // `to` counts the slots before the dragged row too; take it out.
    const to = d.to > d.from ? d.to - 1 : d.to;
    if (drop && to !== d.from) {
      moveChordTo(d.from, to);
    } else {
      d.item.classList.remove('dragging');
      d.item.style.transform = '';
    }
  };

  list.addEventListener('pointerdown', (e) => {
    state.suppressClick = false;
    const item = e.target.closest('.chord-item');
    if (e.button !== 0 || !item || e.target.closest('button, input, select')) return;
    drag = { item, pointerId: e.pointerId, startY: e.clientY, active: false };
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dy = e.clientY - drag.startY;
    if (!drag.active) {
      if (Math.abs(dy) < DRAG_START) return;
      drag.active = true;
      drag.items = [...list.querySelectorAll('.chord-item')];
      drag.rects = drag.items.map((n) => n.getBoundingClientRect());
      drag.from = drag.items.indexOf(drag.item);
      drag.item.classList.add('dragging');
      document.documentElement.classList.add('dragging-chord');
      drag.line = el('div', 'drop-line');
      list.append(drag.line);
    }
    drag.item.style.transform = `translateY(${dy}px)`;
    // The slot before the first row whose middle is below the pointer.
    const at = drag.rects.findIndex((r) => e.clientY < r.top + r.height / 2);
    drag.to = at < 0 ? drag.items.length : at;
    const edge = drag.to < drag.rects.length ? drag.rects[drag.to].top : drag.rects[drag.rects.length - 1].bottom;
    drag.line.style.top = `${edge - list.getBoundingClientRect().top - 1}px`;
    // No line where the row already is.
    drag.line.hidden = drag.to === drag.from || drag.to === drag.from + 1;
  });
  document.addEventListener('pointerup', (e) => {
    if (drag && e.pointerId === drag.pointerId) finish(true);
  });
  document.addEventListener('pointercancel', (e) => {
    if (drag && e.pointerId === drag.pointerId) finish(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drag?.active) {
      e.stopImmediatePropagation();
      finish(false);
    }
  }, true);
}

function renderToolbar() {
  const { ui } = state;
  const tones = ui.mode === 'tones';
  for (const b of $$('#drop button')) b.setAttribute('aria-checked', String(b.dataset.drop ? !tones && b.dataset.drop === ui.drop : tones));
  const chosen = ui.sets[ui.drop];
  $('#sets').replaceChildren(
    ...DROPS[ui.drop].sets.map((set) => {
      const strings = [...set];
      const b = el('button', 'chip', strings.join('-'));
      b.dataset.set = set;
      b.setAttribute('aria-pressed', String(chosen.includes(set)));
      b.title = `Strings ${strings.slice(0, 3).join(', ')} and ${strings[3]} (${strings.map((s) => STRING_NAMES[s]).join(' ')}). Double-click to show only these.`;
      b.disabled = tones;
      return b;
    }),
  );
  for (const b of $$('#inversions button')) {
    b.setAttribute('aria-pressed', String(ui.inversions.includes(Number(b.dataset.inversion))));
    b.disabled = tones;
  }
  // Chord tones draws no voicings: what only voicings use stays where it is, dimmed, so the
  // toolbar doesn't move. A dimmed button lets the mouse through, to its group's tooltip.
  for (const group of [$('#sets'), $('#inversions')].map((n) => n.closest('.group'))) {
    group.classList.toggle('off', tones);
    group.title = tones ? 'For drop voicings: choose Drop 2, Drop 3 or Drop 2&4' : '';
  }
  for (const b of $$('#labels button')) b.setAttribute('aria-checked', String(b.dataset.labels === ui.labels));
  for (const b of $$('#view button')) b.setAttribute('aria-checked', String(b.dataset.view === ui.view));
  $('#leading').setAttribute('aria-pressed', String(ui.leading));
  $('#all-notes').setAttribute('aria-pressed', String(ui.allNotes));
  $('#leading').disabled = tones;
  $('#all-notes').disabled = tones;
  $('#scales').setAttribute('aria-pressed', String(ui.scales));
  $('#staff-toggle').setAttribute('aria-pressed', String(ui.staff));
  $('#tempo').value = ui.bpm;
  $('#tempo-number').value = ui.bpm;
  for (const b of $$('#player button[data-option]')) b.setAttribute('aria-pressed', String(ui[b.dataset.option]));
  renderSound();
  $('#height').value = ui.heights[ui.view];
  $('#frets').value = String(ui.frets);
}

function renderBoards() {
  const { ui } = state;
  const boards = $('#boards');
  const none = state.rows.length === 0;
  boards.hidden = none;
  $('#empty').hidden = !none;
  state.hover = null;
  state.bandFret = -1;
  if (none) {
    state.geo = null;
    $('#empty-text').textContent = ui.chords.length
      ? 'Every chord is hidden. Show one with its eye button in the sidebar.'
      : ui.mode === 'tones'
        ? 'Add chords to see all their notes on the neck.'
        : 'Add chords to see all their drop voicings on the neck.';
    $('#empty-add').hidden = ui.chords.length > 0;
    $('#empty-add').textContent = `Add ii–V–I in ${ui.key}`;
    return;
  }
  const style = getComputedStyle(boards);
  state.boardsWidth = boards.clientWidth;
  state.boardsHeight = boards.clientHeight;
  const width = Math.floor(boards.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
  // Following the playing chord: only it and the next one, as tall as the pane allows.
  const follow = following();
  const rows = follow ? followedRows() : state.rows;
  const draw = (gap) => {
    // Every board has its fret numbers under it, so a fret reads at any board without looking away.
    const geo = geometry(width, ui.frets, { gap, leftHanded: ui.leftHanded, above: ui.numbersAbove, below: ui.numbersBelow });
    state.geo = geo;
    if (ui.view === 'overlay') boards.replaceChildren(overlayView(geo, rows));
    else boards.replaceChildren(...rows.map((row) => stackedRow(row, geo)));
  };
  draw(ui.heights[ui.view]);
  if (follow) {
    const gap = fittedGap();
    if (gap !== ui.heights[ui.view]) draw(gap);
  }
  restyle();
}

/**
 * The tallest boards (px between strings) that let every board drawn show in the pane without
 * scrolling, or the smallest when they can't. Measured on what's drawn: its headings and the
 * legend stay as they are, and only the boards grow.
 */
function fittedGap() {
  const boards = $('#boards');
  const svgs = $$('#boards svg.board');
  if (!svgs.length) return state.ui.heights[state.ui.view];
  const drawn = svgs.reduce((sum, svg) => sum + Number(svg.getAttribute('height')), 0);
  const content = Math.max(...[...boards.children].map((n) => n.offsetTop + n.offsetHeight)) + parseFloat(getComputedStyle(boards).paddingBottom);
  const around = content - drawn;
  let gap = GAP_RANGE[1];
  const { numbersAbove, numbersBelow } = state.ui;
  while (gap > GAP_RANGE[0] && around + svgs.length * boardHeight(gap, numbersAbove, numbersBelow) > boards.clientHeight) gap -= 1;
  return gap;
}

/** The view's height (px between strings), from Height or Fit. The boards follow at most once a frame. */
function setHeight(gap) {
  state.ui.heights[state.ui.view] = gap;
  $('#height').value = gap;
  if (!state.heightFrame) {
    state.heightFrame = requestAnimationFrame(() => {
      state.heightFrame = 0;
      renderBoards();
      markPlaying();
    });
  }
  scheduleSave();
}

/** Fit: the boards as tall as the pane allows with all of them showing; the slider follows. */
function fitHeight() {
  if (following() || $('#boards').hidden) return;
  setHeight(fittedGap());
}

function svgNode(width, height) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  return svg;
}

/**
 * What a board draws for a chord: its voicings, each note labeled as chosen, and with All notes on,
 * every other place its notes are on the neck, outlined (`extras`). Chord tones draws those places
 * as dots of their own (`notes`), and no voicings. With Scales on, the chord's scale is outlined
 * around them; a spot that's the chord's own keeps its look. With the scale numbered by degrees
 * (always a pentatonic or the blues scale, the others when Settings says so), every interval on the
 * board is: the chord's ♭9 is the scale's ♭2 too.
 */
function layerOf(row) {
  const { ui } = state;
  const options = { frets: ui.frets, openStrings: ui.openStrings };
  const scale = ui.scales ? chordScale(row.chord) : null;
  const degrees = scale && (ui.scaleLabels === 'degrees' || SCALES[scale].degrees);
  const label = (tone) => (ui.labels === 'notes' ? tone.name : degrees ? degreeLabel(tone.label) : tone.label);
  const note = (n) => ({ string: n.string, fret: n.fret, label: label(n.tone), root: n.tone.deg === 1 });
  const outline = scale ? scaleOnNeck(row.chord, scale, options).map(note) : [];
  if (ui.mode === 'tones') return { cls: row.cls, voicings: [], notes: notesOnNeck(row.chord, options).map(note), extras: outline };
  return {
    cls: row.cls,
    voicings: row.voicings.map((v) => ({ id: v.key, notes: v.notes.map(note) })),
    extras: [...(ui.allNotes ? notesOnNeck(row.chord, options).map(note) : []), ...outline],
  };
}

/** The scale picker for a chord (Scales on): its scales by name, and the notes of the one chosen. */
function scalePicker(chord) {
  const box = el('span', 'scale-pick');
  const select = el('select');
  select.dataset.scaleFor = chord.id;
  select.setAttribute('aria-label', `Scale over ${chordSymbol(chord)}`);
  const chosen = chordScale(chord);
  for (const key of scaleChoices(chord)) {
    const option = el('option', null, scaleName(chord, key));
    option.value = key;
    option.selected = key === chosen;
    select.append(option);
  }
  box.append(select, el('span', 'scale-notes', scaleNotes(chord, chosen).map((t) => t.name).join(' ')));
  return box;
}

/** What a board shows, for its label: "Dm7: Drop 2 voicings", "All chords: chord tones". */
function showing(what) {
  return `${what}: ${state.ui.mode === 'tones' ? 'chord tones' : `${DROPS[state.ui.drop].name} voicings`}`;
}

/** A board for `layers`; `focus` is the layer of the chord playing, kept in the middle of its frets. */
function board(geo, layers, label, focus = -1) {
  const svg = svgNode(geo.width, geo.height);
  svg.setAttribute('class', 'board');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  svg.innerHTML = boardMarkup(geo) + notesMarkup(geo, layers, { radius: Math.min(geo.gap * 0.46, MAX_DOT_RADIUS), focus });
  return svg;
}

function stackedRow(row, geo) {
  const section = el('section', `row ${row.cls}`);
  section.dataset.chord = row.chord.id;
  const head = el('header', 'row-head');
  const name = chordSymbol(row.chord);
  head.append(el('span', 'dot'), el('span', 'row-name', name), el('span', 'row-notes', row.notes.map((t) => t.name).join(' ')));
  if (row.chord.role) head.append(el('span', 'row-role', row.chord.role));
  const voiced = voicedAs(row.chord);
  if (voiced) head.append(el('span', 'row-voiced', voiced));
  if (state.ui.scales) head.append(scalePicker(row.chord));
  const info = el('span', 'row-info');
  info.dataset.chord = row.chord.id;
  head.append(info);
  section.append(head, board(geo, [layerOf(row)], showing(name)));
  if (state.ui.mode === 'voicings' && !row.voicings.length) section.append(el('p', 'row-none', 'No voicings with these strings and inversions.'));
  return section;
}

function overlayView(geo, rows) {
  const section = el('section', 'overlay-view');
  const legend = el('div', 'legend');
  for (const row of rows) {
    const item = el('span', `legend-item ${row.cls}`);
    item.dataset.chord = row.chord.id;
    item.append(el('span', 'dot'), el('b', null, chordSymbol(row.chord)));
    if (row.chord.role) item.append(el('span', 'row-role', row.chord.role));
    if (state.ui.scales) item.append(scalePicker(row.chord));
    item.append(el('span', 'frets'));
    legend.append(item);
  }
  // While playing, the chord playing keeps a straight column: its dots in the middle of each fret.
  const playing = player.playing && player.shown ? player.shown.chordId : null;
  const focus = rows.findIndex((row) => row.chord.id === playing);
  const label = showing(rows.length < state.rows.length ? 'The chord playing and the next' : 'All chords');
  section.append(legend, board(geo, rows.map(layerOf), label, focus), el('div', 'overlay-info'));
  return section;
}

/**
 * Updates what stands out without redrawing: the voicings under the mouse (`on`), the pinned ones,
 * and the other voicings of chords that have a pin (`dim`).
 */
function restyle() {
  const { ui } = state;
  const drawn = new Map();
  for (const row of state.rows) for (const v of row.voicings) drawn.set(v.key, v);
  const pinned = new Set();
  for (const row of state.rows) {
    const key = `${row.chord.id}~${ui.pins[row.chord.id]}`;
    if (drawn.has(key)) pinned.add(key);
  }
  const pinnedChords = new Set([...pinned].map(chordOfKey));
  const { hover } = state;
  for (const svg of $$('#boards .board')) {
    const hovering = !!hover && hover.board === svg;
    svg.classList.toggle('hovering', hovering);
    for (const node of svg.querySelectorAll('[data-v]')) {
      const keys = node.dataset.v.split(' ');
      const on = hovering && keys.some((k) => hover.keys.has(k));
      const isPinned = keys.some((k) => pinned.has(k));
      node.classList.toggle('on', on);
      node.classList.toggle('pinned', isPinned);
      node.classList.toggle('dim', !on && !isPinned && pinnedChords.has(chordOfKey(keys[0])));
    }
  }
  renderInfo(drawn, pinned);
}

/** The frets and inversion of the voicing under the mouse, or of the pinned ones. */
function renderInfo(drawn, pinned) {
  const { ui } = state;
  const hovered = state.hover ? [...state.hover.keys].map((k) => drawn.get(k)).filter(Boolean) : [];
  const pinnedOf = (chordId) => drawn.get(`${chordId}~${ui.pins[chordId]}`);
  if (ui.view === 'overlay') {
    for (const item of $$('.legend-item')) {
      const chordId = Number(item.dataset.chord);
      const v = pinned.has(`${chordId}~${ui.pins[chordId]}`) ? pinnedOf(chordId) : null;
      item.querySelector('.frets').textContent = v ? fretText(v) : '';
    }
    const info = $('.overlay-info');
    if (!info) return;
    if (hovered.length) {
      info.replaceChildren(...describe(hovered[0], true, hovered.length - 1));
    } else if (pinned.size) {
      const path = [];
      for (const row of state.rows) {
        const v = pinned.has(`${row.chord.id}~${ui.pins[row.chord.id]}`) && pinnedOf(row.chord.id);
        if (!v) continue;
        if (path.length) path.push('  →  ');
        path.push(`${chordSymbol(row.chord)} `, el('b', null, fretText(v)));
      }
      info.replaceChildren(...path);
    } else if (ui.mode === 'tones') {
      info.textContent = 'Every note of each chord. Where chords share a note, their dots stand side by side: notes you can keep from one chord to the next.';
    } else {
      info.textContent = ui.leading
        ? 'Point at a voicing to see its frets. Click one to pin it, and the other chords follow with their closest voicings.'
        : 'Point at a voicing to see its frets. Click it to pin it.';
    }
    return;
  }
  for (const info of $$('.row-info')) {
    const chordId = Number(info.dataset.chord);
    const mine = hovered.filter((v) => chordOfKey(v.key) === chordId);
    const v = mine[0] || (pinned.has(`${chordId}~${ui.pins[chordId]}`) ? pinnedOf(chordId) : null);
    info.replaceChildren(...(v ? describe(v, false, mine.length - 1) : []));
  }
}

/** "Dm7 · 1st inversion, ♭3 in the bass · x x 3 5 3 5", the frets in bold. */
function describe(v, withChord, more) {
  const parts = [];
  if (withChord) parts.push(`${chordSymbol(state.ui.chords.find((c) => c.id === chordOfKey(v.key)))} · `);
  parts.push(`${inversionName(v)} · `, el('b', null, fretText(v)));
  if (more > 0) parts.push(` · and ${more} more using this note`);
  return parts;
}

/** Shades the fret under the mouse on every board, and its number. */
function moveBand(fret) {
  if (fret === state.bandFret) return;
  state.bandFret = fret;
  const rect = fret >= 0 && state.geo ? state.geo.slotRect(fret) : null;
  for (const band of $$('#boards .band')) {
    band.setAttribute('x', rect ? rect.x : 0);
    band.setAttribute('width', rect ? rect.width : 0);
  }
  for (const n of $$('#boards .fret-number')) n.classList.toggle('active', Number(n.dataset.fret) === fret);
}

// Staff (staff.js): above the boards, the progression's bars, each chord for its length.

/** The chord's root as a MIDI note in the octave under middle C, where the staff starts its notes. */
function lowRoot(chord) {
  return 48 + chordTones(chord)[0].pc;
}

/**
 * What the staff shows for each chord: its pinned voicing, or else its notes from the root (in
 * Chord tones, and for a chord with no pin), or with Scales chosen there, its scale. Pitches are
 * written an octave up, as guitar music is.
 */
function staffEntries() {
  const { ui } = state;
  return ui.chords.map((chord, index) => {
    const entry = { symbol: chordSymbol(chord), cls: `c${index % COLORS}`, beats: chord.beats };
    const note = (tone, midi) => ({ step: staffStep(tone, midi + 12), acc: tone.acc });
    if (ui.staffShows === 'scales') {
      const notes = scaleNotes(chord, chordScale(chord));
      const root = lowRoot(chord);
      return { ...entry, kind: 'scale', notes: [...notes.map((t) => note(t, root + t.semis)), note(notes[0], root + 12)] };
    }
    const pinned = pinnedVoicing(chord);
    if (pinned) return { ...entry, kind: 'voicing', notes: pinned.notes.map((n) => note(n.tone, n.pitch)) };
    return { ...entry, kind: 'notes', notes: chordNotes(chord).map((t) => note(t, lowRoot(chord) + t.semis)) };
  });
}

function renderStaff() {
  const { ui } = state;
  const section = $('#staff');
  section.hidden = !ui.staff || !ui.chords.length;
  state.staffSpans = [];
  if (section.hidden) return;
  for (const b of $$('#staff-shows button')) b.setAttribute('aria-checked', String(b.dataset.shows === ui.staffShows));
  const layout = staffMarkup(staffEntries(), $('#staff-scroll').clientWidth);
  const svg = $('#staff-svg');
  svg.setAttribute('width', layout.width);
  svg.setAttribute('height', layout.height);
  svg.setAttribute('viewBox', `0 0 ${layout.width} ${layout.height}`);
  svg.innerHTML = layout.markup;
  state.staffSpans = layout.spans;
}

// Playing (#player): a metronome walks through the progression, each chord for its length, round
// and round, and the chord playing stands out everywhere. The sound is made a bar at a time, a
// moment ahead (renderBar in sound.js), and the live audio plays what's ready; the screen follows
// with timers. docs/ui.md#playing.

// How far ahead the bars are planned and made, in seconds: more while the window is behind others,
// where the page gets less of the computer. A bar starting sooner than SETTLED_S isn't made again
// when something changes; the one after it is (with a new sound, the first that can be made again
// in time: replan).
const PLAN_AHEAD_S = 2.5;
const AWAY_PLAN_AHEAD_S = 4;
const SETTLED_S = 0.06;
// The first bar starts this long after Play, for it to be made in time.
const START_S = 0.25;
// How much sound the audio system holds ready, in seconds: the larger, the less a busy computer
// breaks it up.
const AUDIO_LATENCY_S = 0.1;
// The planner runs this often, from a worker's timer (clock.js).
const SCHEDULE_MS = 25;
// Around the circle: each time round, the progression moves up a fourth, a fifth lower.
const AROUND_STEP = 5;

// `out`: where the sound goes, 'rust' (the app's own sound out, rustOut) or 'web' (Web Audio, in a
// browser, or when Rust's can't open); null until the first Play. `ctx` and `mix`: Web Audio's live
// audio, its stems' volumes into a compressor (makeMix). `clock`: the worker that wakes the planner
// (clock.js), null where there's none. `starting`: Play waiting for the sound out to open.
// Each time round is a pass: `pass` is the one on screen (-1 during the count-in), `cursor` where
// planning goes on ({ pass, beat, time }), `bars` the bars planned and made, `settled` the time
// before which they're never made again (replan), `rendering` the part being made ({ bar, until }
// when it should be done), `cost` how long making a bar dry and its room take, in seconds (the
// longest lately, older ones counting less), `lines` the walking bass's line for each pass, `seed`
// making each Play's lines different, `session` this Play's fader.
// Around the circle, `shift` is how far up the progression has moved from its own key, `home` what
// it was before (the chords, pins and key) and `moved` how it was left after the last move, to
// tell whether it was changed since; `passes` counts the times round since it last settled.
// `nextKey`: a key clicked on the circle while playing, { key, minor }, reached as it starts again.
const player = {
  out: null,
  ctx: null,
  mix: null,
  clock: undefined,
  starting: false,
  playing: false,
  barIds: 0,
  // Plays are numbered on from a number drawn as the page loads: Rust keeps the bars it was told to
  // drop by Play and bar, and outlives the page, which may be loaded again.
  sessions: Math.floor(Math.random() * 2 ** 30),
  timer: 0,
  shown: null,
  pass: 0,
  cursor: null,
  bars: [],
  settled: 0,
  rendering: null,
  cost: { dry: 0.2, room: 0.4 },
  lines: new Map(),
  seed: 1,
  session: null,
  passes: 0,
  shift: 0,
  home: null,
  moved: '',
  nextKey: null,
};

const SWING_RANGE = [50, 75];

/** The sound's time, in seconds: the sound out's own clock, which the bars are planned on. */
function clock() {
  if (player.out === 'rust') return rustOut.now();
  return player.ctx ? player.ctx.currentTime : performance.now() / 1000;
}

/** How long sound takes to reach the speakers, in seconds; the screen waits as long. */
function latency() {
  if (player.out === 'rust') return Math.min(0.5, rustOut.delay);
  return player.ctx ? Math.min(0.5, (player.ctx.baseLatency || 0) + (player.ctx.outputLatency || 0)) : 0;
}

/**
 * The app's own sound out (audio.rs): a stream on the output chosen in Settings, on a real-time
 * thread of the app's, which the web view's slowdowns in the background don't reach. The bars made
 * here go to it with the frame they start at, the volumes as they change. Its clock is read now and
 * then (`frames` played at `rate`, as `base`) and counted on in between from `at`, when it was asked
 * for: Rust reads it after that, so this clock is never behind Rust's, only a moment ahead, however
 * long the answer takes to come back (the page busy drawing, say). Behind, a bar that has started
 * would look as if it hadn't, and be made again and played over itself (replan).
 */
const rustOut = {
  rate: 0,
  base: 0,
  at: 0,
  delay: 0,
  reading: null,
  /** Opens the stream (again only on another output) and reads its clock, afresh. */
  async open() {
    await tauri.core.invoke('audio_open', { device: state.ui.output || null });
    await this.reading?.catch(() => {});
    await this.read();
  },
  /** Reads its clock; until the answer comes, the last reading counts on. */
  read() {
    if (!this.reading) {
      const asked = performance.now();
      this.reading = tauri.core
        .invoke('audio_clock')
        .then((clock) => {
          this.rate = clock.rate;
          this.base = clock.frames / clock.rate;
          this.at = asked;
          this.delay = clock.latency;
        })
        .finally(() => {
          this.reading = null;
        });
    }
    return this.reading;
  },
  /** Reads its clock again, a second after the last time, so this one doesn't drift from it. */
  resync() {
    if (performance.now() - this.at >= 1000) this.read().catch(() => {});
  },
  now() {
    return this.base + (performance.now() - this.at) / 1000;
  },
  /** Part of a bar, its channels interleaved, as the request's body; what it is, in its headers. */
  play(bar, buffer, room, session) {
    const channels = buffer.numberOfChannels;
    const data = new Float32Array(buffer.length * channels);
    for (let c = 0; c < channels; c++) {
      const samples = buffer.getChannelData(c);
      for (let i = 0; i < samples.length; i++) data[i * channels + c] = samples[i];
    }
    const headers = { 'x-session': String(session), 'x-bar': String(bar.id), 'x-start': String(Math.max(0, Math.round(bar.time * this.rate))), 'x-room': room ? '1' : '0' };
    tauri.core.invoke('audio_play', new Uint8Array(data.buffer), { headers }).catch((e) => console.warn(e));
  },
  drop(session, bar) {
    tauri.core.invoke('audio_drop', { session, bar: bar.id }).catch(() => {});
  },
  stop(session) {
    tauri.core.invoke('audio_stop', { session }).catch(() => {});
  },
  mix(gains) {
    tauri.core.invoke('audio_mix', { gains }).catch(() => {});
  },
};

/**
 * The sound out for Play: in the app, Rust's (or Web Audio's, with a toast, when it can't open);
 * in a browser, Web Audio's. Null with neither: the screen plays along without sound.
 */
async function openSound() {
  if (tauri) {
    try {
      await rustOut.open();
      player.out = 'rust';
      setMix();
      return;
    } catch (e) {
      toast(String(e));
    }
  }
  player.out = audio() ? 'web' : null;
}

/** Where each chord starts in the progression and how long it lasts, in beats. */
function timeline(chords = state.ui.chords) {
  let start = 0;
  return chords.map((chord, index) => {
    const span = { chord, index, start, beats: chord.beats };
    start += chord.beats;
    return span;
  });
}

/** Follow on while playing: the boards show only the chord playing and the next one. */
function following() {
  return player.playing && state.ui.follow;
}

/**
 * The rows Follow draws: the playing chord's (the first one's during the count-in) and the next
 * one's, round to the first after the last. Hidden chords have no board and are skipped.
 */
function followedRows() {
  const { chords } = state.ui;
  const at = player.shown && player.shown.index >= 0 ? player.shown.index : 0;
  const picked = [];
  for (let k = 0; k < chords.length && picked.length < 2; k++) {
    const row = state.rows.find((r) => r.chord.id === chords[(at + k) % chords.length].id);
    if (row && !picked.includes(row)) picked.push(row);
  }
  return picked.length ? picked : state.rows;
}

function togglePlay() {
  if (player.playing) stopPlaying();
  else startPlaying();
}

async function startPlaying() {
  const { ui } = state;
  if (!ui.chords.length || player.starting) return;
  player.starting = true;
  await openSound();
  player.starting = false;
  if (!ui.chords.length) return;
  player.playing = true;
  player.shown = null;
  player.passes = 0;
  player.nextKey = null;
  player.lines.clear();
  player.seed = Math.floor(Math.random() * 1e6);
  player.session = openSession();
  // A bar of clicks first, the count-in, its beats -4 to -1; or the first time round at once.
  player.pass = ui.countIn ? -1 : 0;
  player.cursor = { pass: player.pass, beat: ui.countIn ? -4 : 0, time: clock() + START_S };
  player.settled = 0;
  if (!ui.countIn) startPass();
  renderPlayer();
  if (ui.follow) renderBoards();
  startClock();
  schedule();
}

function stopPlaying() {
  const followed = following();
  player.playing = false;
  stopClock();
  for (const bar of player.bars) dropBar(bar);
  player.bars = [];
  closeSession(player.session);
  player.session = null;
  player.shown = null;
  renderPlayer();
  // A key clicked while playing that wasn't reached yet: there now. Around the circle, back in the
  // progression's own key. Either draws it all again; otherwise every board again, as tall as the
  // slider says, and Overlay's chords side by side again.
  if (player.nextKey) moveToNext();
  else if (player.shift) goHome();
  else if (followed || state.ui.view === 'overlay') renderBoards();
  markPlaying();
}

/**
 * Wakes the planner every SCHEDULE_MS: a worker's timer (clock.js), which keeps time while the
 * window is behind others, where the page's own timers are slowed down; or, where a worker can't
 * start, the page's own (schedule sets it).
 */
function startClock() {
  if (player.clock === undefined) {
    try {
      player.clock = new Worker('clock.js');
      player.clock.onmessage = () => {
        if (player.playing) schedule();
      };
      player.clock.onerror = () => {
        player.clock = null;
        if (player.playing) schedule();
      };
    } catch {
      player.clock = null;
    }
  }
  player.clock?.postMessage(SCHEDULE_MS);
}

function stopClock() {
  player.clock?.postMessage(0);
  clearTimeout(player.timer);
}

/**
 * The planner: bars made from what changed are made again (replan), the bars due in the next few
 * seconds are planned (planBar) and made one at a time (renderBars), and the ones over are let go.
 * It plans no further than the time round after the one on screen.
 */
function schedule() {
  clearTimeout(player.timer);
  if (!player.playing) return;
  if (player.out === 'rust') rustOut.resync();
  const now = clock();
  replan(now);
  // Far behind (the computer slept, say): carry on from now.
  if (player.cursor.time < now - 1) player.cursor.time = now + START_S;
  const ahead = document.hidden || !document.hasFocus() ? AWAY_PLAN_AHEAD_S : PLAN_AHEAD_S;
  while (player.cursor.time < now + ahead && player.cursor.pass <= player.pass + 1) {
    const bar = planBar(player.cursor);
    if (!bar) return stopPlaying();
    player.bars.push(bar);
    player.cursor = bar.next;
  }
  player.bars = player.bars.filter((bar) => bar.time + bar.length > now);
  renderBars();
  if (!player.clock) player.timer = setTimeout(schedule, SCHEDULE_MS);
}

/**
 * What changed since bars were planned (the tempo, a sound, a chord, a key clicked): the first bar
 * planned from something else, and every bar after it, is dropped, and planning starts again there.
 * The bar playing, or about to, plays on as it was: a bar that once started sooner than SETTLED_S
 * is settled for good (`settled` only moves on), even if the clock should read earlier later.
 * What's played (a chord, a voicing, a key) changes from the next bar, even one made a moment late;
 * how it sounds (the tempo, the sound, the bass, the click), from the first bar that can be made
 * again in time, with its room, after the part being made: one dropped sooner would come in late,
 * its first beat missing and its room cutting in, where it could have played as it was.
 */
function replan(now) {
  player.settled = Math.max(player.settled, now + SETTLED_S);
  const busy = player.rendering ? Math.max(0, player.rendering.until - performance.now()) / 1000 : 0;
  const ready = player.settled + busy + player.cost.dry + player.cost.room;
  const sigs = new Map();
  const sig = (pass) => {
    if (!sigs.has(pass)) sigs.set(pass, pass < 0 ? countInSig() : passPlan(pass).sig);
    return sigs.get(pass);
  };
  const at = player.bars.findIndex((bar) => {
    if (bar.time <= player.settled) return false;
    const { notes, sound } = sig(bar.pass);
    return bar.sig.notes !== notes || (bar.sig.sound !== sound && bar.time > ready);
  });
  if (at < 0) return;
  const first = player.bars[at];
  player.cursor = { pass: first.pass, beat: first.beat, time: first.time };
  for (const bar of player.bars.splice(at)) dropBar(bar);
}

/**
 * A bar let go: its timers cleared, its sound stopped (before it starts, it never plays; a part of
 * it still on its way to Rust is dropped as it comes).
 */
function dropBar(bar) {
  bar.dropped = true;
  for (const timer of bar.timers) clearTimeout(timer);
  if (bar.sent && player.out === 'rust' && player.session) rustOut.drop(player.session.id, bar);
  for (const source of [bar.drySource, bar.roomSource]) {
    try {
      source?.stop();
    } catch {
      // Already stopped.
    }
  }
}

const countInSig = () => ({ notes: '', sound: JSON.stringify([state.ui.bpm, state.ui.click]) });

/**
 * What the next time round will have, without moving there (startPass does, as it comes): the
 * chords and pins in the key clicked, around the circle in the next key, back home, or as they
 * are. `moved` says which.
 */
function nextPass() {
  const { ui } = state;
  const moved = (semitones, kind) => ({ chords: transposeChords(ui.chords, semitones), pins: movePins(ui.pins, semitones), moved: kind });
  if (player.nextKey) return moved(keyShift(ui.key, ui.minor, player.nextKey.key, player.nextKey.minor), 'key');
  if (player.passes > 0 && (ui.aroundCircle || player.shift)) {
    if (!ui.aroundCircle) {
      if (player.home && signature() === player.moved) return { chords: player.home.chords, pins: player.home.pins, moved: 'home' };
      return moved(-player.shift, 'home');
    }
    if (!mod(player.shift + AROUND_STEP, 12) && player.home && signature() === player.moved) return { chords: player.home.chords, pins: player.home.pins, moved: 'around' };
    return moved(AROUND_STEP, 'around');
  }
  return { chords: ui.chords, pins: ui.pins, moved: null };
}

/**
 * What time round `pass` plays: the progression as it is, for the one on screen, or as it will be,
 * for the next (nextPass). Its chords and pins, where each chord starts (`spans`), its length in
 * beats, the chord that comes after its last (for the walking bass to lead into), and `sig`, all
 * that its bars are made from: the notes, and how they sound. Not the chords' scales: a scale
 * chosen is only seen, so changing one makes nothing again. (The walking bass walks through it from
 * its next line, as lineFor keeps a line made.)
 */
function passPlan(pass) {
  const { ui } = state;
  const next = nextPass();
  const now = pass <= player.pass;
  const chords = now ? ui.chords : next.chords;
  const pins = now ? ui.pins : next.pins;
  // After the next time round: around the circle a fifth lower again, unless it's just settled.
  const again = ui.aroundCircle && next.moved !== 'key' && next.moved !== 'home';
  const after = now ? next.chords[0] : again ? transposeChords([next.chords[0]], AROUND_STEP)[0] : next.chords[0];
  const spans = timeline(chords);
  const total = spans.reduce((sum, s) => sum + s.beats, 0);
  const sig = {
    notes: JSON.stringify([
      [ui.mode, ui.drop, ui.sets, ui.inversions, ui.frets, ui.openStrings],
      chords.map(({ scale, ...chord }) => chord),
      pins,
      after && [after.root, after.quality],
    ]),
    sound: JSON.stringify([ui.bpm, ui.sound, ui.bass, ui.click, ui.groove, ui.swing]),
  };
  return { chords, pins, spans, total, after, sig };
}

/** The progression's pins moved `semitones` up the neck with their chords (shiftVoicing). */
function movePins(pins, semitones) {
  const moved = {};
  for (const [id, pin] of Object.entries(pins)) {
    const to = shiftVoicing(pin, semitones, state.ui.frets);
    if (to) moved[id] = to;
  }
  return moved;
}

/**
 * The notes a chord sounds: its pinned voicing when it's one drawn (voicings, its drop type,
 * strings and inversion chosen), or else its notes from the root under middle C.
 */
function chordPitches(chord, pin) {
  const { ui } = state;
  const [drop, set] = pin ? pin.split('.') : [];
  if (pin && !chord.hidden && ui.mode === 'voicings' && drop === ui.drop && ui.sets[drop]?.includes(set)) {
    const voicing = voicings(chord, drop, set, { frets: ui.frets, openStrings: ui.openStrings }).find((v) => v.id === pin);
    if (voicing && ui.inversions.includes(voicing.inversion)) return voicing.notes.map((n) => n.pitch);
  }
  return chordNotes(chord)
    .map((t) => lowRoot(chord) + t.semis)
    .sort((a, b) => a - b);
}

/**
 * The walking bass's line for time round `pass` (walkingBass), made once, and again when its chords,
 * the chord after them or where the line before it led change. The same seed, so it's the same
 * line up to the bar that leads somewhere else.
 */
function lineFor(pass, plan) {
  const from = player.lines.get(pass - 1)?.landing ?? null;
  const made = JSON.stringify([plan.chords.map((c) => [c.root, c.quality, c.beats]), plan.after && [plan.after.root, plan.after.quality], from]);
  const kept = player.lines.get(pass);
  if (kept?.made === made) return kept;
  const line = { ...walkingBass(plan.chords, { next: plan.after, from, seed: player.seed + pass }), made };
  player.lines.set(pass, line);
  for (const old of player.lines.keys()) if (old < pass - 2) player.lines.delete(old);
  return line;
}

/**
 * A beat's click in the chosen rhythm (GROOVES), `at` seconds into its bar, a beat lasting `beatS`.
 * The count-in is every beat whatever the rhythm, so "one" is heard before 2 and 4 take over.
 */
function clickEvents(events, beat, at, beatS) {
  const { click, groove, swing } = state.ui;
  if (click === 'off') return;
  const add = (time, accent, level = 1) => events.push({ type: 'click', at: time, kind: click, accent, level });
  const inBar = mod(beat, 4);
  if (beat < 0 || groove === 'every') return add(at, inBar === 0);
  const two = inBar === 1 || inBar === 3;
  if (groove === 'backbeat') {
    if (two) add(at, false);
    return;
  }
  // Swing: every beat, 2 and 4 stronger; on 1 and 3, also the softer swung eighth leading to them.
  add(at, two);
  if (!two) add(at + (swing / 100) * beatS, false, 0.6);
}

/**
 * A bar from `cursor`: up to the next bar line or the end of the time round (or the count-in's four
 * clicks). What it plays, as events for renderBar: each beat's click; a chord as it starts and again
 * at each bar it lasts into, to the bar's end or its own; the walking bass's note. And timers for
 * the screen: each beat, and the time round starting (enterPass). Null with no chords.
 */
function planBar({ pass, beat, time }) {
  const { ui } = state;
  const beatS = 60 / ui.bpm;
  const events = [];
  const timers = [];
  const wait = latency();
  const at = (seconds, fn) => timers.push(setTimeout(fn, Math.max(0, (time + seconds + wait - clock()) * 1000)));
  if (pass < 0) {
    for (let k = 0; k < 4; k++) {
      clickEvents(events, k - 4, k * beatS, beatS);
      at(k * beatS, () => showBeat(k - 4, null));
    }
    const seconds = 4 * beatS;
    return { id: ++player.barIds, pass, beat: -4, time, seconds, length: barLength(seconds, events), events, room: false, timers, sig: countInSig(), next: { pass: 0, beat: 0, time: time + seconds } };
  }
  const plan = passPlan(pass);
  if (!plan.total) return null;
  // The progression may have got shorter: its start again.
  const start = beat < plan.total ? beat : 0;
  const end = Math.min(plan.total, start - mod(start, 4) + 4);
  const line = ui.bass === 'walking' ? lineFor(pass, plan) : null;
  const entering = start === 0 && pass > player.pass;
  for (let b = start; b < end; b++) {
    const offset = (b - start) * beatS;
    clickEvents(events, b, offset, beatS);
    const span = plan.spans.find((s) => b < s.start + s.beats);
    if (span && ui.sound !== 'off' && (b === span.start || mod(b, 4) === 0)) {
      const until = Math.min(span.start + span.beats, (Math.floor(b / 4) + 1) * 4);
      events.push({
        type: 'chord',
        at: offset,
        seconds: (until - b) * beatS,
        pitches: chordPitches(span.chord, plan.pins[span.chord.id]),
        sound: ui.sound,
        root: ui.bass === 'root' ? lowRoot(span.chord) - 12 : null,
      });
    }
    if (span && line) events.push({ type: 'bass', at: offset, midi: line.notes[b], seconds: beatS });
    at(offset, () => {
      if (entering && b === 0) enterPass(pass);
      showBeat(b, span);
    });
  }
  const seconds = (end - start) * beatS;
  const next = end >= plan.total ? { pass: pass + 1, beat: 0, time: time + seconds } : { pass, beat: end, time: time + seconds };
  const room = hasRoom(events);
  // How long it sounds, with its room's tail.
  const length = barLength(seconds, events) + (room ? ROOM_S : 0);
  return { id: ++player.barIds, pass, beat: start, time, seconds, length, events, room, timers, sig: plan.sig, next };
}

/**
 * The bars planned, made one at a time ahead of their time, each part played as soon as it's ready:
 * a bar dry (renderBar), then its room (renderRoom), the costliest, unless the next bar's notes
 * would then be late (nextPart). So a note never waits for a room, and the bar made again after a
 * change gets its room soon after its notes, not after every bar's notes.
 */
async function renderBars() {
  if (player.rendering || !player.out) return;
  const part = nextPart();
  if (!part) return;
  const { bar, dry } = part;
  const { session } = player;
  const started = performance.now();
  player.rendering = { bar, until: started + player.cost[dry ? 'dry' : 'room'] * 1000 };
  try {
    const rate = player.out === 'rust' ? rustOut.rate : player.ctx.sampleRate;
    if (dry) bar.dry = await renderBar(rate, bar.seconds, bar.events);
    else bar.wet = await renderRoom(bar.dry);
    const kind = dry ? 'dry' : 'room';
    player.cost[kind] = Math.max((performance.now() - started) / 1000, player.cost[kind] * 0.9);
  } catch (e) {
    console.warn(e);
    bar.failed = true;
  }
  player.rendering = null;
  if (!player.playing || session !== player.session) return;
  if (!bar.dropped && !bar.failed) {
    if (player.out === 'rust') {
      rustOut.play(bar, dry ? bar.dry : bar.wet, !dry, session.id);
      bar.sent = true;
    } else if (dry) bar.drySource = playBuffer(bar, bar.dry, session.dry);
    else bar.roomSource = playBuffer(bar, bar.wet, session.room);
  }
  renderBars();
}

/**
 * The next part to make: the first room not made yet, when the first bar not made dry can wait for
 * it (making them takes `player.cost`); or else that bar, dry.
 */
function nextPart() {
  const live = (b) => !b.dropped && !b.failed;
  const dry = player.bars.find((b) => live(b) && !b.dry);
  const room = player.bars.find((b) => live(b) && b.room && b.dry && !b.wet);
  if (room && (!dry || dry.time - clock() > player.cost.room + player.cost.dry + SETTLED_S)) return { bar: room, dry: false };
  return dry ? { bar: dry, dry: true } : null;
}

/**
 * Part of a bar made, played from the bar's time; made late, from where it should be by now; too
 * late, not at all.
 */
function playBuffer(bar, buffer, into) {
  const { ctx } = player;
  const late = ctx.currentTime - bar.time;
  if (late > bar.seconds) return null;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(into);
  source.start(Math.max(bar.time, ctx.currentTime), Math.max(0, late));
  return source;
}

/** The time round on screen moves on, as its first beat comes. */
function enterPass(pass) {
  if (!player.playing || pass <= player.pass) return;
  player.pass = pass;
  startPass();
}

/**
 * Each time round: a key clicked meanwhile (or during the count-in) is reached; around the circle,
 * the progression moves to the next key, or back to its own with it turned off.
 */
function startPass() {
  if (player.nextKey) moveToNext();
  else if (player.passes > 0 && (state.ui.aroundCircle || player.shift)) moveKey();
  player.passes += 1;
}

/**
 * Around the circle, the next time round: the progression a fifth lower (up a fourth), and with it
 * its pins and the presets' key. Twelve times round, it's back as it was. With Around the circle
 * turned off on the way, back to its own key.
 */
function moveKey() {
  if (!state.ui.aroundCircle) return goHome();
  // Changed while away: no going back to the copy, only moving back with the changes.
  if (!player.shift) player.home = snapshot();
  else if (signature() !== player.moved) player.home = null;
  player.shift = mod(player.shift + AROUND_STEP, 12);
  if (!player.shift && player.home) Object.assign(state.ui, player.home);
  else transposeProgression(AROUND_STEP);
  if (!player.shift) player.home = null;
  render();
  player.moved = signature();
}

/** Back in the progression's own key: as it was, or moved back with what changed on the way. */
function goHome() {
  if (!player.shift) return;
  if (player.home && signature() === player.moved) Object.assign(state.ui, player.home);
  else transposeProgression(-player.shift);
  settle();
  render();
}

/**
 * The key it's in now is the progression's own: a new one was loaded, or it's back home. It plays
 * there once before moving on.
 */
function settle() {
  player.shift = 0;
  player.home = null;
  player.moved = '';
  player.passes = 0;
}

/**
 * A key clicked on the circle of fifths: the progression moves there, each chord keeping its place
 * in the key (Am7, the vi in C, is Em7 in G; keyShift), and the presets come in it. While playing,
 * it plays to its end first and moves as it starts again (`nextKey`, startPass), so a key can be
 * changed by hand without cutting a chord off; the circle marks where it's going, and Stop takes it
 * there at once. Around the circle, it goes on from that key. A toast offers Undo.
 */
function moveToKey(key, minor) {
  const { ui } = state;
  const shift = ui.chords.length ? keyShift(ui.key, ui.minor, key, minor) : 0;
  if (player.playing && shift) {
    player.nextKey = { key, minor };
    renderCircle();
    markPlaying();
    toast(`To ${keyName(key, minor)} at the end of the progression`, 'Undo', () => {
      player.nextKey = null;
      renderCircle();
      markPlaying();
    });
    return;
  }
  // The key it's in, or its relative minor or major: nothing to move, it's only named.
  player.nextKey = null;
  const before = { chords: ui.chords, pins: ui.pins, anchor: ui.anchor, autoAnchor: ui.autoAnchor, key: ui.key, minor: ui.minor, keyFrom: ui.keyFrom };
  if (shift) {
    transposeProgression(shift);
    settle();
  }
  Object.assign(ui, { key, minor, keyFrom: 'set' });
  render();
  if (!shift) return;
  toast(`Moved to ${keyName(key, minor)}`, 'Undo', () => {
    Object.assign(state.ui, before);
    settle();
    render();
  });
}

/** The key clicked while playing, reached: at the end of the progression, or on Stop. */
function moveToNext() {
  const { ui } = state;
  const { key, minor } = player.nextKey;
  player.nextKey = null;
  const shift = keyShift(ui.key, ui.minor, key, minor);
  if (shift) transposeProgression(shift);
  Object.assign(ui, { key, minor, keyFrom: 'set' });
  settle();
  render();
}

/**
 * The key named, with Shift on the circle or in the select by the presets: the chords stay where
 * they are, for a guess that got it wrong, and the next key clicked moves them from this one.
 */
function nameKey(key, minor) {
  Object.assign(state.ui, { key, minor, keyFrom: 'set' });
  renderSidebar();
  scheduleSave();
}

/** The progression `semitones` higher, its pinned voicings moved with it, and the presets' key. */
function transposeProgression(semitones) {
  const { ui } = state;
  ui.chords = transposeChords(ui.chords, semitones);
  ui.key = transposeKey(ui.key, semitones);
  ui.pins = movePins(ui.pins, semitones);
}

/** What moving around the circle changes, as it is now, to come back to. */
function snapshot() {
  const { ui } = state;
  return { chords: ui.chords.map((c) => ({ ...c, root: { ...c.root } })), pins: { ...ui.pins }, anchor: ui.anchor, autoAnchor: ui.autoAnchor, key: ui.key };
}

function signature() {
  const { ui } = state;
  return JSON.stringify([ui.chords, ui.pins, ui.anchor, ui.key]);
}

function showBeat(beat, span) {
  if (!player.playing) return;
  const before = player.shown?.chordId;
  player.shown = { beat, chordId: span ? span.chord.id : null, index: span ? span.index : -1, frac: span ? (beat - span.start + 0.5) / span.beats : 0 };
  // Following, a new chord brings new boards: it and the one after it.
  // A new chord draws the boards again when they depend on it: Follow's pair, or Overlay's middle.
  if (span && span.chord.id !== before && (following() || state.ui.view === 'overlay')) renderBoards();
  markPlaying();
  // A new chord comes into view, on its board and on the staff.
  if (span && span.chord.id !== before) {
    if (!following()) $(`#boards .row[data-chord="${span.chord.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const at = state.staffSpans[span.index];
    const scroll = $('#staff-scroll');
    if (at && (at[0] < scroll.scrollLeft || at[1] > scroll.scrollLeft + scroll.clientWidth)) {
      scroll.scrollTo({ left: Math.max(0, at[0] - 40), behavior: 'smooth' });
    }
  }
}

/** Marks the chord playing: its row, its board (the others rest), its bar on the staff, the beat. */
function markPlaying() {
  const shown = player.playing ? player.shown : null;
  const id = shown ? shown.chordId : null;
  for (const item of $$('#chords .chord-item')) item.classList.toggle('playing', id != null && Number(item.dataset.id) === id);
  for (const row of $$('#boards .row')) row.classList.toggle('resting', id != null && Number(row.dataset.chord) !== id);
  const cls = id != null ? `c${shown.index % COLORS}` : null;
  for (const node of $$('#boards .overlay-view .board .dot, #boards .overlay-view .board .shape')) node.classList.toggle('resting', !!cls && !node.classList.contains(cls));
  const span = id != null ? state.staffSpans[shown.index] : null;
  const now = $('#staff-svg .staff-now');
  const head = $('#staff-svg .staff-playhead');
  if (now && head) {
    now.setAttribute('x', span ? span[0] : 0);
    now.setAttribute('width', span ? span[1] - span[0] : 0);
    head.setAttribute('visibility', span ? 'visible' : 'hidden');
    if (span) {
      const x = Math.round((span[0] + (span[1] - span[0]) * shown.frac) * 10) / 10;
      head.setAttribute('x1', x);
      head.setAttribute('x2', x);
    }
  }
  $$('#beats i').forEach((dot, k) => dot.classList.toggle('on', !!shown && mod(shown.beat, 4) === k));
  // On the circle of fifths, its place is filled in its color.
  const place = circlePlaying();
  for (const node of $$('#circle-svg .place.playing')) node.classList.remove('playing', ...COLOR_CLASSES);
  if (place) $(`#circle-svg .place[data-ring="${place.ring}"][data-index="${place.index}"]`)?.classList.add('playing', place.cls);
  const { ui } = state;
  const bars = Math.ceil(ui.chords.reduce((sum, c) => sum + c.beats, 0) / 4);
  const chord = id != null ? ui.chords.find((c) => c.id === id) : null;
  // Around the circle, the key it's in now: "in F", "in C♯m"; and a key clicked, where it goes next.
  const short = (k, minor) => (minor ? keyName(k, true).replace(' minor', 'm') : k);
  const next = player.nextKey ? ` · next ${short(player.nextKey.key, player.nextKey.minor)}` : '';
  const key = (ui.aroundCircle || player.shift ? ` · in ${short(ui.key, ui.minor)}` : '') + next;
  $('#play-status').textContent = !shown
    ? ''
    : shown.beat < 0
      ? `Count-in ${shown.beat + 5}`
      : `${chord ? chordSymbol(chord) : ''} · bar ${Math.floor(shown.beat / 4) + 1} of ${bars}${key}`;
}

function renderPlayer() {
  const play = $('#play');
  play.setAttribute('aria-pressed', String(player.playing));
  $('#play-text').textContent = player.playing ? 'Stop' : 'Play';
  play.disabled = !state.ui.chords.length && !player.playing;
  // While Follow sizes the boards, Height and Fit wait.
  const follow = following();
  $('#height').disabled = follow;
  $('#fit').disabled = follow;
  $('#height').closest('.height-pick').classList.toggle('off', follow);
}

/**
 * The audio context, made on the first Play (a click or a key), as browsers allow. It asks for
 * large buffers (AUDIO_LATENCY_S) rather than the small ones for playing along live: nothing here
 * answers a key at once, and they keep the sound whole while the app is in the background and gets
 * less of the computer. The screen waits as long for the sound (latency).
 */
function audio() {
  if (!player.ctx) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || typeof OfflineAudioContext === 'undefined') return null;
    try {
      player.ctx = new Context({ latencyHint: AUDIO_LATENCY_S });
    } catch {
      try {
        player.ctx = new Context();
      } catch {
        return null;
      }
    }
  }
  if (player.ctx.state === 'suspended') player.ctx.resume();
  if (!player.mix) player.mix = makeMix(player.ctx);
  return player.ctx;
}

/**
 * The live mix: the bars' dry stems (STEMS) apart and their rooms, each at its volume, into a
 * compressor: the chords and the bass at Volume, the room at Volume and Space, the click at its own.
 * So these change at once, even in a bar already made.
 */
function makeMix(ctx) {
  const out = ctx.createDynamicsCompressor();
  out.connect(ctx.destination);
  const split = ctx.createChannelSplitter(STEM_COUNT);
  const level = () => {
    const gain = ctx.createGain();
    gain.connect(out);
    return gain;
  };
  const mix = { out, split, chords: level(), bass: level(), click: level(), room: level() };
  split.connect(mix.chords, STEMS.chords);
  split.connect(mix.bass, STEMS.bass);
  split.connect(mix.click, STEMS.click);
  setMix(mix);
  return mix;
}

/** Space and the volumes, at once, even while playing. */
function setMix(mix = player.mix) {
  const volume = state.ui.volume / 100;
  const gains = [volume, volume, state.ui.clickVolume / 100, volume * (state.ui.space / 100)];
  if (player.out === 'rust') rustOut.mix(gains);
  if (!mix) return;
  [mix.chords.gain.value, mix.bass.gain.value, mix.click.gain.value, mix.room.gain.value] = gains;
}

/**
 * A Play: its number, under which Rust's sound out keeps its bars, to drop or fade them; with Web
 * Audio, its faders, one for the bars' dry stems and one for their rooms, which its bars go
 * through, so Stop fades them all out at once.
 */
function openSession() {
  const id = ++player.sessions;
  const { ctx } = player;
  if (player.out !== 'web' || !ctx) return { id };
  const fader = (channels, into) => {
    const gain = ctx.createGain();
    gain.channelCount = channels;
    gain.channelCountMode = 'explicit';
    gain.channelInterpretation = 'discrete';
    gain.connect(into);
    return gain;
  };
  return { id, dry: fader(STEM_COUNT, player.mix.split), room: fader(2, player.mix.room) };
}

/** Stop: what's sounding fades out in a moment instead of ringing on. */
function closeSession(session) {
  if (session && player.out === 'rust') rustOut.stop(session.id);
  if (!session?.dry) return;
  const t = player.ctx.currentTime;
  for (const fader of [session.dry, session.room]) {
    fader.gain.setValueAtTime(1, t);
    fader.gain.linearRampToValueAtTime(0, t + 0.15);
    setTimeout(() => fader.disconnect(), 400);
  }
}

// Pins

/** A click on a voicing's line pins it; a click on a note pins each voicing using it in turn. */
function pinFrom(node) {
  const keys = node.dataset.v.split(' ');
  const chordId = chordOfKey(keys[0]);
  const at = keys.indexOf(`${chordId}~${state.ui.pins[chordId]}`);
  // Past the last one, the chord's pin goes.
  const next = at < 0 ? keys[0] : keys[at + 1];
  setPin(chordId, next ? next.slice(next.indexOf('~') + 1) : null);
}

function setPin(chordId, voicingId) {
  const { ui } = state;
  if (voicingId) {
    ui.pins[chordId] = voicingId;
    ui.anchor = chordId;
    ui.autoAnchor = false;
    if (ui.leading) relead();
  } else if (ui.leading) {
    // The path comes from one voicing, so it goes as a whole.
    ui.pins = {};
    ui.anchor = null;
    ui.autoAnchor = false;
  } else {
    delete ui.pins[chordId];
  }
  renderSidebar();
  restyle();
  renderStaff();
  markPlaying();
  scheduleSave();
}

function clearPins() {
  state.ui.pins = {};
  state.ui.anchor = null;
  state.ui.autoAnchor = false;
  renderSidebar();
  restyle();
  renderStaff();
  markPlaying();
  scheduleSave();
}

// The progression

/** The progression's form of a chord read or loaded: a new id, and what was typed only when shown as the nearest. */
function newChord(c) {
  return {
    id: state.ui.nextId++,
    root: { ...c.root },
    quality: c.quality,
    role: c.role || '',
    text: c.approx ? c.text : undefined,
    approx: !!c.approx,
    beats: c.beats || DEFAULT_BEATS,
    scale: c.scale,
  };
}

function addChords(chords) {
  const { ui } = state;
  // Chords typed into an empty progression start a new one, with no name yet, in the key they
  // seem to be in.
  if (!ui.chords.length) {
    ui.title = '';
    ui.keyFrom = 'guess';
  }
  for (const c of chords) ui.chords.push(newChord(c));
  followKey();
  render();
}

/**
 * A key the app guessed from typed chords follows them: guessed again whenever they change. One
 * that was set (a preset's, a key clicked or named) stays.
 */
function followKey() {
  const { ui } = state;
  if (ui.keyFrom !== 'guess') return;
  const guess = guessKey(ui.chords);
  if (guess) Object.assign(ui, guess);
}

/**
 * A preset's chords in place of the progression, or with `append` after it; a toast, naming it
 * `label`, offers Undo. Replacing starts with no voicing pinned, and `title` becomes the name
 * Save offers (so does adding to an empty progression); its key is `key` ({ key, minor }), or
 * else guessed from its chords. Added after other chords, they keep the key they're in.
 */
function loadChords(chords, title, append, label = title, key = null) {
  const { ui } = state;
  const before = { chords: ui.chords, pins: ui.pins, anchor: ui.anchor, autoAnchor: ui.autoAnchor, title: ui.title, key: ui.key, minor: ui.minor, keyFrom: ui.keyFrom };
  const loaded = chords.map(newChord);
  if (append && ui.chords.length) ui.chords = [...ui.chords, ...loaded];
  else {
    Object.assign(ui, { chords: loaded, pins: {}, anchor: null, autoAnchor: false, title });
    if (key) Object.assign(ui, { key: key.key, minor: key.minor, keyFrom: 'set' });
    else ui.keyFrom = 'guess';
    // Loaded while playing around the circle, it stays in the key it was loaded in.
    settle();
  }
  followKey();
  render();
  toast(`${append ? 'Added' : 'Loaded'} ${label}`, 'Undo', () => {
    Object.assign(state.ui, before);
    render();
  });
}

function loadPreset(id, append) {
  const preset = PRESETS.find((p) => p.id === id);
  // The circle of fifths shows the key it's in, major or minor.
  const key = { key: state.ui.key, minor: !!preset.minor };
  loadChords(presetChords(id, state.ui.key), `${preset.name} in ${presetKey(id, state.ui.key)}`, append, undefined, key);
}

function loadSaved(id, append) {
  const preset = state.ui.saved.find((p) => p.id === id);
  if (!preset) return;
  const key = preset.key ? { key: preset.key, minor: !!preset.minor } : null;
  loadChords(preset.chords, preset.name, append, `“${preset.name}”`, key);
}

/** Save: a name field under My presets, with the name of the preset loaded last, or the chords. */
function startSaving() {
  const { ui } = state;
  if (!ui.chords.length) return;
  const field = $('#save-name');
  const chords = ui.chords.map(chordSymbol).join(' ');
  field.value = ui.title || (chords.length > 40 ? `${chords.slice(0, 39)}…` : chords);
  $('#save-form').hidden = false;
  field.focus();
  field.select();
}

function stopSaving() {
  $('#save-form').hidden = true;
}

/** Keeps the progression under `name`; one already called that is replaced, with Undo. */
function savePreset(name) {
  const { ui } = state;
  name = name.trim();
  if (!name || !ui.chords.length) return;
  const chords = ui.chords.map(({ id, hidden, ...chord }) => ({ ...chord, root: { ...chord.root } }));
  // With the key it's in, for the circle of fifths when it's loaded.
  const kept = { name, chords, key: ui.key, minor: ui.minor };
  const before = ui.saved;
  const same = ui.saved.find((p) => p.name.toLowerCase() === name.toLowerCase());
  ui.saved = same ? ui.saved.map((p) => (p === same ? { ...p, ...kept } : p)) : [...ui.saved, { id: ui.nextPresetId++, ...kept }];
  ui.title = name;
  stopSaving();
  renderSaved();
  scheduleSave();
  toast(same ? `Replaced “${name}” in My presets` : `Saved “${name}” in My presets`, same ? 'Undo' : undefined, same ? () => {
    state.ui.saved = before;
    renderSaved();
    scheduleSave();
  } : undefined);
}

/** Add chords: reads the field; what doesn't read stays in it, and a toast says so. */
function addFromField() {
  const input = $('#add-input');
  const { chords, bad } = parseChords(input.value);
  if (chords.length) addChords(chords);
  input.value = bad.join(' ');
  hideSuggestions();
  if (bad.length) toast(`Couldn't read ${bad.map((t) => `“${t}”`).join(', ')}. ${CHORD_HELP}`);
}

// Suggestions under Add chords (suggestChords in theory.js): for the chord the caret is in, the
// chords that fit what's typed so far. ↓ and ↑ choose one; Enter or a click puts it in and adds
// the field, Tab only puts it in (to type more), Esc closes them.

/** The chord symbol being typed: from the last separator before the caret, up to the caret. */
function typedToken(input) {
  const before = input.value.slice(0, input.selectionStart ?? input.value.length);
  const token = /[^\s,;|]*$/.exec(before)[0];
  return { token, start: before.length - token.length, end: before.length };
}

function updateSuggestions() {
  const input = $('#add-input');
  const { token, start, end } = typedToken(input);
  const items = document.activeElement === input && token ? suggestChords(token) : [];
  // One suggestion that is just what's typed adds nothing.
  const same = items.length === 1 && parseChord(token)?.quality === items[0].quality && !items[0].approx;
  state.suggest = { items: same ? [] : items, active: -1, start, end };
  renderSuggestions();
}

function hideSuggestions() {
  state.suggest = { items: [], active: -1 };
  renderSuggestions();
}

function renderSuggestions() {
  const { items, active } = state.suggest;
  const box = $('#suggest');
  const input = $('#add-input');
  box.hidden = !items.length;
  input.setAttribute('aria-expanded', String(items.length > 0));
  if (active >= 0) input.setAttribute('aria-activedescendant', `suggest-${active}`);
  else input.removeAttribute('aria-activedescendant');
  if (!items.length) return box.replaceChildren();
  const rows = items.map((s, i) => {
    const row = el('div', `suggest-item${s.approx ? ' approx' : ''}${i === active ? ' active' : ''}`);
    row.id = `suggest-${i}`;
    row.dataset.index = i;
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', String(i === active));
    row.append(el('b', null, s.text), el('span', null, s.desc));
    return row;
  });
  box.replaceChildren(...rows, el('div', 'suggest-hint', '↑↓ choose · Enter adds · Tab completes'));
  box.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
}

/** Puts suggestion `index` in place of the chord being typed; `add` then adds the whole field. */
function acceptSuggestion(index, add) {
  const input = $('#add-input');
  const { items, start, end } = state.suggest;
  const { text } = items[index];
  const rest = input.value.slice(end);
  const gap = add || /^\s/.test(rest) ? '' : ' ';
  input.value = input.value.slice(0, start) + text + gap + rest;
  const caret = start + text.length + gap.length;
  input.setSelectionRange(caret, caret);
  hideSuggestions();
  if (add) addFromField();
}

function bindSuggestions() {
  const input = $('#add-input');
  state.suggest = { items: [], active: -1 };
  input.addEventListener('input', updateSuggestions);
  input.addEventListener('focus', updateSuggestions);
  input.addEventListener('blur', hideSuggestions);
  input.addEventListener('keydown', (e) => {
    const { items, active } = state.suggest;
    if (!items.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      state.suggest.active = active < 0 && step < 0 ? items.length - 1 : (active + step + items.length) % items.length;
      renderSuggestions();
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      acceptSuggestion(active, true);
    } else if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      acceptSuggestion(Math.max(active, 0), false);
    } else if (e.key === 'Escape') {
      // Closes the suggestions only; the next Esc leaves the field.
      e.stopPropagation();
      hideSuggestions();
    }
  });
  // A press on a suggestion keeps the field's focus, so it doesn't close first.
  $('#suggest').addEventListener('pointerdown', (e) => {
    const row = e.target.closest('.suggest-item');
    e.preventDefault();
    if (row) acceptSuggestion(Number(row.dataset.index), true);
  });
}

function deleteSaved(id) {
  const { ui } = state;
  const preset = ui.saved.find((p) => p.id === id);
  if (!preset) return;
  const before = ui.saved;
  ui.saved = ui.saved.filter((p) => p !== preset);
  renderSaved();
  scheduleSave();
  toast(`Deleted “${preset.name}”`, 'Undo', () => {
    state.ui.saved = before;
    renderSaved();
    scheduleSave();
  });
}

function removeChord(index) {
  const { ui } = state;
  const [chord] = ui.chords.splice(index, 1);
  const pin = ui.pins[chord.id];
  delete ui.pins[chord.id];
  followKey();
  render();
  toast(`Removed ${chordSymbol(chord)}`, 'Undo', () => {
    ui.chords.splice(Math.min(index, ui.chords.length), 0, chord);
    if (pin) ui.pins[chord.id] = pin;
    followKey();
    render();
  });
}

function clearChords() {
  const { ui } = state;
  if (!ui.chords.length) return;
  const before = { chords: ui.chords, pins: ui.pins, anchor: ui.anchor, autoAnchor: ui.autoAnchor, title: ui.title, keyFrom: ui.keyFrom };
  // The key stays until chords come: typed ones are guessed, a preset brings its own.
  Object.assign(ui, { chords: [], pins: {}, anchor: null, autoAnchor: false, title: '', keyFrom: 'guess' });
  settle();
  render();
  toast('Cleared the progression', 'Undo', () => {
    Object.assign(state.ui, before);
    render();
  });
}

/** Moves the chord at `from` so it ends up at `to` (initChordDrag). */
function moveChordTo(from, to) {
  const { chords } = state.ui;
  const [chord] = chords.splice(from, 1);
  chords.splice(to, 0, chord);
  followKey();
  render();
}

/** Double-click on a chord's name: type another symbol in its place. */
function editChord(id) {
  const { ui } = state;
  const chord = ui.chords.find((c) => c.id === id);
  const name = $(`.chord-item[data-id="${id}"] .name`);
  if (!chord || !name) return;
  const input = el('input', 'name-edit');
  input.value = chordSymbol(chord);
  const before = input.value;
  input.spellcheck = false;
  input.setAttribute('aria-label', 'Chord symbol');
  name.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (keep) => {
    if (done) return;
    done = true;
    const text = input.value.trim();
    if (keep && text && text !== before) {
      const parsed = parseChord(text);
      if (parsed) {
        const same = parsed.root.letter === chord.root.letter && parsed.root.acc === chord.root.acc && parsed.quality === chord.quality;
        Object.assign(chord, { root: parsed.root, quality: parsed.quality, text: parsed.approx ? parsed.text : undefined, approx: parsed.approx });
        if (!same) {
          chord.role = '';
          chord.scale = undefined;
          delete ui.pins[chord.id];
        }
        followKey();
      } else {
        toast(`Couldn't read “${text}”. ${CHORD_HELP}`);
      }
    }
    render();
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') finish(true);
    else if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
}

/** Turns `value` on or off in `list`, keeping at least one on. */
function toggleIn(list, value) {
  const at = list.indexOf(value);
  if (at < 0) list.push(value);
  else if (list.length > 1) list.splice(at, 1);
}

function setDrop(drop) {
  state.ui.drop = drop;
  state.ui.mode = 'voicings';
  render();
}

/** Chord tones: every note of each chord on the neck, and no voicings (pins wait for them). */
function showTones() {
  state.ui.mode = 'tones';
  render();
}

function toggleView() {
  state.ui.view = state.ui.view === 'stacked' ? 'overlay' : 'stacked';
  render();
}

function toggleLabels() {
  state.ui.labels = state.ui.labels === 'intervals' ? 'notes' : 'intervals';
  render();
}

/**
 * On: the path shows at once, from the voicing pinned last, or else from the first chord's lowest
 * voicing. Off: only a voicing the user pinned stays pinned; the ones the path chose go.
 */
function toggleScales() {
  state.ui.scales = !state.ui.scales;
  render();
}

function toggleLeading() {
  const { ui } = state;
  if (ui.mode === 'tones') return; // no voicings to lead
  ui.leading = !ui.leading;
  if (ui.leading) {
    if (!relead()) startPath();
  } else {
    const kept = !ui.autoAnchor && ui.anchor != null ? ui.pins[ui.anchor] : null;
    ui.pins = kept ? { [ui.anchor]: kept } : {};
    if (!kept) ui.anchor = null;
    ui.autoAnchor = false;
  }
  render();
}

// Settings

function openSettings() {
  renderSettings();
  $('#settings').hidden = false;
  checkForUpdate();
  listOutputs();
}

/**
 * Settings → Sound, in the app: the outputs Rust finds, the system's default first, the one chosen
 * kept even while it's unplugged (Play then uses the default).
 */
async function listOutputs() {
  if (!tauri) return;
  let devices = [];
  try {
    devices = await tauri.core.invoke('audio_devices');
  } catch (e) {
    console.warn(e);
  }
  const select = $('#output');
  const option = (value, text) => {
    const o = el('option', null, text);
    o.value = value;
    return o;
  };
  const options = [option('', 'System default'), ...devices.map((d) => option(d.id, d.default ? `${d.name} (default)` : d.name))];
  if (state.ui.output && !devices.some((d) => d.id === state.ui.output)) options.push(option(state.ui.output, 'An output not plugged in'));
  select.replaceChildren(...options);
  select.value = state.ui.output;
  $('#sound-settings').hidden = false;
}

// Updates (update.rs, docs/development.md#updates)

/** Asks GitHub whether a newer release exists. Failures (offline, nothing released yet) stay quiet. */
async function checkForUpdate() {
  try {
    state.update = await backend.checkUpdate();
  } catch (e) {
    console.warn(e);
    return;
  }
  renderUpdate();
}

/** Update to X in Settings, and a dot on the Settings button while it waits there. */
function renderUpdate() {
  const button = $('#update');
  button.hidden = !state.update;
  if (state.update && !button.disabled) button.textContent = `Update to ${state.update}`;
  $('#open-settings').classList.toggle('has-update', Boolean(state.update));
  $('#open-settings').title = state.update ? `Version ${state.update} is available` : '';
}

/**
 * Downloads and installs the update. On Windows the app closes and the installer opens it again
 * when it's done; on macOS the app quits and opens again.
 */
async function installUpdate() {
  const button = $('#update');
  button.disabled = true;
  button.textContent = 'Updating…';
  try {
    await backend.installUpdate();
  } catch (e) {
    toast(String(e));
    button.disabled = false;
    renderUpdate();
    // Installing used up the update that was found; find it again.
    checkForUpdate();
  }
}

function closeSettings() {
  $('#settings').hidden = true;
}

function renderSettings() {
  for (const b of $$('#theme button')) b.setAttribute('aria-checked', String(b.dataset.theme === state.theme));
  $('#left-handed').checked = state.ui.leftHanded;
  $('#open-strings').checked = state.ui.openStrings;
  for (const [id, key] of [['#numbers-above', 'numbersAbove'], ['#numbers-below', 'numbersBelow']]) {
    for (const b of $$(`${id} button`)) b.setAttribute('aria-checked', String(b.dataset.numbers === state.ui[key]));
  }
  for (const b of $$('#scale-labels button')) b.setAttribute('aria-checked', String(b.dataset.scaleLabels === state.ui.scaleLabels));
}

/** Rust sets the window's theme (and so `prefers-color-scheme`) and saves it; the page follows at once. */
async function setTheme(theme) {
  try {
    await backend.setTheme(theme);
    state.theme = theme;
    applyTheme(theme);
    renderSettings();
  } catch (e) {
    toast(String(e));
  }
}

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

// Toast

let toastTimer = 0;
let toastAction = null;

/** A message at the bottom, with an optional button such as Undo (also Z). */
function toast(text, label, action) {
  $('#toast-text').textContent = text;
  const button = $('#toast-action');
  button.hidden = !action;
  button.textContent = label || '';
  toastAction = action || null;
  $('#toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, TOAST_MS);
}

function hideToast() {
  $('#toast').hidden = true;
  toastAction = null;
}

function runToastAction() {
  const action = toastAction;
  hideToast();
  action?.();
}

let saveTimer = 0;

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => backend.saveUi(savedUi()).catch((e) => toast(String(e))), SAVE_DELAY_MS);
}

/** What's kept: away around the circle, the progression as it is in its own key. */
function savedUi() {
  return player.home && signature() === player.moved ? { ...state.ui, ...player.home } : state.ui;
}

// Window

/** The app draws its own title bar; see docs/ui.md#title-bar. */
function initTitleBar() {
  if (!tauri || (!IS_MAC && !IS_WINDOWS)) return;
  const root = document.documentElement;
  root.classList.add('own-title-bar', IS_MAC ? 'mac' : 'win');
  // "deep": anywhere inside drags the window, except on buttons and fields.
  for (const node of [$('.brand'), $('#toolbar')]) node.dataset.tauriDragRegion = 'deep';
  const win = tauri.window.getCurrentWindow();
  if (IS_MAC) {
    // In full screen the system hides its window buttons, so the brand moves up into their room.
    const fullScreen = async () => root.classList.toggle('full-screen', await win.isFullscreen());
    fullScreen();
    win.onResized(fullScreen);
    return;
  }
  $('#window-buttons').hidden = false;
  $('#win-min').addEventListener('click', () => win.minimize());
  $('#win-max').addEventListener('click', () => win.toggleMaximize());
  $('#win-close').addEventListener('click', () => win.close());
  const showMaximized = async () => {
    const maximized = await win.isMaximized();
    const button = $('#win-max');
    button.textContent = maximized ? '' : '';
    button.title = maximized ? 'Restore Down' : 'Maximize'; // Windows' own names
    button.setAttribute('aria-label', button.title);
  };
  showMaximized();
  win.onResized(showMaximized);
  // The buttons dim while another window is in front, as Windows' own do.
  win.onFocusChanged(({ payload: focused }) => root.classList.toggle('inactive', !focused));
}

// Events

function isTyping(e) {
  return !!e.target.closest?.('input, textarea, select, [contenteditable]');
}

/** The key for a shortcut: the letter typed, or with another layout (Russian, say) the key's place. */
function shortcutKey(e) {
  if (/^[a-z0-9]$/i.test(e.key)) return e.key.toLowerCase();
  if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3).toLowerCase();
  if (/^Digit\d$/.test(e.code)) return e.code.slice(5);
  return e.key;
}

function onKey(e) {
  const card = $$('.sound-card').find((c) => !c.hidden);
  if (e.key === 'Escape' && card) {
    showCard(null);
    $(`[aria-controls="${card.id}"]`).focus();
    return;
  }
  if (e.key === 'Escape') {
    if (!$('#settings').hidden) closeSettings();
    else if (isTyping(e)) e.target.blur();
    // Pins only show with voicings; Chord tones keeps them for when they're back.
    else if (state.ui.mode === 'voicings' && Object.keys(state.ui.pins).length) clearPins();
    return;
  }
  if (!$('#settings').hidden || e.metaKey || e.ctrlKey || e.altKey || isTyping(e)) return;
  const key = shortcutKey(e);
  // As the buttons go: 1 Chord tones, 2 Drop 2, 3 Drop 3, 4 Drop 2&4.
  if (key === '1') showTones();
  else if (['2', '3', '4'].includes(key)) setDrop(Object.keys(DROPS)[Number(key) - 2]);
  else if (key === 'v') toggleView();
  else if (key === 'n') toggleLabels();
  else if (key === 'l') toggleLeading();
  else if (key === 's') toggleScales();
  else if (key === ' ' && !e.target.closest?.('button, select')) togglePlay();
  else if (key === 'z' && toastAction) runToastAction();
  else if (key === 'a') {
    e.preventDefault();
    $('#add-input').focus();
  } else return;
  e.preventDefault();
}

function bindEvents() {
  document.addEventListener('keydown', onKey);
  // In the app the web view's own menu (Back, Reload, Print) means nothing. Fields keep it, for
  // Cut, Copy and Paste, and with Shift it shows anywhere (Inspect, in the test app).
  if (tauri) {
    document.addEventListener('contextmenu', (e) => {
      // Only where text is typed: sliders, checkboxes and lists have nothing to cut or paste.
      const text = e.target.closest?.('textarea, [contenteditable], input:not([type="range"], [type="checkbox"], [type="radio"])');
      if (!text && !e.shiftKey) e.preventDefault();
    });
  }

  // Sidebar
  initChordDrag();
  $('#chords').addEventListener('click', (e) => {
    const item = e.target.closest('.chord-item');
    if (!item || state.suppressClick) return;
    const index = state.ui.chords.findIndex((c) => c.id === Number(item.dataset.id));
    const chord = state.ui.chords[index];
    const action = e.target.closest('button[data-action]')?.dataset.action;
    if (action === 'hide') {
      chord.hidden = !chord.hidden;
      render();
    } else if (action === 'remove') {
      removeChord(index);
    } else if (!action && !e.target.closest('input, select')) {
      // The chord's fretboard comes into view.
      $(`.row[data-chord="${chord.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  });
  $('#chords').addEventListener('dblclick', (e) => {
    const name = e.target.closest('.name');
    if (name) editChord(Number(name.closest('.chord-item').dataset.id));
  });
  // A chord's length (the select on its notes' line).
  $('#chords').addEventListener('change', (e) => {
    const chord = state.ui.chords.find((c) => c.id === Number(e.target.dataset.lengthFor));
    if (!chord) return;
    chord.beats = Number(e.target.value);
    render();
  });
  $('#add-form').addEventListener('submit', (e) => {
    e.preventDefault();
    addFromField();
  });
  bindSuggestions();
  $('#clear').addEventListener('click', clearChords);
  // The key named, the chords left where they are.
  $('#key').addEventListener('change', (e) => nameKey(e.target.value, state.ui.minor));
  // Presets: a click puts one in place of the progression, its + adds it to the end.
  $('#presets').addEventListener('click', (e) => {
    const item = e.target.closest('.preset');
    if (item) loadPreset(item.dataset.preset, !!e.target.closest('.append'));
  });
  $('#empty-add').addEventListener('click', () => loadPreset('ii-V-I', false));
  // The circle of fifths: a major or minor key clicked moves the progression there and is the
  // presets' key; with Shift, it only becomes the key. Its heading folds it.
  $('#circle-svg').addEventListener('click', (e) => {
    const place = e.target.closest('.pick');
    if (!place) return;
    const at = CIRCLE[Number(place.dataset.index)];
    const minor = place.dataset.ring === '1';
    const key = minor ? at.minorKey : at.key;
    if (e.shiftKey) nameKey(key, minor);
    else moveToKey(key, minor);
  });
  $('#circle-fold').addEventListener('click', () => {
    state.ui.circle = !state.ui.circle;
    renderCircle();
    scheduleSave();
  });
  // Around the circle: from the next time round.
  $('#around').addEventListener('click', () => {
    state.ui.aroundCircle = !state.ui.aroundCircle;
    renderCircle();
    markPlaying();
    scheduleSave();
  });
  // My presets: the same, and Delete; Save names the progression in a field above them.
  $('#saved').addEventListener('click', (e) => {
    const item = e.target.closest('.saved-item');
    if (!item) return;
    const id = Number(item.dataset.id);
    const action = e.target.closest('button[data-action]')?.dataset.action;
    if (action === 'delete') deleteSaved(id);
    else loadSaved(id, action === 'append');
  });
  $('#save-preset').addEventListener('click', startSaving);
  $('#save-form').addEventListener('submit', (e) => {
    e.preventDefault();
    savePreset($('#save-name').value);
  });
  $('#save-name').addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    stopSaving();
  });
  $('#save-name').addEventListener('blur', stopSaving);
  $('#open-settings').addEventListener('click', openSettings);

  // Toolbar. A double-click on a string set or inversion shows only that one.
  $('#drop').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.drop) setDrop(b.dataset.drop);
    else if (b) showTones();
  });
  $('#sets').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-set]');
    if (!b) return;
    toggleIn(state.ui.sets[state.ui.drop], b.dataset.set);
    render();
  });
  $('#sets').addEventListener('dblclick', (e) => {
    const b = e.target.closest('button[data-set]');
    if (!b) return;
    state.ui.sets[state.ui.drop] = [b.dataset.set];
    render();
  });
  $('#inversions').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-inversion]');
    if (!b) return;
    toggleIn(state.ui.inversions, Number(b.dataset.inversion));
    render();
  });
  $('#inversions').addEventListener('dblclick', (e) => {
    const b = e.target.closest('button[data-inversion]');
    if (!b) return;
    state.ui.inversions = [Number(b.dataset.inversion)];
    render();
  });
  $('#labels').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-labels]');
    if (!b) return;
    state.ui.labels = b.dataset.labels;
    render();
  });
  $('#view').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-view]');
    if (!b) return;
    state.ui.view = b.dataset.view;
    render();
  });
  $('#leading').addEventListener('click', toggleLeading);
  $('#all-notes').addEventListener('click', () => {
    state.ui.allNotes = !state.ui.allNotes;
    render();
  });
  $('#scales').addEventListener('click', toggleScales);
  $('#staff-toggle').addEventListener('click', () => {
    state.ui.staff = !state.ui.staff;
    render();
  });
  $('#staff-shows').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-shows]');
    if (!b) return;
    state.ui.staffShows = b.dataset.shows;
    render();
  });

  // The metronome
  $('#play').addEventListener('click', togglePlay);
  // The click's and the chords' sound: a card each, opening from its button and closing on a click
  // elsewhere or Esc. A new chords' sound starts with the next bar; volumes and Space change at once.
  for (const button of ['#click-button', '#sound-button']) {
    $(button).addEventListener('click', (e) => {
      const id = e.currentTarget.getAttribute('aria-controls');
      showCard($('#' + id).hidden ? id : null);
    });
  }
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.sound-pick')) showCard(null);
  });
  for (const [list, key] of [['#sounds', 'sound'], ['#clicks', 'click'], ['#grooves', 'groove'], ['#basses', 'bass']]) {
    $(list).addEventListener('click', (e) => {
      const b = e.target.closest('button[data-choice]');
      if (!b) return;
      state.ui[key] = b.dataset.choice;
      renderSound();
      scheduleSave();
    });
  }
  for (const [id, key] of [['space', 'space'], ['volume', 'volume'], ['click-volume', 'clickVolume']]) {
    $('#' + id).addEventListener('input', (e) => {
      state.ui[key] = Number(e.target.value);
      setMix();
      scheduleSave();
    });
  }
  // The swing feel applies from the next beat; its ratio shows as it moves.
  $('#swing').addEventListener('input', (e) => {
    state.ui.swing = Number(e.target.value);
    renderSound();
    scheduleSave();
  });
  // The tempo: the slider, or a number typed (taken while it's one the slider has, set right on leaving).
  const setTempo = (bpm) => {
    state.ui.bpm = bpm;
    $('#tempo').value = bpm;
    $('#tempo-number').value = bpm;
    scheduleSave();
  };
  $('#tempo').addEventListener('input', (e) => setTempo(Number(e.target.value)));
  $('#tempo-number').addEventListener('input', (e) => {
    const bpm = Number(e.target.value);
    if (Number.isInteger(bpm) && bpm >= BPM_RANGE[0] && bpm <= BPM_RANGE[1]) {
      state.ui.bpm = bpm;
      $('#tempo').value = bpm;
      scheduleSave();
    }
  });
  $('#tempo-number').addEventListener('change', (e) => {
    const bpm = Math.round(Number(e.target.value));
    setTempo(Number.isFinite(bpm) && e.target.value !== '' ? Math.min(BPM_RANGE[1], Math.max(BPM_RANGE[0], bpm)) : state.ui.bpm);
  });
  $('#tempo-number').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') e.target.blur();
  });
  $('#player').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-option]');
    if (!b) return;
    const key = b.dataset.option;
    state.ui[key] = !state.ui[key];
    b.setAttribute('aria-pressed', String(state.ui[key]));
    if (key === 'follow' && player.playing) {
      renderPlayer();
      renderBoards();
      markPlaying();
    }
    scheduleSave();
  });
  // The boards follow the slider as it moves, at most once a frame; a double-click goes back to
  // the view's default height.
  $('#height').addEventListener('input', (e) => setHeight(Number(e.target.value)));
  $('#height').addEventListener('dblclick', () => setHeight(GAPS[state.ui.view]));
  $('#fit').addEventListener('click', fitHeight);
  $('#frets').addEventListener('change', (e) => {
    state.ui.frets = Number(e.target.value);
    render();
  });

  // Fretboards. A chord's scale is chosen over its board (Scales on).
  const boards = $('#boards');
  boards.addEventListener('change', (e) => {
    const chord = state.ui.chords.find((c) => c.id === Number(e.target.dataset.scaleFor));
    if (!chord) return;
    chord.scale = e.target.value;
    render();
  });
  boards.addEventListener('pointerover', (e) => {
    const node = e.target.closest?.('[data-v]') || null;
    if (node === (state.hover?.node || null)) return;
    state.hover = node ? { keys: new Set(node.dataset.v.split(' ')), board: node.closest('.board'), node } : null;
    restyle();
  });
  boards.addEventListener('pointerleave', () => {
    moveBand(-1);
    if (!state.hover) return;
    state.hover = null;
    restyle();
  });
  boards.addEventListener('pointermove', (e) => {
    const first = $('#boards .board');
    moveBand(first && state.geo ? state.geo.fretAt(e.clientX - first.getBoundingClientRect().left) : -1);
  });
  boards.addEventListener('click', (e) => {
    const node = e.target.closest?.('[data-v]');
    if (node) pinFrom(node);
  });

  // Settings
  $('#close-settings').addEventListener('click', closeSettings);
  $('#about').addEventListener('click', (e) => {
    const link = e.target.closest('a[data-href]');
    if (!link) return;
    e.preventDefault();
    backend.openLink(link.dataset.href).catch((error) => toast(String(error)));
  });
  $('#settings').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeSettings();
  });
  $('#theme').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-theme]');
    if (b) setTheme(b.dataset.theme);
  });
  $('#left-handed').addEventListener('change', (e) => {
    state.ui.leftHanded = e.target.checked;
    render();
  });
  // The sound output: Play goes on there, from the start.
  $('#output').addEventListener('change', (e) => {
    state.ui.output = e.target.value;
    scheduleSave();
    if (player.playing) {
      stopPlaying();
      startPlaying();
    }
  });
  $('#open-strings').addEventListener('change', (e) => {
    state.ui.openStrings = e.target.checked;
    render();
  });
  for (const [id, key] of [['#numbers-above', 'numbersAbove'], ['#numbers-below', 'numbersBelow']]) {
    $(id).addEventListener('click', (e) => {
      const b = e.target.closest('button[data-numbers]');
      if (!b) return;
      state.ui[key] = b.dataset.numbers;
      renderSettings();
      render();
    });
  }
  $('#scale-labels').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-scale-labels]');
    if (!b) return;
    state.ui.scaleLabels = b.dataset.scaleLabels;
    renderSettings();
    render();
  });

  $('#toast-action').addEventListener('click', runToastAction);
  $('#update').addEventListener('click', installUpdate);
}

/**
 * The chords' sound: the button names it (and a walking bass), and the card shows the choice and its
 * settings.
 */
function renderSound() {
  const { ui } = state;
  const walking = ui.bass === 'walking';
  $('#sound-name').textContent = walking ? (ui.sound === 'off' ? 'Walking bass' : `${SOUNDS[ui.sound].name} · bass`) : SOUNDS[ui.sound].name;
  $('#sound-button').setAttribute('aria-pressed', String(ui.sound !== 'off' || walking));
  for (const b of $$('#sounds button')) b.setAttribute('aria-checked', String(b.dataset.choice === ui.sound));
  $('#space').value = ui.space;
  $('#volume').value = ui.volume;
  for (const b of $$('#basses button')) b.setAttribute('aria-checked', String(b.dataset.choice === ui.bass));
  $('#click-name').textContent = CLICKS[ui.click].name;
  $('#click-button').setAttribute('aria-pressed', String(ui.click !== 'off'));
  for (const b of $$('#clicks button')) b.setAttribute('aria-checked', String(b.dataset.choice === ui.click));
  $('#click-volume').value = ui.clickVolume;
  for (const b of $$('#grooves button')) b.setAttribute('aria-checked', String(b.dataset.choice === ui.groove));
  // The swing's slider, only with Swing, saying the long eighth against the short: 2:1 a triplet.
  $('#swing-row').hidden = ui.groove !== 'swing';
  $('#swing').value = ui.swing;
  $('#swing-ratio').textContent = `${Math.round((ui.swing / (100 - ui.swing)) * 10) / 10}:1`;
  if (ui.groove !== 'every') $('#click-name').textContent += ` · ${GROOVES[ui.groove].name}`;
}

/** Opens one sound card (`#sound-card` or `#click-card`), or closes them all with null. */
function showCard(id) {
  for (const card of $$('.sound-card')) {
    const open = card.id === id;
    card.hidden = !open;
    $(`[aria-controls="${card.id}"]`).setAttribute('aria-expanded', String(open));
  }
}

function fillControls() {
  // The choices on the sound cards, a button each.
  const choices = (list, sounds) =>
    $(list).replaceChildren(
      ...Object.entries(sounds).map(([key, sound]) => {
        const b = el('button', null, sound.name);
        b.dataset.choice = key;
        b.setAttribute('role', 'radio');
        if (sound.title) b.title = sound.title;
        return b;
      }),
    );
  choices('#sounds', SOUNDS);
  choices('#clicks', CLICKS);
  choices('#grooves', GROOVES);
  choices('#basses', BASSES);
  $('#key').replaceChildren(
    ...KEYS.map((k) => {
      const option = el('option', null, k);
      option.value = k;
      return option;
    }),
  );
  // A preset is two buttons in one pill: its name loads it, the + that shows under the mouse adds it.
  $('#presets').replaceChildren(
    ...PRESETS.map((p) => {
      const item = el('div', 'preset');
      item.dataset.preset = p.id;
      const append = el('button', 'append');
      append.innerHTML = ICONS.plus;
      item.append(el('button', 'load', p.name), append);
      return item;
    }),
  );
  $('#frets').replaceChildren(
    ...FRET_CHOICES.map((n) => {
      const option = el('option', null, String(n));
      option.value = n;
      return option;
    }),
  );
}

async function init() {
  initTitleBar();
  fillControls();
  bindEvents();
  try {
    const saved = await backend.load();
    state.theme = ['light', 'dark'].includes(saved?.theme) ? saved.theme : 'system';
    state.ui = sanitize(saved?.ui);
  } catch (e) {
    toast(String(e));
  }
  applyTheme(state.theme);
  render();
  backend
    .version()
    .then((version) => {
      $('#app-version').textContent = version;
    })
    .catch(() => {});
  setTimeout(checkForUpdate, FIRST_UPDATE_CHECK_MS);
  setInterval(checkForUpdate, UPDATE_CHECK_MS);
  // A new width redraws the boards; their height is the user's (Height).
  new ResizeObserver(() => {
    requestAnimationFrame(() => {
      const boards = $('#boards');
      // A new width redraws the boards; so does a new height while Follow fits them to it.
      const resized = boards.clientWidth !== state.boardsWidth || (following() && boards.clientHeight !== state.boardsHeight);
      if (boards.hidden || !resized) return;
      renderBoards();
      renderStaff();
      markPlaying();
    });
  }).observe($('#boards'));
}

init();
