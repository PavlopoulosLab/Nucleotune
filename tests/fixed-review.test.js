// Faults that an independent review of the new features found. Each test failed before its fix.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/alignment.js';
import '../js/core/stats.js';
import '../js/core/tree.js';
import '../js/core/gff.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS,
    AA = 'ACDEFGHIKLMNPQRSTVWY',
    fasta = seqs => seqs.map((s, i) => '>r' + i + '\n' + s).join('\n'),
    open = (seqs, type = 'Protein', url = '') => {
        const page = openStudio({ url, agreed: true });
        page.run(`$('type').value = '${type}'; load(${JSON.stringify(typeof seqs === 'string' ? seqs : fasta(seqs))}, 'Test'); breathe = () => Promise.resolve(); 1`);
        return page
    },
    // Waits for a promise made inside the page.
    done = (page, code) => new Promise((yes, no) => {
        page.give('yes', x => yes(x === undefined ? undefined : JSON.parse(JSON.stringify(x))));
        page.give('no', no);
        page.run(`(Promise.resolve(${code}).then(yes, no), 1)`)
    }),
    report = async (page, run = true) => Object.fromEntries((await done(page, `reportFiles(${run})`)).map(f => [f.name, f.text]));

/* statistics */
test('columns that follow the tree are not called different, also with twenty letters', () => {
    const random = SS.dice(5),
        leaves = Array.from({ length: 32 }, (_, row) => ({ row, length: .3 }));
    let list = leaves;
    while (list.length > 1) list = Array.from({ length: list.length / 2 }, (_, k) => ({ length: .3, children: [list[2 * k], list[2 * k + 1]] }));
    const evolve = () => {
            const out = [],
                walk = (n, x) => {
                    if (random() < 1 - Math.exp(-n.length)) x = AA[Math.floor(random() * 20)];
                    n.children ? n.children.forEach(c => walk(c, x)) : out[n.row] = x
                };
            walk(list[0], 'A');
            return out
        },
        halves = Array.from({ length: 32 }, (_, j) => j < 16);
    let tried = 0, small = 0;
    while (tried < 400) {
        const c = evolve();
        if (new Set(c).size < 2) continue;
        tried++;
        if (SS.treeSplit(list[0], c, halves, random, 199).p <= .05) small++
    }
    assert.ok(small / tried < .08, small / tried + ' of the columns')
});

test('rows picked from several branches are not called one branch, and a single row is', () => {
    const page = open(['AAAAAAAAAA', 'AAAAAAAAAC', 'AAAAAAAACC', 'DDDDDAAAAA', 'DDDDDAAAAC', 'DDDDDEEAAA', 'DDDDDEEAAC', 'DDDDDEEACC']);
    page.run('analysis()');
    const branch = page.run('rowTree(); branches.map(b => b.list)').find(l => l.length === 3 || l.length === 5);
    assert.ok(branch, 'the tree has a branch of three or five');
    const other = [0, 3, 5];
    page.run(`firstGroup = new Set(${JSON.stringify(other)})`);
    assert.equal(page.run('isOneBranch()'), false);
    page.run(`firstGroup = new Set(${JSON.stringify(branch)})`);
    assert.equal(page.run('isOneBranch()'), true);
    page.run('firstGroup = new Set([4])');
    assert.equal(page.run('isOneBranch()'), true)
});

test('the page says when so many columns are tested that a single one cannot pass', () => {
    const page = open(['ACDEFGHIKL', 'ACDEFGHIKL', 'ACDEFGHIKM', 'ACDEFGHIKM']);
    const say = n => page.run(`showSplit({ key: splitKey(), from: 0, to: 9, tested: Array.from({ length: ${n} }, (_, i) => ({ i: i % 10, a: [1], b: [1], count: { L: [1, 1] }, p: 1, corrected: 1, strength: 0, treeP: .0001, treeCorrected: ${n} / 10000 })), tree: true, clear: [], beyond: [] }); $('splitNote').textContent`);
    assert.match(say(600), /cannot pass|smaller range/);
    assert.doesNotMatch(say(60), /cannot pass|smaller range/)
});

/* the report */
test('coupled columns of an earlier range or alignment are not in the report', async () => {
    const random = SS.dice(3),
        page = open(Array.from({ length: 12 }, () => Array.from({ length: 60 }, (_, i) => i < 30 ? AA[Math.floor(random() * 4)] : 'W').join('')));
    page.run("$('from').value = 1; $('to').value = 30; range()");
    assert.ok((await report(page))['coupled-columns.csv']);
    page.run("$('from').value = 31; $('to').value = 60; range()");
    const files = await report(page);
    assert.equal(files['coupled-columns.csv'], undefined);
    assert.match(files['report.html'], /Fewer than two columns vary/)
});

