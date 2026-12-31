'use strict';
// Turns the alignment into a timed plan of notes.
const patterns = ['x', 'x.', '.x', 'x..', '!..x..x.'];

function timing() {
    if (bioID() >= 0) return {
        dt: 1 / num('bioSpeed'),
        ticks: 8,
        n: 4,
        d: 4
    };
    let [n, d] = val('meter').split('/').map(Number), unit = [2, 1, .5, .25, 1 / 3][$('step').selectedIndex], ticks = Math.max(1, Math.round(n * 4 / d / unit));
    return {
        ticks,
        dt: 60 / num('tempo') * n * 4 / d / ticks,
        n,
        d
    }
}
// In a profile every letter may stand at every position, so columns are neither variable nor conserved.
const test = (c, t) => profile && (t === 'Variable' || t === 'Conserved') ? true : t === 'Variable' ? c.variable : t === 'Conserved' ? c.conserved : t === 'SNV' ? c.v.length : t === 'Motif' ? c.motif : t === 'Low complexity' ? c.low : t === 'Gaps' || t === 'With gaps' ? c.n < rows.length : true;

// Listening modes that read bases together, so they need DNA or RNA.
const BASE_MODES = ['Codons', 'Helix stability'];
// What an amino acid adds to its note besides pitch.
const brightness = x => val('bright') === 'Residue size' ? SS.size(x) : undefined,
    accent = x => val('charge') === 'Louder' && 'DEKR'.includes(x) ? 1.45 : 1;
// How rough an uncertain letter sounds, or undefined for a plain note.
const roughness = x => val('rough') === 'Rough tone' ? SS.uncertain(x, kind)?.depth : undefined;
// How much of its loudness a column keeps when conservation is heard. Gaps count against it.
const agreement = c => val('consLoud') === 'Conservation' && (profile || rows.length > 1) ? .12 + .88 * SS.agreeing(c, rows.length, kind) ** 2 : 1;
// The new letter of a variant, spelled as the sequences are. In a protein U is selenocysteine.
const altLetter = x => kind === 'RNA' ? x.a.replace('T', 'U') : SS.asDna(x.a, kind);
const ownSound = id => instruments.includes(val(id)) ? val(id) : null;
// The MIDI number of a name such as C#4, or -1 for anything else.
const pitchNamed = name => {
    for (let n = LOWEST; n <= HIGHEST; n++) if (pitch(n) === name) return n;
    return -1
};
// For each column, the gap of the row it is in, { from, to }, or null. The ends of a row count only when asked for.
// A stop is no gap: it stays silent.
function gapRuns(seq, ends) {
    const out = Array(seq.length).fill(null),
        gap = x => x === '-' || x === '.';
    for (let i = 0; i < seq.length; i++) {
        if (!gap(seq[i])) continue;
        const run = { from: i, to: i };
        while (run.to + 1 < seq.length && gap(seq[run.to + 1])) run.to++;
        if (ends || run.from > 0 && run.to < seq.length - 1) out.fill(run, run.from, run.to + 1);
        i = run.to
    }
    return out
}
// How each letter is played: { p, l, v, sound }, with the length in times the usual one and `sound` null for the
// instrument of the row. Uncertain letters may be treated all alike.
function letterVoices() {
    const alike = val('unsureNote'),
        sound = ownSound('unsureSound');
    return Object.fromEntries(Object.keys(map).map(x => [x, SS.uncertain(x, kind) ?
        { p: alike === 'The note of each letter' ? map[x] : pitchNamed(alike), l: TIMES[val('unsureLong')] ?? lengths[x] ?? 1, v: num('unsureLoud') / 100, sound } :
        { p: map[x], l: lengths[x] ?? 1, v: 1, sound: null }]))
}
// The letters of a column of the logo that sound, with how loud, how late and how long.
const logoColumnNotes = i => SS.logoNotes(cols[i], kind, rows.length, { how: val('logoPlay'), few: $('logoFew').checked });
const drumFor = x => [36, 38, 42, 45, 46, 49, 37][x.charCodeAt(0) % 7];

const STOP_CUES = { TGA: 49, TAA: 52, TAG: 53 },
    FRAME_VOICES = ['Piano', 'Guitar', 'Organ'];
