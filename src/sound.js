// The player's sounds (app.js plays them): the click, the chords, plucked or held by a pad, and the
// bass, made with Web Audio a bar at a time, ahead of when they sound, in an OfflineAudioContext
// (renderBar). The live audio then only has to play what's ready, which a busy computer can't break
// up as it could the dozens of oscillators, filters and the room worked out as they play. No samples
// to ship. docs/ui.md#playing describes it.

// The chords' sounds. A pad holds the chord for its length: oscillators per note ([wave, frequency
// ratio, detune in cents, level]) through a low-pass filter, fading in over `attack` and out over
// `release`, so one chord melts into the next. `sweep` moves the filter slowly (Hz, at `sweepRate`),
// `vibrato` wobbles the pitch.
export const SOUNDS = {
  off: { name: 'Off' },
  pluck: { name: 'Pluck' },
  ambient: {
    name: 'Ambient',
    attack: 0.9,
    release: 2.2,
    cutoff: 950,
    q: 2.2,
    sweep: 650,
    sweepRate: 0.13,
    level: 0.06,
    oscillators: [['sawtooth', 1, -6, 0.55], ['triangle', 1, 6, 1], ['sine', 2, 0, 0.35]],
  },
  warm: { name: 'Warm pad', attack: 0.35, release: 0.9, cutoff: 1150, q: 0.8, level: 0.065, oscillators: [['sawtooth', 1, -7, 1], ['sawtooth', 1, 7, 1]] },
  strings: {
    name: 'Strings',
    attack: 0.7,
    release: 1.3,
    cutoff: 2300,
    q: 0.5,
    vibrato: 5.5,
    level: 0.045,
    oscillators: [['sawtooth', 1, -12, 1], ['sawtooth', 1, 0, 1], ['sawtooth', 1, 11, 1]],
  },
  organ: { name: 'Organ', attack: 0.04, release: 0.25, cutoff: 7000, q: 0.3, level: 0.085, oscillators: [['sine', 1, 0, 1], ['sine', 2, 0, 0.5], ['sine', 3, 0, 0.22]] },
};

// The click's sounds: Tick (a short triangle), Wood (a woodblock: two sines and a knock of noise),
// Hi-hat (noise above 7 kHz), Beep (a sine), Ride (a cymbal: metallic partials, ringing). A
// stronger beat is higher, or longer, or louder.
export const CLICKS = {
  off: { name: 'Off' },
  tick: { name: 'Tick' },
  wood: { name: 'Wood' },
  hihat: { name: 'Hi-hat' },
  beep: { name: 'Beep' },
  ride: { name: 'Ride' },
};

// The click's rhythms: every beat with 1 stronger; only 2 and 4, as a drummer's hi-hat; or swing,
// the ride's "ding, ding-a, ding, ding-a", 2 and 4 stronger, with the swung eighth before them.
export const GROOVES = {
  every: { name: 'Every beat' },
  backbeat: { name: '2 & 4' },
  swing: { name: 'Swing' },
};

// The bass while playing: none, the root an octave under each chord, or a walking line (walkingBass
// in theory.js), a plucked note on every beat.
export const BASSES = {
  off: { name: 'Off' },
  root: { name: 'Root', title: 'The root an octave lower, with each chord' },
  walking: { name: 'Walking', title: 'A walking bass line: a note on every beat, leading into each chord' },
};

// A bar is made in two steps. First dry, a channel each: the chords, the bass and the click
// (renderBar). Then its room, from that: the reverb of the chords and a quarter of the bass, left
// and right (renderRoom), which costs most to make, so the notes never wait for it. The live mix
// sets each one's volume, so Volume, Space and the click's volume change at once.
export const STEMS = { chords: 0, bass: 1, click: 2 };
export const STEM_COUNT = 3;

const STRUM_S = 0.028;
// How long the room rings: a few seconds of noise fading away, its impulse.
export const ROOM_S = 3;
// The walking bass's loudness at the pluck, before the volume.
const BASS_LEVEL = 0.5;
// How long a click can ring: the ride's, longest.
const CLICK_RING_S = 1.25;

/**
 * How long a bar of `seconds` sounds dry, in seconds: to its last note's release, or its clicks'
 * ring. Its room rings ROOM_S longer.
 */
export function barLength(seconds, events) {
  const release = Math.max(
    0.1,
    ...events.map((e) => (e.type === 'chord' ? (SOUNDS[e.sound]?.release ?? 0) + 0.1 : e.type === 'click' ? CLICK_RING_S : 0.1)),
  );
  return seconds + release;
}

/** Whether a bar's events have anything for the room: chords or a bass. */
export const hasRoom = (events) => events.some((e) => e.type !== 'click');

