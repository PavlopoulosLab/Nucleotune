'use strict';
// CSV, FASTA, MIDI, WAV and session files.
const chdr = ['Column', 'Ref pos', 'Ref', 'Consensus', 'Share', 'Missing', 'H bits', 'Local H', 'Low', 'Variable', 'SNVs'],
    colrow = (c, i) => [i + 1, c.coord, c.ref, c.top, c.n ? c.share.toFixed(4) : '', profile ? (1 - c.n).toFixed(4) : rows.length - c.n, c.n ? c.h.toFixed(4) : '', c.local?.toFixed(4), +c.low, profile ? '' : +c.variable, c.v.map(v => v.r + '>' + v.a).join('|')];

const download = SS.download;

function csv(file, header, array) {
    download(file + '.csv', SS.csv([header, ...array]), 'text/csv')
}
const events = () => plan.flatMap(x => x.a);
$('colcsv').onclick = () => csv('columns', chdr, cols.map(colrow));
$('fftCsv').onclick = () => {
    fourier();
    csv('sequence-spectrum', ['cycles_per_residue', 'period', 'power'], seqSpec)
};
$('fastasave').onclick = () => download(profile ? 'profile-consensus.fasta' : 'alignment.fasta', rows.map(r => '>' + r.name + '\n' + r.seq).join('\n'));
$('events').onclick = () => csv('note-events', ['column', 'onset_s', 'duration_s', 'source', 'instrument', 'MIDI', 'Hz', 'gain', 'pan', 'brightness', 'roughness', 'edited'], events().map(e => [e.i + 1, e.at, e.l, e.src, e.sound, midiNote(e), e.sound === 'Drums' ? '' : hz(e.p), e.v, e.pan, e.bright?.toFixed(3), e.rough?.toFixed(2), e.hand ? 'yes' : '']));

function controls() {
    return Array.from(document.querySelectorAll('input[id]:not([type=file]),select[id]')).filter(e => !['takeTrack', 'seek', 'from', 'to', 'example', 'manualSearch', 'midiOut', 'midiOnly', 'cmpA', 'cmpB', 'waveA', 'waveB', 'copyRow', 'copyWhich', 'copyA', 'copyB', 'waveFormat', 'shapeWhich', 'shapeCut', 'mapOne', 'mapTwo', 'chanceRow', 'chanceKeep', 'chanceMotif', 'nearA', 'nearB', 'changeRow', 'changeBy', 'splitFrom', 'supportFade', 'keepWork', 'motif', 'shareLink', 'blastRow', 'askFirst', 'askFirst2', 'groupSet', 'shapeIds', 'shapeChain', 'gramFormat', 'gramDpi', 'gramColors', 'pace', 'blastPart', 'blastProgram', 'knownIds', 'knownOf', 'ownOf', 'reportRun', 'melodyRow', 'branch', 'videoShape', 'sheetColor', 'bigPartWhich', 'resultAll', 'listenAs', 'toolFind', 'logoFixHere', 'relativesOf'].includes(e.id) && !/^k(it|x)[A-Z]|^(tune|net|bigTable|bigPlot)[A-Z]/.test(e.id))
}
const projectState = () => ({
    version: 1,
    view,
    sounds: { ...sounds, [soundOf(view)]: takeSound(), arranged: { ...arrangedSound } },
    marks,
    raw,
    label,
    variantText,
    A,
    B,
    // In the order of their names, so that a control that moves on the page changes nothing here.
    // The alphabet the sequences were read with. The menu may already be set for the next ones.
    settings: { ...Object.fromEntries(controls().map(e => [e.id, e.type === 'checkbox' ? e.checked : e.value]).sort(([a], [b]) => a < b ? -1 : 1)), type: kind },
    map,
    lengths,
    rows: rows.map(({
        seq,
        name,
        ...rest
    }) => rest),
    shapes,
    known,
    tracks,
    take,
    edits,
    ...Object.fromEntries(Object.entries(KEPT).map(([name, x]) => [name, x.get()]))
});

