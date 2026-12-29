// Repeats: found in every row, marked on the alignment and in Waves, and two copies drawn one above the other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

const { run: core } = openStudio(),
    call = (name, ...args) => core(`SS.${name}(...${JSON.stringify(args)})`),
    LEFT = 'MDFQHRPGVKTW',
    RIGHT = 'WYNIAGPDRFMK';

test('tandem copies are found once, by their shortest unit', () => {
    assert.deepEqual(call('tandemRepeats', LEFT + 'CLESCLESCLESCLES' + RIGHT, { size: 5, copies: 3 }), [{ from: 12, to: 27, unit: 4, count: 4, word: 'CLES' }]);
    assert.deepEqual(call('tandemRepeats', LEFT, { size: 5, copies: 3 }), [])
});

test('a repeat of a row has its copies as columns, and gaps do not count as letters', () => {
    const seq = LEFT + 'CLES--CLESCL-ESCLES' + RIGHT,
        [r, ...more] = call('rowRepeats', seq, 'Protein');
    assert.equal(more.length, 0);
    assert.deepEqual(r.copies, [{ from: 12, to: 15 }, { from: 18, to: 21 }, { from: 22, to: 26 }, { from: 27, to: 30 }]);
    assert.equal(r.word, 'CLES');
    assert.deepEqual(r.letters, [[12, 15], [16, 19], [20, 23], [24, 27]])
});

test('a stretch that comes back further on is a repeat of two copies', () => {
    const unit = 'MKWDERTYIPASDFGH',
        [r] = call('rowRepeats', unit + LEFT + unit, 'Protein');
    assert.deepEqual(r.letters, [[0, 15], [28, 43]]);
    assert.equal(r.word, '')
});

test('copies side by side that are not quite equal are counted as copies, not as one long stretch', () => {
    const unit = 'MKWDERTYIPASDFGHKLCVNQ',
        [r] = call('rowRepeats', unit + unit.replace('TYI', 'TAI') + unit, 'Protein');
    assert.deepEqual(r.letters, [[0, 21], [22, 43], [44, 65]])
});

test('every column knows its repeat and copy, and where copies begin', () => {
    const marks = call('repeatColumns', call('rowRepeats', LEFT + 'CLESCLESCLES' + RIGHT, 'Protein'), 36);
    assert.equal(marks[11], null);
    assert.deepEqual(marks[12], { repeat: 0, copy: 0, first: true });
    assert.deepEqual(marks[17], { repeat: 0, copy: 1, first: false });
    assert.equal(marks[24], null)
});

test('two copies are lined up letter by letter, with what differs', () => {
    const p = call('copyPairs', 'AC-DEF' + 'ACDQF', [0, 4], [5, 9]);
    assert.deepEqual(p.map(x => x.a + x.b), ['AA', 'CC', 'DD', 'EQ', 'FF']);
    assert.deepEqual(p.map(x => x.differ), [false, false, false, true, false]);
    assert.deepEqual(p.map(x => [x.i, x.j]), [[0, 6], [1, 7], [3, 8], [4, 9], [5, 10]])
});

/* on the page */
const TANDEM = `>r\n${LEFT}CLESCLESCLESCLES${RIGHT}\n>s\n${LEFT}ADFGHIKLMNPQRSTV${RIGHT}`,
    open = (view = 'science') => {
        const page = openStudio({ url: '?lib=0&view=' + view });
        page.give('AudioContext', FakeAudio);
        page.give('OfflineAudioContext', class extends FakeAudio {
            startRendering() {
                const b = this.createBuffer(2, this.length, this.sampleRate);
                b.getChannelData(0).fill(.2);
                return Promise.resolve(b)
            }
        });
        page.run(`(load(${JSON.stringify(TANDEM)}, 'x'), 1)`);
        return page
    };

