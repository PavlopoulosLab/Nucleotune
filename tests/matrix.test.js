import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/alignment.js';
import '../js/core/matrix.js';
import '../js/core/formats.js';
import '../js/core/stats.js';
import '../js/core/viewer.js';
import '../js/core/logosound.js';

const SS = globalThis.SS,
    JASPAR = '>MA0000.1\tDEMO\nA  [ 10 0 5 ]\nC  [ 0 0 5 ]\nG  [ 0 8 5 ]\nT  [ 0 2 5 ]\n';

// Six digits are enough: the shares come from divisions.
const shares = read => read.columns.map(c => Object.fromEntries(Object.entries(c.c).map(([x, v]) => [x, +v.toFixed(6)])));

test('a JASPAR matrix keeps its probabilities, and no sequences are made up', () => {
    const read = SS.readAlignment(JASPAR);
    assert.equal(read.format, 'JASPAR matrix');
    assert.equal(read.kind, 'DNA');
    assert.deepEqual(read.rows, [{ name: SS.CONSENSUS_ROW, seq: 'AGA' }]);
    assert.deepEqual(shares(read), [{ A: 1 }, { G: .8, T: .2 }, { A: .25, C: .25, G: .25, T: .25 }]);
    assert.deepEqual(read.columns.map(c => c.n), [1, 1, 1]);
    // Each position was counted in its own number of sites.
    assert.deepEqual(read.columns.map(c => c.sites), [10, 10, 20]);
    assert.deepEqual(read.profile, { format: 'JASPAR matrix', sites: 20 });
    assert.equal(read.text.trim(), JASPAR.trim());
    assert.match(read.note, /no real sequence/)
});

test('the older JASPAR form without letters is read too', () => {
    const read = SS.readAlignment('>MA0001 X\n0 3 79\n94 75 4\n1 0 3\n2 19 11\n');
    assert.equal(read.length, 3);
    assert.ok(read.columns[0].c.C > read.columns[0].c.G)
});

test('a MEME file gives its first motif', () => {
    const meme = 'MEME version 4\n\nALPHABET= ACGT\n\nMOTIF one\nletter-probability matrix: alength= 4 w= 2 nsites= 40 E= 0\n0.5 0.5 0 0\n0 0 0.25 0.75\n\nMOTIF two\nletter-probability matrix: alength= 4 w= 1 nsites= 4 E= 0\n1 0 0 0\n';
    const read = SS.readAlignment(meme);
    assert.deepEqual(read.columns.map(c => c.c), [{ A: .5, C: .5 }, { G: .25, T: .75 }]);
    assert.deepEqual(read.columns.map(c => c.sites), [40, 40]);
    assert.doesNotMatch(read.text, /MOTIF two/);
    assert.match(read.note, /Only the first/)
});

test('a TRANSFAC matrix is read', () => {
    const read = SS.readAlignment('ID demo\nXX\nP0      A      C      G      T\n01      4      0      0      0      A\n02      0      1      3      0      G\nXX\n//\n');
    assert.deepEqual(read.columns.map(c => c.c), [{ A: 1 }, { C: .25, G: .75 }])
});

test('a table with a letter over each column is read, with shares or counts', () => {
    const read = SS.readAlignment('position,A,G,L,W\n1,1,0,0,0\n2,0.2,0.8,0,0\n3,0,0,0.05,0.05\n');
    assert.equal(read.kind, 'Protein');
    assert.equal(read.rows.length, 1);
    assert.deepEqual(shares(read)[1], { A: .2, G: .8 });
    // Nine tenths of the last column are gaps. How many sites there were, a table of shares does not say.
    assert.ok(Math.abs(read.columns[2].n - .1) < 1e-9);
    assert.equal(read.profile.sites, 0)
});