// Load session opens files up to this size, and Save session goes by it too.
const SESSION_MOST = 2e7,
    bytesOf = text => new TextEncoder().encode(text).length;
// Everything needed to come back to this point. `summary` repeats the parameters in use for people to read.
// Work that would be too large with one value on each line is written without the lines.
function sessionText() {
    const all = sessionParts(),
        read = JSON.stringify(all, null, 2);
    return bytesOf(read) <= SESSION_MOST ? read : JSON.stringify(all)
}
const sessionParts = () => ({
    app: 'Nucleotune',
    about: 'Open this file with Load session. The summary is for reading only. Loading uses the parts below it.',
    saved: new Date().toISOString(),
    // What it was saved with. A result keeps the versions it was made with.
    build: SS.buildRecord(),
    summary: usedParameters(),
    ...projectState(),
    source,
    pos: place()
});
$('project').onclick = () => {
    const name = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40),
        text = sessionText();
    download('nucleotune-session' + (name ? '-' + name : '') + '.json', text, 'application/json');
    tell(bytesOf(text) > SESSION_MOST ? 'Session saved, but the file is larger than 20 MB, so Load session will not open it. Remove some annotations, structures or variants and save again.' : 'Session saved. The file contains your sequences.')
};

const isProject = x => x?.version === 1 && Array.isArray(x.rows) && typeof x.raw === 'string' && !!x.settings,
    knownAlphabet = type => Array.from($('type').options).some(o => o.value === type),
    styleNamed = name => styles.findIndex(s => s[0] === name);

