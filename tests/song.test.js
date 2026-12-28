// Your own chords, arpeggios, the form of a song, recordings on tracks, and versions with locked parts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import '../js/core/song.js';

const { SS } = globalThis;

/* reading */
test('chords are read as musicians write them, with a length in bars', () => {
    const { chords, unread } = SS.readChords('Am | F, C G7:2 Bbmaj7 F#m7:1/2 Dsus4');
    assert.deepEqual(unread, []);
    assert.deepEqual(chords.map(c => [c.name, c.root, c.bars]), [['Am', 9, 1], ['F', 5, 1], ['C', 0, 1], ['G7', 7, 2], ['Bbmaj7', 10, 1], ['F#m7', 6, .5], ['Dsus4', 2, 1]]);
    assert.deepEqual(chords[0].steps, [0, 3, 7]);
    assert.deepEqual(chords[3].steps, [0, 4, 7, 10]);
    assert.deepEqual(SS.readChords('C Hm x9 G:0 D:99').unread, ['Hm', 'x9', 'G:0', 'D:99']);
    assert.deepEqual(SS.readChords('  '), { chords: [], unread: [] })
});

test('the chord of a moment follows the lengths, and the list begins again at its end', () => {
    const { chords } = SS.readChords('C:2 F G:1/2 Am:1/2'), at = bar => SS.chordAt(chords, bar).name;
    assert.deepEqual([0, 1, 1.9, 2, 3, 3.49, 3.5, 4, 7.6].map(at), ['C', 'C', 'C', 'F', 'G', 'G', 'Am', 'C', 'Am'])
});

test('chords move with the home note and keep their kind and length', () => {
    assert.equal(SS.moveChords('Am F:2 | C G7:1/2', 2), 'Bm G:2 | D A7:1/2');
    assert.equal(SS.moveChords('Bbm nonsense', -1), 'Am nonsense');
    assert.equal(SS.moveChords('C', 12), 'C')
});

test('arpeggios go through the notes of the chord in the chosen order', () => {
    const c = [48, 52, 55], run = (pattern, more = {}, n = 8) => Array.from({ length: n }, (_, k) => SS.arpNote(c, k, { pattern, octaves: 1, ...more }));
    assert.deepEqual(run('Up', {}, 4), [48, 52, 55, 48]);
    assert.deepEqual(run('Down', {}, 4), [55, 52, 48, 55]);
    assert.deepEqual(run('Up and down', {}, 5), [48, 52, 55, 52, 48]);
    assert.deepEqual(run('Up', { octaves: 2 }, 7), [48, 52, 55, 60, 64, 67, 48]);
    assert.deepEqual(run('Outside in', { octaves: 2 }, 6), [48, 67, 52, 64, 55, 60]);
    assert.deepEqual(run('Low note between', {}, 5), [48, 52, 48, 55, 48]);
    assert.deepEqual(run('Your own steps', { steps: '1 3 - 5 2' }, 6), [48, 55, null, 64, 52, 48], 'a step past the chord goes on an octave higher');
    const random = run('Random', { seed: 7 }, 40);
    assert.deepEqual(random, run('Random', { seed: 7 }, 40));
    assert.notDeepEqual(random, run('Random', { seed: 8 }, 40));
    assert.ok(random.every((p, k) => c.includes(p) && p !== random[k - 1]), 'no note twice in a row')
});

test('every step of an arpeggio belongs to the column in which it begins', () => {
    assert.deepEqual(SS.arpSteps(0, 8, 16), [{ k: 0, late: 0 }, { k: 1, late: .5 }]);
    assert.deepEqual(SS.arpSteps(1, 8, 4), []);
    const all = Array.from({ length: 8 }, (_, s) => SS.arpSteps(s, 8, 12)).flat();
    assert.deepEqual(all.map(x => x.k), [...Array(12).keys()])
});