test('a HMMER3 profile gives its match states, and gaps where rows skip them', () => {
    const ln = p => p ? (-Math.log(p)).toFixed(5) : '*',
        line = v => v.map(ln).join(' '),
        hmm = ['HMMER3/f [3.3 | Nov 2019]', 'NAME  Demo', 'LENG  2', 'ALPH  DNA', 'HMM          A        C        G        T',
            '            m->m     m->i     m->d     i->m     i->i     d->m     d->d', line([.25, .25, .25, .25]), line([.5, 0, .5, 1, 0, 1, 0]),
            '      1   ' + line([1, 0, 0, 0]) + '      1 A - - -', line([.25, .25, .25, .25]), line([1, 0, 0, 1, 0, 1, 0]),
            '      2   ' + line([0, .5, .5, 0]) + '      2 c - - -', line([.25, .25, .25, .25]), line([1, 0, 0, 1, 0, 1, 0]), '//'].join('\n');
    const read = SS.readAlignment(hmm);
    assert.equal(read.format, 'HMMER profile');
    assert.deepEqual(read.columns.map(c => Object.fromEntries(Object.entries(c.c).map(([x, v]) => [x, +v.toFixed(5)]))), [{ A: .5 }, { C: .5, G: .5 }]);
    assert.deepEqual(read.columns.map(c => +c.n.toFixed(5)), [.5, 1]);
    assert.equal(read.profile.sites, 0);
    assert.match(read.note, /insertions/)
});

test('the first of several matrices is kept with its numbers, whatever stands before it', () => {
    const matrix = (a, b) => 'letter-probability matrix: alength= 4 w= 2 nsites= 40 E= 0\n' + a + '\n' + b + '\n',
        // The text output of MEME names a motif several times before its numbers, and TRANSFAC begins with a block of its own.
        files = [
            'MEME version 5.5\n\nALPHABET= ACGT\n\nMOTIF AC MEME-1\twidth = 2\n\n\tMotif AC MEME-1 Description\n\n\tMotif AC MEME-1 position-specific probability matrix\n' + matrix('0.5 0.5 0 0', '0 0 0.25 0.75') + '\n\nMOTIF GG MEME-2\n' + matrix('0 0 1 0', '0 0 1 0'),
            'VV  TRANSFAC MATRIX TABLE\nXX\n//\nAC  M1\nXX\nP0 A C G T\n01 5 5 0 0 M\n02 0 0 5 15 T\nXX\n//\nAC  M2\nP0 A C G T\n01 0 0 4 0 G\n//\n'
        ];
    for (const file of files) {
        const read = SS.readAlignment(file),
            again = SS.readAlignment(read.text);
        assert.ok(read.text.length < file.length);
        assert.deepEqual(again.columns.map(c => c.c), read.columns.map(c => c.c));
        assert.deepEqual(shares(read), [{ A: .5, C: .5 }, { G: .25, T: .75 }])
    }
});

test('rounded shares and percentages are not taken for counts', () => {
    const letters = [...'ACDEFGHIKLMNPQRSTVWY'],
        table = rows => 'position,' + letters.join(',') + '\n' + rows.map((r, i) => i + 1 + ',' + letters.map((_, k) => r[k] ?? 0).join(',')).join('\n') + '\n';
    // Ten times 0.105, written as 0.11 or 0.10, comes to 1.05.
    let read = SS.readAlignment(table([[.11, .11, .11, .11, .11, .1, .1, .1, .1, .1], [.25, .25]]));
    assert.equal(read.profile.sites, 0);
    assert.deepEqual(read.columns.map(c => +c.n.toFixed(6)), [1, .5]);
    read = SS.readAlignment(table([[33.3, 33.3, 33.4], [25.5, 24.5]]));
    assert.equal(read.profile.sites, 0);
    assert.deepEqual(read.columns.map(c => +c.n.toFixed(6)), [1, .5]);
    // Counts stay counts, also a hundred of them or only two.
    assert.equal(SS.readAlignment(table([[60, 40], [50, 50]])).profile.sites, 100);
    assert.equal(SS.readAlignment(table([[1, 1], [2]])).profile.sites, 2)
});

test('sequences are never taken for a matrix, and broken matrices say what is wrong', () => {
    assert.equal(SS.readAlignment('>a\nACGT\n>b\nACGA\n').format, null);
    assert.throws(() => SS.readAlignment('>MA1\nA [ 1 2 3 ]\nC [ 1 2 ]\nG [ 1 2 3 ]\nT [ 1 2 3 ]\n'), /same number of positions/);
    assert.throws(() => SS.readAlignment('>MA1\nA [ 1 -2 ]\nC [ 1 2 ]\nG [ 1 2 ]\nT [ 1 2 ]\n'), /below 0/)
});