// Saved work in which only the alphabet or the style is unknown still opens, with a default in its place.
function openProject(x) {
    if (!isProject(x)) throw Error('It is not a Nucleotune session.');
    if (!x.rows.every(r => r && instruments.includes(r.sound) && roles.includes(r.role) && ['octave', 'level', 'pan'].every(k => Number.isFinite(r[k]) && Math.abs(r[k]) <= 100))) throw Error('Its mixer settings are damaged.');
    if (!SS.safeMap(x.map)) throw Error('Its note map is damaged.');
    const settings = { ...namedApart(oneEcho(x.settings), x.shapes), type: knownAlphabet(x.settings.type) ? x.settings.type : 'Auto' };
    // Files saved before the two views had their own sound carry no view.
    let home = Object.hasOwn(VIEW_NAMES, x.view) ? x.view : x.settings.mode === 'Arranged' ? 'music' : bioModes.includes(x.settings.mode) ? 'science' : view;
    setView(home, false);
    $('type').value = settings.type;
    plainMapping();
    for (const id of ['fitBy', 'fitSound', 'fitHow', 'fitBases']) $(id).selectedIndex = 0;
    load(x.raw, typeof x.label === 'string' ? x.label.slice(0, 200) : 'Unnamed');
    if (x.rows.length !== rows.length) throw Error('Its mixer does not match its sequences.');
    preset(Math.max(0, styleNamed(x.settings.style)));
    controls().forEach(e => {
        if (settings[e.id] != null) putControl(e, settings[e.id])
    });
    let other = soundOf(home) === 'music' ? 'science' : 'music';
    if (x.sounds?.[other]) sounds[other] = namedApart(oneEcho(x.sounds[other]), x.shapes);
    rows.forEach((r, i) => {
        const { sound, role, octave, level, pan, mute, solo } = x.rows[i];
        Object.assign(r, { sound, role, octave: clamp(Math.round(octave), -3, 3), level: clamp(level, 0, 100), pan, mute: mute === true, solo: solo === true, ...safeTone(x.rows[i]) })
    });
    // A list with nothing in it is empty, as it is after loading sequences.
    const forRows = (list, safe) => {
        const read = Array.isArray(list) ? rows.map((r, i) => safe(list[i], Array.from(r.seq).filter(a => !gap(a)).length)) : [];
        return read.some(Boolean) ? read : []
    };
    shapes = forRows(x.shapes, SS.safeShape);
    known = forRows(x.known, SS.safeKnown);
    tracks = SS.safeTracks(x.tracks, rows.map(r => Array.from(r.seq).filter(a => !gap(a)).length));
    take = safeTake(x.take);
    edits = SS.safeEdits(x.edits, L, ROW_MODES);
    for (const [name, kept] of Object.entries(KEPT)) kept.set(x[name], x.settings ?? {});
    marks = (Array.isArray(x.marks) ? x.marks : []).filter(i => Number.isInteger(i) && i >= 0 && i < L);
    map = SS.safeMap(x.map);
    lengths = SS.safeLengths(x.lengths);
    $('variants').value = typeof x.variantText === 'string' ? x.variantText : '';
    variants();
    renderMap();
    mixer();
    const [from, to] = within(x.A, cols) && within(x.B, cols) && x.A <= x.B ? [x.A, x.B] : [0, L - 1];
    $('from').value = from + 1;
    $('to').value = to + 1;
    range();
    setView(home)
}
// Loads a session and returns true, or leaves everything as it was.
function openSession(text) {
    let data;
    try {
        data = JSON.parse(text)
    } catch {
        data = null
    }
    if (!isProject(data)) return tell('That is not a session file. Choose a JSON file made with Save session.');
    // A recording ends here, and what was played belongs to the work before.
    if (recording) silence();
    keepTake();
    remember();
    try {
        attempt(() => {
            openProject(data);
            source = safeSource(data.source);
            if (within(data.pos, cols)) seek(clamp(data.pos, A, B))
        }, 'Its settings are damaged.');
        remember();
        const guessed = [
            ...knownAlphabet(data.settings.type) ? [] : ['Its alphabet is not known here, so it was read from the letters.'],
            ...styleNamed(data.settings.style) >= 0 ? [] : ['Its style is not known here, so the menu shows ' + val('style') + '.']
        ];
        tell('Session loaded: ' + label + (guessed.length ? '. ' + guessed.join(' ') : ''));
        return true
    } catch (e) {
        clearTimeout(undoTimer);
        tell('That session could not be loaded, so nothing was changed. ' + e.message)
    }
}
$('restore').onchange = async function() {
    const file = this.files[0];
    if (file?.size > SESSION_MOST) tell('That file is larger than 20 MB, so it was not opened.');
    else if (file) {
        const text = await file.text().catch(unread);
        if (typeof text === 'string') await offerSession(text, file.name)
    }
    this.value = ''
};

// What a part is called in a file with separate tracks.
const partTitle = (id, sound) => {
    const row = /^Row (\d+)/.exec(id)?.[1];
    if (isTake(id)) return id === 'You' ? 'Your part' : 'Your track ' + id.slice(4);
    return row ? rows[row - 1].name + ' ' + sound : { Harmony: 'Chords', Kit: 'Drums', Marker: 'Bells' }[id] ?? id
};

// Gives each part a channel of its own while there are any left. After that, parts share one with others on
// the same instrument, since a channel plays one instrument at a time. Drums are always on the tenth.
function shareChannels(tracks) {
    const free = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15],
        groups = new Map();
    for (const t of tracks) {
        if (t.sound === 'Drums') t.ch = 9;
        else groups.has(t.sound) ? groups.get(t.sound).parts.push(t) : groups.set(t.sound, { parts: [t], channels: [] })
    }
    if (groups.size > free.length) throw Error('MIDI limit of 15 pitched sounds. Reduce the number of instruments.');
    const list = [...groups.values()],
        crowding = g => g.parts.length / g.channels.length;
    for (const g of list) g.channels.push(free.shift());
    while (free.length) {
        const fullest = list.reduce((a, g) => !a || crowding(g) > crowding(a) ? g : a, null);
        if (!fullest || crowding(fullest) <= 1) break;
        fullest.channels.push(free.shift())
    }
    for (const { parts, channels } of list) parts.forEach((t, i) => t.ch = channels[i % channels.length])
}