test('the form of a song is read, fitted to the bars there are, and suggested from the conservation', () => {
    const read = SS.readSong('Intro 2, verse 8; Chorus, Solo 4, Outro 2');
    assert.deepEqual(read.parts, [{ kind: 'Intro', bars: 2 }, { kind: 'Verse', bars: 8 }, { kind: 'Chorus', bars: 4 }, { kind: 'Outro', bars: 2 }]);
    assert.deepEqual(read.unread, ['Solo 4']);
    assert.equal(SS.writeSong(read.parts), 'Intro 2, Verse 8, Chorus 4, Outro 2');
    const fit = SS.fitSong(read.parts, 37);
    assert.equal(fit.reduce((n, p) => n + p.bars, 0), 37);
    assert.ok(fit.every(p => p.bars >= 1) && fit[1].bars > fit[2].bars);
    assert.equal(SS.fitSong(read.parts, 3).length, 3, 'fewer bars than sections: the first ones stay');
    const at = SS.songBars(read.parts, 20);
    assert.deepEqual([at[0].kind, at[2].kind, at[2].from, at[9].kind, at[10].kind, at[14].kind, at[19].kind, at[19].from], ['Intro', 'Verse', 2, 'Verse', 'Chorus', 'Outro', 'Outro', 14], 'the last section lasts to the end');
    // Bars 8 to 11 agree the most.
    const song = SS.suggestSong(Array.from({ length: 20 }, (_, b) => b >= 8 && b < 12 ? 1 : b >= 12 && b < 16 ? .1 : .5), 4),
        kinds = SS.songBars(song, 20).map(x => x.kind);
    assert.deepEqual([kinds[0], kinds[8], kinds[11], kinds[19]], ['Intro', 'Chorus', 'Chorus', 'Outro']);
    assert.equal(kinds.length, 20);
    assert.ok(SS.suggestSong(Array(24).fill(1), 4).some(p => p.kind === 'Chorus'), 'where all bars are alike, verse and chorus take turns');
    assert.deepEqual(SS.suggestSong([1], 4), [{ kind: 'Verse', bars: 1 }])
});

/* in the Studio */
const open = (url = '?lib=0') => {
    const page = openStudio({ url }), { run, $ } = page;
    page.set = (id, value) => ((typeof value === 'boolean' ? $(id).checked = value : $(id).value = value), $(id).onchange?.(), run('refresh(); 1'));
    page.part = src => run(`events().filter(e => e.src === '${src}').map(e => [e.i, +e.at.toFixed(4), e.p])`);
    page.bar = run('timing().ticks');
    return page
};

test('my own chords play, move with the home note, and are kept in sessions and links', () => {
    const page = open(), { run, $ } = page;
    page.set('beat', 'Pop');
    page.set('ownChords', 'Dm7 G7:2');
    page.set('prog', 'Your own chords');
    const names = run('plan.map(x => x.name)');
    assert.deepEqual([names[0], names[page.bar], names[2 * page.bar], names[3 * page.bar]], ['Dm7', 'G7', 'G7', 'Dm7']);
    const pitches = new Set(page.part('Harmony').filter(x => x[0] < page.bar).map(x => x[2] % 12));
    assert.deepEqual([...pitches].sort((a, b) => a - b), [0, 2, 5, 9], 'all four notes of the chord');
    assert.match($('musicHelp').textContent, /Dm7.*G7/);
    assert.match($('chordsNote').textContent, /3 bars/);
    $('key').value = 'D';
    run("$('key').onchange(); 1");
    assert.equal($('ownChords').value, 'Em7 A7:2');
    const saved = run('sessionText()'), link = run('JSON.stringify(shrink(collectState()))');
    page.set('ownChords', 'C');
    run('openSession(' + JSON.stringify(saved) + '); 1');
    assert.equal($('ownChords').value, 'Em7 A7:2');
    page.set('ownChords', 'C');
    run('applyState(' + link + '); 1');
    assert.deepEqual([$('ownChords').value, $('prog').value], ['Em7 A7:2', 'Your own chords'])
});

test('buttons write the chords, and what cannot be read is said', () => {
    const page = open(), { run, $ } = page;
    page.set('ownChords', '');
    $('chordsFrom').click();
    assert.equal($('prog').value, 'Your own chords');
    assert.equal($('ownChords').value, run("journeyChords(val('scale'), 'Familiar pop').map(c => c.name).join(' ')"));
    const before = run("SS.readChords(val('ownChords')).chords.length");
    run("ACTIONS.addChord('F'); 1");
    assert.equal(run("SS.readChords(val('ownChords')).chords.length"), before + 1);
    $('chordsBack').click();
    assert.equal(run("SS.readChords(val('ownChords')).chords.length"), before);
    page.set('ownChords', 'C Hm G');
    assert.match($('chordsNote').textContent, /Hm/);
    page.set('ownChords', '???');
    assert.ok(page.part('Harmony').length, 'the band plays the home chord');
    // The search for the best notes tries the journeys and leaves these out.
    assert.ok(run('events().length') > 0)
});

