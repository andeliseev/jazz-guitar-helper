//! The player's sound out. The page makes the sound a bar at a time, ahead of when it plays
//! (src/sound.js), and sends each bar here with the time it starts; an output stream on the chosen
//! device mixes the bars that are due, at the volumes the page sets, through a compressor. The
//! stream's thread runs at real-time priority (cpal's `realtime`: MMCSS "Pro Audio" on Windows) and
//! this process is kept out of Windows' power throttling, so the sound holds up with the window in
//! the background and the computer busy, where the web view's own audio didn't. docs/ui.md#playing.

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use serde::Serialize;
use std::collections::VecDeque;
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::thread;

/// A bar's dry part has a channel each for the chords, the bass and the click; its room is stereo.
const DRY_CHANNELS: usize = 3;
/// Stop fades a Play's bars out over this long, in seconds.
const FADE_S: f32 = 0.15;
/// How many bars dropped are kept in mind, for parts of them still on their way.
const DROPS_KEPT: usize = 64;

/// An output device as Settings lists it: its id (kept in the page's state) and name.
#[derive(Clone, Debug, Serialize)]
pub struct OutputDevice {
    pub id: String,
    pub name: String,
    pub default: bool,
}

/// The stream's clock: frames played since it opened, at `rate` a second, and how long sound takes
/// from leaving here to the speakers; and how many parts of bars it holds (`held`), to tell they
/// arrive.
#[derive(Clone, Copy, Debug, Serialize)]
pub struct Clock {
    pub frames: u64,
    pub rate: u32,
    pub latency: f64,
    pub held: u32,
}

/// A part of a bar to play: from frame `start`, interleaved samples, dry (DRY_CHANNELS) or room (2).
#[derive(Debug)]
pub struct Clip {
    pub session: u32,
    pub bar: u32,
    pub start: u64,
    pub room: bool,
    pub data: Vec<f32>,
}

impl Clip {
    fn channels(&self) -> usize {
        if self.room {
            2
        } else {
            DRY_CHANNELS
        }
    }
    fn frames(&self) -> u64 {
        (self.data.len() / self.channels()) as u64
    }
}

enum Command {
    Play(Clip),
    /// A bar planned again: its clips that haven't started go, and any that come after.
    Drop { session: u32, bar: u32 },
    /// Stop: a Play's clips fade out, then go.
    Stop { session: u32 },
}

/// What the commands and the stream's thread share: the clock and the volumes.
struct Shared {
    frames: AtomicU64,
    latency_us: AtomicU64,
    held: AtomicU32,
    /// The chords', the bass's, the click's and the room's volume, as f32 bits.
    gains: [AtomicU32; 4],
}

struct Engine {
    device: String,
    rate: u32,
    shared: Arc<Shared>,
    commands: mpsc::Sender<Command>,
    /// Dropping it ends the thread that keeps the stream.
    _keep: mpsc::Sender<()>,
}

/// The sound out, managed by Tauri: no stream until the first Play.
#[derive(Default)]
pub struct Audio {
    engine: Mutex<Option<Engine>>,
}

/// The output devices, the system's default first.
pub fn devices() -> Result<Vec<OutputDevice>, String> {
    let host = cpal::default_host();
    let default = host.default_output_device().and_then(|d| d.id().ok()).map(|id| id.to_string());
    let mut found: Vec<OutputDevice> = host
        .output_devices()
        .map_err(|e| format!("Couldn't list the sound outputs: {e}"))?
        .filter_map(|d| {
            let id = d.id().ok()?.to_string();
            let name = d.description().ok().map(|n| n.name().to_string()).unwrap_or_else(|| id.clone());
            Some(OutputDevice { default: Some(&id) == default.as_ref(), id, name })
        })
        .collect();
    found.sort_by_key(|d| !d.default);
    Ok(found)
}

