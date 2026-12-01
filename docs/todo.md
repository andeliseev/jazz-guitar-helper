# To do / ideas for later

## Not verified yet

- The macOS build: the title bar (window buttons centered on the toolbar's first row, the brand under them, full screen), WKWebView rendering of the SVG boards, and the `.dmg` from the Release workflow. Everything so far was checked on Windows 11 (WebView2) and in Chromium.
- Updates end to end: no release has been updated from yet. The first real test is 0.1.0 updating to the next version, on Windows and macOS (the relaunch after a Mac update is Unified Mail's, which works there). The Mac app is only ad-hoc signed, while Unified Mail updates itself with its own certificate. If macOS asks anything when this app updates itself, sign it with that certificate the way Unified Mail's workflow does (its `APPLE_CERTIFICATE` and `APPLE_CERTIFICATE_PASSWORD` secrets, rcodesign, `signingIdentity` in `tauri.release.conf.json`).
- Windows 10: the window buttons' glyphs fall back to Segoe MDL2 Assets there.
- The sound out on macOS (`audio.rs`, Core Audio through cpal): written for it, but built and run only on Windows so far; the Release workflow's Mac build is its first.
- The sound with the app in the background. 0.2.4 gave the metronome a worker's clock and a longer look-ahead out of focus, 0.2.5 WebView2's switches against slowing down; the stutter was still heard with the app behind other windows and the computer busy. Now the sound is made a bar ahead (`sound.js`) and played by Rust on a real-time thread (`audio.rs`), checked in the test app (the bars reach the mixer, the clock runs, Stop lets them go) but not yet heard in that situation. Neither could be made to stutter here: loading only the E-cores doesn't touch the web view, which Windows won't let another process pin there, and loading every core of this i9-14900K risks a crash. If it still stutters: the room made at half the rate, or an algorithmic reverb, and a whole time round made at once for short progressions.

## Gaps in current features

- Voice leading is greedy from the anchor; it doesn't search for the best path over the whole progression, and never changes string set. A "best path" option could compare all starting voicings.
- Voice leading needs every chord on the anchor's strings; with several string sets shown it stays on the anchor's.
- A chord can only be changed by typing its symbol again (double-click). A menu of qualities and roots would be quicker.
- My presets can't be renamed or reordered (save under a new name, then delete the old one), and stay in the key they were saved in: there's no transposing them, or the progression, to another key, except while playing Around the circle. `transposeChords` is there for a Transpose button.
- Suggestions follow what's typed, not the caret: moving it with ← and → doesn't change the list until the next key typed.
- Chords that aren't one of the twelve qualities are voiced as the nearest one (Cmaj9 as Cmaj7). Chord tones and All notes show their tensions, but the voicings don't have them.
- Chord tones: no way yet to show only some of the tones (the 3rds and 7ths, say, the guide tones), or to point at a note and see what it is.
- Dots aren't reachable from the keyboard; pinning needs a mouse.
- The window's size and position aren't remembered between launches.
- Without the count-in, the first bar's room comes a moment late (the bar starts a quarter of a second after Play, time enough for its notes, not its reverb), so its reverb cuts in. A part that comes late could fade in instead (`audio.rs`, and `playBuffer` in a browser).
- Bars are 4/4 only, and a chord lasts half a bar to four bars: no waltzes, no chord of one beat, no count-in other than a bar. Typing a chart's bar lines (`| Dm7 G7 | Cmaj7 | % |`) could set the lengths.
- Scales: one per chord. One scale for the whole progression (its key) would suit modal tunes and blues. Overlay with Scales on is busy with three or more chords.
- The staff can't be clicked (to show a chord's board, say), and notes far above it pile up ledger lines where music would use 8va.

## New features

- **ASIO:** cpal has an ASIO backend, for audio interfaces' own drivers. It needs Steinberg's ASIO SDK when building (its license, and LLVM in CI for its bindings), and an ASIO driver often takes the interface for itself, so a DAW can't use it meanwhile. For playing back, WASAPI does what's needed; ASIO would matter for playing along through the app with low latency.
- **The bars made by Rust:** the sounds in Rust too would leave the web view out of the sound altogether, at the cost of writing every sound again (oscillators, filters, the Karplus–Strong string, a reverb).
- **Extensions in drop voicings:** the usual jazz substitutions, 9 for the root, 13 for the 5th, ♭9/♯9 on dominants, and rootless voicings, each as its own quality with the tone it replaces shown.
- **Melody on top:** filter voicings by their top note (chord melody), and show the top voice's line through the progression.
- **More voicing types:** close position on the top strings, Drop 2&3, shell voicings (R 3 7, R 7 3), triads and their inversions on each string set, spread triads.
- **Drop types together:** the way many teachers present them, Drop 2 with the bass on the 4th and 5th strings and Drop 3 with it on the 6th, on one fretboard. Today a view shows one drop type at a time.
- **Hear it:** a voicing when it's clicked, as the player strums each chord (the plucked string is there already).
- **Play along, more:** a comping rhythm instead of one strum or pad per chord, drums beyond the click, and the scale or arpeggio played up and down to practice with.
- **Export:** the pinned path as chord diagrams (SVG or PNG) or as tab, to print or paste.
- **Other tunings:** 7-string, DADGAD, drop D, baritone; the theory takes the tuning as a parameter already except for `TUNING`.
- Import a chart (iReal Pro link or a text file), and share My presets as a file.
- Scale degrees as labels relative to the key (for ii–V–I: the chord tones as degrees of C).
- **Circle of fifths, more:** a chord clicked on it added to the progression; the tritone substitute across from a dominant; its keys reachable from the keyboard (the select is, today).
- **Walking bass, more:** its own volume; a two-feel (half notes) for ballads and the head; enclosures and other approaches; the line on the staff.
- **Around the circle, other ways round:** up a fifth, by half steps, by whole steps, or a random key each time.
- **Guessing the key, better:** `guessKey` reads a 12-bar blues in F as B♭ major (its I7 and IV7 aren't a major key's own chords, its V7 is B♭'s); a blues shape (I7 IV7 I7 V7), or modal tunes, could be told apart. Each key's own name for its places would help too: the circle's labels are fixed, so G♯ minor's v shows as E♭m.
- A Russian interface.

## Distribution

- **Code signing:** the Windows SmartScreen and macOS Gatekeeper warnings at first launch go away only with paid certificates (and notarization on macOS).

## Code quality

- `app.js` tests: the page has none yet. A small Node test with a fake DOM for `sanitize()` and the pin logic would catch regressions in saved state.
- A test that the SVG markup stays escaped where user text reaches it: today that's the chord symbols on the staff (`staff.js` escapes them), since a chord like `Cm…` reads with anything after the `m`.