test('the arpeggiator breaks the chords up and can keep them under it', () => {
    const page = open(), { run } = page;
    page.set('beat', 'Pop');
    const plain = page.part('Harmony');
    page.set('arp', 'Up');
    page.set('arpRate', 'Sixteenth notes');
    const notes = page.part('Harmony'), dt = run('timing().dt'), first = notes.filter(x => x[0] < 2);
    assert.notDeepEqual(notes, plain);
    assert.equal(first.length, 4, 'two to a column of eighths');
    assert.deepEqual(first.map(x => x[2] % 12), [0, 4, 7, 0]);
    run("$('human').value = 0; refresh(); 1");
    assert.ok(Math.abs(page.part('Harmony')[1][1] - dt / 2) < 1e-3);
    page.set('arpUnder', true);
    assert.ok(page.part('Harmony').length > notes.length);
    const score = run("SS.scorePlan(scoreData()).parts.find(p => p.name === 'Harmony').measures[0].filter(x => x.chord).length");
    assert.ok(score > 8, 'the sheet music has the steps one after another')
});

test('a song has sections with their own players, loudness and chords', () => {
    const page = open(), { run, $ } = page, bar = page.bar;
    for (const [id, v] of Object.entries({ form: 'Full ensemble', density: 100, breath: 0, human: 0, beat: 'Pop' })) page.set(id, v);
    page.set('songText', 'Intro 2, Verse 4, Chorus 4, Outro 2');
    page.set('songOn', true);
    page.set('songWho0', 'Lead and chords');
    page.set('songWho2', 'Everyone');
    page.set('songChords2', 'F G');
    const inBars = (src, a, b) => page.part(src).filter(x => x[0] >= a * bar && x[0] < b * bar).length;
    assert.equal(inBars('Kit', 0, 2), 0);
    assert.equal(inBars('Row 2', 0, 2), 0);
    assert.ok(inBars('Harmony', 0, 2) && inBars('Row 1', 0, 2) && inBars('Kit', 6, 10) && inBars('Row 2', 6, 10));
    assert.deepEqual(run(`[plan[6 * ${bar}].name, plan[7 * ${bar}].name]`), ['F', 'G']);
    const loud = b => run(`Math.max(...plan[${b * bar}].a.filter(e => e.src === 'Row 1').map(e => e.v), 0)`);
    page.set('songLoud2', 'Strong');
    const strong = loud(6);
    page.set('songLoud2', 'Soft');
    assert.ok(strong > loud(6));
    assert.match($('songStrip').innerHTML, /Chorus/);
    run("ACTIONS.addPart('Bridge'); 1");
    assert.match($('songText').value, /Bridge 4$/);
    $('songFit').click();
    assert.equal(run("SS.readSong(val('songText')).parts.reduce((n, p) => n + p.bars, 0)"), run('Math.ceil((B - A + 1) / timing().ticks)'));
    $('songSuggest').click();
    assert.match($('songText').value, /^Intro \d+, .*Outro \d+$/);
    run("ACTIONS.dropPart(0); 1");
    assert.doesNotMatch($('songText').value, /Intro/)
});

test('recordings go on tracks of their own, each with an instrument, a level, mute and solo', () => {
    const page = open(), { run, $ } = page;
    run('(take = [{ at: 2, length: 1, p: 64, v: .8, sound: "Flute" }, { at: 3, length: 1, p: 67, v: .8, sound: "Harp", track: 1 }], refresh(), 1)');
    assert.deepEqual([page.part('You').length, page.part('You 2').length], [1, 1]);
    assert.match($('takeList').innerHTML, /Track 2/);
    run("setTrack(1, 'level', 50); 1");
    const v = src => run(`events().find(e => e.src === '${src}').v`);
    assert.ok(Math.abs(v('You 2') / v('You') - .5) < 1e-9);
    run("setTrack(1, 'sound', 'Cello'); setTrack(1, 'pan', -40); 1");
    assert.deepEqual(run("(e => [e.sound, e.pan])(events().find(e => e.src === 'You 2'))"), ['Cello', -.4]);
    run("setTrack(0, 'mute', true); 1");
    assert.equal(page.part('You').length, 0);
    const saved = run('sessionText()');
    run("setTrack(1, 'solo', true); 1");
    assert.deepEqual(run('[...new Set(events().map(e => e.src))]'), ['You 2']);
    run('openSession(' + JSON.stringify(saved) + '); 1');
    assert.deepEqual([page.part('You').length, page.part('You 2').length, run('events().length') > 1], [0, 1, true]);
    assert.equal(run("partTitle('You 2', 'Cello')"), 'Your track 2');
    run('ACTIONS.dropTrack(1); 1');
    assert.equal(run('take.length'), 1);
    run("load('>a\\nACGTACGT', 'x'); 1");
    assert.deepEqual(run('[take.length, takeTracks.length]'), [0, 0])
});