test('the text that is kept opens again as the same profile', () => {
    const read = SS.readAlignment(JASPAR + '>MA2\nA [ 1 ]\nC [ 1 ]\nG [ 1 ]\nT [ 1 ]\n');
    assert.deepEqual(shares(SS.readAlignment(read.text, read.kind)), shares(read));
    assert.equal(read.length, 3);
    assert.doesNotMatch(read.text, /MA2/)
});

test('the alphabet comes from all letters of a matrix and not from its consensus', () => {
    assert.equal(SS.readAlignment('>x\nA [ 9 0 ]\nC [ 0 9 ]\nG [ 1 0 ]\nU [ 0 1 ]\n').kind, 'RNA');
    // The consensus GAT looks like DNA.
    assert.equal(SS.readAlignment('position,A,G,T,W\n1,0,0.9,0,0.1\n2,1,0,0,0\n3,0,0,1,0\n').kind, 'Protein')
});

test('the correction of a logo uses the number of sites and not the one row', () => {
    const [sure] = SS.readAlignment('>x\nA [ 1000 ]\nC [ 0 ]\nG [ 0 ]\nT [ 0 ]\n').columns,
        [unknown] = SS.readAlignment('position,A,C,G,T\n1,1,0,0,0\n').columns,
        bits = (c, few) => SS.logo(c, 'DNA', 1, few).reduce((s, x) => s + x.bits, 0);
    assert.ok(Math.abs(2 - bits(sure, true) - SS.fewRows(1000, 'DNA')) < 1e-9);
    assert.equal(bits(unknown, true), 2)
});

const column = c => ({ c, n: Object.values(c).reduce((a, b) => a + b, 0), h: SS.entropy(Object.values(c)) }),
    notes = (c, rows, more) => SS.logoNotes(column(c), 'Protein', rows, more);
test('a note of the logo is as loud as its letter is tall', () => {
    assert.deepEqual(notes({ A: 10 }, 10), [{ letter: 'A', loud: 1, late: 0, long: 1 }]);
    const [g, a] = notes({ G: 8, A: 2 }, 10);
    assert.equal(g.letter, 'G');
    assert.ok(Math.abs(g.loud / a.loud - 4) < 1e-9);
    assert.ok(Math.abs(g.loud + a.loud - (1 - .7219281 / Math.log2(20))) < 1e-6);
    const [l, i] = notes({ L: 5, I: 5 }, 10);
    assert.equal(l.loud, i.loud)
});

test('gaps make a column quieter once, not twice', () => {
    const [full] = notes({ A: 10 }, 10), [few] = notes({ A: 1 }, 10);
    assert.ok(Math.abs(few.loud - full.loud / 10) < 1e-9)
});

test('the letters sound together, one after another, or only the common ones', () => {
    const c = { A: 5, G: 3, L: 1, W: 1 };
    assert.deepEqual(notes(c, 10, { how: 'Chord' }).map(n => n.late), [0, 0, 0, 0]);
    const arp = notes(c, 10, { how: 'Arpeggio' });
    assert.deepEqual(arp.map(n => n.letter).slice(0, 2), ['A', 'G']);
    assert.deepEqual(arp.map(n => n.late), [0, .25, .5, .75]);
    assert.deepEqual(arp.map(n => n.long), [.25, .25, .25, .25]);
    assert.deepEqual(notes(c, 10, { how: 'Two most common letters' }).map(n => n.letter), ['A', 'G'])
});

test('two columns with one consensus and one entropy sound different', () => {
    const a = notes({ A: 8, G: 2 }, 10), b = notes({ A: 8, W: 2 }, 10);
    assert.equal(column({ A: 8, G: 2 }).h, column({ A: 8, W: 2 }).h);
    assert.notDeepEqual(a.map(n => n.letter), b.map(n => n.letter))
});

test('an empty column is silent, and the correction for few rows makes a column quieter', () => {
    assert.deepEqual(notes({}, 10), []);
    assert.ok(notes({ A: 2 }, 2, { few: true })[0].loud < notes({ A: 2 }, 2)[0].loud / 2)
});