/**
 * A bar, made ahead of when it sounds: `events` (at seconds from its start) played into an
 * OfflineAudioContext at `sampleRate`, `seconds` long and as long again as it rings (barLength).
 * Resolves to an AudioBuffer with a channel per stem (STEMS), dry.
 *
 * Events: { type: 'click', at, kind, accent, level }; { type: 'chord', at, seconds, pitches,
 * sound, root } (`root` a bass note under it, or null); { type: 'bass', at, midi, seconds }.
 */
export function renderBar(sampleRate, seconds, events) {
  const frames = Math.max(1, Math.ceil(barLength(seconds, events) * sampleRate));
  const ctx = new OfflineAudioContext({ numberOfChannels: STEM_COUNT, length: frames, sampleRate });
  const destination = ctx.destination;
  destination.channelCountMode = 'explicit';
  destination.channelInterpretation = 'discrete';
  const merger = ctx.createChannelMerger(STEM_COUNT);
  merger.connect(destination);
  const stem = (channel) => {
    const gain = ctx.createGain();
    gain.connect(merger, 0, channel);
    return gain;
  };
  const out = { ctx, chords: stem(STEMS.chords), bass: stem(STEMS.bass), click: stem(STEMS.click) };
  for (const e of events) {
    if (e.type === 'click') tick(out, e.at, e.kind, e.accent, e.level);
    else if (e.type === 'chord') chord(out, e);
    else if (e.type === 'bass') bassNote(out, e.midi, e.at, e.seconds);
  }
  return ctx.startRendering();
}

/**
 * A bar's room, from the bar made dry: its chords and a quarter of its bass through the reverb,
 * ROOM_S longer than the bar. Resolves to a stereo AudioBuffer.
 */
export function renderRoom(dry) {
  const { sampleRate } = dry;
  const ctx = new OfflineAudioContext({ numberOfChannels: 2, length: dry.length + Math.ceil(ROOM_S * sampleRate), sampleRate });
  const source = ctx.createBufferSource();
  source.buffer = dry;
  const stems = ctx.createChannelSplitter(STEM_COUNT);
  source.connect(stems);
  const room = ctx.createConvolver();
  room.buffer = roomImpulse(sampleRate);
  room.connect(ctx.destination);
  stems.connect(room, STEMS.chords);
  const bass = ctx.createGain();
  bass.gain.value = 0.25;
  stems.connect(bass, STEMS.bass).connect(room);
  source.start(0);
  return ctx.startRendering();
}

const impulses = new Map();
const noises = new Map();
const strings = new Map();

/** The room's impulse at `rate`: a few seconds of noise fading away, made once. */
function roomImpulse(rate) {
  if (!impulses.has(rate)) {
    const length = Math.round(rate * ROOM_S);
    const impulse = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: rate });
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2.6;
    }
    impulses.set(rate, impulse);
  }
  return impulses.get(rate);
}

/** Half a second of white noise at `rate`, made once, for the clicks that need it. */
function noiseBuffer(rate) {
  if (!noises.has(rate)) {
    const length = Math.round(rate * 0.5);
    const noise = new AudioBuffer({ numberOfChannels: 1, length, sampleRate: rate });
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    noises.set(rate, noise);
  }
  return noises.get(rate);
}

/** The metronome's click in its sound (CLICKS), stronger with `accent`, at `level` of its loudness. */
function tick({ ctx, click }, time, kind, accent, level) {
  // A sound that dies away: `peak` reached at once, gone after `length` seconds.
  const envelope = (peak, length) => {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(peak * level, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
    gain.connect(click);
    return gain;
  };
  const tone = (type, freq, peak, length) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.connect(envelope(peak, length));
    osc.start(time);
    osc.stop(time + length + 0.01);
  };
  const noise = (filterType, freq, q, peak, length) => {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(ctx.sampleRate);
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;
    source.connect(filter).connect(envelope(peak, length));
    source.start(time);
    source.stop(time + length + 0.01);
  };
  if (kind === 'tick') {
    tone('triangle', accent ? 1760 : 1320, accent ? 0.5 : 0.3, 0.045);
  } else if (kind === 'wood') {
    tone('sine', accent ? 1250 : 950, accent ? 0.55 : 0.4, 0.07);
    tone('sine', accent ? 2100 : 1600, 0.12, 0.03);
    noise('bandpass', 2600, 4, 0.25, 0.012);
  } else if (kind === 'hihat') {
    noise('highpass', 7000, 0.7, accent ? 0.5 : 0.3, accent ? 0.09 : 0.045);
  } else if (kind === 'ride') {
    // Six square waves at clashing pitches, as drum machines make cymbals, kept to the highs and
    // left to ring; a sine adds the bell's ping.
    const [peak, length] = accent ? [0.24, 1.1] : [0.16, 0.8];
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 8500;
    band.Q.value = 0.7;
    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 5500;
    band.connect(high).connect(envelope(peak, length));
    for (const freq of [205.3, 304.4, 369.6, 522.7, 540, 800]) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = freq;
      osc.connect(band);
      osc.start(time);
      osc.stop(time + 1.2);
    }
    tone('sine', 2640, accent ? 0.05 : 0.03, 0.5);
  } else if (kind === 'beep') {
    tone('sine', accent ? 1320 : 880, accent ? 0.45 : 0.3, 0.09);
  }
}

