// Music from files, and the four ways to write it as letters.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/properties.js';
import '../js/core/frommusic.js';
import '../js/core/readmusic.js';
import '../js/core/musicxml.js';
import '../js/core/zip.js';
import { openStudio } from './helpers/studio.js';

const { SS } = globalThis,
    chunk = (name, data) => [...Buffer.from(name), ...[24, 16, 8, 0].map(s => data.length >> s & 255), ...data],
    midi = (...tracks) => Uint8Array.from([...chunk('MThd', [0, 1, 0, tracks.length, 0, 96]), ...tracks.flatMap(t => chunk('MTrk', t))]),
    END = [0, 255, 47, 0],
    TEMPO = [0, 255, 81, 3, 0x09, 0x27, 0xc0, ...END]; // 600,000 microseconds, 100 BPM

test('a MIDI file is read: tempo, names, programs, chords, running status and drums', () => {
    const music = SS.readMidi(midi(TEMPO,
        [0, 255, 3, 4, ...Buffer.from('Tune'), 0, 0xc0, 73, 0, 0x90, 60, 100, 96, 60, 0, 0, 64, 100, 48, 64, 0, 48, 67, 64, 0x81, 0x40, 67, 0, ...END],
        [0, 0x99, 36, 127, 24, 0x89, 36, 0, ...END]));
    assert.equal(music.tempo, 100);
    assert.deepEqual(music.tracks.map(t => [t.name, t.program, t.drums]), [['Tune', 73, false], ['Track 3', 0, true]]);
    assert.deepEqual(music.tracks[0].notes.map(n => [n.at, n.length, n.p]), [[0, 1, 60], [1, .5, 64], [2, 2, 67]])
});

test('a damaged or foreign file says what is wrong and never hangs', () => {
    assert.throws(() => SS.readMidi(Uint8Array.from(Buffer.from('nothing like it'))), /not a MIDI file/);
    const good = midi(TEMPO, [0, 0x90, 60, 100, 96, 60, 0, ...END]);
    for (let n = 4; n < good.length; n++) try {
        assert.ok(SS.readMidi(good.slice(0, n)).tracks.length)
    } catch (e) {
        assert.match(e.message, /cannot be read/)
    }
    assert.throws(() => SS.readMidi(midi(TEMPO)), /no notes/);
    assert.throws(() => SS.readMusicXml('<html></html>'), /not a MusicXML score/);
    assert.throws(() => SS.readMusicXml('<score-timewise></score-timewise>'), /score-partwise/);
    assert.throws(() => SS.readMusicXml('<score-partwise><part>'), /ends too early/)
});

const XML = `<?xml version="1.0"?><!DOCTYPE score-partwise PUBLIC "x" "y"><score-partwise><work><work-title>A &amp; B</work-title></work>
<part-list><score-part id="P1"><part-name>Flute</part-name><midi-instrument id="i"><midi-channel>1</midi-channel><midi-program>74</midi-program></midi-instrument></score-part></part-list>
<part id="P1"><measure number="1"><attributes><divisions>2</divisions></attributes><direction><sound tempo="96"/></direction>
<note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration></note><note><chord/><pitch><step>E</step><alter>-1</alter><octave>4</octave></pitch><duration>2</duration></note>
<note><rest/><duration>2</duration></note><note><pitch><step>G</step><octave>4</octave></pitch><duration>4</duration><tie type="start"/></note>
<backup><duration>8</duration></backup><note><pitch><step>C</step><octave>3</octave></pitch><duration>8</duration></note></measure>
<measure number="2"><note><pitch><step>G</step><octave>4</octave></pitch><duration>2</duration><tie type="stop"/></note><note><grace/><pitch><step>A</step><octave>4</octave></pitch></note><note><pitch><step>A</step><octave>4</octave></pitch><duration>1</duration></note></measure></part></score-partwise>`;
test('a MusicXML score is read: chords, rests, ties over bars, voices and grace notes', () => {
    const music = SS.readMusicXml(XML), [t] = music.tracks;
    assert.deepEqual([music.title, music.tempo, t.name, t.program], ['A & B', 96, 'Flute', 73]);
    assert.deepEqual(t.notes.map(n => [n.at, n.length, n.p]), [[0, 4, 48], [0, 1, 60], [0, 1, 63], [2, 3, 67], [5, .5, 69]])
});