test('the Repeats button marks the copies on the alignment and says what they are', () => {
    const { run, $ } = open();
    assert.equal($('repeatToggle').getAttribute('aria-pressed'), 'false');
    assert.equal(run('repeatMark(0, 12)'), null);
    $('repeatToggle').click();
    assert.equal($('repeatToggle').getAttribute('aria-pressed'), 'true');
    assert.equal(run('$("markRepeats").checked'), true);
    assert.deepEqual(run('repeatMark(0, 12)'), { repeat: 0, copy: 0, first: true });
    assert.equal(run('repeatMark(1, 12)'), null);
    assert.equal(run('repeatWords(0, 16)'), 'repeat 1, copy 2 of 4 (CLES)');
    assert.match($('repeatNote').textContent, /1 repeat in 1 of 2 rows/);
    $('repeatToggle').click();
    assert.equal(run('repeatMark(0, 12)'), null);
    assert.equal($('repeatNote').hidden, true)
});

test('the bar under a repeat is drawn, and a session brings the marks back', () => {
    const { run, $ } = open();
    run('(globalThis.bars = [], globalThis.rectBefore = rect, rect = (g, c, x, y, w, h) => (bars.push([c, h]), rectBefore(g, c, x, y, w, h)), 1)');
    const bars = () => run('(bars = [], draw(), bars.length)'), off = bars();
    $('repeatToggle').click();
    assert.equal(bars() > off, true);
    const saved = run('JSON.stringify(projectState())');
    const again = open();
    again.run(`(openProject(${saved}), 1)`);
    assert.equal(again.run('$("markRepeats").checked'), true)
});

test('rows that stand for a matrix have no repeats', () => {
    const { run, $ } = open();
    run("(load('A 9 1 1 9\\nC 1 9 1 1\\nG 1 1 9 1\\nT 1 1 1 1', 'm'), 1)");
    assert.equal(run('madeUp() ? $("repeatToggle").disabled : "not a matrix"'), true)
});

test('Waves offers two copies, one above the other, with their letters and what differs', async () => {
    const { run, wait, $ } = open('music');
    $('showWaves').click();
    $('waveCopies').click();
    assert.equal($('copyBox').hidden, false);
    assert.equal($('waveRows').hidden, true);
    assert.equal($('waveCopies').getAttribute('aria-pressed'), 'true');
    assert.equal(run('$("copyWhich").options.length'), 1);
    assert.equal(run('$("copyA").options.length'), 4);
    assert.match($('copyNote').textContent, /4 of 4 letters are equal/);
    await wait('renderCopies()');
    assert.equal(run('copyShapes.a.length > 0 && Math.max(...copyShapes.a) > 0'), true);
    $('waveAll').click();
    assert.deepEqual([$('copyBox').hidden, $('waveRows').hidden], [true, false])
});

test('a sequence without repeats says so and plays nothing', () => {
    const { run, $ } = open('music');
    run(`(load('>a\\n${LEFT}${RIGHT}', 'x'), showStage('waves'), 1)`);
    assert.equal($('waveCopies').disabled, true);
    assert.match($('waveCopies').title, /No repeat/)
});

test('the table of repeats opens two copies in Waves', () => {
    const { run, $ } = open();
    const unit = 'MKWDERTYIPASDFGH';
    run(`(load('>a\\n${unit}${LEFT}${unit}', 'x'), tab(13), 1)`);
    const b = run("Array.from($('repeatTable').querySelectorAll('button')).map(b => b.dataset.do)").find(x => x.startsWith('copies'));
    assert.ok(b);
    run(`(ACTIONS.copies(...${JSON.stringify(b.split(' ').slice(1).map(Number))}), 1)`);
    assert.deepEqual(run('[document.body.dataset.show, view]'), ['waves', 'music']);
    assert.equal($('copyBox').hidden, false);
    assert.match($('copyNote').textContent, /16 of 16/)
});

test('playing the two copies puts one in each ear, in step', async () => {
    const { run, wait, $ } = open('music');
    $('showWaves').click();
    $('waveCopies').click();
    const { list } = run('copyEvents()'),
        left = list.filter(e => e.pan < 0), right = list.filter(e => e.pan > 0);
    assert.equal(left.length, right.length);
    assert.deepEqual(left.map(e => e.at), right.map(e => e.at));
    assert.deepEqual(left.map(e => e.p), right.map(e => e.p));
    await wait('playCopies()');
    assert.equal(run('!!asideOut'), true)
});