/**
 * A chord as it starts, for `seconds`: its notes, with the Root bass under them; plucked low to
 * high, or held by a pad to `seconds`.
 */
function chord(out, { at, seconds, pitches, sound, root }) {
  const notes = root == null ? pitches : [root, ...pitches];
  if (sound === 'pluck') {
    notes.forEach((midi, k) => pluck(out, midi, at + k * STRUM_S, 0.3));
    return;
  }
  const pad = SOUNDS[sound];
  if (!pad?.oscillators) return;
  notes.forEach((midi, k) => padNote(out, midi, at, at + seconds, pad, pad.level * (root != null && k === 0 ? 1.3 : 1)));
}

/** One note of a pad, from `start` to `end`, then fading over its release. */
function padNote({ ctx, chords }, midi, start, end, sound, level) {
  const freq = 440 * 2 ** ((midi - 69) / 12);
  const stop = end + sound.release + 0.05;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(level, start + sound.attack);
  gain.gain.setValueAtTime(level, Math.max(start + sound.attack, end));
  gain.gain.exponentialRampToValueAtTime(0.0001, end + sound.release);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = sound.cutoff;
  filter.Q.value = sound.q;
  filter.connect(gain).connect(chords);
  const lfo = (rate, depth, target) => {
    const osc = ctx.createOscillator();
    const amount = ctx.createGain();
    osc.frequency.value = rate;
    amount.gain.value = depth;
    osc.connect(amount).connect(target);
    osc.start(start);
    osc.stop(stop);
  };
  if (sound.sweep) lfo(sound.sweepRate, sound.sweep, filter.frequency);
  for (const [type, ratio, detune, share] of sound.oscillators) {
    const osc = ctx.createOscillator();
    const amount = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq * ratio;
    osc.detune.value = detune;
    amount.gain.value = share;
    osc.connect(amount).connect(filter);
    if (sound.vibrato) lfo(sound.vibrato, 4, osc.detune);
    osc.start(start);
    osc.stop(stop);
  }
}

/** A plucked string (Karplus–Strong): a burst of noise through a delay as long as one period. */
function pluck({ ctx, chords }, midi, time, level) {
  const rate = ctx.sampleRate;
  const id = `${midi}@${rate}`;
  if (!strings.has(id)) {
    const period = Math.max(2, Math.round(rate / (440 * 2 ** ((midi - 69) / 12))));
    const length = Math.round(rate * 2.2);
    const ring = new Float32Array(period);
    for (let i = 0; i < period; i++) ring[i] = Math.random() * 2 - 1;
    const data = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      const k = i % period;
      data[i] = ring[k];
      ring[k] = 0.4985 * (ring[k] + ring[(k + 1) % period]);
    }
    // Fade the last tenth of a second, so it ends without a click.
    const fade = Math.round(rate * 0.1);
    for (let i = 0; i < fade; i++) data[length - 1 - i] *= i / fade;
    const buffer = new AudioBuffer({ numberOfChannels: 1, length, sampleRate: rate });
    buffer.getChannelData(0).set(data);
    strings.set(id, buffer);
  }
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  source.buffer = strings.get(id);
  gain.gain.value = level;
  source.connect(gain).connect(chords);
  source.start(time);
}

/**
 * A note of the walking bass at `time`, for most of a beat (`seconds`): a plucked string, its
 * brightness dying away fast and its sound more slowly, then let go before the next note. Three
 * waves under a low-pass filter: the fundamental is low for small speakers, the overtones carry it.
 */
function bassNote({ ctx, bass }, midi, time, seconds) {
  const freq = 440 * 2 ** ((midi - 69) / 12);
  const end = time + Math.max(0.12, seconds * 0.88);
  const stop = end + 0.1;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(BASS_LEVEL, time + 0.01);
  gain.gain.exponentialRampToValueAtTime(BASS_LEVEL * 0.4, end);
  gain.gain.exponentialRampToValueAtTime(0.0001, end + 0.08);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 1.1;
  filter.frequency.setValueAtTime(Math.min(4000, freq * 16), time);
  filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 5), time + 0.22);
  filter.connect(gain).connect(bass);
  for (const [type, share] of [['triangle', 1], ['sine', 0.7], ['sawtooth', 0.3]]) {
    const osc = ctx.createOscillator();
    const amount = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amount.gain.value = share;
    osc.connect(amount).connect(filter);
    osc.start(time);
    osc.stop(stop);
  }
}
