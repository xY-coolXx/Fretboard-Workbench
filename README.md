# Fretboard Workbench

**Fretboard Workbench** is a browser-based compositional tool for the 6-string guitar. It runs as static files with no build steps or dependencies. 

<img src="assets/fretboard-workbench-screenshot.png" alt="Fretboard Workbench interface" width="900">

[Open Fretboard Workbench](https://fretboard-workbench.pages.dev) (browser version hosted on Cloudflare Pages)

## Highlights

- **Custom tunings.** Want to test out an alternate tuning? There are some "standard" presets, but you can customize how you like, and the fretboard will update accordingly. It can go down 12 semitones, which is far greater than you'll go; but, hey, the option is there. 
- **Highlight scales**, such as D Phrygian, and the fretboard will grey out everything that doesn't belong in that pitch class. There's a whole assortment of scales in the drop-down.
- Click notes to **build chords**, and the workbench analyzes them in real time (e.g., harmonic analysis, scales suggestions, tips on progressions). You can also input custom chords in the "Voicings" tab, and it will find playable guitar voicings for any pitch collection.

This app is built for writing and arranging rather than tab playback (though, there is the option to export rudimentary tabs). It's not necessarily a fully-fledged music-theory tool, but tools *are* there. Guitar is not my first instrument, so this has helped speed up my writing.

> [!NOTE]
> I am a musician and a composer first, with enough coding knowledge to suit my purposes; but the coding was completely done by Codex 5.5 and Opus 4.8. I actively use this app as an aid, so it's tailored to my needs/interests. I made the decisions about aesthetic and functionality, but it is AI-built. There may be some bugs, but everything has been working smoothly for me, so far. Because it's been so useful, I thought I'd share in case it helps someone else! If you feel so inclined, please consider leaving a tip @ https://ko-fi.com/xycool! 

## Running it

Open `index.html` in any modern browser. There is no build step. Because it uses ES modules, loading via `file://` works in most browsers, but if yours blocks module loading from the filesystem, serve the folder over HTTP:

```
python3 -m http.server 8000
# Then visit http://localhost:8000
```

Audio uses the Web Audio API and starts on your first interaction (a one-time browser requirement for sound).

### Desktop app with Tauri

The repo also includes a Tauri 2 desktop shell around the same static frontend. Install Rust and the platform prerequisites from the Tauri setup guide first, then run:

```
npm install
npm run tauri:dev
```

To create an installer or app bundle:

```
npm run tauri:build
```

On Linux, use `npm run tauri:build:linux` to create `.deb` and `.rpm` bundles directly. On Windows, run `npm run tauri:build` from a Windows machine to create the native Windows bundle.

Tauri is configured in `src-tauri/tauri.conf.json` to embed `index.html`, `styles.css`, `js/`, and `favicons/` directly, so the browser version and desktop version share the same source files.

## Features

### Fretboard and tuning
- Click any fret position to add or remove a note. Selected notes are color-coded by harmonic function (root, 3rd, 5th, 7th, tension, altered [you'll see the Color Map in the Inspector panel]).
- Per-string detuning from −12 to +12 semitones, plus presets: Standard, Drop D, D/C Standard, Drop C, Drop B, Open D, Open G. The current tuning is recognized and named, or labeled "Custom."
- Switchable between 12 and 24 frets.
- Choose sharps or flats.

### Scales
Choose your key center and then explore a whole assortment of modes. Toggle the Scale On/Off button to isolate those pitch classes on the fretboard.

### Chord inspector
With notes selected, the inspector offers four tabs:

- **Chord** — the detected chord name and the interval of each selected note relative to the interpreted root, register-density readout (for fun), and a color-map legend. Includes a **root-interpretation override**: when your shape is an inversion, slash chord, or upper structure, you can re-label the harmony from a chosen bass/root without moving any notes. (Once you choose a root, it will highlight its interval on the fretboard according to the Color Map.)
- **Scales** — compatible "harmonic worlds": scales that fully contain your chord tones, ranked by contextual fit across the major, melodic-minor, harmonic-minor, and symmetric/pentatonic families, with the missing (color) tones listed for each. Useful if you like a chord, but aren't sure what harmony you're going for. Or maybe you just need inspiration in general.
- **Tensions** — extensions sorted into *stable*, *color*, and *avoid* categories. For a plain unaltered dominant, altered tensions (♭9/♯9/♯11/♭13) are listed separately as an opt-in reinterpretation rather than presented as already-available color, so the tool distinguishes what the chord supports from where you could take it.
- **Motion** — modal adjacency suggestions (parallel modes, chromatic mediants, dominant reinterpretation) and, once you've saved a previous chord, the common tones and nearest-motion voice leading from it. Again, just something to consider. Those who are more knowledgeable about music theory will probably ignore it, or be able to take a passing glance and move on. It's just interesting to have.

### Voicing finder
Type a pitch collection by note name (`C E G B F#` or `Db F Ab C`; octaves optional and ignored) and the finder searches all six strings for playable shapes. Results are constrained to a four-fret span, scored for playability (penalizing wide stretches, muted inner strings, and duplicated tones; rewarding open strings and fuller voicings), de-duplicated, and shown as tab with span and note details. Any voicing can be loaded back onto the fretboard.

### Progression memory and audio
- Save chords to a memory lane to build a progression; the Motion tab (Inspector panel) uses the most recent saved chord as the reference for voice-leading analysis.
- Pluck chords through a lightweight synthesized guitar tone (oscillator stack plus a short pluck-noise transient), with an optional hold/release for sustained inspection -- handy if you want to drone a chord and play around it.
 
## Project structure

The code separates pure music theory from rendering so the theory is testable without a browser.

| File | Responsibility |
| --- | --- |
| `js/music.js` | Pitch-class math, note naming, interval labels, MIDI↔Hz |
| `js/scales.js` | Scale/mode definitions and compatible-scale scoring |
| `js/chords.js` | Chord-quality detection, root scoring, tensions, voice leading |
| `js/voicings.js` | Pitch-collection parsing and the guitar voicing search |
| `js/tunings.js` | Standard tuning, detune presets, fret↔MIDI helpers |
| `js/audio.js` | Web Audio synthesized pluck engine |
| `js/inspector.js` | Pure HTML-rendering helpers for the inspector panel |
| `js/app.js` | State, DOM wiring, fretboard rendering, event handling |

The modules in the first six rows hold no DOM references and can be imported and tested directly. `inspector.js` builds HTML strings from analysis data passed in as arguments (it reads no global state), leaving `app.js` responsible only for orchestration: holding state, wiring events, and assigning rendered markup to the DOM.

## Tests

```
npm test
```

Runs the suite in Node's built-in `node:test` runner (**requires Node 18+**); no install step is needed. Coverage includes pitch-class and accidental rendering, chord naming and inversion handling, the data-driven chord templates, compatible-scale matching, the tensions logic, Lydian scoring, and the voicing finder's span constraints.

## License

See `LICENSE`.