const { openStudio } = await import('./helpers/studio.js');
const matrices = "shelf.flatMap((x, i) => SS.MATRICES[x[2]] ? [i] : [])";
test('the matrix examples open as logos with the letters everyone knows', () => {
    const { run, $ } = openStudio(),
        read = i => run(`(pick(${i}), refresh(), { kind, rows: rows.length, says: cols.map(c => c.c && c.top).join(''), made: !$('madeRows').hidden })`),
        all = run(matrices).map(read);
    assert.equal(all.length, 8);
    assert.ok(all.every(x => x.made && x.rows === 1));
    const says = all.map(x => x.says).join(' ');
    // The CTCF core, the E box, the GATA box, the TATA box, and the zinc finger with its two cysteines and histidines.
    for (const known of [/CCA[CG]/, /CACGTG/, /TTATCT/, /TATAAA/, /^.*\b[FY].C..CGK.F.....L..H...H/, /WFQNRRAK/, /ALYDY/]) assert.match(says, known)
});

test('a table of frequencies in a CSV file opens as a profile, not as variants', async () => {
    const page = openStudio();
    const file = (name, text) => ({ name, size: text.length, text: () => Promise.resolve(text) });
    page.give?.({});
    page.run('1');
    const csv = 'position,A,C,G,T\n1,1,0,0,0\n2,0,1,0,0\n';
    await page.wait(`openFile({ name: 'motif.csv', size: 50, text: () => Promise.resolve(${JSON.stringify(csv)}) })`);
    assert.deepEqual(page.run('[rows.length, L, kind]'), [1, 2, 'DNA'])
});

test('Pfam sends the profile of a family, which opens with its name', async () => {
    const page = openStudio();
    page.run("globalThis.fetch = async url => ({ ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode('HMMER3/f\\nNAME  Demo\\nHMM A C G T\\nm\\n  0 0 0 0\\n  0 * * 0 0 0 *\\n  1 0 * * * 1 a\\n  0 0 0 0\\n  0 * * 0 0 0 *\\n//').buffer, url }); $('db').value = 'Pfam · profile'; $('accession').value = 'PF00018'; 1");
    await page.wait("getProfile('PF00018', $('fetchBtn'))");
    assert.match(page.$('remote').textContent, /Loaded the profile of Demo/);
    assert.equal(page.run('profile.format'), 'HMMER profile')
});

const HMM_LIKE = 'position,A,G,L,W\n' + Array.from({ length: 30 }, (_, i) => i + 1 + (i % 3 ? ',0.1,0.2,0.6,0.1' : ',0.5,0.3,0.1,0')).join('\n') + '\n',
    // What version 1.0.0 made of a matrix, and what its sessions still hold.
    OLD_ROWS = Array.from({ length: 64 }, (_, i) => `>Matrix row ${i + 1}\n${'ACDEFGHIKLMNPQRSTVWY'.slice(i % 20) + 'ACDEFGHIKLMNPQRSTVWY'.slice(0, i % 20)}`).join('\n');
for (const [name, text] of [['a profile', HMM_LIKE], ['the rows an earlier version made from a matrix', OLD_ROWS]]) test('no test runs on ' + name, async () => {
    const page = openStudio(),
        { run, $ } = page;
    run(`load(${JSON.stringify(text)}, 'x'); refresh(); analysis(); 1`);
    await page.wait('Promise.all([testChance(), findBorders(), compareLikeness(), shuffleMaps(), compareGroups(), testBranches()])');
    run('findMotifChords(); findCoupled(); showDuo(); showMany(); showLandscape(); fillSplit(); 1');
    for (const id of ['chanceNote', 'changeNote', 'likeNote', 'motifChordNote', 'landNote', 'splitFew', 'duoOut', 'manyOut', 'near', 'cmpStats', 'pairs']) assert.match($(id).textContent, /not from sequences/, id);
    assert.deepEqual(run('[findings.length, motifFound.length, energies.length, branches.length, foundResults.length, !!likeness, !!coupledFound, !!rowTree(), groupsReady()]'), [0, 0, 0, 0, 0, false, false, false, false]);
    assert.equal($('coupledGo').disabled, true);
    assert.equal($('nearPair').hidden, true);
    run('openNet(); 1');
    assert.match(run("$('motifNetNote').textContent"), /not from sequences/);
    const report = await page.wait('reportFiles(true)');
    assert.doesNotMatch(report[0].text, /p = |p &lt; /);
    assert.match(report[0].text, /not from sequences/);
    assert.doesNotMatch(report[0].text, /Which rows fit the family|averaged over all pairs|too large for it/);
    assert.ok(!report.some(f => /energy/.test(f.name)))
});

