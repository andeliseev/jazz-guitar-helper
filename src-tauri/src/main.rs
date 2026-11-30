#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

//! Jazz Guitar Helper: the window, the saved state and updates. Everything else, the music theory
//! included, happens in the page (src/); see docs/architecture.md.

mod audio;
mod settings;
mod update;

use audio::{Audio, Clip, Clock, OutputDevice};
use settings::{Settings, Store, Theme};
use tauri::{Manager, State, WebviewWindow};

/// WebView2's arguments. The metronome's sound is made in the web view, and Chromium slows a web
/// view down when its window is minimized or covered by others: its timers wait, and its process
/// gets a lower priority, so the sound stutters. These keep it at full speed. Setting arguments
/// replaces the ones Tauri passes by default, so its three disabled features come first.
#[cfg(windows)]
const WEBVIEW_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,CalculateNativeWinOcclusion \
    --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows";

/// The appearance and the page's saved state, read once at launch.
#[tauri::command]
fn load_state(store: State<'_, Store>) -> Settings {
    store.get()
}

/// Saves the page's own state: the progression, what's chosen, the fretboard settings.
#[tauri::command]
fn save_ui(store: State<'_, Store>, ui: serde_json::Value) -> Result<(), String> {
    store.update(|s| s.ui = ui)
}

/// Settings → Appearance. The window's theme also sets the page's `prefers-color-scheme`
/// (on Windows Tauri passes it on to WebView2), so the CSS's dark mode follows it as is.
#[tauri::command]
fn set_theme(window: WebviewWindow, store: State<'_, Store>, theme: Theme) -> Result<(), String> {
    window
        .set_theme(theme.window_theme())
        .map_err(|e| format!("Couldn't change the appearance: {e}"))?;
    store.update(|s| s.theme = theme)
}

/// Opens a link from Settings (GitHub, the website) in the default browser. Only `https:`.
#[tauri::command]
fn open_external(url: String) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err(format!("Not opening this link: {url}"));
    }
    open::that_detached(&url).map_err(|e| format!("Couldn't open {url}: {e}"))
}

// The player's sound out (audio.rs): the page makes the bars, Rust plays them.

/// Settings → Sound: the outputs to choose from.
#[tauri::command]
async fn audio_devices() -> Result<Vec<OutputDevice>, String> {
    audio::devices()
}

/// Play: the stream on the chosen output (or the system's default), and its clock.
#[tauri::command]
async fn audio_open(audio: State<'_, Audio>, device: Option<String>) -> Result<Clock, String> {
    audio.open(device)
}

#[tauri::command]
async fn audio_clock(audio: State<'_, Audio>) -> Result<Clock, String> {
    audio.clock()
}

/// A part of a bar: its samples as the body (f32, little-endian, interleaved), and in its headers
/// the Play it's from, the bar, its start in frames and whether it's the room.
#[tauri::command]
async fn audio_play(audio: State<'_, Audio>, request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("No sound came.".into());
    };
    let header = |name: &str| -> Result<u64, String> {
        request
            .headers()
            .get(name)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.parse().ok())
            .ok_or_else(|| format!("The sound came without {name}."))
    };
    let data = bytes.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect();
    audio.play(Clip {
        session: header("x-session")? as u32,
        bar: header("x-bar")? as u32,
        start: header("x-start")?,
        room: header("x-room")? == 1,
        data,
    })
}

#[tauri::command]
async fn audio_drop(audio: State<'_, Audio>, session: u32, bar: u32) -> Result<(), String> {
    audio.drop_bar(session, bar)
}

#[tauri::command]
async fn audio_stop(audio: State<'_, Audio>, session: u32) -> Result<(), String> {
    audio.stop(session)
}

/// The chords', the bass's, the click's and the room's volume, 0 to 1.
#[tauri::command]
async fn audio_mix(audio: State<'_, Audio>, gains: [f32; 4]) -> Result<(), String> {
    audio.mix(gains)
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(update::PendingUpdate::default())
        .manage(Audio::default())
        .setup(|app| {
            let store = Store::load(&app.path().app_data_dir()?);
            let theme = store.get().theme;
            app.manage(store);
            // The window is created here, not from tauri.conf.json ("create": false), so it starts
            // in the chosen theme: a theme set on a window that already exists misses its title bar.
            let config = app
                .config()
                .app
                .windows
                .iter()
                .find(|w| w.label == "main")
                .ok_or("No main window in tauri.conf.json")?;
            let window = tauri::WebviewWindowBuilder::from_config(app.handle(), config)?.theme(theme.window_theme());
            // The page draws its own title bar, so the app's name appears once, in the sidebar
            // (docs/ui.md#title-bar). On Windows the window has no system title bar and the page
            // also draws the window buttons; Tauri keeps resizing at the edges. The web view keeps
            // its speed in the background (WEBVIEW_ARGS).
            #[cfg(windows)]
            let window = window.decorations(false).additional_browser_args(WEBVIEW_ARGS);
            // On macOS the system's buttons stay, over the sidebar above its brand, centered 26 px
            // down on the toolbar's first row: AppKit centers them 2 px above the inset. The title
            // bar is see-through, with its title hidden, and clicks under it reach the page. The
            // page's drag areas need the first click on an inactive window to reach the page.
            #[cfg(target_os = "macos")]
            let window = window
                .title_bar_style(tauri::TitleBarStyle::Overlay)
                .hidden_title(true)
                .traffic_light_position(tauri::LogicalPosition::new(18.0, 28.0))
                .accept_first_mouse(true);
            window.build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_state,
            save_ui,
            set_theme,
            open_external,
            audio_devices,
            audio_open,
            audio_clock,
            audio_play,
            audio_drop,
            audio_stop,
            audio_mix,
            update::check_update,
            update::install_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running Jazz Guitar Helper");
}