test('a packed score (.mxl) opens, stored or compressed', async () => {
    const bytes = Buffer.concat(SS.zip([{ name: 'META-INF/container.xml', data: Buffer.from('<x/>') }, { name: 'score.xml', data: Buffer.from(XML) }]).map(x => Buffer.from(x)));
    assert.equal((await SS.readMusic(bytes)).tracks[0].notes.length, 5);
    const { deflateRawSync } = await import('node:zlib'),
        packed = deflateRawSync(Buffer.from(XML)), name = Buffer.from('s.musicxml'), head = Buffer.alloc(30), dir = Buffer.alloc(46), end = Buffer.alloc(22);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(name.length, 26);
    dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(packed.length, 20); dir.writeUInt16LE(name.length, 28);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + name.length + packed.length, 16);
    assert.equal((await SS.readMusic(Buffer.concat([head, name, packed, dir, name, end]))).tracks[0].notes.length, 5)
});

const TUNE = [60, 60, 67, 67, 69, 69, 67].map((p, i) => ({ at: i, length: i === 6 ? 2 : 1, p }));
test('the code keeps every note, chord, rest and length to a twelfth of a beat, in every alphabet', () => {
    const [, , , code] = SS.TUNE_WAYS,
        hard = [{ at: 0, length: 1 / 3, p: 0 }, { at: 0, length: 4, p: 127 }, { at: 1 / 3, length: .25, p: 61 }, { at: 9.75, length: 12, p: 90 }];
    for (const [name, each] of [['DNA', 14], ['RNA', 14], ['Protein', 8]]) {
        const letters = SS.TUNE_LETTERS[name], text = SS.lettersFromTrack(hard, { way: code, letters });
        assert.equal(text.length, hard.length * each);
        assert.ok(Array.from(text).every(x => letters.includes(x)));
        const score = SS.compareTunes(hard, SS.trackFromLetters(text, { way: code, letters }));
        assert.deepEqual([score.pitch, score.rhythm, score.contour], [1, 1, 1], name)
    }
});

test('steps of the melody give the same letters in every key, and keep its direction', () => {
    const way = SS.TUNE_WAYS[2];
    for (const letters of [SS.TUNE_LETTERS.DNA, SS.TUNE_LETTERS.Protein]) {
        const write = up => SS.lettersFromTrack(TUNE.map(n => ({ ...n, p: n.p + up })), { way, letters });
        assert.equal(write(0), write(5));
        assert.equal(write(0).length, TUNE.length - 1)
    }
    const letters = SS.TUNE_LETTERS.Protein, back = SS.trackFromLetters(SS.lettersFromTrack(TUNE, { way, letters }), { way, letters, start: 60, each: 1 });
    assert.deepEqual(back.map(n => n.p), TUNE.map(n => n.p))
});

test('with a letter for each step of time, tracks line up, rests are gaps and held notes repeat', () => {
    const plan = { way: SS.TUNE_WAYS[0], letters: 'ACGT', map: { A: 60, C: 62, G: 64, T: 65 }, grid: .5, from: 0, steps: 6 },
        text = SS.lettersFromTrack([{ at: 0, length: 1, p: 60 }, { at: 2, length: .5, p: 64 }], plan);
    assert.equal(text, 'AA--G-');
    assert.deepEqual(SS.trackFromLetters(text, plan), [{ at: 0, length: 1, p: 60 }, { at: 2, length: .5, p: 64 }])
});