impl Audio {
    /// Opens the stream on `device` (an id from `devices`), or the system's default with None or
    /// one that's gone; again only when it's another device. Returns its clock.
    pub fn open(&self, device: Option<String>) -> Result<Clock, String> {
        let mut engine = self.engine.lock().map_err(|_| "The sound out stopped working.".to_string())?;
        let host = cpal::default_host();
        let chosen = device
            .as_deref()
            .and_then(|id| id.parse::<cpal::DeviceId>().ok())
            .and_then(|id| host.device_by_id(&id))
            .or_else(|| host.default_output_device())
            .ok_or("No sound output found.")?;
        let id = chosen.id().map(|id| id.to_string()).unwrap_or_default();
        if let Some(open) = engine.as_ref() {
            if open.device == id {
                return Ok(open.clock());
            }
        }
        *engine = None;
        let opened = Engine::open(chosen, id)?;
        let clock = opened.clock();
        *engine = Some(opened);
        Ok(clock)
    }

    pub fn clock(&self) -> Result<Clock, String> {
        self.with(|e| Ok(e.clock()))
    }

    pub fn play(&self, clip: Clip) -> Result<(), String> {
        self.with(|e| e.send(Command::Play(clip)))
    }

    pub fn drop_bar(&self, session: u32, bar: u32) -> Result<(), String> {
        self.with(|e| e.send(Command::Drop { session, bar }))
    }

    pub fn stop(&self, session: u32) -> Result<(), String> {
        self.with(|e| e.send(Command::Stop { session }))
    }

    /// The chords', the bass's, the click's and the room's volume, 0 to 1, at once.
    pub fn mix(&self, gains: [f32; 4]) -> Result<(), String> {
        self.with(|e| {
            for (slot, gain) in e.shared.gains.iter().zip(gains) {
                slot.store(gain.clamp(0.0, 2.0).to_bits(), Ordering::Relaxed);
            }
            Ok(())
        })
    }

    fn with<T>(&self, f: impl FnOnce(&Engine) -> Result<T, String>) -> Result<T, String> {
        let engine = self.engine.lock().map_err(|_| "The sound out stopped working.".to_string())?;
        f(engine.as_ref().ok_or("The sound out isn't open.")?)
    }
}

impl Engine {
    /// The stream lives on a thread of its own (it can't move between threads): it's made there,
    /// plays until the engine is dropped, and reports here once it runs.
    fn open(device: cpal::Device, id: String) -> Result<Engine, String> {
        keep_full_speed();
        let config = device
            .default_output_config()
            .map_err(|e| format!("Couldn't use the sound output: {e}"))?;
        let rate = config.sample_rate();
        let shared = Arc::new(Shared {
            frames: AtomicU64::new(0),
            latency_us: AtomicU64::new(0),
            held: AtomicU32::new(0),
            gains: std::array::from_fn(|_| AtomicU32::new(1.0f32.to_bits())),
        });
        let (commands, received) = mpsc::channel();
        let (keep, until) = mpsc::channel::<()>();
        let (ready, started) = mpsc::channel();
        let mixer = Mixer::new(received, shared.clone(), rate);
        thread::Builder::new()
            .name("sound out".into())
            .spawn(move || {
                let stream = build_stream(&device, config, mixer);
                match stream {
                    Ok(stream) => {
                        let _ = ready.send(Ok(()));
                        // Until the engine goes; then the stream is dropped, and stops.
                        let _ = until.recv();
                        drop(stream);
                    }
                    Err(e) => {
                        let _ = ready.send(Err(e));
                    }
                }
            })
            .map_err(|e| format!("Couldn't start the sound out: {e}"))?;
        started
            .recv()
            .map_err(|_| "The sound out didn't start.".to_string())??;
        Ok(Engine { device: id, rate, shared, commands, _keep: keep })
    }

    fn clock(&self) -> Clock {
        Clock {
            frames: self.shared.frames.load(Ordering::Relaxed),
            rate: self.rate,
            latency: self.shared.latency_us.load(Ordering::Relaxed) as f64 / 1e6,
            held: self.shared.held.load(Ordering::Relaxed),
        }
    }

    fn send(&self, command: Command) -> Result<(), String> {
        self.commands.send(command).map_err(|_| "The sound out stopped.".to_string())
    }
}

