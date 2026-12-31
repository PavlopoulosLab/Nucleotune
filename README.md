<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo-light.svg" alt="Nucleotune logo: a treble clef holding a DNA ladder and the letters A, C, G and T on a wavy staff" width="340">
  </picture>
</p>

<h1 align="center">Nucleotune</h1>

<p align="center">Hear DNA, RNA and protein sequences and their alignments</p>

<p align="center"><i>Listen to the sounds of life hidden in sequences</i></p>

<p align="center"><b>From sequences to music. From music to sequences.</b></p>

<p align="center">A source of ideas for musicians. A working tool for biomedical scientists, including those with low vision or hearing loss.</p>

Nucleotune is a web application for the sonification of biological sequences, alignments and structural data. It runs entirely in the browser. Each row of an alignment is a player and each column is a moment in time. Musicians get styles, a mixer, a note editor and a playable keyboard. Scientists get conservation, variants, periodicity, sequence logos and published property mappings beside the sound. It also works backwards: a melody becomes a sequence.

Use it at **<https://nucleotune.org>**. There is nothing to install and no account.

## Run it on your computer

You need a current browser and Python 3, which only serves the files. There is nothing to build or install. Tested in Google Chrome only so far.

**1. Get the files.** With Git:

```bash
git clone https://github.com/PavlopoulosLab/Nucleotune.git
cd Nucleotune
```

Without Git: press the green **Code** button on GitHub, choose **Download ZIP**, unpack it and open a terminal in that folder.

**2. Start it.**

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

On Windows, type `py` in place of `python3`. The `--bind` part keeps the folder private to your computer. Without it, anyone on the same network can browse it.

**3. Open <http://localhost:8000>** and press Play insulin.

| Page | Address |
| --- | --- |
| Front page | <http://localhost:8000> |
| Studio, with alpha globins loaded | <http://localhost:8000/studio.html?lib=0> |
| Explorer, for screen reader, braille and keyboard | <http://localhost:8000/explore.html> |
| Help | <http://localhost:8000/help.html> |
| About | <http://localhost:8000/about.html> |

**To stop,** press Ctrl+C in the terminal. **To update,** run `git pull` and reload the page.

If something goes wrong:

- **Address already in use:** another program has port 8000. Use another number, such as 8080, in the command and in the address.
- **Blank page or missing parts:** open the `http://localhost` address, not the file itself. Opening `index.html` by double-click is not supported.
- **No sound:** press Play once, since browsers wait for a click before they allow sound. Then check the volume in the app and on the computer.
- **Old version after an update:** reload with Ctrl+Shift+R, or Cmd+Shift+R on a Mac.

The bundled examples work without an internet connection. Fetching records, structures (also those that come with an example) and BLAST need one.

## Find your way in the Studio

The Studio has four workspaces at the top. One set of sequences goes through all of them, and changing the workspace keeps your selection and the place where the music is:

- **Data** (import and organize): examples, your files, public databases, rows and range
- **Music** (compose and perform): style, notes, harmony, rhythm, the mixer and effects. It shows the **Score**, the **Sheet music**, the **Piano roll**, the **Piano**, the **Waves** and the **Network**
- **Biology** (explore and interpret): variants, conservation, annotations, logos, structures and property mappings. It shows the **Alignment**, the **Structure**, the **Logo**, the **Maps** and the **Network**
- **Analysis** (measure and compare): tests, signal processing, comparisons and experiments. It shows the **Plots** and the **Results**, a list of what the tests found that you can hear again, tick and save

Around them:

- **On the left** is the panel of the workspace. Its sections are framed, grouped and folded at first. **Enlarge**, on every section, opens it in a large window that you can move and resize. The arrow at the top folds the panel to a strip of icons, one per section
- **In the middle** is what you look at, with **Enlarge** beside the view buttons for the whole window. A handle under each view, a line with three dots, makes it taller or shorter: drag it, or use the arrow keys, and double-click for the usual height
- **At the bottom** is the play bar: Play, Stop, an 8-second preview, the position with a box to pull around the part you want to hear, Loop and Volume
- **Session**, at the top, saves, loads and shares your work, and **Export** holds everything that can be saved
- **Help** and **Settings**, at the top. Settings has the colors: Light, Dark, High contrast, and Colorblind safe in light or dark
- **From a database**, what comes back is shown in a window first: tick the records or species to import
- **One dataset at a time**: all views show the same sequences and what belongs to them. Before a file, an example or a database record replaces your data or is added to them, a window says which of the two happens. Structures, annotations, variants, tracks and values that belong to other sequences are refused
- **Wrong files are named**: every box looks at what is in a file, not only at its name. A window says what the file is and what the box takes, offers to open it where it belongs, and leaves your data as they were
- **The sound changes with the workspace**: Music plays the full arrangement, while Biology and Analysis play plain notes from the data
- **On a phone** the picture and the tools take turns, each under a heading that opens and closes it. The menu at the top holds what does not fit beside it, and More opens the rest of the play bar