test('notes at the same time give the highest, the lowest or all', () => {
    const chord = [{ at: 0, p: 60 }, { at: 0, p: 67 }, { at: 1, p: 62 }];
    assert.deepEqual(SS.TUNE_VOICES.map(v => SS.oneVoice(chord, v).map(n => n.p)), [[67, 62], [60, 62], [60, 67, 62]])
});

test('what the app saves as MIDI and MusicXML it reads again with the same notes', () => {
    const { run } = openStudio({ url: '?lib=0&view=science' });
    run("(silence(), chooseRows([0, 1]), refresh(), 1)");
    const played = run('events().map(e => midiNote(e)).sort((a, b) => a - b)');
    assert.deepEqual(run('SS.readMidi(midiBytes()).tracks.flatMap(t => t.notes.map(n => n.p)).sort((a, b) => a - b)'), played);
    assert.deepEqual(run('SS.readMusicXml(SS.musicXml(SS.scorePlan(scoreData()))).tracks.flatMap(t => t.notes.map(n => n.p)).sort((a, b) => a - b)'), played)
});

test('a file opens the section, lists its tracks, and each choice writes the letters anew', async () => {
    const page = openStudio({ url: '?lib=0&view=science' }), { run, $ } = page;
    run(`globalThis.bytes = Uint8Array.from(${JSON.stringify([...midi(TEMPO, [0, 255, 3, 4, ...Buffer.from('Tune'), 0, 0x90, 60, 100, 96, 60, 0, 0, 64, 100, 48, 64, 0, ...END], [0, 0x99, 36, 127, 24, 0x89, 36, 0, ...END])])}); 1`);
    await page.wait("openFile({ name: 'Song.mid', size: 90, arrayBuffer: async () => bytes.buffer })");
    assert.deepEqual(run('[view, pages[page]]'), ['music', 'Music to sequence']);
    assert.match($('tuneTitle').textContent, /Song, 100 BPM/);
    assert.deepEqual(run("$('tuneList').querySelectorAll('input').map(b => b.checked)"), [true, false]);
    $('tuneAlphabet').value = 'DNA';
    $('tuneAlphabet').onchange();
    assert.match($('tuneOut').textContent, /^>Song\n[ACGT]{2}$/);
    $('tuneWay').value = 'Code that keeps every note';
    $('tuneWay').onchange();
    assert.match($('tuneOut').textContent, /^>Song \[music code\]\n[ACGT]{28}$/);
    assert.match($('tuneScores').textContent, /100%.*100%.*100%.*100%/)
});

test('a tune of two tracks opens in Biology and in Analysis as an alignment, and its code reads back as music', async () => {
    const page = openStudio({ url: '?lib=0' }), { run, $ } = page;
    page.give('setTimeout', setTimeout);
    $('tuneExample').onclick();
    $('tuneAlphabet').value = 'Protein';
    $('tuneRhythm').value = 'One letter for each eighth';
    $('tuneRhythm').onchange();
    await page.wait("openTune('science')");
    assert.deepEqual(run("[view, rows.map(r => r.name), L, kind, val('step')]"), ['science', ['Melody', 'Bass'], 64, 'Protein', 'Eighth note']);
    assert.equal(run("val('tempo')"), '120');
    // Different numbers of notes are aligned.
    $('tuneRhythm').value = 'One letter for each note';
    $('tuneRhythm').onchange();
    await page.wait("openTune('stats')");
    assert.deepEqual(run("[view, rows.length, rows[0].seq.length === rows[1].seq.length]"), ['stats', 2, true]);
    $('tuneWay').value = 'Code that keeps every note';
    $('tuneWay').onchange();
    await page.wait("openTune('music')");
    assert.equal($('tuneDecode').hidden, false);
    const before = run('tuneMusic.tracks.map(t => t.notes.map(n => [n.at, n.length, n.p]))');
    run('tuneMusic = null; 1');
    $('tuneDecode').onclick();
    assert.deepEqual(run('tuneMusic.tracks.map(t => t.notes.map(n => [n.at, n.length, n.p]))'), before)
});
