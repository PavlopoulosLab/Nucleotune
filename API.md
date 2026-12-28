# The Nucleotune API

Other web pages and scripts can load sequences into Nucleotune, change its settings, play them, read the results and follow what happens. Everything runs in the browser. There is no server to call, no key and no account. Available from version 1.1.0.

- [Start from another page](#start-from-another-page)
- [Start in the Studio itself](#start-in-the-studio-itself)
- [Calls](#calls)
- [The state](#the-state)
- [Follow the state](#follow-the-state)
- [Errors](#errors)
- [Privacy and safety](#privacy-and-safety)

## Start from another page

```html
<div id="player" style="height: 720px"></div>
<button id="play">Play</button>
<script src="https://nucleotune.org/js/nucleotune-client.js"></script>
<script>
  (async () => {
    const tune = await Nucleotune.open({ in: '#player' });
    await tune.load('>human\nMVLSPADKTNVKAAWGKV\n>mouse\nMVLSGEDKSNIKAAWGKI', { title: 'Alpha globins' });
    await tune.set({ mode: 'Direct', tempo: 100 });
    tune.watch('column', n => console.log('column', n));
    document.getElementById('play').onclick = () => tune.play();
  })();
</script>
```

A complete page is in [`examples/api.html`](examples/api.html). With the local server running, open <http://localhost:8000/examples/api.html>.

`Nucleotune.open(options)` returns a promise of the object that the rest of this page calls `tune`.

| Option | Meaning |
| --- | --- |
| `in` | An element, or a selector of one, to put the Studio in. It fills the element, so give that a height. Without `in`, the Studio opens in a tab of its own, which browsers allow only from a click |
| `url` | The address of `studio.html`. By default the one beside `nucleotune-client.js`. Needed when the client is loaded as a module. It has to be on a web server, not a file on disk |
| `title` | The title of the frame, for screen readers. By default Nucleotune Studio |
| `wait` | How long to wait for the Studio, in milliseconds. By default 30000 |

`tune.close()` ends the connection and removes the frame or closes the tab. `tune.closed` tells whether it has ended.

## Start in the Studio itself

In every open Studio the same object is there as `Nucleotune`, for the console of the browser and for programs that drive a browser:

```js
await Nucleotune.example('Sixteen globins');
await Nucleotune.set({ mode: 'Sequence logo' });
Nucleotune.state.rows.length;
```

In the calls below, `tune` is then `Nucleotune`.

## Calls

Every call returns a promise. Columns and rows count from 1. Calls in the first table answer with the new [state](#the-state). Those marked with an asterisk are one step of Undo each, as on the screen. Volume, loop, zoom and how the alignment looks are no steps, and neither is a call that changes nothing.

| Call | What it does |
| --- | --- |
| `load(text, options)` * | Opens sequences: FASTA, Clustal, Stockholm, or one sequence per line, or a matrix or profile (JASPAR, MEME, TRANSFAC, HMMER3), up to 64 sequences, 20,000 columns and 500,000 cells in all. Options: `title`, `alphabet` (`'Auto'`, `'DNA'`, `'RNA'`, `'Protein'`), `reference` (a row) and `first` (the number of its first residue, by default 1) |
| `example(name)` * | Opens an example of the library |
| `set(settings)` * | Changes settings by name, such as `{ tempo: 90, key: 'D', loop: true }`. If one of them is wrong, or they cannot hold together, none is changed. Numbers go to the nearest `step` |
| `workspace(name)` * | Shows `'data'`, `'music'`, `'biology'` or `'analysis'`. As on the screen, Music and Biology each keep a sound of their own |
| `range(from, to)` * | Plays only these columns. Without numbers, all of them |
| `reference(row, first)` * | Sets the reference row and the number of its first residue, by default 1 |
| `mapping(notes)` * | Gives letters MIDI notes from 24 to 119, or `null` for a rest: `{ K: 62, G: null }`. Other letters keep theirs |
| `mixer(row, change)` * | Changes one row: `instrument`, `role`, `octave` (-3 to 3), `level` (0 to 100), `pan` (-100 to 100), `mute`, `solo`, `high`, `low` (-12 to 12), `echo`, `reverb` (0 to 100) |
| `open(session)` * | Opens a session, as an object or as text |
| `seek(column)` | Moves to a column. One outside the range opens the whole range again |
| `play()`, `pause()`, `stop()` | Browsers allow sound only after a click on the page. `pause` keeps the place, `stop` goes back to the start of the range |
| `undo()`, `redo()` | One step back or forward |

These read, and change nothing:

| Call | What it returns |
| --- | --- |
| `about()` | `{ app, api, version, date, id }`. `api` is the version of these calls, now 1 |
| `examples()` | A list of `{ name, alphabet, about }` |
| `settings()` | A list of `{ name, label, type, value }`, with `min`, `max` and `step` for numbers and `options` for choices. A few choices need another alphabet or workspace, and `set` says so |
| `sequences()` | A list of `{ name, letters }` |
| `columns()` | For each column `column`, `position` (in the reference), `reference`, `consensus`, `share` (of the consensus letter), `missing`, `entropy` (bits), `conserved`, `variable`, `lowComplexity`, `variants`. For a matrix or profile, each also has `probabilities`, such as `{ A: 0.8, G: 0.2 }`, `missing` is the chance of a gap, and `conserved` and `variable` are `null`. `position` is `null` at a gap of the reference, `share` and `entropy` where no row has a letter |
| `notes()` | The notes of the range, as played: `column`, `source`, `instrument`, `midi`, `hz`, `start` and `seconds` (in seconds), `volume`, `pan`. `hz` is `null` for drums |
| `agreement()` | How well the note map keeps similar letters close in sound: `{ compared, score, p }`. For proteins, `score` is a rank correlation. For DNA and RNA it is the share of comparisons that fit, from 0 to 1, and `p` is `null`. All is `null` when there is nothing to compare, such as fewer than four letters with notes, or one note for all |
| `session()` | The whole work as an object that `open` accepts and that can be saved as JSON. It holds the sequences |
| `link()` | A link with the settings, without the sequences |
| `midi()`, `wav()` | The bytes of a file, as `Uint8Array`. WAV up to 180 seconds and 20,000 notes |
| `musicxml()` | The score as text |

To save a file: `new Blob([await tune.midi()], { type: 'audio/midi' })`.

## The state

`tune.state` is an object that cannot be changed by hand:

| Part | Holds |
| --- | --- |
| `title`, `alphabet`, `columns` | What is open |
| `profile` | `null` for sequences. For a matrix or profile, `{ format, sites }`, with 0 sites if the file does not tell them or, as for HMMER, holds corrected probabilities. Its one row is the consensus |
| `range`, `reference` | `{ from, to }` and `{ row, first }` |
| `column`, `playing`, `seconds` | Where the music is, whether it plays, and how long the range takes |
| `sounding` | The notes of the present column while it plays, as in `notes()` |
| `workspace` | The workspace in front |
| `settings` | Every setting by name, as in `settings()` |
| `mapping` | The MIDI note of every letter, `null` for a rest |
| `rows` | The name and the mixer strip of every row |

## Follow the state

The state changes with your calls and with everything the visitor does. Changes that happen together are told once.

```js
// Now, and whenever it changes. Returns a function that ends it.
const end = tune.watch('settings.tempo', (tempo, before) => show(tempo));

// Several parts, or anything worked out from the state.
tune.watch(['column', 'playing'], ([column, playing]) => draw(column, playing));
tune.watch(state => state.rows.filter(r => !r.mute).length, n => showCount(n));

// One value that goes both ways.
const tempo = tune.observe('settings.tempo');
tempo.subscribe(x => slider.value = x);
slider.onchange = () => tempo.set(+slider.value);

// Every change, with the names of the parts that changed.
tune.subscribe((state, changed) => save(changed));
```

`observe` can set `settings.<name>`, `column`, `range`, `workspace`, `mapping` and `playing`. What it returns has `value`, `subscribe` and `set`, the shape of a Svelte store, so `$tempo` works there. In React, use `useSyncExternalStore(tune.subscribe, () => tune.state)`. Parts of the state that did not change stay the same objects.

## Errors

A call that cannot be carried out rejects with an `Error` whose message says what is wrong and what is allowed. The work, the place and the music stay as they were.

```js
await tune.set({ tempo: 5000 });
// Error: The setting "tempo" takes a number from 40 to 320.
```

## Privacy and safety

- Only the page that opened a Studio with `?api=1` can use it. It has to connect within 10 seconds after the Studio has loaded, and only once, over a channel that no other page has. A Studio that a visitor opens answers no other page.
- That Studio starts with a small made-up example. It does not find the visitor's own work, and does not keep or replace it. Only a theme that the visitor picks there is remembered.
- A bar at its top says that another page opened it, then names the connected page, and has a *Disconnect* button. What the visitor opens there can be read by that page until then.
- Calls cannot fetch records by accession or send sequences to a server. There is one exception to working offline: if the visitor chose an example with structures, `workspace('biology')` fetches these from the Protein Data Bank, as a click on Biology does.
- On your own server, `frame-ancestors` in the `Content-Security-Policy` header decides which pages may show the Studio in a frame. The headers `X-Frame-Options` and `Cross-Origin-Opener-Policy: same-origin` keep other pages from reaching it.