test('a new recording takes a free track unless another is chosen', () => {
    const { run, $ } = open();
    const record = p => run(`(recordingOn = trackForNew(), ended = [{ at: 1, length: 1, p: ${p}, v: .8, sound: 'Piano', ...recordingOn ? { track: recordingOn } : {} }], keepTake(), 1)`);
    record(60);
    record(62);
    assert.deepEqual(run('take.map(n => n.track ?? 0).sort()'), [0, 1]);
    $('takeTrack').value = '0';
    record(64);
    assert.deepEqual(run('take.map(n => n.track ?? 0).sort()'), [0, 0, 1])
});

test('a locked part keeps its notes while the rest becomes a new version', () => {
    const page = open(), { run, $ } = page;
    page.set('human', 0);
    const lead = page.part('Row 1'), second = page.part('Row 2'), bass = page.part('Bass');
    run("setLock('Row 1', true); setLock('Bass', true); 1");
    assert.deepEqual(page.part('Row 1'), lead, 'locking changes nothing');
    $('newVersion').click();
    assert.deepEqual(page.part('Row 1'), lead);
    assert.deepEqual(page.part('Bass'), bass);
    assert.notDeepEqual(page.part('Row 2'), second);
    assert.equal(run('versions.list.length'), 2, 'the first one is kept too');
    const other = page.part('Row 2');
    run('ACTIONS.version(0); 1');
    assert.deepEqual(page.part('Row 2'), second);
    run('ACTIONS.version(1); 1');
    assert.deepEqual(page.part('Row 2'), other);
    // The mixer goes on ruling a locked part, and the tempo moves it.
    run('(rows[0].mute = true, refresh(), 1)');
    assert.equal(page.part('Row 1').length, 0);
    run("(rows[0].mute = false, rows[0].sound = 'Cello', $('tempo').value = num('tempo') * 2, refresh(), 1)");
    const fast = page.part('Row 1');
    assert.deepEqual(fast.map(x => x[2]), lead.map(x => x[2]));
    assert.ok(Math.abs(fast.at(-1)[1] - lead.at(-1)[1] / 2) < 1e-3);
    assert.equal(run("events().find(e => e.src === 'Row 1').sound"), 'Cello');
    const saved = run('sessionText()');
    run("setLock('Row 1', false); 1");
    assert.deepEqual(run('Object.keys(locks)'), ['Bass']);
    run('openSession(' + JSON.stringify(saved) + '); 1');
    assert.deepEqual(page.part('Row 1').map(x => x[2]), lead.map(x => x[2]));
    run("load('>a\\nACGTACGT', 'x'); 1");
    assert.deepEqual(run('[Object.keys(locks).length, versions.list.length]'), [0, 0])
});

test('what is ticked to stay does, and damaged locks and tracks in a file are left out', () => {
    const page = open(), { run, $ } = page;
    for (const id of ['keepSounds', 'keepChords', 'keepBeat']) $(id).checked = true;
    const before = run("[rows.map(r => r.sound), val('sound0'), val('prog'), val('beat'), val('tempo'), val('key')]");
    for (let i = 0; i < 5; i++) $('newVersion').click();
    assert.deepEqual(run("[rows.map(r => r.sound), val('sound0'), val('prog'), val('beat'), val('tempo'), val('key')]"), before);
    assert.ok(run('rows.some(r => r.role === "Lead")'));
    const file = JSON.parse(run('sessionText()'));
    file.locks = { 'Row 1': { from: 0, to: 9, notes: [{ i: 1, late: 0, l: 1, p: 60, v: .5 }, { i: 'x' }] }, 'Row 99': { from: 0, to: 1, notes: [] }, '<b>': 1 };
    file.takeTracks = [{ level: 9e9, pan: 'x', mute: 'yes' }, null];
    file.versions = { at: 40, list: [{ settings: { tempo: 'x' } }, 3] };
    run('openSession(' + JSON.stringify(JSON.stringify(file)) + '); 1');
    assert.deepEqual(run("[Object.keys(locks), locks['Row 1'].notes.length, takeTracks[0]]"), [['Row 1'], 1, { level: 100, pan: 0, mute: false, solo: false }]);
    assert.ok(run('events().length') > 0)
});