// A stop codon turns its reading frame off, and a start codon turns it on again (after Temple, 2017).
function muteFrames(units) {
    const how = val('frameStop');
    if (how === 'Keep playing') return units;
    let quiet = how === 'Silent until the first start codon' ? Infinity : 0;
    return units.map(u => {
        const starts = u.codon === 'ATG';
        if (starts && how !== 'Silent for 10 codons') quiet = 0;
        const silent = quiet > 0;
        if (quiet) quiet--;
        if (u.aa === '*' && !silent) quiet = how === 'Silent for 10 codons' ? 10 : Infinity;
        // The cues sound whether or not the frame does, as in the original.
        return { ...u, silent, cue: starts ? 40 : u.aa === '*' ? STOP_CUES[u.codon] ?? 49 : null }
    })
}

// One entry per codon or base step of a row, by the column where it starts.
function baseUnits(seq, mode) {
    const frames = mode === 'Codons' ? val('frame') === 'All three' ? [0, 1, 2] : [+val('frame') - 1] : null,
        units = frames ? frames.flatMap(f => muteFrames(SS.codons(seq, f)).map(u => ({ ...u, voice: val('frameVoices') === 'Piano, guitar and organ' ? FRAME_VOICES[f] : null, pan: frames.length > 1 ? [-.8, 0, .8][f] : null }))) : SS.helixSteps(seq, kind);
    return new Map(units.map(u => [u.i, u]))
}

// A rare codon is held up to three times as long as the commonest codon of the same amino acid.
const hold = (use, codon) => use && codon ? 1 + 2 * (1 - (use[codon.replace(/U/g, 'T')] ?? 1)) : 1;

// Outside Arranged every row sounds at once, so each is played softer the more of them are heard. Set with every new plan.
let crowd = 1;

function prepare() {
    try {
        makePlan()
    } finally {
        readings = null
    }
}
// The seven steps that chords are built on: those of the minor or of the major scale, whichever the palette is closer to.
function chordSteps(palette) {
    const sc = scales[palette];
    // Hijaz and Bhairav make their chords of their own notes: their major and minor chords do not fit them.
    if (['Hijaz', 'Bhairav'].includes(palette)) return sc;
    return sc.includes(3) && !sc.includes(4) || palette === 'Blues' ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]
}
// What stands after the root in the name of a chord, from its third and fifth in semitones.
// Bhairav has chords with a flattened fifth.
const chordKind = (third, fifth) => third === 3 ? fifth === 6 ? 'dim' : 'm' : (third === 2 ? 'sus2' : '') + (fifth === 6 ? '(b5)' : third === 4 && fifth === 8 ? 'aug' : '');
const OWN_CHORDS = 'Your own chords',
    // The chords written by hand. Where none can be read, the home chord.
    ownChords = () => {
        const { chords } = SS.readChords($('ownChords')?.value ?? '');
        return chords.length ? chords : SS.readChords(names[names.indexOf(val('key'))] + chordKind(...(di => [di[2], di[4]])(chordSteps(val('scale'))))).chords
    };
// The chords of a chord journey in the present key: [{ root, name }], the root from 0 to 11.
function journeyChords(palette, journey) {
    if (journey === OWN_CHORDS) return ownChords().map(({ root, name }) => ({ root, name }));
    const di = chordSteps(palette),
        key = names.indexOf(val('key')),
        at = x => key + di[x % 7] + 12 * Math.floor(x / 7);
    return Array.from(progressions[Array.from($('prog').options).findIndex(o => o.value === journey)], z => {
        const y = +z - 1,
            root = at(y) % 12;
        return { root, name: names[root] + chordKind(at(y + 2) - at(y), at(y + 4) - at(y)) }
    })
}
// Set in js/features/owntracks.js: { pitch, loud, long, sound, pan, rough } for the note of a row in a column, each only
// where a value is there and assigned to it, or null. Direct and Differences ask for it, Arranged does not.
let ownValues = () => null,
    // Set in js/features/song.js: for each bar { kind, from, who, loud, chords }, or null without a song form.
    songBars = () => null,
    // Set in js/features/versions.js: puts the notes of locked parts back into a new plan.
    keepParts = () => {};