test('a search for borders that still runs is not reported as finished', async () => {
    const page = open(['A'.repeat(40) + 'DEDEDEDEDEDEDEDEDEDEDEDEDEDEDEDEDEDEDEDE']);
    page.run('analysis(); breathe = () => new Promise(() => {}); findBorders(); 1');
    page.run('breathe = () => Promise.resolve(); 1');
    const html = (await report(page, false))['report.html'];
    assert.doesNotMatch(html, /<h2>Borders in one sequence/);
    assert.match(html, /<li>Borders in one sequence/)
});

test('the report states the tree as it is made: all columns, distances not corrected', async () => {
    const page = open(['MKTAYIAKQRQISF', 'MKTAYIAKQRQISY', 'MRTGYIAKERQISW', 'MRTGYVAKERQVSW']);
    page.run("$('from').value = 3; $('to').value = 9; range()");
    const html = (await report(page))['report.html'];
    assert.doesNotMatch(html, /, corrected for repeated changes/);
    assert.match(html, /not corrected for repeated changes/);
    assert.match(html, /all 14 columns/)
});

test('the report says which columns were paired, how many motifs are kept and why a test is missing', async () => {
    const page = open(['MKTAYIAKQRQISF', 'MKTAYIAKQRQISY', 'MRTGYIAKERQISW']);
    page.run("coupledFor = coupledKey(); coupledFound = { columns: 400, vary: 7800, pairs: [{ a: 0, b: 1, score: .1, mi: .2 }] }; 1");
    page.run("motifFor = [rows, 0, L - 1]; motifFound = Array.from({ length: 8 }, () => ({ kind: 'Comes back', name: 'w', text: 'MK', count: 1, p: .01, places: [{ row: 0, columns: [0, 1] }] })); 1");
    const html = (await report(page, false))['report.html'];
    assert.match(html, /first 400 from the left/);
    assert.match(html, /no evidence of a contact/);
    assert.match(html, /The 8 most surprising motifs/);
    assert.match(html, /only one possible tree/);
    assert.doesNotMatch(html, /dispersion index comes from/i)
});

test('the report counts one as one', async () => {
    const page = open(['MKTAYIAKQRQISF', 'MKTAYIAKQRQISY', 'MKTAYIAKQRQISF']);
    page.run("tracks = [{ row: 0, type: 'exon', from: 0, to: 3, strand: '', text: '' }]; 1");
    const html = (await report(page, false))['report.html'];
    assert.match(html, /and 1 has two letters or more/);
    assert.match(html, /1 feature on 1 of 3 rows/)
});

test('variants are kept in the report as the text they are', async () => {
    const page = open(['ACGTACGT', 'ACGTACGA'], 'DNA');
    page.run("variantText = 'CHROM,POS,REF,ALT\\nx,1,=1+1,B'; 1");
    const files = await report(page, false);
    assert.equal(files['variants.csv'], undefined);
    assert.match(files['variants.txt'], /=1\+1/)
});

test('a session too large to be opened again is not promised in the report', async () => {
    const page = open(['ACGTACGT', 'ACGTACGA'], 'DNA');
    page.run("sessionText = () => 'x'.repeat(SESSION_MOST + 1); 1");
    assert.match((await report(page, false))['report.html'], /session\.json: larger than 20 MB/)
});

/* tracks */
const feature = (id, from, to = from) => ({ id, type: 'site', from, to, strand: '', text: '' });
test('features find the right letters in a row that holds a part of its record', () => {
    const rows = [{ name: 'P53_HUMAN P04637 residues 97-106', seq: 'VPSQ-KTYQGS' }];
    assert.deepEqual(SS.placeGff([feature('P04637', 98), feature('X', 1)], rows).tracks.map(t => t.from), [1]);
    // A range that does not fit the letters says nothing about where they are.
    const wrong = SS.placeGff([feature('P04637', 98), feature('X', 1)], [{ name: 'P53_HUMAN P04637 residues 97-300', seq: 'VPSQ-KTYQGS' }]);
    assert.deepEqual([wrong.tracks.length, wrong.unfit.length], [0, 1])
});

test('a feature of one version or isoform stays off the others', () => {
    const rows = [{ name: 'AT1G01010.1', seq: 'MKVLA' }, { name: 'AT1G01010.2', seq: 'M-VLA' }],
        on = (id, list = rows) => SS.placeGff([feature(id, 1), feature('X', 1)], list).tracks.map(t => t.row);
    assert.deepEqual(on('AT1G01010.2'), [1]);
    assert.deepEqual(on('AT1G01010'), [0, 1], 'a file without versions fits both');
    assert.deepEqual(on('NM_1234.3', [{ name: 'NM_1234.5', seq: 'ACGT' }]), [], 'the letters may stand elsewhere in another version');
    assert.deepEqual(on('NM_1234.3', [{ name: 'NM_1234', seq: 'ACGT' }]), [0])
});

