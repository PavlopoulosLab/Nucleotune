import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

// Faults found by a review of music to sequence, and of what happens when things come in an unusual order.
const list = x => JSON.parse(JSON.stringify(x)),
    later = ms => new Promise(done => setTimeout(done, ms)),
    studio = (more = {}) => openStudio({ url: '?lib=0', agreed: true, ...more }),
    tune = ({ run }, tracks, way = 0, alphabet = 'DNA') => run(`$('tuneAlphabet').value = '${alphabet}'; $('tuneWay').value = SS.TUNE_WAYS[${way}]; takeMusic({ title: 'S', tempo: 120, tracks: ${tracks} }, SS.TUNE_VOICES[0]); 1`);

test('a tune that is being aligned leaves data opened meanwhile as they are', async () => {
    const page = studio(),
        { run, wait, give } = page,
        now = () => list(run('[label, map, rows.map(r => r.sound), val("tempo"), val("step"), kind, val("type")]'));
    give('setTimeout', setTimeout);
    tune(page, "[1, 2, 3].map(q => asTrack('t' + q, Array.from({ length: 300 + q * 50 }, (_, i) => ({ at: i / 2, length: .5, p: 40 + (i * 7 * q + i * i) % 36, v: .8 }))))", 0, 'Protein');
    const opening = wait("openTune('music')");
    await later(20);
    assert.match(run("$('alignNote').textContent"), /^Aligning/);
    run("ACTIONS.pick(shelf.findIndex(x => x[2] === 'P01308')); 1");
    const opened = now();
    await opening;
    assert.deepEqual(now(), opened)
});

test('long music files open', () => {
    const page = studio(),
        track = n => `Array.from({ length: ${n} }, (_, i) => ({ at: i / 4, length: .25, p: 40 + i % 50, v: .8 }))`;
    tune(page, `[asTrack('a', ${track(150000)})]`);
    assert.match(page.run("$('tuneCut').textContent"), /^130,000 notes were left out/);
    tune(page, `[1, 2, 3, 4, 5, 6, 7, 8].map(q => asTrack('t' + q, ${track(9000)}))`);
    assert.equal(page.run('tuneRows.length'), 8)
});

test('notes that MIDI does not have are left out', () => {
    const { run } = studio();
    assert.deepEqual(list(run("SS.readNotes('C-2 D-2 C-1 G9 A9 C10')")), [0, 127]);
    run("$('tuneAlphabet').value = 'DNA'; $('tuneWay').value = SS.TUNE_WAYS[3]; $('tuneNotes').value = 'C-2 E-2 C4'; $('tuneMake').onclick(); 1");
    assert.doesNotMatch(run("$('tuneOut').textContent"), /undefined/);
    assert.equal(run('tuneRows[0].back.length'), 1);
    assert.throws(() => run('SS.readMidi(new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,0,96,77,84,114,107,0,0,0,12,0,144,200,100,96,128,200,0,0,255,47,0]))'), /damaged/)
});

test('a session brings the motif chords of the range they were found in', () => {
    const a = studio(),
        b = studio();
    a.run("ACTIONS.pick(shelf.findIndex(x => /NM_000518/.test(x[2]))); setView('music'); $('motifChords').checked = true; $('motifChords').onchange(); setView('science'); 1");
    const whole = list(a.run('sounds.motifRange'));
    assert.equal(whole.length, 2);
    b.give('TEXT', a.run('sessionText()'));
    b.run('openSession(TEXT); 1');
    assert.deepEqual(list(b.run('sounds.motifRange')), whole)
});

test('the music code keeps the time of a note after a long rest', () => {
    const page = studio();
    for (const [kind, letters] of [['DNA', 'ACGT'], ['Protein', 'ACDEFGHIKLMNPQRSTVWY']]) {
        tune(page, "[asTrack('A', [{ at: 0, length: 1, p: 60, v: .8 }]), asTrack('B', [200, 201, 900].map(at => ({ at, length: 1, p: 62, v: .8 })))]", 3, kind);
        assert.deepEqual(list(page.run('tuneRows[1].back.map(n => n.at)')), [200, 201, 900], letters);
        assert.equal(page.run('tuneRows[1].back.length'), 3)
    }
});

test('choosing a track of a tune is no change of a recording', () => {
    const page = studio();
    tune(page, "[1, 2].map(q => asTrack('t' + q, [{ at: 0, length: 1, p: 60, v: .8 }]))");
    page.run("takeTracks = []; 1");
    page.give('BOX', { dataset: { track: '1' }, type: 'checkbox', checked: true });
    page.run("document.dispatchEvent?.({ type: 'change', target: BOX }); 1");
    assert.equal(page.run('takeTracks.length'), 0)
});

test('variants of the sequence before are not put into the box of a new one', async () => {
    const { run, wait, give } = openStudio({ url: '?lib=0' });
    give('setTimeout', setTimeout);
    give('answers', []);
    run("askChange = () => new Promise(done => answers.push(done)); chosenAlphabet = 'DNA'; $('type').value = 'DNA'; load('>MINE\\nACGTAAAA', 'mine'); $('variants').value = 'CHROM,POS,REF,ALT\\nx,1,A,C'; variants(); 1");
    const before = run('variantText');
    assert.ok(before);
    run("$('variants').value = 'CHROM,POS,REF,ALT\\nx,2,C,G'; 1");
    const asked = wait("offerVariants('new.vcf')");
    await later(5);
    assert.equal(run('answers.length'), 1);
    run("load('>OTHER\\nACGTTTTT', 'other'); answers[0](false); 1");
    assert.equal(await asked, false);
    assert.equal(run("val('variants')"), run('variantText'));
    assert.notEqual(run("val('variants')"), before)
});

test('what a test said about a range goes with the range', async () => {
    const { run, wait } = studio();
    run("setView('stats'); $('from').value = 1; $('to').value = 8; $('region').click(); 1");
    await wait('testChance()');
    await wait('findBorders()');
    assert.match(run("$('chanceNote').textContent"), /letters or more/);
    assert.match(run("$('changeNote').textContent"), /letters or more/);
    run("$('from').value = 1; $('to').value = L; $('region').click(); refresh(); 1");
    assert.doesNotMatch(run("$('chanceNote').textContent + $('changeNote').textContent"), /letters or more/)
});

test('what was said about added values goes with the sequences', () => {
    const { run } = studio();
    run("$('ownNote').textContent = 'mine.csv: 1 set of values added.'; ACTIONS.pick(4); 1");
    assert.equal(run("$('ownNote').textContent"), '')
});

test('notes beyond the longest sequence are counted', () => {
    const page = studio();
    page.run("$('tuneRhythm').value = 'One letter for each sixteenth'; 1");
    tune(page, "[asTrack('a', Array.from({ length: 15000 }, (_, i) => ({ at: i, length: 1, p: 40 + i % 50, v: .8 })))]");
    assert.match(page.run("$('tuneCut').textContent"), /^10,000 notes were left out/)
});