// How the chords, the arpeggio and the song form stand until they are used. A link says only what differs.
const SONG_REST = {
    ownChords: '', arp: 'Off', arpRate: 'Eighth notes', arpOct: 1, arpLong: 90, arpOwn: '1 3 2 3', arpUnder: false,
    songOn: false, songText: 'Intro 2, Verse 4, Chorus 4, Verse 4, Chorus 4, Outro 2',
    ...Object.fromEntries(['Lead and chords', 'Without drums', 'Everyone', 'Lead only', 'Without drums'].flatMap((who, i) => [['songWho' + i, who], ['songLoud' + i, ['Soft', 'As set', 'Strong', 'Soft', 'Soft'][i]], ['songChords' + i, '']]))
};
const ARP_RATES = { 'Quarter notes': 1, 'Eighth notes': 2, 'Eighth triplets': 3, 'Sixteenth notes': 4 },
    // Who plays in a section of a song: the rows that lead, the other rows, chords, bass, drums.
    SONG_PLAYERS = {
        'Everyone': [1, 1, 1, 1, 1], 'Without drums': [1, 1, 1, 1, 0], 'Lead and chords': [1, 0, 1, 0, 0], 'Lead only': [1, 0, 0, 0, 0], 'Band only': [0, 0, 1, 1, 1], 'Rows only': [1, 1, 0, 0, 0]
    };