test('an exact repeat keeps its marks where a looser one lies over it', () => {
    const { run } = openStudio({ url: '?lib=21' }),
        marks = run("(rs => rs.map((r, k) => [r.word, SS.repeatColumns(rs, L).filter(m => m?.repeat === k).length]))(SS.rowRepeats(rows[0].seq, kind))");
    assert.ok(marks.some(([word, n]) => /^(CAG|AGC|GCA)$/.test(word) && n >= 60), JSON.stringify(marks));
    assert.ok(marks.every(([, n]) => n > 0), 'every repeat that is counted is marked');
    // The first column that a copy has, not the first it would have had.
    const seen = call('repeatColumns', [{ word: '', copies: [{ from: 0, to: 5 }] }, { word: 'AB', copies: [{ from: 0, to: 1 }] }], 6);
    assert.deepEqual(seen.map(m => [m.repeat, m.first]), [[1, true], [1, false], [0, true], [0, false], [0, false], [0, false]])
});

test('a run of one letter with a few others in it is not a repeat of single letters', () => {
    const list = call('rowRepeats', 'ACGTTGCAGTCAAAAAAAAGAAAAAAAACAAAAAAAGCTGACTGATCGATGC', 'DNA');
    assert.ok(list.every(r => r.letters[0][1] > r.letters[0][0]), JSON.stringify(list))
});

test('other sequences and Undo close the comparison instead of breaking the page', () => {
    const { run, $ } = open('music');
    run(`(load('>one\\n${LEFT}${RIGHT}', 'x'), remember(), load('>a\\n${LEFT}${RIGHT}\\n>b\\n${LEFT}CLESCLESCLESCLES${RIGHT}', 'y'), remember(), showStage('waves'), 1)`);
    $('waveCopies').click();
    assert.equal(run('copyPick.row'), 1);
    run('(undo(), 1)');
    assert.deepEqual(run('[rows.length, copyView]'), [1, false]);
    assert.equal($('copyBox').hidden, true);
    run(`(load('>a\\n${LEFT}\\n>b\\n${LEFT}CLESCLESCLESCLES', 'y'), showStage('waves'), 1)`);
    $('waveCopies').click();
    run(`(load('>one\\n${LEFT}${RIGHT}', 'x'), refresh(), 1)`);
    assert.deepEqual(run('[rows.length, copyView]'), [1, false])
});

test('Compare copies ends the music, also when two rows were compared', async () => {
    const { run, wait, $ } = open('music');
    $('showWaves').click();
    await wait('play()');
    $('waveTwo').click();
    await wait('Promise.resolve()');
    $('waveCopies').click();
    await new Promise(r => setTimeout(r, 30));
    assert.deepEqual(run('[copyView, playing]'), [true, false])
});

test('another copy ends the sound of the last pair, and a repeat is listed once after a change of the reference', async () => {
    const { run, wait, $ } = open('music');
    $('showWaves').click();
    $('waveCopies').click();
    await wait('playCopies()');
    $('copyB').value = '2';
    $('copyB').onchange();
    assert.equal(run('!!asideOut'), false);
    $('waveAll').click();
    run("($('ref').value = '1', refresh(), 1)");
    $('waveCopies').click();
    assert.equal(run('$("copyWhich").options.length'), 1)
});

test('rows that are not searched fully are named', () => {
    const { run, $ } = open(),
        letters = Array.from({ length: 3600 }, (_, i) => 'ACDEFGHIKLMNPQRSTVWY'[(i * i * 7 + i * 3 + (i >> 4)) % 20]).join('');
    run(`(load('>a\\n${letters}', 'x'), 1)`);
    $('repeatToggle').click();
    assert.match($('repeatNote').textContent, /Rows over 3,000 letters were searched only for exact copies side by side/);
    run(`(load('>a\\n${LEFT}${RIGHT}', 'x'), 1)`);
    assert.doesNotMatch($('repeatNote').textContent, /3,000/)
});

test('a stretch that comes back can be shorter than the window it was found with, as Help says', () => {
    const copies = (seq, kind) => call('rowRepeats', seq, kind).map(r => r.letters);
    // Eight equal residues are enough for a window of 12, seven are not.
    assert.deepEqual(copies('MKTWHLPDEGRVASQNCFYIHLPDEGRVTMLK', 'Protein'), [[[4, 11], [20, 27]]]);
    assert.deepEqual(copies('MKTWHLPDEGRASQNCFYIHLPDEGRTMLK', 'Protein'), [])
});