/// The output stream in the device's own sample format, mixing in f32.
fn build_stream(device: &cpal::Device, config: cpal::SupportedStreamConfig, mut mixer: Mixer) -> Result<cpal::Stream, String> {
    let format = config.sample_format();
    let config: cpal::StreamConfig = config.into();
    let channels = config.channels as usize;
    let failed = |e: cpal::Error| eprintln!("sound out: {e}");
    macro_rules! stream {
        ($t:ty) => {
            device.build_output_stream::<$t, _, _>(
                config,
                move |out: &mut [$t], info: &cpal::OutputCallbackInfo| {
                    mixer.latency(info);
                    mixer.fill(out, channels);
                },
                failed,
                None,
            )
        };
    }
    let stream = match format {
        cpal::SampleFormat::F32 => stream!(f32),
        cpal::SampleFormat::I16 => stream!(i16),
        cpal::SampleFormat::I32 => stream!(i32),
        cpal::SampleFormat::U16 => stream!(u16),
        other => return Err(format!("This sound output's format ({other}) isn't one the app plays.")),
    }
    .map_err(|e| format!("Couldn't open the sound output: {e}"))?;
    stream.play().map_err(|e| format!("Couldn't start the sound output: {e}"))?;
    Ok(stream)
}

/// Windows lowers the clock of a process in the background (EcoQoS), and its sound breaks up; this
/// one asks to run at full speed.
#[cfg(windows)]
fn keep_full_speed() {
    use windows_sys::Win32::System::Threading::{
        GetCurrentProcess, ProcessPowerThrottling, SetProcessInformation, PROCESS_POWER_THROTTLING_CURRENT_VERSION,
        PROCESS_POWER_THROTTLING_EXECUTION_SPEED, PROCESS_POWER_THROTTLING_STATE,
    };
    let state = PROCESS_POWER_THROTTLING_STATE {
        Version: PROCESS_POWER_THROTTLING_CURRENT_VERSION,
        ControlMask: PROCESS_POWER_THROTTLING_EXECUTION_SPEED,
        StateMask: 0,
    };
    // SAFETY: a plain struct of the size given, for this process.
    unsafe {
        SetProcessInformation(
            GetCurrentProcess(),
            ProcessPowerThrottling,
            &state as *const _ as *const _,
            std::mem::size_of::<PROCESS_POWER_THROTTLING_STATE>() as u32,
        );
    }
}

#[cfg(not(windows))]
fn keep_full_speed() {}

/// What the stream's thread does: takes the commands, plays the clips due, and compresses the mix.
struct Mixer {
    commands: mpsc::Receiver<Command>,
    shared: Arc<Shared>,
    rate: u32,
    clips: Vec<Clip>,
    /// Sessions fading out: (session, frames left).
    fading: Vec<(u32, u64)>,
    /// The bars dropped last, (session, bar). The commands run side by side, so a Drop can overtake
    /// a part of its bar on the way, a big one; it's dropped as it comes.
    dropped: VecDeque<(u32, u32)>,
    frame: u64,
    left: Vec<f32>,
    right: Vec<f32>,
    compressor: Compressor,
}

impl Mixer {
    fn new(commands: mpsc::Receiver<Command>, shared: Arc<Shared>, rate: u32) -> Mixer {
        Mixer {
            commands,
            shared,
            rate,
            clips: Vec::new(),
            fading: Vec::new(),
            dropped: VecDeque::with_capacity(DROPS_KEPT),
            frame: 0,
            left: Vec::new(),
            right: Vec::new(),
            compressor: Compressor::new(rate as f32),
        }
    }

    fn latency(&mut self, info: &cpal::OutputCallbackInfo) {
        let at = info.timestamp();
        if let Some(gap) = at.playback.checked_duration_since(at.callback) {
            self.shared.latency_us.store(gap.as_micros() as u64, Ordering::Relaxed);
        }
    }

    fn take_commands(&mut self) {
        while let Ok(command) = self.commands.try_recv() {
            match command {
                Command::Play(clip) => {
                    // Its bar dropped already, or too late to play any of it: dropped.
                    let gone = self.dropped.contains(&(clip.session, clip.bar));
                    if !gone && clip.start + clip.frames() > self.frame {
                        self.clips.push(clip);
                    }
                }
                Command::Drop { session, bar } => {
                    let now = self.frame;
                    self.clips.retain(|c| !(c.session == session && c.bar == bar && c.start > now));
                    if self.dropped.len() == DROPS_KEPT {
                        self.dropped.pop_front();
                    }
                    self.dropped.push_back((session, bar));
                }
                Command::Stop { session } => {
                    if !self.fading.iter().any(|(s, _)| *s == session) {
                        self.fading.push((session, (FADE_S * self.rate as f32) as u64));
                    }
                }
            }
        }
    }