// A channel knows only one note of each pitch, and the first note-off ends it. So a pitch that is struck again
// ends just before, and then lasts as long as the longer of the two would have.
function untangle(tracks) {
    const pitches = new Map();
    for (const { ch, notes } of tracks)
        for (const n of notes) {
            const key = ch * 128 + n.p;
            pitches.has(key) ? pitches.get(key).push(n) : pitches.set(key, [n])
        }
    for (const notes of pitches.values()) {
        notes.sort((a, b) => a.on - b.on);
        // Notes that start together, and end together.
        let chord = [];
        for (const n of notes) {
            const end = chord[0]?.off ?? -1;
            if (n.on > end) chord = [n];
            else if (n.on - chord.at(-1).on <= 1) chord.push(n);
            else {
                for (const x of chord) x.off = n.on - 1;
                chord = [n]
            }
            const off = Math.max(n.off, end);
            for (const x of chord) x.off = off
        }
    }
}

function midiBytes() {
    const parts = new Map(),
        ppq = 480,
        tempo = bioID() >= 0 ? 30 * num('bioSpeed') : num('tempo'),
        unit = ppq * tempo / 60,
        { n, d } = timing();

    function word(a, k) {
        return Array.from({
            length: k
        }, (_, j) => a >>> 8 * (k - 1 - j) & 255)
    }

    function variable(a) {
        let b = [a & 127];
        while (a >>= 7) b.unshift(128 | (a & 127));
        return b
    }

    function chunk(t, a) {
        return [...t.split('').map(c => c.charCodeAt(0)), ...word(a.length, 4), ...a]
    }
    for (const e of events()) {
        const id = scorePart(e),
            key = id + '|' + e.sound,
            on = Math.round(e.at * unit);
        if (!parts.has(key)) parts.set(key, { title: partTitle(id, e.sound), sound: e.sound, notes: [] });
        parts.get(key).notes.push({ on, off: Math.max(on + 1, Math.round((e.at + e.l) * unit)), p: midiNote(e), v: clamp(Math.round(e.v * 110), 1, 127) })
    }
    const tracks = [...parts.values()];
    shareChannels(tracks);
    untangle(tracks);
    let tail = [0, 255, 47, 0],
        out = [...chunk('MThd', [0, 1, ...word(tracks.length + 1, 2), 1, 224]), ...chunk('MTrk', [0, 255, 81, 3, ...word(Math.round(60000000 / tempo), 3), 0, 255, 88, 4, n, Math.log2(d), 24, 8, ...tail])];
    for (const { title, sound, ch, notes } of tracks) {
        const name = new TextEncoder().encode(title.slice(0, 80)),
            // At the same moment a note ends before the next one starts.
            list = notes.flatMap(({ on, off, p, v }) => [[on, 1, [144 + ch, p, v]], [off, 0, [128 + ch, p, 0]]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        let l = 0,
            bytes = [0, 255, 3, ...variable(name.length), ...name, 0, 192 + ch, voices[sound]];
        for (let [t, , v] of list) {
            bytes.push(...variable(t - l), ...v);
            l = t
        }
        out = out.concat(chunk('MTrk', bytes.concat(tail)))
    }
    return Uint8Array.from(out)
}
$('midi').onclick = () => {
    try {
        download('nucleotune.mid', midiBytes(), 'audio/midi')
    } catch (e) {
        tell(e.message)
    }
};

function wavBytes(audio) {
    let n = audio.length,
        b = new ArrayBuffer(44 + n * 4),
        v = new DataView(b);

    function str(i, s) {
        for (let j = 0; j < s.length; j++) v.setUint8(i + j, s.charCodeAt(j))
    }

    function w(i, x) {
        v.setUint32(i, x, true)
    }
    str(0, 'RIFF');
    w(4, 36 + n * 4);
    str(8, 'WAVEfmt ');
    w(16, 16);
    w(20, 131073);
    w(24, audio.sampleRate);
    w(28, audio.sampleRate * 4);
    w(32, 1048580);
    str(36, 'data');
    w(40, n * 4);
    for (let j = 0; j < 2; j++) {
        let d = audio.getChannelData(j);
        for (let i = 0; i < n; i++) v.setInt16(44 + 4 * i + 2 * j, clamp(d[i], -1, 1) * 32767, true)
    }
    return b
}
// The selected range as sound, with the mix, effects and audio filter, plus a tail in seconds.
// With `part`, only the notes it holds, as a track to mix elsewhere.
async function renderRange(tail = 0, part = null) {
    const duration = plan.length * timing().dt,
        ev = part ?? events();
    if (!ev.length) throw Error('Nothing sounds in this range.');
    if (duration > 180 || ev.length > 20000) throw Error('Choose a range under 180 seconds and 20,000 events.');
    const c = new OfflineAudioContext(2, Math.ceil(44100 * (duration + tail)), 44100),
        o = routing(c, !part);
    fade(o, 0, 0, duration, true);
    for (const e of ev) sound(o, e, e.at);
    return c.startRendering()
}
$('wav').onclick = async function() {
    this.disabled = true;
    silence();
    $('progress').textContent = 'Rendering locally…';
    try {
        download('nucleotune.wav', wavBytes(await renderRange(soundTail())), 'audio/wav');
        $('progress').textContent = 'Stereo WAV ready · 44.1 kHz · 16 bit'
    } catch (e) {
        $('progress').textContent = e.message
    } finally {
        this.disabled = false
    }
};

// One WAV per sequence and band player, all of the same length, so they line up in music software.
const STEM_SECONDS = 900;
$('stems').onclick = async function() {
    const parts = new Map();
    for (const e of events()) {
        const id = scorePart(e);
        parts.has(id) ? parts.get(id).push(e) : parts.set(id, [e])
    }
    const seconds = plan.length * timing().dt + soundTail();
    if (seconds * parts.size > STEM_SECONDS) return $('progress').textContent = 'That is ' + parts.size + ' tracks of ' + Math.round(seconds) + ' seconds, which is more than the browser can hold. Choose a shorter range or fewer rows.';
    const jobs = [...parts].map(([id, list], k) => ({ list, name: String(k + 1).padStart(2, '0') + ' ' + partTitle(id, rows[/^Row (\d+)/.exec(id)?.[1] - 1]?.sound) })),
        // All that the tracks depend on. The page can be used while they are made.
        state = () => JSON.stringify([raw, A, B, val('volume'), madeIn(projectState().settings), rows.map(rowMix), map, lengths, take, edits, ...Object.values(KEPT).map(x => x.get())]),
        made = state();
    this.disabled = true;
    silence();
    try {
        const files = [];
        for (const { name, list } of jobs) {
            $('progress').textContent = 'Rendering track ' + (files.length + 1) + ' of ' + parts.size + '…';
            files.push({ name: name.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').trim().slice(0, 80) + '.wav', data: new Uint8Array(wavBytes(await renderRange(soundTail(), list))) });
            if (state() !== made) throw Error('The music changed while the tracks were made. Try again.')
        }
        if (!files.length) throw Error('Nothing sounds in this range.');
        download('nucleotune-tracks.zip', new Blob(SS.zip(files), { type: 'application/zip' }), 'application/zip');
        $('progress').textContent = files.length + ' tracks saved in one ZIP file. They all start together.'
    } catch (e) {
        $('progress').textContent = e.message
    } finally {
        this.disabled = false
    }
};