| Group | Workspace | Sections |
| --- | --- | --- |
| **Import** | Data | Load sequences, Align sequences, Findings from the Explorer |
| **Dataset** | Data | Rows and reference, Range and search |
| **Projects** | Data | Sessions and sharing |
| **Compose** | Music | Style and tempo, Key and harmony, Motif melodies, Note map, Find the best notes, Note editor, Music to sequence, Letter groups, Which notes sound |
| **Arrange** | Music | Song form, Rhythm and rests, Versions |
| **Perform** | Music | Piano and MIDI, Your recordings |
| **Mix** | Music | Mixer, Effects |
| **Sequences** | Biology | Conserved stretches, Protein annotations, Variants, Find regions |
| **Profiles** | Biology | Sequence logo, Sound from properties, Your own values |
| **Structures** | Biology | Protein structures |
| **Statistics** | Analysis | Tests, Test settings, Measurements |
| **Signal processing** | Analysis | Periodicity, Repeats and melody |
| **Comparisons** | Analysis | Two or three rows, Many rows, Biology against sound |
| **Experiments** | Analysis | Listening studies, Note maps compared |

**Export**, at the top, holds Sound and video, Sheet music and MIDI, Figures, and Tables and sequences.

## Features

**In the Music tab**
- Thirty-five styles, from reggae, jazz and house to salsa, tango, cumbia and chiptune, Greek zeibekiko and kalamatianos, Arab maqsum, oriental tsifteteli, Balkan brass in 9/8, and Japanese, Chinese and Indian styles on their own scales (Hirajoshi, pentatonic and the raga Bhairav), with a rhythm and pattern editor, and frequency filters
- Live score on a wavy five-line staff, and a keyboard of three octaves that lights up. Every key shows its note and the computer key that plays it, and Octave down and up move the pianos between C1 and C8
- A Piano view beside the Waves with two large pianos: the upper one lights up with the notes of the sequence, and the lower one is yours to play along. On a tablet several fingers play a chord and a finger can slide along the keys. Every note played is written under the keys, and keys pressed together show as one chord with its name
- Chords from motifs: known motifs, words that come back and conserved blocks each get a chord progression of their own. A motif like an earlier one starts near its chord on the circle, an unlike one as far from it as the chords of the key allow, and the same motif always sounds with the same harmony. The rows, motifs and chords open as a network: in an interactive viewer inside the app, which saves SVG, PDF, PNG, JPG, TIFF, GraphML and CSV, or as three layers in [Arena3D](https://www.arena3d.org/) or [NORMA](https://normaviz.org/)
- Motif melodies: letters, patterns or position frequency matrices searched in the alignment, a short melody for each motif wherever it occurs, and how well every row keeps it, seen and heard, after [MAFin](https://doi.org/10.1093/bioinformatics/btaf125). A matrix matches at a place that random letters reach with a chance of at most 1 in 10,000. This holds for each place and is not corrected for the length of the alignment. Where motifs overlap, the one that begins first plays in the columns they share
- A mixer: a strip for each sequence, the chords, the bass and the drums, each with level, live meter, pan, tone, echo, reverb, mute and solo, and a master strip
- Chords of your own, one for each bar, and an arpeggiator with six patterns or your own steps
- Song form: intro, verse, chorus, bridge and outro, each with its own players, loudness and chords
- Versions: other arrangements at a press, with locks on the parts you want to keep
- Recordings on tracks of their own, each with an instrument, level, place, mute and solo, and overdubbing
- A note editor: change, move, add or remove single notes on a piano roll, in the middle of the window. The sequence never changes, and the Biology tab always plays the data without edits
- Studio effects for the whole mix: reverb, echo in time with the music, chorus, warmth, bass, treble and fades, with ready-made sounds
- Play along on the piano, the computer keys or a MIDI keyboard, with all notes or only those in key, and record it as a part of the piece. Count-in and click track
- Tempo by number or by name, and live MIDI output
- Stereo WAV, separate tracks in one ZIP, MIDI and video export
- A full score on real staves that follows the music, on a dark or a light page, saved as PDF, or as MusicXML for MuseScore, Sibelius, Finale and Dorico
- A smoothness score of key, harmony and melody before you press Play, which also compares palettes
- Music to sequence: open a MIDI or MusicXML file, write note names or use the part you recorded, and get DNA, RNA or protein letters, by nearest note, by steps or as a code that keeps every note. The original and what the sequence plays are compared by eye, by ear and in numbers
- A note map in which every letter has its note, octave and length. Gaps are silent, or get a note, a length and an instrument of their own, and so do uncertain letters
- Find the best notes: tries thousands of note mappings, uses the one with the highest smoothness score and recommends several others. For proteins, one keeps similar amino acids close in pitch and one keeps them close on the circle of fifths, so that mild differences between rows blend. Show the trade-off draws the best compromises between smooth notes and similar amino acids close in pitch, and any of them can be heard and used. In Arranged mode each scheme brings chords that move between neighbors on the circle

**In the Analysis tab**
- Opens on the Plots, with the alignment under them. It hears the data as the Biology tab does
- Results keeps what the tests found (patterns, borders, groups, branches, coupled columns and biology against sound), with settings and range, to hear, tick and save as CSV or as a page
- Statistics: could a rhythm, repeat or motif be chance, where a sequence changes, whether two groups of rows differ by more than their family tree explains, the periodicity spectrum, and whether one row is closer to the reference than another
- Could this be chance? The strongest rhythm, the longest repeat and a motif of a sequence against 999 shuffled versions, or as many as you set, with corrected p values. Each finding can be heard
- Where a sequence changes: borders between parts that differ in letters, water affinity, G and C, or agreement of the rows, each tested against shuffled versions, with more of them near the limit, and heard across
- Two groups of rows, such as two branches of the tree, compared column by column, corrected for all columns, and heard on two sides. An exact test takes the rows as independent, and a second test takes their tree into account
- Test settings: the number of shuffles, the start of the random numbers, and the correction for many tests (Benjamini and Hochberg, Holm, Bonferroni)
- Consensus share, Shannon entropy, low complexity, sequence periodicity
- Bootstrap support for the branches of the tree, and 95% intervals for identities and for the difference of two rows
- Repeats by self-similarity, local rhythm by wavelets, rows compared as melodies, and three-base word signatures
- Does the music resemble the biology? Distances between rows by their letters against distances between their melodies, with a Mantel test, shuffled note maps, facing trees, and an R script
- Two-sequence comparison: identity, difference list, one sequence per ear
- Two or three rows: identity with its 95% Wilson interval, whether the differences cluster (chi-square test over windows), the most common letter changes, and with a third row the relative rate test of Tajima (1993) and an odd-one-out test
- An analysis report in one archive, to keep or to deposit with a paper: a page that says what was tested, how and with what result, the alignment, a session that opens again and tables of the results
- The release version, the build date and the version of every algorithm in Help, and in every session, analysis report and report of the Explorer. A saved result keeps the versions it was made with
- A small listening experiment: find a repeat or a conserved region by sight, by sound or by both
- Many rows: principal components, the rows ranked by their site-independent energy, that is by how usual their letters are in the family, a list of the columns that change together most (mutual information with the correction of Dunn et al. 2008, as a description without p values), and a conservation landscape in which conserved letters pull the plane into wells (a picture to explore, whose depth has no physical or evolutionary meaning)
- Plots that turn in three dimensions: rows by principal components or by distance, every two rows along the alignment as a surface, three rows window by window, and the landscape. Three rows in a triangle is flat. Each saves a picture and its numbers as CSV, and those along the alignment show where the music is

**In the Biology tab**
- Sequence logos that you see and hear: every column plays the notes of its letters, each as loud as the letter is tall in bits, from an alignment, from a JASPAR, MEME or TRANSFAC matrix, or from an HMMER3 profile such as those of Pfam, which are fetched by number. Matrices and profiles keep their exact probabilities. No sequences are made up from them, and statistical tests are off. A logo can be corrected for few rows
- Plays in the Direct listening mode: all sequences sound together, every letter plays its own note, in its own column, with no band or effects
- A preview of the whole alignment in 8 seconds, as one tone for the rows you hear, then its conserved stretches one by one
- Choice of the rows you hear, and a neighbor joining tree beside the alignment, shown with one button, to hear one branch against another
- Domains, sites, folds and disease variants from UniProt and AlphaMissense predictions, seen and heard, with any listed variant played beside the normal protein
- Your own values for the positions, from a CSV or TSV table, heard as pitch, loudness, length, instrument, place or roughness, or seen as colors
- Your own annotation tracks from GFF3 and GTF files, drawn over the letters
- Single nucleotide variants from VCF, CSV or TSV, and amino acid changes in proteins, such as 7,E,V
- Note mappings from molecular properties: water affinity and residue size for proteins, purines and pyrimidines or base pairing for DNA and RNA
- A fit score for any mapping, with a Mantel test, against ten measures of how alike amino acids are: BLOSUM and PAM tables, the distances of Grantham and Miyata, water affinity, size and the genetic code. For bases, against transitions, base pairs or chemical groups
- Rare codons held longer, after the codon usage of human, mouse, *Escherichia coli* or yeast
- A reference tone, a steady note on the home note of the key, to judge the letters against, and a line saying how many of them keep their mapped note
- Codon listening in one or all three reading frames, with an instrument for each frame, start and stop cues and frames that fall silent after a stop codon (after Temple 2017), and nearest-neighbor helix stability
- An alignment viewer with twelve protein and five nucleotide palettes (Clustal X, Zappo, Taylor, hydrophobicity, helix, strand and turn propensity, BLOSUM62, identity, color-blind safe), shading by conservation or by a share of rows, conservation, consensus and occupancy under the letters, the whole alignment as one picture, sequence logo, helices, strands and exposure from a loaded structure, the alignment wrapped in lines, row sorting, motif search in PROSITE style and a full-window view
- One press to open NCBI BLAST with a chosen sequence filled in
- Five property mappings adapted from Martin, Meagher and Barker (2021), and a region finder
- Letter groups of your own for the group mappings, or the published ones of Dayhoff and Murphy
- Protein structures from PDB or mmCIF files, or by PDB code or UniProt accession: superposed in 3D as ribbon, tube, putty, balls and sticks, atoms or molecular surface, colored by conservation, exposure, distance, B-factor, pLDDT, palette or fold. A marker walks along each chain as the music plays, and you can turn, zoom, cut and travel over the surface meanwhile. Solvent exposure or the distance from a reference structure can set loudness or roughness, and exposure also pitch. A structure without an alignment plays its own sequence
- Maps: percent identity of every two rows, the rows as points in a plane, a dot plot of two sequences, the contact map of a structure and the distance difference of two
- The B-factors of a structure from an experiment, or the pLDDT of a predicted model, heard as roughness. They measure different things, so each has its own setting and is never read as the other
- Hear the tree itself: every branch a note that begins where the branch begins, lasts as long as it, and rises in pitch away from the root
- Uncertain letters such as X, B, Z or N heard as a rougher tone, with one note for all of them if you like
- Print-ready figures (alignment, sequence logo, column profile, periodicity, notes, spectrogram): vector SVG and PDF, or PNG, JPG and TIFF at 300, 600 or 1200 dpi
- CSV and FASTA export

**Everywhere**
- A live wave for every sequence, the chords, bass, drums and the mix, with mute and solo beside each
- Two sequences against each other: one in each ear, their waves on both sides of a line, and their letters and notes underneath with the differences shaded
- Repeats marked under the letters and in the waves: words that come at least three times in a row, and stretches that come back elsewhere, found with windows of 12 residues or 24 bases and trimmed to letters that agree at both ends, so that they can be as short as 8 residues or 20 bases. Two copies of a repeat are drawn one above the other, one in each ear
- A box on the timeline to choose the part that plays: pull its ends or move it along
- The alignment expands to the whole window. So does every other view, and the sheet music zooms from 50% to 300%
- An explanation for every control: a short tooltip under the pointer or the Tab key, and all of it with What is this? in Settings, also on a touch screen
- A front page that plays insulin, hemoglobin, mitochondrial DNA or your own name
- 61 examples to start from: 41 aligned families, 8 matrices and profiles, and 12 single sequences. 25 come with structures from the Protein Data Bank. Each alignment shows its identity and its gaps. The first, beta globin in eight animals, comes with structures and 187 disease variants. The families have few gaps, and three with 4 to 9% show what gaps sound like: proteins such as rhodopsin, Ras and the cell cycle kinases, microRNA families and hairpins such as let-7 and miR-21, other RNAs, genes compared across species, and the marker genes that name animals, plants and bacteria (COI, rbcL and 16S). One shows a cancer mutation, KRAS G12D, beside the healthy gene. Older examples that are no longer listed still open from links
- Guided tours: hear the sickle cell change, or make a song from insulin. Two listening lessons on mutations
- The sound scores shown before anything plays, if you want them
- A choice of 40 instruments for each sequence and eight drum kits, all made by the browser without recordings
- Surprise me makes another arrangement, Compare puts two settings side by side, and Explain says how the data became the sound and what the tests found
- Every section of the panel opens in a large window of its own, such as the mixer or the note editor
- Every small plot opens large and saves as PDF, SVG, PNG, JPG or TIFF, and every table as CSV, TSV, HTML or PDF
- Letters and boxes of the alignment in eleven sizes
- Sequences that are not lined up are aligned in the browser, and relatives of a protein come from UniProt
- Paste or drop FASTA, Clustal and Stockholm alignments, or fetch data (UniProt, ENA, NCBI, Ensembl orthologs)
- microRNAs by name, such as hsa-miR-21-5p, a whole family such as hsa-let-7, or one microRNA across species: 74,463 mature sequences of miRBase 23.1 come with the app, so this works offline
- Look up a UniProt accession in AlphaFold DB to load a protein's sequence and its predicted structure together
- Look up a Pfam family by its code, such as PF00034: InterPro sends the seed alignment, you tick the members, and they come in aligned. Members with a structure in the Protein Data Bank that holds their part of the family are offered next, and up to six are fetched
- Share settings as a link or QR code. It carries settings and at most the number of a bundled example, never your sequences. Links made on `localhost` work only on that computer
- Undo and redo, and sessions saved to one readable JSON file with every parameter
- A panel that lists the parameters behind whatever is playing
- Work survives a refresh
- Five color themes: Light by default, Dark, High contrast, and Colorblind safe in light or dark. The sheet music follows the theme
- Searchable help with worked examples

## Use it from other pages and programs

Nucleotune has an API in JavaScript. A web page can open the Studio in a frame or a tab, load sequences, change every setting, play, and get the notes, the columns, MIDI, WAV, MusicXML or a session back. It is reactive: a page can follow any part of the state, such as the column that plays, and hears of every change, also those the visitor makes.

```js
const tune = await Nucleotune.open({ in: '#player' });
await tune.load('>human\nMVLSPADKTNVKAAWGKV\n>mouse\nMVLSGEDKSNIKAAWGKI');
tune.watch('column', n => console.log('column', n));
```

[API.md](API.md) describes every call, and [`examples/api.html`](examples/api.html) is a page that uses it. A Studio opened this way starts with a small made-up example and never touches the visitor's own work.

## Vision and hearing

Nucleotune is suitable for people with low vision or blindness, and for people who are hard of hearing or deaf. The **Explorer** (`explore.html`) is the plain-text way into an alignment: every column in words, one line of sound, and nothing to set up. The Studio is where you decide how an alignment sounds. The two hand the same alignment back and forth, so you can start in either.

- **Low vision or blindness:** full keyboard control, spoken position and jumps through your own screen reader or braille display, a written summary, a few-second sound overview, a text view of 20, 40 or 80 letters per line, large type, and dark and light themes
- **Hard of hearing or deaf:** everything the Explorer plays is also drawn as bars and written as text, its pitches stay between 220 and 1250 Hz, and no result needs both ears
- **Judging the pitch:** Hear the scale, or the T key, plays a fully variable, a half conserved and a fully conserved column, and a quiet midpoint tone can run under the overview, after Putra and Setiawan (2024)
- **For everyone:** findings are saved with their evidence and a note, then exported as a plain text report or a CSV table, or handed to the Studio, where each one gets a button that plays that place

It has not yet been tried by blind, low-vision or hard of hearing researchers, or checked with a screen reader or braille display. The Studio's alignment is a drawing that screen readers cannot read, so use the Explorer instead.

## Deploy

To put it online for others, copy the five HTML pages and `LICENSE` with `assets`, `css`, `js` and `samples` to any static host that serves HTTPS. Leave out `.git`, `tests`, `tools` and any local notes. All paths are relative, so a sub-directory works too. With GitHub Pages: *Settings → Pages → Deploy from a branch → `main` / root* (a private repository needs a paid GitHub plan for Pages, and the site itself is normally public even then).

### Security headers

Each page already carries a content security policy that allows only its own scripts and, in the Studio, the four sequence databases, two structure databases, Arena3D and the NCBI BLAST form. Two protections work only as headers, so set them on the host if it allows that:

```
Content-Security-Policy: frame-ancestors 'none'
X-Content-Type-Options: nosniff
Strict-Transport-Security: max-age=31536000
```

With `frame-ancestors 'none'`, no page can show the Studio in a frame, so the API works only in a tab of its own. To allow frames, name the pages: `frame-ancestors https://example.org`. Do not send `X-Frame-Options`, or `Cross-Origin-Opener-Policy: same-origin`, for `studio.html`, or other pages cannot reach it.

GitHub Pages does not let you set headers.

## Input

Aligned FASTA, Clustal, Stockholm, or one sequence per line. Matrices and profiles as JASPAR, MEME, TRANSFAC, HMMER3 or a table. Music as MIDI, MusicXML or note names. Sequences that are not aligned yet go to *Align sequences* in the Data tab, as FASTA, with at most 64 sequences of 5,000 letters. Protein structures as PDB or mmCIF, up to 60 MB each. Annotation tracks as GFF3 or GTF, up to 5,000 features. Your own values as CSV or TSV, with the position in the first column. `.` and `-` are gaps, `*` is a silent stop. In an alignment, short rows are padded at the end. Limits: 64 sequences, 20,000 columns and 500,000 cells with gaps counted, which cannot all be reached at once, and 5 MB per file. Example files are in [`samples/`](samples/).

## Privacy

No server code, accounts, cookies, analytics or third-party scripts. Sequences and files stay in the browser unless you send one to BLAST or a motif network to Arena3D. Fetching a record or a structure sends only the identifier or gene symbol to the chosen database, and after a Pfam import the accessions of the chosen members go to UniProt, to look for structures. *Get annotations* sends the UniProt accessions, typed or read from the row names, to UniProt and, for human proteins, to AlphaFold DB. If you choose an example that comes with structures, their PDB codes go to rcsb.org when the Biology tab is open. There are two exceptions. *BLAST at NCBI*, after a confirmation, sends the letters of one chosen sequence, without its name. *Arena3D* receives the names of the rows that hold a motif, the links to their records, the letters of the motifs and their chords, and keeps them for an hour. NORMA is handed the same network inside the browser. A page that opens the Studio through the API can read what is open in that Studio, which starts without the visitor's own work, keeps none of it, and names the page at its top. Work is held in session storage so that a refresh does not lose it, and goes when the tab closes. Only if the visitor ticks *Keep my work in this browser* does a copy stay in local storage. The theme and a few choices about what the page shows are kept in local storage too.

## Development

```bash
npm test
```

More than 1,400 tests check the app. They need a current Node.js (written on version 26) and no packages. They run the shipped `studio.html` and `explore.html` in a small stand-in for a browser page (`tests/helpers/`) and compare results with definitions, the published mapping table and a snapshot of the notes every example plays (`tests/playback.json`). Sound, drawing on screen and image export need a real browser.

After a change of the app, and before a push, set the build date and the build number:

```bash
npm run stamp
```

The release version comes from `package.json`. A test fails while the stamp is older than the files. When an algorithm gives another result than before on purpose, raise its version in `js/core/build.js`, then run `npm run algorithms`, which stores the new results in `tests/algorithms.json`. A test fails when a result changes and the version does not.

| Path | Contents |
| --- | --- |
| `index.html`, `studio.html`, `explore.html`, `help.html`, `about.html` | The five pages |
| `js/core/` | Pure logic with tests in `tests/` |
| `js/studio/` | Alignment model, music planner, synth, drawings, exports |
| `js/features/` | Views, keyboard, playing along, video, tours, score, MIDI, drag and drop, comparison, note mapping, sharing, sheet music, figures, autosave, undo |
| `js/data/` | Bundled public records, matrices and profiles, help topics, and instruments, drum kits and rhythms |
| `css/`, `assets/` | Themes and logo |
| `js/nucleotune-client.js`, `js/features/api.js` | The API: what other pages load, and what answers in the Studio |
| `examples/` | A page that uses the API |
| `js/core/build.js` | Release version, build date and algorithm versions |
| `tools/stamp.mjs`, `tools/algorithms.mjs` | Set the build date, and store the results that belong to the algorithm versions |
| `tools/make_logo.py` | Traces `tools/logo-source.webp` into the logo SVG files (needs Pillow) |
| `tools/make_mirna.py` | Packs the mature sequences of miRBase into `js/data/mirbase.js` |
| `tools/make_home_art.mjs` | Draws the front page artwork from the studio's own data |

## Data sources

Networks: [Arena3D](https://www.arena3d.org/) ([Karatzas et al. 2021](https://doi.org/10.1093/nar/gkab278); [Kokoli et al. 2023](https://doi.org/10.1093/nargab/lqad053); [Karatzas et al. 2026](https://doi.org/10.64898/2026.10.23.761450)) and [NORMA](https://normaviz.org/) ([Koutrouli et al. 2022](https://doi.org/10.1016/j.gpb.2021.02.005); [Karatzas et al. 2022](https://doi.org/10.1093/bioadv/vbac036); [Baltoumas et al. 2026](https://doi.org/10.64898/2026.11.03.763961)), with their logos on the buttons that open them.

Protein records from [UniProtKB](https://www.uniprot.org/) ([CC BY 4.0](https://www.uniprot.org/help/license); [The UniProt Consortium 2026](https://doi.org/10.1093/nar/gkag1225)), with the alpha and beta globin examples aligned offline using FAMSA2 ([Gudyś et al. 2026](https://doi.org/10.1038/s41587-026-03095-3)), and Sixteen globins by fitting both families to a global alignment of the human pair (BLOSUM62, gap costs 11 and 1). The protein families of 11 or more species were aligned progressively with BLOSUM62 and cut to the part that all members share. DNA and other RNA from [NCBI Nucleotide](https://www.ncbi.nlm.nih.gov/nuccore/). Coding genes and barcodes have equal lengths or were set codon by codon. Short RNA from [RNAcentral](https://rnacentral.org/). U6 and 5S RNA, the microRNA hairpins, HIV TAR, the coronavirus frameshift signals and the SAM riboswitches are subsets of the seed alignments of [Rfam](https://rfam.org/) (CC0; [Ontiveros-Palacios et al. 2025](https://doi.org/10.1093/nar/gkae1023)). Pfam seed alignments from [InterPro](https://www.ebi.ac.uk/interpro/) (Pfam, CC0; [Blum et al. 2026](https://doi.org/10.1093/nar/gkag1114); [Paysan-Lafosse et al. 2025](https://doi.org/10.1093/nar/gkae997)), with insert columns written in capitals; the digestive enzymes and ribonucleases are subsets of two of them. Beta globin variants from UniProtKB, limited to those [ClinVar](https://www.ncbi.nlm.nih.gov/clinvar/) calls pathogenic (public domain). Mature microRNAs from [miRBase](https://www.mirbase.org/) 23.1 (public domain). Ortholog pairs from [Ensembl](https://www.ensembl.org/). Accessions are kept in the FASTA headers.

Palette rules: [Clustal X as documented by Jalview](https://www.jalview.org/help/html/colourSchemes/clustal.html), [Taylor (1997)](https://doi.org/10.1093/protein/10.7.743), hydropathy from [Kyte and Doolittle (1982)](https://doi.org/10.1016/0022-2836%2882%2990515-0), helix, strand and turn propensities from Chou and Fasman (1978) ([AAindex](https://www.genome.jp/entry/aaindex:CHOP780201)), conservation after [Livingstone and Barton (1993)](https://doi.org/10.1093/bioinformatics/9.6.745), color-blind safe set by [Okabe and Ito](https://jfly.uni-koeln.de/color/).

Property values: BLOSUM45, 62 and 80 ([Henikoff and Henikoff 1992](https://doi.org/10.1073/pnas.89.22.10915)) and PAM30 and PAM250 (Dayhoff, Schwartz and Orcutt 1978) as distributed with [NCBI BLAST](https://ftp.ncbi.nlm.nih.gov/blast/matrices/), the distances of [Grantham (1974)](https://doi.org/10.1126/science.185.4154.862) and [Miyata, Miyazawa and Yasunaga (1979)](https://doi.org/10.1007/BF01732340) from [AAindex](https://www.genome.jp/aaindex/), residue volumes ([Zamyatnin 1972](https://doi.org/10.1016/0079-6107%2872%2990005-3), via [IMGT](https://www.imgt.org/IMGTeducation/Aide-memoire/_UK/aminoacids/abbreviation.html)), DNA stacking energies ([SantaLucia 1998](https://doi.org/10.1073/pnas.95.4.1460), unified set) and RNA stacking energies ([Xia et al. 1998](https://doi.org/10.1021/bi9809425), from the Turner 2004 table of the [Nearest Neighbor Database](https://rna.urmc.rochester.edu/NNDB/)).

Binding site matrices from [JASPAR 2026](https://jaspar.elixir.no/) (CC BY 4.0): MA0139.2 CTCF, MA0106.3 TP53, MA0036.4 GATA2, MA0108.3 TBP and MA0147.4 MYC. Domain profiles from [Pfam](https://www.ebi.ac.uk/interpro/) 38 (CC0): PF00096, PF00046 and PF00018.

Sequences are aligned in the browser by a new, simpler program after the plan of MUSCLE ([Edgar 2004](https://doi.org/10.1093/nar/gkh340)). Relatives of a protein come from UniRef50 ([Suzek et al. 2015](https://doi.org/10.1093/bioinformatics/btu739)).

Annotations come from [UniProtKB](https://www.uniprot.org/), and predicted effects from AlphaMissense ([Cheng et al. 2023](https://doi.org/10.1126/science.adg7492)) through the [AlphaFold Protein Structure Database](https://alphafold.ebi.ac.uk/), when you ask for them. AlphaMissense Copyright (2023) DeepMind Technologies Limited, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). A shortened beta globin entry with predictions for three positions is bundled for the tour.

Ideas for sound: reading frames, cues and the mutation lessons after [Temple (2017)](https://doi.org/10.1186/s12859-017-1632-x), fold as note length and loudness after [Yu and Buehler (2020)](https://doi.org/10.1063/1.5133026), exposure as pitch after [Bywater and Middleton (2016)](https://doi.org/10.1016/j.heliyon.2016.e00175), and the word signature after [Medina Rodríguez et al. (DNA Symphony, 2013)](https://rmedinar.github.io/publications/p5-05-11-2013). None of their program code is used, and they have not endorsed this app.

Letter groups: [Murphy, Wallqvist and Levy (2000)](https://doi.org/10.1093/protein/13.3.149) as listed in [Biopython](https://biopython.org/), and [Dayhoff's six classes](https://doi.org/10.1093/sysbio/syab027). Roughness near 70 Hz after [Fastl and Zwicker](https://doi.org/10.1007/978-3-540-68888-4).

Structures: solvent exposure after [Shrake and Rupley (1973)](https://doi.org/10.1016/0022-2836%2873%2990011-9), relative to the largest areas of [Tien et al. (2013)](https://doi.org/10.1371/journal.pone.0080635). Superposition after [Horn (1987)](https://doi.org/10.1364/JOSAA.4.000629). Helices and strands from alpha carbons with the limits of P-SEA ([Labesse et al. 1997](https://doi.org/10.1093/bioinformatics/13.3.291)). The surface is a sum of Gaussians around the atoms ([Blinn 1982](https://doi.org/10.1145/357306.357310)). Each chain is measured alone. In three hemoglobin entries, exposure agreed with Biopython 1.89 (*r* = 0.999, largest difference 0.031 on a scale from 0 to 1), and so did the superposition (RMSD 0.733 Å). Structures come from the [RCSB Protein Data Bank](https://www.rcsb.org/) and the [AlphaFold Protein Structure Database](https://alphafold.ebi.ac.uk/) (CC BY 4.0) when you ask for them. None are bundled.

Codon usage: counted from the [codon usage database](https://www.kazusa.or.jp/codon/) of [Nakamura, Gojobori and Ikemura (2000)](https://doi.org/10.1093/nar/28.1.292) for human, mouse, *Escherichia coli* W3110 and *Saccharomyces cerevisiae*, as relative adaptiveness ([Sharp and Li 1987](https://doi.org/10.1093/nar/15.3.1281)).

Reference tones follow [Putra and Setiawan (2024)](https://doi.org/10.7717/peerj-cs.2275), who found that several reference tones lower the error in reading a value by ear. Hearing a tree itself follows the idea of [Boutin and de Vienne (2017)](https://hal.science/hal-01893569). Structure confidence: B-factors as deposited, and pLDDT as defined by [Jumper et al. (2021)](https://doi.org/10.1038/s41586-021-03819-2).

Smoothness score: harmony uses the interval class index of [Huron (1994)](https://doi.org/10.2307/40285624); equal weights for key, harmony and melody are our choice. The circle of fifths as a measure of how closely keys are related: [Krumhansl and Kessler (1982)](https://doi.org/10.1037/0033-295X.89.4.334); its use for amino acids and for choosing chords is ours.

## Cite

If you use Nucleotune in your work, please cite it, with the version that Help shows:

> Pavlopoulos GA. Nucleotune: quantitative and reproducible sonification of biological sequences, alignments and structures. Version 1.1.0. 2026. <https://github.com/PavlopoulosLab/Nucleotune>

If you use the five property mappings, please cite Martin, Meagher and Barker (2021) as well, listed under License.

## License

The code is [MIT](LICENSE) © 2026 Georgios Pavlopoulos.

The five property mappings are adapted from Martin EJ, Meagher TR, Barker D (2021), *Using sound to understand protein sequence data: new sonification algorithms for protein sequences and multiple sequence alignments*, BMC Bioinformatics 22:456, [doi:10.1186/s12859-021-04362-7](https://doi.org/10.1186/s12859-021-04362-7), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: Web Audio instruments in place of Sonic Pi, adjustable spacing and direction, editable letter groups, tones for uncertain letters, a second gap rule, and made-up sequences in the tasks. None of their program code is used. Nucleotune is independent of that study, and its authors have not endorsed it. Please cite them if you use these mappings.

Bundled records keep the licenses of their sources, listed above.