test('a profile sounds and shows its probabilities', () => {
    const { run, $, downloads } = openStudio();
    run(`load(${JSON.stringify(HMM_LIKE)}, 'x'); refresh(); 1`);
    assert.match($('stats').innerHTML, /Mean information/);
    assert.match($('info').textContent, /A 50\.0%, G 30\.0%/);
    // Loudness of the letters in a chord follows their share.
    run("$('mode').value = 'Sequence logo'; refresh(); 1");
    const [a, g] = run("events().filter(e => e.i === 0).map(e => [e.p, e.v])");
    assert.ok(a[1] > g[1]);
    run("chooseBio(4); 1");
    assert.ok(run("events().filter(e => e.i === 1).length") >= 4);
    $('colcsv').onclick();
    assert.match(downloads.at(-1).text, /\n"1","1","A","A","0\.5556","0\.1000"/);
    // Repeats, rhythms and maps of rows would be those of the consensus, which is no sequence.
    run("tab(13); 1");
    assert.match($('repeatTable').innerHTML, /nothing to test or to compare/);
    assert.equal($('rhythmBest').textContent, '');
    for (const map of ['Similarity of rows', 'Rows as points', 'Dot plot']) assert.match(run(`($('mapKind').value = '${map}', makeMap().note)`), /not from sequences/, map);
    // The saved table brings back the letters, the gaps and the number of sites.
    for (const text of [HMM_LIKE, HMM_LIKE.replace('0.5,0.3,0.1,0', '0.5,0.3,0.185,0'), JASPAR]) {
        run(`load(${JSON.stringify(text)}, 'x'); refresh(); 1`);
        $('logoTable').onclick();
        const kept = 'Object.entries(c.c).map(([x, v]) => x + v.toFixed(9)).sort().join(), +c.n.toFixed(6), c.sites',
            again = JSON.stringify(downloads.at(-1).text);
        assert.deepEqual(run(`SS.readAlignment(${again}).columns.map(c => [${kept}])`), run(`cols.map(c => [${kept}])`));
        assert.equal(run(`SS.readAlignment(${again}).profile.sites`), run('profile.sites'))
    }
});

test('a profile comes back from a session and from undo, and an old session keeps its rows', async () => {
    const page = openStudio(),
        { run, $ } = page;
    run(`load(${JSON.stringify(HMM_LIKE)}, 'x'); refresh(); 1`);
    const before = run('cols.map(c => c.c)');
    $('project').click();
    const saved = page.downloads.at(-1).text,
        other = openStudio({ agreed: true });
    await other.$('restore').onchange.call({ files: [{ text: async () => saved }], value: '' });
    assert.deepEqual(other.run('cols.map(c => c.c)'), before);
    assert.equal(other.run('rows.length + profile.format'), 1 + run('profile.format'));
    other.run("remember(); load('>a\\nACGT\\n>b\\nACGA', 'y'); refresh(); 1");
    assert.equal(other.run('profile'), null);
    other.run('undo(); 1');
    assert.deepEqual(other.run('cols.map(c => c.c)'), before);
    const old = openStudio({ agreed: true });
    old.run(`load(${JSON.stringify(OLD_ROWS)}, 'old'); refresh(); 1`);
    old.$('project').click();
    await other.$('restore').onchange.call({ files: [{ text: async () => old.downloads.at(-1).text }], value: '' });
    assert.deepEqual(other.run('[rows.length, profile, madeUp()]'), [64, null, true]);
    assert.match(other.$('madeRows').textContent, /earlier version/)
});

test('the Explorer reads a profile as probabilities', () => {
    const { run, $ } = openStudio({ file: 'explore.html' });
    run(`open({ text: ${JSON.stringify(HMM_LIKE)}, title: 'x', type: 'Auto' }); 1`);
    assert.match($('summary').textContent, /One protein profile, 30 columns/);
    assert.match(run('SS.describe(al, 1)'), /L 60%, G 20%/);
    run("jump('difference', 1); 1");
    assert.match($('say').textContent, /holds no sequences/)
});