test('tracks of a damaged session are left out', () => {
    for (const row of ['length', -1, 1.5, 2, null, '0']) assert.deepEqual(SS.safeTracks([{ row, type: 'a', from: 0, to: 1, strand: '', text: '' }], [5, 5]), []);
    assert.equal(SS.safeTracks([{ row: 1, type: 'a', from: 0, to: 1, strand: '', text: '' }], [5, 5]).length, 1)
});

test('an alignment and a GFF file dropped together are both read, the alignment first', async () => {
    const page = open(['ACGT']),
        file = (name, text) => ({ name, size: text.length, text: async () => text });
    page.give('files', [file('a.gff', 'new\tx\texon\t2\t3\t.\t+\t.\tID=one\nother\tx\texon\t1\t1\t.\t+\t.\t'), file('b.fasta', '>new\nMKLVAA\n>two\nMKLVAC')]);
    await done(page, 'openFile(files[0], files)');
    assert.deepEqual(page.run('rows.map(r => r.name)'), ['new', 'two']);
    assert.deepEqual(page.run('tracks.map(t => [t.row, t.from, t.to])'), [[0, 1, 2]])
});

/* the piano */
test('a key is held by the main button only, and let go when the release was missed', () => {
    const page = open(['ACGT'], 'DNA', '?view=music'),
        { run, $, fire } = page;
    run('audio = () => new Promise(() => {}); 1');
    const key = $('keys').querySelectorAll('[data-note]')[5],
        e = more => ({ pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: 5, clientY: 5, target: key, preventDefault() {}, ...more }),
        down = x => $('keys').dispatchEvent({ type: 'pointerdown', ...x });
    down(e({ button: 2, buttons: 2 }));
    assert.equal(run('pressed.size'), 0);
    down(e());
    assert.equal(run('pressed.size'), 1);
    fire('pointermove', e({ buttons: 0 }));
    assert.equal(run('pressed.size'), 0)
});

test('a key held by the mouse keeps its note when the octave moves', () => {
    const page = open(['ACGT'], 'DNA', '?view=music'),
        { run, $ } = page;
    run('audio = () => new Promise(() => {}); 1');
    const key = $('keys').querySelectorAll('[data-note]')[5],
        e = type => ({ type, pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: 5, clientY: 5, target: key, preventDefault() {} });
    page.give('underTest', key);
    run('document.elementFromPoint = () => underTest; 1');
    $('keys').dispatchEvent(e('pointerdown'));
    const before = run('[...pressed.values()]');
    run('moveOctave(1)');
    $('keys').dispatchEvent(e('pointermove'));
    assert.deepEqual(run('[...pressed.values()]'), before)
});

/* notes of gaps and letters */
const rowNotes = (page, k) => page.run(`plan.flatMap(x => x.a).filter(e => e.src === 'Row ${k}').map(e => ({ i: e.i, at: e.at, l: e.l, p: e.p }))`),
    set = (page, values) => page.run(Object.entries(values).map(([id, v]) => `$('${id}').value = ${JSON.stringify(v)}`).join(';') + ';refresh();1');

test('in Differences the note of a whole gap sounds only where there is a difference', () => {
    const page = open(['A-C---GTAC', 'A-----GTAC'], 'DNA');
    set(page, { mode: 'Differences', gapNote: 'C3', gapLong: 'The whole gap', human: 0, swing: 0 });
    const dt = page.run('timing().dt'),
        notes = rowNotes(page, 2);
    assert.deepEqual(notes.map(n => n.i), [2]);
    assert.ok(Math.abs(notes[0].l - dt) < 1e-9)
});

test('with swing the note of a whole gap ends where the next letter starts', () => {
    for (const seq of ['ACG---GTAC', 'AC---GTACG']) {
        const page = open([seq, seq], 'DNA');
        set(page, { mode: 'Direct', gapNote: 'C3', gapLong: 'The whole gap', human: 0, swing: 55 });
        const at = page.run('plan.map(x => x.t)'),
            long = rowNotes(page, 1).find(n => seq[n.i] === '-'),
            next = long.i + 3;
        assert.ok(Math.abs(long.at + long.l - at[next]) < 1e-9, seq)
    }
});

test('a stop is silent also when gaps have a note', () => {
    const page = open(['ACD*EFG', 'ACDKEFG']);
    set(page, { mode: 'Direct', gapNote: 'C3' });
    assert.ok(!rowNotes(page, 1).some(n => n.i === 3))
});