    /// One buffer: the clips due mixed in stereo, compressed, written to every channel pair.
    fn fill<T: cpal::SizedSample + cpal::FromSample<f32>>(&mut self, out: &mut [T], channels: usize) {
        self.take_commands();
        let frames = out.len() / channels.max(1);
        self.mix(frames);
        for (i, frame) in out.chunks_mut(channels.max(1)).enumerate() {
            let (l, r) = self.compressor.process(self.left[i], self.right[i]);
            for (c, sample) in frame.iter_mut().enumerate() {
                let value = match (channels, c) {
                    (1, _) => (l + r) * 0.5,
                    (_, c) if c % 2 == 0 => l,
                    _ => r,
                };
                *sample = T::from_sample(value);
            }
        }
        self.frame += frames as u64;
        self.shared.frames.store(self.frame, Ordering::Relaxed);
        self.shared.held.store(self.clips.len() as u32, Ordering::Relaxed);
    }

    /// Sums `frames` frames from the clock's frame into `left` and `right`.
    fn mix(&mut self, frames: usize) {
        self.left.clear();
        self.left.resize(frames, 0.0);
        self.right.clear();
        self.right.resize(frames, 0.0);
        let gain = |k: usize| f32::from_bits(self.shared.gains[k].load(Ordering::Relaxed));
        let [chords, bass, click, room] = [gain(0), gain(1), gain(2), gain(3)];
        let start = self.frame;
        let end = start + frames as u64;
        let fade_frames = (FADE_S * self.rate as f32).max(1.0);
        for clip in &self.clips {
            let from = clip.start.max(start);
            let to = (clip.start + clip.frames()).min(end);
            if from >= to {
                continue;
            }
            // Fading out after Stop: from where it is now, to nothing.
            let fade = self.fading.iter().find(|(s, _)| *s == clip.session).map(|(_, left)| *left as f32);
            for f in from..to {
                let i = (f - start) as usize;
                let k = (f - clip.start) as usize;
                let level = fade.map_or(1.0, |left| ((left - i as f32) / fade_frames).max(0.0));
                if clip.room {
                    self.left[i] += clip.data[2 * k] * room * level;
                    self.right[i] += clip.data[2 * k + 1] * room * level;
                } else {
                    let d = &clip.data[DRY_CHANNELS * k..DRY_CHANNELS * k + DRY_CHANNELS];
                    let mono = (d[0] * chords + d[1] * bass + d[2] * click) * level;
                    self.left[i] += mono;
                    self.right[i] += mono;
                }
            }
        }
        // What's over goes: clips played to their end, and sessions faded out.
        for fade in &mut self.fading {
            fade.1 = fade.1.saturating_sub(frames as u64);
        }
        let gone: Vec<u32> = self.fading.iter().filter(|(_, left)| *left == 0).map(|(s, _)| *s).collect();
        self.clips.retain(|c| c.start + c.frames() > end && !gone.contains(&c.session));
        self.fading.retain(|(_, left)| *left > 0);
    }
}

/// A compressor like Web Audio's DynamicsCompressorNode at its defaults (threshold -24 dB, knee
/// 30 dB, ratio 12, attack 3 ms, release 250 ms, with its make-up gain), which the page's sound was
/// balanced through: its curve, with a plainer envelope.
pub struct Compressor {
    k: f32,
    linear_threshold: f32,
    knee_threshold: f32,
    knee_threshold_db: f32,
    y_knee_threshold_db: f32,
    slope: f32,
    makeup: f32,
    gain: f32,
    attack: f32,
    release: f32,
}

const THRESHOLD_DB: f32 = -24.0;
const KNEE_DB: f32 = 30.0;
const RATIO: f32 = 12.0;

fn db_to_linear(db: f32) -> f32 {
    10f32.powf(db / 20.0)
}

fn linear_to_db(x: f32) -> f32 {
    20.0 * x.max(1e-9).log10()
}