function makePlan() {
    bioCompute();
    const themeOf = globalThis.motifNotes?.();
    if (kind === 'Protein' && BASE_MODES.includes(val('mode'))) $('mode').value = 'Direct';
    for (const o of $('mode').options)
        if (BASE_MODES.includes(o.value)) o.disabled = kind === 'Protein';
    for (const o of $('site').options) if (['Variable', 'Conserved'].includes(o.value)) o.disabled = !!profile;
    let studyID = bioID();
    let {
        ticks,
        dt,
        n,
        d
    } = timing(), beat = val('beat'), mode = val('mode'), arr = mode === 'Arranged', sc = scales[val('scale')], di = chordSteps(val('scale')), root = 48 + names.indexOf(val('key')), prog = progressions[$('prog').selectedIndex], len = B - A + 1, solo = rows.some(x => x.solo), seed = num('seed'), pattern = patterns[$('mask').selectedIndex] || val('custom').replace(/[^x!.]/gi, '').toLowerCase() || 'x', phrase = ticks * num('phrase'), swing = num('swing') / 200, hum = num('human') / 1000, density = num('density') / 100, gate = num('sustain') / 100, oct = 12 * num('oct'), form = val('form'), threshold = num('random') / 100, breath = num('breath'), drop = num('drop'), site = val('site'), lc = val('lcMode'), rare = num('rare'), common = num('common'), alone = bandAlone(), back = [0, 1, 2].map(j => [val('sound' + j), $('bandMute' + j).checked || alone && !$('bandSolo' + j).checked ? 0 : num('back' + j) / 100, num('bandPan' + j) / 100]), bell = num('accent') / 100, refStep = REF_EVERY[val('refTone')], refEvery = refStep < 0 ? ticks : refStep, use = CODON_USE[val('codonUse')];
    // The chords of the motifs, when they choose the chords: read once for the whole plan.
    const motifChord = arr ? globalThis.motifChords?.() : null;
    manual = val('stops').split(',').map(s => s.trim().split('-').map(Number)).filter(a => a[0] > 0);
    plan = [];
    let ct = 0;

    function degree(x) {
        return root + di[x % 7] + 12 * Math.floor(x / 7)
    }
    const lastBar = Math.floor((len - 1) / ticks),
        song = arr ? songBars(lastBar + 1) : null,
        chordOf = b => (form === 'Build & resolve' || song?.[b]?.kind === 'Outro') && b === lastBar && b > 1 ? 0 : +prog[b % prog.length] - 1,
        own = arr && val('prog') === OWN_CHORDS ? ownChords() : null,
        // The chord of a column: that of its motif, of its section, of the list written by hand, or of the chord journey.
        chordIn = j => {
            const bar = j / ticks,
                b = Math.floor(bar),
                section = song?.[b],
                motif = motifChord?.get(A + j)?.degree,
                written = motif !== undefined ? null : section?.chords ? SS.chordAt(section.chords, bar - section.from) : own && SS.chordAt(own, bar);
            if (written) return { notes: written.steps.map(x => 48 + written.root + x), name: written.name, written };
            const ch = motif ?? chordOf(b),
                notes = [degree(ch), degree(ch + 2), degree(ch + 4)];
            return { notes, name: names[notes[0] % 12] + chordKind(notes[1] - notes[0], notes[2] - notes[0]) }
        },
        arp = arr && val('arp') !== 'Off' ? { pattern: val('arp'), octaves: num('arpOct'), steps: val('arpOwn'), perBar: n * 4 / d * ARP_RATES[val('arpRate')], long: num('arpLong') / 100 } : null,
        chordsUnder = !arp || $('arpUnder').checked;
    const inShare = x => (counts[x] || 0) * 100 / (total || 1) >= rare && (counts[x] || 0) * 100 / (total || 1) <= common,
        voices = letterVoices(),
        allowed = x => !gap(x) && voices[x]?.p >= 0 && inShare(x);
    // A gap may have a note of its own. `runs` says where the gaps of a row begin and end.
    const gapPitch = pitchNamed(val('gapNote')),
        wholeGap = val('gapLong') === 'The whole gap',
        gapVoice = { p: gapPitch, l: TIMES[val('gapLong')] ?? 1, v: num('gapLoud') / 100, sound: ownSound('gapSound') },
        runs = gapPitch < 0 ? null : rows.map(r => gapRuns(r.seq, val('gapEnds') === 'Like other gaps')),
        // When a column of the plan starts. The end of the plan does not swing.
        wholeEnd = j => (j + (j % 2 && j < len ? swing : 0)) * dt,
        // The last column of the long note that has begun for a gap, by row.
        begun = new Map;
    let selected = rows.map((r, j) => [r, j]).filter(([r]) => !r.mute && (!solo || r.solo) && r.level);
    crowd = arr ? 1 : Math.sqrt(Math.max(1, selected.length / 2));
    const baseMode = BASE_MODES.includes(mode),
        units = baseMode && selected.map(([r]) => baseUnits(r.seq, mode)),
        residueNotes = mode === 'Codons' && notesFor(SS.NOTE_ORDERS.Protein['Water affinity']);
    // No control changes until the notes are made.
    readings = new Map;
    for (let i = A; i <= B; i++) {
        let j = i - A,
            c = cols[i],
            b = Math.floor(j / ticks),
            s = j % ticks,
            phase = s / ticks,
            turn = Math.floor(j / phrase),
            section = song?.[b],
            [leads, others, ...players] = SONG_PLAYERS[section?.who] ?? SONG_PLAYERS.Everyone;
        let { notes: chord, name, written } = chordIn(j),
            t = (j + (j % 2 ? swing : 0)) * dt,
            du = dt * (1 + (j % 2 ? -swing : swing)),
            a = [],
            tag = pattern[j % pattern.length],
            rest = tag === '.' || j % phrase >= phrase - Math.min(phrase, breath) || drop && b % drop === drop - 1 || manual.some(([l, h]) => i + 1 >= l && i + 1 <= (h || l)) || rnd(i * 373 + seed) < threshold || !test(c, site) || lc === 'Mute regions' && c.low || lc === 'Only regions' && !c.low;
        plan.push({
            t,
            a,
            name: arr ? name : '',
            rest
        });
        if (rest) continue;

        // The strip of the mixing desk that the next notes belong to.
        let lane;
        function add(sound, p, l, v, pan, src, bright, rough, held, late = 0) {
            if (!v || alone && typeof lane === 'number' && !rows[lane].solo) return;
            let at = Math.max(0, t + late * dt + hum * (rnd(seed + ct * 121) - .5));
            a.push({
                sound,
                p: clamp(Math.round(p), 12, 119),
                l: Math.max(.025, l),
                v: v * (section?.loud ?? 1) * (tag === '!' ? 1.18 : 1) * (c.low && lc === 'Soften regions' ? .3 : 1),
                pan,
                src,
                at,
                i,
                ...held ? { held } : {},
                ...late ? { late } : {},
                ...lane === undefined ? {} : { ch: lane },
                ...bright === undefined || sound === 'Drums' ? {} : { bright },
                ...rough === undefined || sound === 'Drums' ? {} : { rough }
            });
            ct++;
            if (ct > 510000) throw Error('Too many notes. Select a smaller range or reduce active tracks.')
        }
        // A steady note to judge the letters against. The arranged band has a bass of its own, so it needs none.
        if (refEvery && !arr && j % refEvery === 0) add('Organ', root - 12, Math.min(du * 2, dt * 2), .22, 0, 'Reference');
        if (bell && c.v.length) add('Bells', 88, .16, bell * .5, 0, 'Marker');
        for (const p of knownMarks(i)) add('Bells', p, .3, .4, 0, 'Marker');
        const theme = themeOf?.(i);
        if (theme) add(theme.sound, theme.p, du, theme.v, 0, 'Motif');
        if (studyID >= 0) {
            researchNotes(c, studyID, selected, add, du);
            continue
        }
        if (baseMode) {
            selected.forEach(([r, k], j) => {
                lane = k;
                const u = units[j].get(i),
                    v = r.level / 100 / crowd,
                    shift = oct + 12 * r.octave,
                    pan = u?.pan ?? r.pan / 100;
                if (!u || !Array.from(u.codon ?? u.step).every(x => inShare(kind === 'RNA' && x === 'T' ? 'U' : x))) return;
                if (u.cue) add('Drums', u.cue, .13, v * .8, 0, u.aa === '*' ? 'Stop codon' : 'Start codon');
                if (u.silent || u.cue && u.aa === '*') return;
                if (mode === 'Helix stability') {
                    if (u.strength !== null) add(r.sound, r.sound === 'Drums' ? drumFor(u.step) : 48 + 24 * u.strength + shift, du * gate, v, pan, 'Step ' + u.step)
                } else if (u.aa === '*') add('Drums', 37, .13, v, pan, 'Stop codon');
                else if (u.aa) add(u.voice ?? r.sound, !u.voice && r.sound === 'Drums' ? drumFor(u.aa) : residueNotes[u.aa] + shift, 3 * du * gate * hold(use, u.codon), v * accent(u.aa), pan, 'Codon ' + u.aa, brightness(u.aa))
            });
            continue
        }
        if (['Consensus', 'Entropy', 'Imported SNVs'].includes(mode)) {
            let r = selected[0]?.[0];
            if (!r) continue;
            lane = selected[0][1];
            let list = mode === 'Imported SNVs' ? c.v.map(altLetter) : [c.top];
            for (let x of list)
                if (allowed(x)) {
                    const { p, l, v, sound } = voices[x],
                        heard = sound ?? r.sound;
                    add(heard, heard === 'Drums' ? [36, 38, 42, 45][x.charCodeAt(0) % 4] : (mode === 'Entropy' ? 60 + Math.round(c.h * 6) : p) + oct + 12 * r.octave, du * gate * l, v * r.level / 100 * (kind === 'Protein' && mode === 'Consensus' ? accent(x) : 1), r.pan / 100, mode, kind === 'Protein' && mode === 'Consensus' ? brightness(x) : undefined, mode === 'Consensus' ? roughness(x) : undefined);
                }
            continue
        }
        if (mode === 'Sequence logo') {
            const r = selected[0]?.[0];
            if (!r) continue;
            lane = selected[0][1];
            const letters = logoColumnNotes(i),
                mixed = $('logoClear').checked ? 1 - letters.reduce((s, x) => s + x.loud, 0) * rows.length / (c.n || 1) : 0;
            for (const { letter: x, loud, late, long } of letters) if (allowed(x)) {
                const { p, l, v, sound } = voices[x],
                    heard = sound ?? r.sound,
                    rough = Math.max(roughness(x) ?? 0, mixed > .01 ? mixed * .7 : 0);
                add(heard, heard === 'Drums' ? drumFor(x) : p + oct + 12 * r.octave, du * gate * l * long, v * loud * r.level / 100 * (kind === 'Protein' ? accent(x) : 1), r.pan / 100, mode, kind === 'Protein' ? brightness(x) : undefined, rough || undefined, undefined, late)
            }
            continue
        }
        let main = 0;
        // Without a row in the role Lead, the first row leads.
        const leadRow = selected.some(([r]) => r.role === 'Lead') ? -1 : selected[0]?.[1];
        const fold = foldNote(i);
        for (const [place, [r, k]] of selected.entries()) {
            lane = k;
            let x = r.seq[i];
            const run = gap(x) ? runs?.[k][i] : null,
                whole = run && wholeGap;
            if (!run && !allowed(x) || mode === 'Differences' && (gap(c.ref) || x === c.ref) || whole && i <= (begun.get(k) ?? -1)) continue;
            let end = run ? Math.min(run.to, B) : i;
            // Where the reference has a gap too, nothing differs, so the note ends there.
            if (whole && mode === 'Differences') for (end = i; end < Math.min(run.to, B) && !gap(cols[end + 1].ref);) end++;
            const voice = run ? gapVoice : voices[x],
                heard = voice.sound ?? r.sound;
            let p = voice.p,
                l = whole ? wholeEnd(end + 1 - A) - t : du * gate * voice.l,
                v = r.level / 100 * voice.v,
                role = r.role;
            if (arr) {
                let lead = role === 'Lead',
                    chance = rnd(seed + 333 * j + k * 713);
                if (form === 'Trade phrases' && turn % 2 && ['Lead', 'Answer'].includes(role)) {
                    lead = !lead;
                    role = lead ? 'Lead' : 'Answer'
                }
                if (!solo && form === 'Build & resolve' && b === 0 && place > 1) continue;
                if (!solo && !(role === 'Lead' || leadRow === k ? leads : others)) continue;
                // One note for a whole gap has a single place to begin, so neither chance nor the part of the row takes it away.
                if (whole) role = '';
                else if (!solo && main >= 4 || chance >= density * (lead ? 1 : .86)) continue;
                if (role === 'Answer' && phase < .5 || role === 'Anchor' && s % Math.max(1, Math.round(ticks / 2)) || role === 'Pulse' && s % 2 === 0 || role === 'Sustain' && s !== 0 || role === 'Spark' && s % 4 !== 3) continue;
                p = 60 + (p - 60 + 120) % 12;
                if (s === 0 || !lead || phase === .5) {
                    let candidates = chord.flatMap(y => [y - 12, y, y + 12, y + 24]);
                    p = candidates.reduce((x, y) => Math.abs(y - p) < Math.abs(x - p) ? y : x)
                }
                if (role === 'Anchor') {
                    p = chord[0] - 12;
                    l *= 1.6
                }
                if (role === 'Sustain') l *= Math.min(4, ticks);
                if (role === 'Spark') p += 12;
                if (role === 'Pulse') l *= .48;
                v *= lead ? 1 : .68;
                main++
            }
            if (whole) begun.set(k, end);
            const effect = run ? null : knownRoughness(k, i),
                // What the visitor's own values do to this note, or null.
                own = arr || run ? null : ownValues(k, i);
            if (fold && !whole) {
                l *= fold.length;
                v *= fold.level
            }
            v /= crowd;
            const shaped = arr || run ? null : shapePitch(k, i);
            if (own) {
                l *= own.long ?? 1;
                v *= own.loud ?? 1
            }
            const voiced = own?.sound ?? heard;
            add(voiced, voiced === 'Drums' ? drumFor(x) : own?.pitch != null ? own.pitch + oct + 12 * r.octave : shaped ?? p + oct + 12 * r.octave, l, (run ? v : (kind === 'Protein' ? v * accent(x) : v) * shapeLoudness(k, i) * knownLoudness(i)) * agreement(c), own?.pan ?? r.pan / 100, 'Row ' + (k + 1), kind === 'Protein' && !run ? brightness(x) : undefined, run ? undefined : own?.rough ?? (effect === null ? shapeRoughness(k, i) : effect), whole)
        }
        if (!arr || form === 'Rows only' || solo && !alone || !c.n) continue;
        // A chord that lasts less than a bar ends where the next one begins, and is struck where it begins.
        let until = Infinity;
        if (written && (own ?? section.chords ?? []).concat(section?.chords ?? []).some(x => x.bars % 1))
            for (until = 1; until < ticks && j + until < len && chordIn(j + until).written === written;) until++;
        const turns = until < Infinity && s > 0 && chordIn(j - 1).written !== written,
            playedBy = part => players[part] && (part || chordsUnder);
        if (arp && players[0]) {
            lane = 'band0';
            for (const { k, late } of SS.arpSteps(s, ticks, arp.perBar)) {
                const p = SS.arpNote(chord, k, { ...arp, seed: seed + b * 31 });
                if (p !== null) add(back[0][0], p + oct, dt * ticks / arp.perBar * arp.long, back[0][1] * .55, back[0][2], 'Harmony', undefined, undefined, undefined, late)
            }
        }
        // The later styles have their rhythms in js/data/rhythms.js.
        if (Object.hasOwn(RHYTHMS, beat)) {
            const rhythm = RHYTHMS[beat],
                quarters = n * 4 / d,
                // After the last bar the piece ends, or begins again.
                soon = b === lastBar ? 0 : b + 1,
                next = chordIn(soon * ticks).notes[0],
                notes = rhythmNotes(rhythm, { bar: b, s, perBar: ticks, quarters, chord, next });
            if (turns && !notes.some(x => x.part === 0)) for (const p of chord) notes.push({ part: 0, p: p + 12 * (rhythm.up ?? 0), steps: rhythm.steps * quarters, v: 1 });
            if (rhythm.opens && j && j % phrase === 0) notes.push({ part: 2, p: rhythm.opens, v: DRUM_TOUCH[rhythm.opens] });
            for (const { part, p, steps, v } of notes) {
                if (part === 2 && form === 'Build & resolve' && b === 0 && s) continue;
                if (!playedBy(part)) continue;
                lane = 'band' + part;
                add(part === 2 ? 'Drums' : back[part][0], part === 2 ? p : p + oct, part === 2 ? .13 : Math.min(dt * ticks / quarters / rhythm.steps * steps * .9, part ? Infinity : until * dt), v * back[part][1] * [.4, .9, 1][part], back[part][2], ['Harmony', 'Bass', 'Kit'][part])
            }
            continue
        }
        let u = Math.floor(phase * 8),
            // A part of the bar that takes several columns is struck once.
            eighth = k => Math.floor(k * n * 8 / d / ticks + 1e-6),
            fresh = u !== Math.floor((s - 1) / ticks * 8),
            counted = eighth(s) !== eighth(s - 1),
            off = s % 2 === 1,
            // An offbeat is the second eighth of a beat. A column longer than an eighth cannot show them, so there every other column is one.
            between = n * 8 / d > ticks ? off : counted && eighth(s) % 2 === 1,
            reg = beat === 'Reggae',
            slow = ['Ambient', 'Chamber'].includes(beat),
            house = beat === 'House',
            light = form === 'Build & resolve' && b === 0;
        let hit = reg || house ? between : slow ? s === 0 : s % 4 === 0;
        lane = 'band0';
        if ((hit || turns) && playedBy(0))
            for (let y of chord) add(back[0][0], y + oct, slow ? Math.min(dt * ticks * .88, until * dt) : reg || house ? dt * .35 : dt * 1.35, back[0][1] * .4, back[0][2], 'Harmony');
        lane = 'band1';
        if (playedBy(1) && (s === 0 || (!slow && (house ? between : fresh && (reg ? [3, 4, 7] : [4]).includes(u))))) add(back[1][0], chord[!house && (u === 4 || u === 3) ? 2 : 0] - 12 + oct, dt * (s === 0 ? 1.75 : .86), back[1][1] * .9, back[1][2], 'Bass');
        lane = 'band2';
        let drum = (p, v) => add('Drums', p, .13, v * back[2][1], back[2][2], 'Kit');
        if (playedBy(2) && (!light || s === 0)) {
            if (reg ? fresh && u === 4 : house ? counted && eighth(s) % 2 === 0 : s === 0 || fresh && u === 4) drum(36, 1.15);
            if (fresh && (reg ? [4] : [2, 6]).includes(u)) drum(reg ? 37 : 38, .77);
            // The open hat of house is on every offbeat.
            if (house) drum(between ? 46 : 42, between ? .39 : .22);
            else if (!slow && (off || beat === 'Lo-fi')) drum(s === ticks - 1 && b % 2 ? 46 : 42, off ? .39 : .22);
            if (j % phrase === phrase - 2) drum(45, .69)
        }
    }
    readings = null;
    keepParts();
    // What the visitor recorded, kept in columns of the alignment so that it follows the tempo. A track with Solo is heard alone.
    if (tracksAlone()) for (const x of plan) x.a = [];
    for (const n of takeHeard()) {
        const i = Math.floor(n.at);
        if (i < A || i > B) continue;
        const { level, pan, sound } = trackOf(n);
        // As with a row, nothing is left of it at level 0.
        if (!level) continue;
        plan[i - A].a.push({ sound: sound ?? n.sound, p: n.p, l: Math.max(.025, n.length * dt), v: n.v * .8 * level / 100, pan: pan / 100, src: trackName(n.track), at: (n.at - A) * dt, i })
    }
    afterPlan();
    // Counted at the end, because the Note editor can move a note out of the range.
    ct = plan.reduce((sum, x) => sum + x.a.length, 0);
    $('length').textContent = len + (len === 1 ? ' column · ' : ' columns · ') + (len * dt).toFixed(1) + ' s · ' + ct.toLocaleString() + (ct === 1 ? ' event' : ' events');
    $('patternHint').textContent = ticks + (ticks === 1 ? ' column' : ' columns') + ' per bar · ' + (dt * 1000).toFixed(0) + ' ms per column before swing. Column durations fit the chosen meter.';
    $('pattern').innerHTML = Array.from({
        length: Math.min(ticks, 32)
    }, (_, i) => '<button ' + act('beat', i) + ' class="' + (pattern[i % pattern.length] === '.' ? '' : 'sel') + '">' + (i + 1) + ' ' + pattern[i % pattern.length] + '</button>').join('');
    $('musicHelp').textContent = mode === 'Arranged' ? 'Chord order · ' + journeyChords(val('scale'), val('prog')).map(c => c.name).join('  →  ') + '. Click beat buttons under Rhythm and rests to insert rests.' : 'The band is off in this mode. Row notes follow the mapping rules in Help.';
}