test('music that starts inside a whole gap plays the rest of its note', async () => {
    const page = open(['AC----------GT', 'AC----------GT'], 'DNA');
    set(page, { mode: 'Direct', gapNote: 'C3', gapLong: 'The whole gap', human: 0, swing: 0 });
    page.run(`var sent = []; audio = async () => { ctx = { currentTime: 0 } }; routing = () => ({}); fade = () => {}; playNote = (e, t) => sent.push({ i: e.i, l: e.l, t }); drop = () => {}; pos = 6; 1`);
    await done(page, 'play()');
    const sent = page.run('sent'), dt = page.run('timing().dt');
    assert.equal(sent.filter(e => e.i === 2).length, 2, 'one for each row');
    assert.ok(Math.abs(sent[0].l - 6 * dt) < 1e-6, String(sent[0].l / dt))
});

test('a letter with a long note is heard to its end, and the panel says how long it is', async () => {
    const page = open(['ACGT', 'ACGT'], 'DNA'),
        waits = [];
    page.give('setTimeout', (f, ms) => (waits.push(ms), 0));
    page.run("lengths = { A: 4 }; audio = async () => { ctx = { currentTime: 0 } }; routing = () => ({}); sound = () => {}; 1");
    await done(page, "audition('A')");
    assert.ok(waits.some(ms => ms >= 1800), waits.join());
    assert.match(page.$('usedBody').textContent, /1\.8 s/)
});

test('in Entropy the settings of uncertain letters are listed as used', () => {
    const page = open(['ACNGTAC', 'ACNGTAC'], 'DNA');
    page.run("lengths = { A: 4 }; $('mode').value = 'Entropy'; refresh(); 1");
    const notes = page.run('usedParameters().Notes');
    assert.ok('Uncertain letters play' in notes, Object.keys(notes).join());
    assert.match(JSON.stringify(notes), /A ×4/)
});

test('a share link gives no letter lengths of proteins to DNA', () => {
    const page = open(['MKALLWEF', 'MKALIWEF']);
    page.run("lengths = { A: 4, X: .25 }; 1");
    const state = page.run('shrink(collectState())');
    const other = open(['ACGTACGT', 'ACGTACGA'], 'DNA');
    other.run(`applyState(${JSON.stringify(state)}); 1`);
    assert.deepEqual(other.run('lengths'), {});
    const same = open(['MKALLWEF', 'MKALIWEF']);
    same.run(`applyState(${JSON.stringify(state)}); 1`);
    assert.deepEqual(same.run('lengths'), { A: 4 }, 'only letters that have a note here')
});

/* the score of the note map */
test('letters far apart are named by the distance that was chosen', () => {
    const page = open([AA, AA]);
    page.run("tab(5); $('key').value = 'C'; $('scale').value = 'Major pentatonic'; $('mapBy').value = 'Alphabetical'; remap(); 1");
    const text = sound => page.run(`$('fitSound').value = ${JSON.stringify(sound)}; fitText()`);
    assert.match(text('Semitones'), /far apart here: .*24 semitones/);
    for (const s of ['Note names, whatever the octave', 'Steps on the circle of fifths']) assert.doesNotMatch(text(s), /24 semitones/);
    assert.doesNotMatch(text('Steps on the circle of fifths'), /far apart here:[^<]*semitone/)
});

test('no score is written as minus zero', () => {
    const page = open([AA, AA]);
    page.run('tab(5); 1');
    for (const scale of page.run("[...$('scale').options].map(o => o.value ?? o.textContent)").slice(0, 8)) for (const by of ['Alphabetical', 'Water affinity']) {
        page.run(`$('scale').value = ${JSON.stringify(scale)}; $('mapBy').value = '${by}'; remap(); $('fitSound').value = 'Note names, whatever the octave'; 1`);
        assert.doesNotMatch(page.run('fitText()'), /-0\.00/, scale + ', ' + by)
    }
});

test('the menus of the score do not make the found notes out of date', () => {
    const page = open([AA, AA]);
    page.run("$('mode').value = 'Direct'; refresh(); 1");
    const before = page.run('schemeSetting()');
    page.run("$('fitSound').selectedIndex = 1; $('fitHow').selectedIndex = 1; $('fitBases').selectedIndex = 1; 1");
    assert.equal(page.run('schemeSetting()'), before)
});

test('a session from before the score menus opens with their defaults', () => {
    const page = open([AA, AA]);
    const old = JSON.parse(page.run('sessionText()'));
    for (const id of ['fitBy', 'fitSound', 'fitHow', 'fitBases']) delete old.settings[id];
    page.run("$('fitBy').value = 'PAM30'; $('fitHow').value = 'By value'; 1");
    page.run(`openProject(${JSON.stringify(old)}); 1`);
    assert.deepEqual(page.run("[val('fitBy'), val('fitHow')]"), ['BLOSUM62', 'By rank'])
});