impl Compressor {
    pub fn new(rate: f32) -> Compressor {
        let linear_threshold = db_to_linear(THRESHOLD_DB);
        let knee_threshold_db = THRESHOLD_DB + KNEE_DB;
        let knee_threshold = db_to_linear(knee_threshold_db);
        let slope = 1.0 / RATIO;
        let mut c = Compressor {
            k: 1.0,
            linear_threshold,
            knee_threshold,
            knee_threshold_db,
            y_knee_threshold_db: 0.0,
            slope,
            makeup: 1.0,
            gain: 1.0,
            attack: 1.0 - (-1.0 / (0.003 * rate)).exp(),
            release: 1.0 - (-1.0 / (0.25 * rate)).exp(),
        };
        c.k = c.k_at_slope(slope);
        c.y_knee_threshold_db = linear_to_db(c.knee_curve(knee_threshold));
        c.makeup = (1.0 / c.saturate(1.0)).powf(0.6);
        c
    }

    /// The knee: unchanged up to the threshold, then bending over by `k`.
    fn knee_curve(&self, x: f32) -> f32 {
        self.knee_curve_with(x, self.k)
    }

    fn knee_curve_with(&self, x: f32, k: f32) -> f32 {
        if x < self.linear_threshold {
            x
        } else {
            self.linear_threshold + (1.0 - (-k * (x - self.linear_threshold)).exp()) / k
        }
    }

    /// The curve's output for an input of `x` (linear): the knee, then `1/ratio` in dB.
    pub fn saturate(&self, x: f32) -> f32 {
        if x < self.knee_threshold {
            self.knee_curve(x)
        } else {
            db_to_linear(self.y_knee_threshold_db + self.slope * (linear_to_db(x) - self.knee_threshold_db))
        }
    }

    /// The `k` whose knee has `slope` at its top, found by halving, as Web Audio finds it.
    fn k_at_slope(&self, slope: f32) -> f32 {
        let x = self.knee_threshold;
        let slope_at = |k: f32| {
            let x2 = x * 1.001;
            let (x_db, x2_db) = (linear_to_db(x), linear_to_db(x2));
            let (y_db, y2_db) = (linear_to_db(self.knee_curve_with(x, k)), linear_to_db(self.knee_curve_with(x2, k)));
            (y2_db - y_db) / (x2_db - x_db)
        };
        let (mut low, mut high) = (0.1f32, 10000f32);
        let mut k = 5.0f32;
        for _ in 0..15 {
            let s = slope_at(k);
            if s < slope {
                high = k;
            } else {
                low = k;
            }
            k = (low * high).sqrt();
        }
        k
    }