// Notes changed or added in the Note editor (js/core/noteedits.js), and what puts them into a new plan. Replaced, never changed.
let edits = { changed: [], added: [] },
    afterPlan = () => 0;
// What the visitor played along: [{ at, length, p, v, sound, track }], in columns. Replaced, never changed. Notes of the
// first track carry no `track`. `takeTracks` holds how each track is heard: { sound, level, pan, mute, solo }.
let take = [],
    takeTracks = [];
const TRACKS_MOST = 8,
    TRACK_REST = { level: 100, pan: 0, mute: false, solo: false },
    trackOf = n => takeTracks[n.track ?? 0] ?? TRACK_REST,
    // The part a recorded note belongs to: You, You 2, You 3 and so on.
    trackName = (track = 0) => track ? 'You ' + (track + 1) : 'You',
    isTake = src => /^You( \d)?$/.test(src),
    musicFront = () => soundOf(view) === 'music' && !sounds.beforePair,
    othersAlone = () => rows.some(r => r.solo) || bandAlone(),
    tracksSolo = () => musicFront() && take.some(n => trackOf(n).solo && !trackOf(n).mute),
    // Recorded tracks with Solo silence the rows and the band, unless one of those has Solo too.
    tracksAlone = () => tracksSolo() && !othersAlone(),
    // The tracks rest while another part has Solo, and while two sequences are compared.
    takeSounds = () => tracksSolo() || musicFront() && !othersAlone(),
    takeHeard = () => {
        const alone = tracksSolo();
        return takeSounds() ? take.filter(n => !trackOf(n).mute && (!alone || trackOf(n).solo)) : []
    };
const safeTake = list => (Array.isArray(list) ? list : []).filter(n => n && Number.isFinite(n.at) && n.at >= 0 && n.at < L && n.length > 0 && n.length <= 64 && Number.isInteger(n.p) && n.p >= 12 && n.p <= 119 && n.v > 0 && n.v <= 1 && n.sound !== 'Drums' && instruments.includes(n.sound)).slice(0, 5000).map(({ at, length, p, v, sound, track }) => ({ at, length, p, v, sound, ...Number.isInteger(track) && track > 0 && track < TRACKS_MOST ? { track } : {} }));

function toggleBeat(i) {
    let pat = patterns[$('mask').selectedIndex] || val('custom').replace(/[^x!.]/gi, '').toLowerCase() || 'x',
        a = Array.from({
            length: timing().ticks
        }, (_, j) => pat[j % pat.length]);
    a[i] = a[i] === '.' ? 'x' : '.';
    $('mask').value = 'Custom pattern';
    $('custom').value = a.join('');
    refresh()
}
