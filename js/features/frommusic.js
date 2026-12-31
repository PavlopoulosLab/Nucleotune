'use strict';
// Music to sequence. Notes from a file, the piano or a line of text become letters, as many rows as there are tracks, and
// the letters are played back beside the tune they came from.
const TUNE_GRIDS = { 'One letter for each note': 0, 'One letter for each sixteenth': .25, 'One letter for each eighth': .5, 'One letter for each quarter': 1 },
    TUNE_STEPS = { .25: 'Sixteenth note', .5: 'Eighth note', 1: 'Quarter note' },
    TUNE_CODED = ' [music code]',
    TUNE_SAYS = [
        'Each note becomes the letter of the note map that is nearest, whatever its octave.',
        'Each note becomes the letter whose note is nearest, so high and low notes get different letters. A protein has 20 letters for this, DNA only four.',
        'Each letter stands for a step up or down, so the same tune gives the same sequence in every key. The first note has no letter.',
        'Each note is written with its pitch, its time and its length: 14 letters of DNA or RNA, or 8 amino acids. The music can be read back from the letters. Its loudness is not kept.'
    ],
    // Ode to Joy, from the Ninth Symphony of Beethoven (1824), with a simple bass. A number after a colon is a length in quarter notes.
    TUNE_EXAMPLE = {
        title: 'Ode to Joy',
        tempo: 120,
        parts: {
            Melody: [0, 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 E4:1.5 D4:.5 D4:2 E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4 D4:1.5 C4:.5 C4:2'],
            Bass: [32, 'C3:2 E3:2 G3:2 G2:2 C3:2 E3:2 G3:2 G2:2 C3:2 E3:2 G3:2 G2:2 C3:2 E3:2 G2:2 C3:2']
        }
    };
let tuneMusic = null,
    tuneOn = new Set(),
    tuneRows = [],
    tuneLetters = '',
    // Whether it was written with the note map of a tour.
    tuneToured = false,
    tuneCut = 0; // notes that found no room
const tuneName = 'My melody',
    tuneKind = () => ['DNA', 'RNA', 'Protein'].includes(val('tuneAlphabet')) ? val('tuneAlphabet') : kind,
    // The notes of the letters: those in use where the alphabet is the same, and those of the home note and the palette elsewhere.
    tuneMap = () => tuneKind() === kind ? map : notesFor(Array.from(SS.TUNE_LETTERS[tuneKind()])),
    tuneCoded = () => val('tuneWay') === SS.TUNE_WAYS[3],
    tuneGrid = () => $('tuneRhythm').disabled ? 0 : TUNE_GRIDS[val('tuneRhythm')],
    // A file can have more notes than a function takes arguments.
    tuneLeast = (notes, f) => notes.reduce((x, n) => Math.min(x, f(n)), Infinity),
    tuneMost = (notes, f) => notes.reduce((x, n) => Math.max(x, f(n)), -Infinity),
    asTrack = (name, notes, program = 0) => ({ name, program, drums: false, notes }),
    inOrder = numbers => numbers.map((p, i) => ({ at: i / 2, length: .5, p, v: .8 })),
    // The instrument of the Studio for a General MIDI program: the same one, or one of its family.
    programSound = n => {
        const list = Object.entries(voices).filter(([name]) => name !== 'Drums');
        return (list.find(([, x]) => x === n) ?? list.find(([, x]) => x >> 3 === n >> 3) ?? list[0])[0]
    },
    share = x => Math.round(100 * x) + '%';
const tuneFasta = () => tuneRows.map(r => '>' + r.name + '\n' + r.letters).join('\n');

function showTune() {
    $('tuneTake').disabled = !take.length;
    const none = !tuneLetters;
    for (const id of ['tuneLoad', 'tuneBiology', 'tuneAnalysis', 'tuneCopy', 'tuneHearNew']) $(id).disabled = none;
    $('tuneHearOld').disabled = !tuneMusic;
    $('tuneDecode').hidden = !rows.some(r => r.name.endsWith(TUNE_CODED));
    $('tuneRhythm').disabled = SS.TUNE_WAYS.indexOf(val('tuneWay')) > 1;
    $('tuneVoice').disabled = tuneCoded();
    $('tuneSays').textContent = TUNE_SAYS[SS.TUNE_WAYS.indexOf(val('tuneWay'))]
}
function showTuneTracks() {
    $('tuneTracks').hidden = !tuneMusic;
    if (!tuneMusic) return;
    $('tuneTitle').textContent = (tuneMusic.title || 'Music') + ', ' + tuneMusic.tempo + ' BPM';
    $('tuneList').innerHTML = tuneMusic.tracks.map((t, i) => {
        const low = tuneLeast(t.notes, n => n.p),
            high = tuneMost(t.notes, n => n.p);
        return '<label class="check"><input type="checkbox" data-tip="tuneTrack" data-track="' + i + '"' + (tuneOn.has(i) ? ' checked' : '') + '> <span><b>' + esc(t.name) + '</b><br>' + (t.drums ? 'Drums' : programSound(t.program)) + ', ' + t.notes.length + (t.notes.length === 1 ? ' note' : ' notes') + (t.drums ? '' : ', ' + pitch(low) + ' to ' + pitch(high)) + '</span></label>'
    }).join('');
    for (const box of $('tuneList').querySelectorAll('input')) box.onchange = () => {
        tuneOn[box.checked ? 'add' : 'delete'](+box.dataset.track);
        writeTune()
    }
}
// The letters of the chosen tracks, and the notes that these letters stand for.
function writeTune() {
    const tracks = tuneMusic ? tuneMusic.tracks.filter((_, i) => tuneOn.has(i)) : [];
    showTune();
    const way = val('tuneWay'),
        letters = SS.TUNE_LETTERS[tuneKind()],
        notesOf = t => tuneCoded() ? SS.oneVoice(t.notes, SS.TUNE_VOICES[2]) : SS.oneVoice(t.notes, val('tuneVoice')),
        parts = tracks.map(t => ({ t, notes: notesOf(t) })),
        from = Math.floor(Math.min(...parts.map(x => x.notes[0].at))),
        end = tuneMost(parts.flatMap(x => x.notes), n => n.at + n.length),
        grid = tuneGrid(),
        plan = { way, letters, map: tuneMap(), grid, from, steps: grid ? Math.min(20000, Math.max(1, Math.round((end - from) / grid))) : 0 };
    tuneRows = parts.map(({ t, notes }, i) => {
        // As many notes as fit, so that the code is not cut within a note.
        const fit = grid ? notes.filter(n => n.at < from + plan.steps * grid) : notes.slice(0, 20000),
            text = SS.lettersFromTrack(fit, { ...plan, room: 20000 }),
            back = SS.trackFromLetters(text, { ...plan, start: fit[0]?.p, each: fit.reduce((s, n) => s + n.length, 0) / fit.length }),
            used = tuneCoded() ? fit.slice(0, back.length) : fit,
            name = (tracks.length === 1 && tuneMusic.title ? tuneMusic.title : t.name).replace(/[\r\n>]/g, ' ').trim() || tuneName;
        return { name: name + (tracks.slice(0, i).some(x => x.name === t.name) ? ' ' + (i + 1) : '') + (tuneCoded() ? TUNE_CODED : ''), letters: text, notes: used, cut: notes.length - used.length, back, sound: programSound(t.program), score: SS.compareTunes(used, back) }
    });
    tuneCut = tuneRows.reduce((s, r) => s + r.cut, 0);
    tuneRows = tuneRows.filter(r => /[A-Z]/.test(r.letters));
    tuneLetters = tuneRows[0]?.letters ?? '';
    $('tuneOut').textContent = tuneLetters ? tuneFasta() : !tuneMusic || tuneOn.size ? 'No notes were found. Write note names, for example C4 E4 G4, open a file, or record something and press Use what I played.' : 'Choose a track.';
    showTune();
    showTuneCompare()
}
const tuneRoll = (list, name) => {
    const all = tuneRows.flatMap(r => [...r.notes, ...r.back]),
        start = tuneLeast(all, n => n.at),
        end = tuneMost(all, n => n.at + n.length),
        low = tuneLeast(all, n => n.p) - 1,
        high = tuneMost(all, n => n.p) + 1,
        x = t => 300 * (t - start) / (end - start || 1);
    return '<figure><figcaption>' + name + '</figcaption><svg viewBox="0 0 300 90" preserveAspectRatio="none" role="img" aria-label="Notes of ' + name + '">' + list.map((notes, i) => notes.slice(0, 2000).map(n => '<rect class="t' + i % 5 + '" x="' + x(n.at).toFixed(2) + '" y="' + (90 * (high - n.p) / (high - low + 1)).toFixed(2) + '" width="' + Math.max(.6, .92 * (x(n.at + n.length) - x(n.at))).toFixed(2) + '" height="' + Math.max(1.5, 90 / (high - low + 1)).toFixed(2) + '"/>').join('')).join('') + '</svg></figure>'
};
function showTuneCompare() {
    $('tuneCompare').hidden = !tuneRows.length;
    if (!tuneRows.length) return;
    $('tuneRolls').innerHTML = tuneRoll(tuneRows.map(r => r.notes), 'Original') + tuneRoll(tuneRows.map(r => r.back), 'From the sequence');
    $('tuneScores').innerHTML = table(['Track', 'Notes', 'Same note', 'Same note name', 'Same direction', 'Same rhythm'], tuneRows.map(r => [esc(r.name.replace(TUNE_CODED, '')), r.score.notes + (r.score.back === r.score.notes ? '' : ' → ' + r.score.back), share(r.score.pitch), share(r.score.name), share(r.score.contour), share(r.score.rhythm)]));
    $('tuneCut').textContent = tuneCut ? tuneCut.toLocaleString('en') + (tuneCut === 1 ? ' note was' : ' notes were') + ' left out, because a sequence holds 20,000 letters here.' : ''
}
// Takes the music that everything below works on.
function takeMusic(music, voice) {
    tuneMusic = music;
    // The melody and what goes with it. Drums have no pitch, so they wait to be chosen.
    const pitched = music.tracks.map((t, i) => t.drums ? -1 : i).filter(i => i >= 0);
    tuneOn = new Set((pitched.length ? pitched : [0]).slice(0, 8));
    if (voice) $('tuneVoice').value = voice;
    tuneToured = !!touring;
    showTuneTracks();
    writeTune()
}
function noTune() {
    tuneMusic = null;
    tuneOn = new Set();
    showTuneTracks();
    writeTune()
}
$('tuneMake').onclick = () => {
    const notes = SS.readNotes(val('tuneNotes'));
    notes.length ? takeMusic({ title: '', tempo: num('tempo'), tracks: [asTrack(tuneName, inOrder(notes))] }, SS.TUNE_VOICES[2]) : noTune()
};
$('tuneTake').onclick = () => {
    const played = [...take].sort((a, b) => a.at - b.at),
        quarter = { 'Half note': 2, 'Quarter note': 1, 'Eighth note': .5, 'Sixteenth note': .25, 'Eighth triplet': 1 / 3 }[val('step')] ?? .5;
    $('tuneNotes').value = played.map(n => pitch(n.p)).join(' ');
    takeMusic({ title: '', tempo: num('tempo'), tracks: [asTrack(tuneName, played.map(n => ({ at: n.at * quarter, length: (n.length ?? 1) * quarter, p: n.p, v: n.v ?? .8 })))] }, SS.TUNE_VOICES[2])
};
async function openMusic(file) {
    if (tooLarge(file, 'tuneFile')) return;
    try {
        const music = await SS.readMusic(await file.arrayBuffer());
        music.title ||= file.name.replace(/\.[^.]+$/, '').slice(0, 80);
        tab(21, true);
        takeMusic(music, SS.TUNE_VOICES[0]);
        tell('Read ' + music.tracks.length + (music.tracks.length === 1 ? ' track' : ' tracks') + ' of ' + music.title);
        return true
    } catch (e) {
        failedFile(file.name, e.message)
    }
}
$('tuneFile').onchange = function() {
    const file = this.files[0];
    this.value = '';
    if (file) return fileFor('tuneFile', file).then(read => read && openMusic(read.file)).catch(unread)
};
function exampleTune() {
    const read = text => {
        let at = 0;
        return text.split(' ').map(x => {
            const [name, length = '1'] = x.split(':'),
                n = { at, length: +length, p: SS.readNotes(name)[0], v: .8 };
            at += n.length;
            return n
        })
    };
    takeMusic({ title: TUNE_EXAMPLE.title, tempo: TUNE_EXAMPLE.tempo, tracks: Object.entries(TUNE_EXAMPLE.parts).map(([name, [program, text]]) => asTrack(name, read(text), program)) }, SS.TUNE_VOICES[0])
}
$('tuneExample').onclick = exampleTune;
for (const id of ['tuneAlphabet', 'tuneWay', 'tuneRhythm', 'tuneVoice']) $(id).onchange = () => tuneMusic ? writeTune() : showTune();

// Both are played by the instruments of the tracks, up to one minute.
const hearTune = which => {
    const beat = 60 / clamp(tuneMusic.tempo, 20, 400),
        start = tuneLeast(tuneRows.flatMap(r => r[which]), n => n.at);
    return playAside(tuneRows.flatMap(r => r[which].filter(n => (n.at - start) * beat < 60).map(n => ({ at: (n.at - start) * beat, sound: r.sound, p: n.p, l: Math.max(.08, n.length * beat * .95), v: .7 / Math.sqrt(tuneRows.length), pan: 0 }))))
};
$('tuneHearOld').onclick = () => hearTune('notes').catch(e => tell(e.message));
$('tuneHearNew').onclick = () => hearTune('back').catch(e => tell(e.message));
// Letters written with the code become music again, also in a file that was saved before.
$('tuneDecode').onclick = () => {
    const tracks = rows.filter(r => r.name.endsWith(TUNE_CODED)).map(r => asTrack(r.name.slice(0, -TUNE_CODED.length), SS.trackFromLetters(lettersOf(r), { way: SS.TUNE_WAYS[3], letters: SS.TUNE_LETTERS[kind] }).map(n => ({ ...n, v: .8 })))).filter(t => t.notes.length);
    if (!tracks.length) return tell('No music was found in these letters.');
    $('tuneWay').value = SS.TUNE_WAYS[3];
    takeMusic({ title: '', tempo: num('tempo'), tracks })
};

async function openTune(target) {
    if (!tuneLetters) return;
    // Leaving the tour first writes the tune with the visitor's own note map.
    if (touring) leaveHere();
    // The alignment, or its note map, may have changed since the tune was written.
    writeTune();
    if (tuneLetters) {
        const notes = tuneMap(),
            made = tuneRows,
            title = made.length === 1 ? made[0].name : tuneMusic.title || tuneName,
            long = Math.max(...made.map(r => r.letters.length)),
            grid = tuneGrid(),
            tempo = clamp(tuneMusic.tempo, 30, 320),
            alphabet = val('type');
        $('type').value = tuneKind();
        if (tuneCoded() || made.every(r => r.letters.length === long)) load(made.map(r => '>' + r.name + '\n' + r.letters.padEnd(long, '-')).join('\n'), title);
        else {
            // Tracks with different numbers of notes are lined up as sequences are.
            $('alignText').value = tuneFasta();
            const before = rows;
            if (await alignNow(false) !== true) {
                // Other data may have come meanwhile, with an alphabet of its own.
                if (rows === before) $('type').value = alphabet;
                return tell($('alignNote').textContent)
            }
        }
        // The tune is read from these notes, so they stay.
        map = { ...map, ...Object.fromEntries(Object.entries(notes).filter(([x]) => x in map)) };
        rows.forEach((r, i) => {
            if (tuneMusic.title && made[i]) r.sound = made[i].sound
        });
        if (tuneMusic.title) $('tempo').value = tempo;
        if (target && view !== target) setView(target);
        if (grid) $('step').value = TUNE_STEPS[grid];
        renderMap();
        mixer()
    }
    refresh()
}
for (const [id, target] of [['tuneLoad', 'music'], ['tuneBiology', 'science'], ['tuneAnalysis', 'stats']]) $(id).onclick = () => {
    const alphabet = val('type');
    if (!tuneLetters) return;
    return replacing('the sequences made from this music', () => openTune(target).catch(e => {
        $('type').value = alphabet;
        tell(e.message)
    }))
};
$('tuneCopy').onclick = () => tuneLetters && SS.download('melody-sequence.fasta', tuneFasta());
const refreshBeforeTune = refresh;
refresh = function() {
    refreshBeforeTune();
    showTune()
};
showTuneTracks();