    /// One stereo frame, both sides compressed alike.
    pub fn process(&mut self, l: f32, r: f32) -> (f32, f32) {
        let x = l.abs().max(r.abs());
        let target = if x > self.linear_threshold { self.saturate(x) / x } else { 1.0 };
        let rate = if target < self.gain { self.attack } else { self.release };
        self.gain += (target - self.gain) * rate;
        let g = self.gain * self.makeup;
        (l * g, r * g)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compressor_curve() {
        let c = Compressor::new(48000.0);
        // Below the threshold, unchanged; above it, less and less; never more than came in.
        assert!((c.saturate(0.05) - 0.05).abs() < 1e-6);
        let mut last = 0.0;
        for i in 1..=100 {
            let x = i as f32 / 100.0;
            let y = c.saturate(x);
            assert!(y <= x + 1e-6 && y >= last);
            last = y;
        }
        // Well above the knee, 12 dB more in is 1 dB more out.
        let rise = linear_to_db(c.saturate(db_to_linear(18.0))) - linear_to_db(c.saturate(db_to_linear(6.0)));
        assert!((rise - 1.0).abs() < 0.05, "{rise}");
        assert!(c.makeup > 1.0);
    }

    fn mixer() -> (mpsc::Sender<Command>, Mixer) {
        let (send, receive) = mpsc::channel();
        let shared = Arc::new(Shared {
            frames: AtomicU64::new(0),
            latency_us: AtomicU64::new(0),
            held: AtomicU32::new(0),
            gains: std::array::from_fn(|_| AtomicU32::new(1.0f32.to_bits())),
        });
        (send, Mixer::new(receive, shared, 1000))
    }

    #[test]
    fn plays_clips_at_their_frame() {
        let (send, mut m) = mixer();
        // A dry clip of 4 frames from frame 6: the chords at 0.1, the bass at 0.2, no click.
        let data = [0.1, 0.2, 0.0].repeat(4);
        send.send(Command::Play(Clip { session: 1, bar: 1, start: 6, room: false, data })).unwrap();
        m.take_commands();
        m.mix(8);
        assert_eq!(m.left[..6], [0.0; 6]);
        assert!((m.left[6] - 0.3).abs() < 1e-6 && (m.right[7] - 0.3).abs() < 1e-6);
        m.frame += 8;
        m.mix(8);
        assert!((m.left[1] - 0.3).abs() < 1e-6 && m.left[2] == 0.0);
        // Played out, it's gone.
        m.frame += 8;
        m.mix(4);
        assert!(m.clips.is_empty());
    }

    #[test]
    fn volumes_drops_and_fades() {
        let (send, mut m) = mixer();
        m.shared.gains[0].store(0.5f32.to_bits(), Ordering::Relaxed);
        m.shared.gains[3].store(0.0f32.to_bits(), Ordering::Relaxed);
        send.send(Command::Play(Clip { session: 1, bar: 1, start: 0, room: false, data: [1.0, 0.0, 0.0].repeat(400) })).unwrap();
        send.send(Command::Play(Clip { session: 1, bar: 2, start: 100, room: false, data: [1.0, 0.0, 0.0].repeat(10) })).unwrap();
        send.send(Command::Play(Clip { session: 1, bar: 3, start: 0, room: true, data: [1.0, 1.0].repeat(10) })).unwrap();
        m.take_commands();
        m.mix(4);
        // The chords at half; the room at nothing.
        assert!((m.left[0] - 0.5).abs() < 1e-6);
        // Bar 2 planned again before it starts: gone. Bar 1, playing, stays.
        send.send(Command::Drop { session: 1, bar: 2 }).unwrap();
        send.send(Command::Drop { session: 1, bar: 1 }).unwrap();
        m.take_commands();
        assert_eq!(m.clips.iter().map(|c| c.bar).collect::<Vec<_>>(), [1, 3]);
        // Stop: it fades to nothing over FADE_S (150 frames at 1000 a second), then goes.
        send.send(Command::Stop { session: 1 }).unwrap();
        m.frame += 4;
        m.take_commands();
        m.mix(100);
        assert!(m.left[0] > m.left[99] && m.left[99] > 0.0);
        m.frame += 100;
        m.mix(100);
        assert_eq!(m.left[60], 0.0);
        assert!(m.clips.is_empty());
    }

    #[test]
    fn drops_what_comes_after_its_drop() {
        let (send, mut m) = mixer();
        let dry = |session, bar| Command::Play(Clip { session, bar, start: 100, room: false, data: [1.0, 0.0, 0.0].repeat(10) });
        // Bar 1's Drop overtook it on the way: it's dropped as it comes, its room too. Bar 2 plays,
        // and so does another Play's bar 1.
        send.send(Command::Drop { session: 7, bar: 1 }).unwrap();
        send.send(dry(7, 1)).unwrap();
        send.send(Command::Play(Clip { session: 7, bar: 1, start: 100, room: true, data: [1.0, 1.0].repeat(10) })).unwrap();
        send.send(dry(7, 2)).unwrap();
        send.send(dry(8, 1)).unwrap();
        m.take_commands();
        assert_eq!(m.clips.iter().map(|c| (c.session, c.bar)).collect::<Vec<_>>(), [(7, 2), (8, 1)]);
        // Only the last DROPS_KEPT drops are kept in mind.
        for bar in 10..10 + DROPS_KEPT as u32 {
            send.send(Command::Drop { session: 7, bar }).unwrap();
        }
        send.send(dry(7, 1)).unwrap();
        send.send(dry(7, 10)).unwrap();
        m.take_commands();
        assert_eq!(m.dropped.len(), DROPS_KEPT);
        assert_eq!(m.clips.iter().map(|c| (c.session, c.bar)).collect::<Vec<_>>(), [(7, 2), (8, 1), (7, 1)]);
    }
}
