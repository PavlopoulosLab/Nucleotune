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

test('a JASPAR matrix becomes rows with the same letters in every column', () => {
    const read = SS.readAlignment(JASPAR);
    assert.equal(read.format, 'JASPAR matrix');
    assert.equal(read.kind, 'DNA');
    assert.equal(read.rows.length, 20);
    assert.deepEqual(read.columns.map(c => c.c), [{ A: 10 }, { G: 8, T: 2 }, { A: 5, C: 5, G: 5, T: 5 }].map(c => c));
    // The first two columns have 10 of the 20 sites. The rest is gaps.
    assert.deepEqual(read.columns.map(c => c.n), [10, 10, 20]);
    assert.match(read.note, /not real sequences/)
});

test('the older JASPAR form without letters is read too', () => {
    const read = SS.readAlignment('>MA0001 X\n0 3 79\n94 75 4\n1 0 3\n2 19 11\n');
    assert.equal(read.length, 3);
    assert.ok(read.columns[0].c.C > read.columns[0].c.G)
});

test('a MEME file gives its first motif', () => {
    const meme = 'MEME version 4\n\nALPHABET= ACGT\n\nMOTIF one\nletter-probability matrix: alength= 4 w= 2 nsites= 40 E= 0\n0.5 0.5 0 0\n0 0 0.25 0.75\n\nMOTIF two\nletter-probability matrix: alength= 4 w= 1 nsites= 4 E= 0\n1 0 0 0\n';
    const read = SS.readAlignment(meme);
    assert.deepEqual(read.columns.map(c => c.c), [{ A: 20, C: 20 }, { G: 10, T: 30 }]);
    assert.match(read.note, /Only the first/)
});

test('a TRANSFAC matrix is read', () => {
    const read = SS.readAlignment('ID demo\nXX\nP0      A      C      G      T\n01      4      0      0      0      A\n02      0      1      3      0      G\nXX\n//\n');
    assert.deepEqual(read.columns.map(c => c.c), [{ A: 4 }, { G: 3, C: 1 }])
});

test('a table with a letter over each column is read, with shares or counts', () => {
    const read = SS.readAlignment('position,A,G,L,W\n1,1,0,0,0\n2,0.2,0.8,0,0\n3,0,0,0.05,0.05\n');
    assert.equal(read.kind, 'Protein');
    assert.equal(read.rows.length, 64);
    assert.deepEqual(read.columns[1].c, { G: 51, A: 13 });
    // Nine tenths of the last column are gaps.
    assert.equal(read.columns[2].n, 6)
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
    assert.deepEqual(read.columns.map(c => c.c), [{ A: 32 }, { C: 32, G: 32 }]);
    assert.match(read.note, /insertions/)
});

test('sequences are never taken for a matrix, and broken matrices say what is wrong', () => {
    assert.equal(SS.readAlignment('>a\nACGT\n>b\nACGA\n').format, null);
    assert.throws(() => SS.readAlignment('>MA1\nA [ 1 2 3 ]\nC [ 1 2 ]\nG [ 1 2 3 ]\nT [ 1 2 3 ]\n'), /same number of positions/);
    assert.throws(() => SS.readAlignment('>MA1\nA [ 1 -2 ]\nC [ 1 2 ]\nG [ 1 2 ]\nT [ 1 2 ]\n'), /below 0/)
});

test('the same matrix always gives the same rows', () => {
    assert.equal(SS.readAlignment(JASPAR).text, SS.readAlignment(JASPAR).text)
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
    assert.ok(all.every(x => x.made && x.rows > 40));
    const says = all.map(x => x.says).join(' ');
    // The CTCF core, the E box, the GATA box, the TATA box, and the zinc finger with its two cysteines and histidines.
    for (const known of [/CCA[CG]/, /CACGTG/, /TTATCT/, /TATAAA/, /^.*\bF.C..CGK.F.....L..H...H/, /WFQNRRAK/, /ALYDY/]) assert.match(says, known)
});

test('a table of frequencies in a CSV file opens as sequences, not as variants', async () => {
    const page = openStudio();
    const file = (name, text) => ({ name, size: text.length, text: () => Promise.resolve(text) });
    page.give?.({});
    page.run('1');
    const csv = 'position,A,C,G,T\n1,1,0,0,0\n2,0,1,0,0\n';
    await page.wait(`openFile({ name: 'motif.csv', size: 50, text: () => Promise.resolve(${JSON.stringify(csv)}) })`);
    assert.deepEqual(page.run('[rows.length, L, kind]'), [64, 2, 'DNA'])
});

test('Pfam sends the profile of a family, which opens with its name', async () => {
    const page = openStudio();
    page.run("globalThis.fetch = async url => ({ ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode('HMMER3/f\\nNAME  Demo\\nHMM A C G T\\nm\\n  0 0 0 0\\n  0 * * 0 0 0 *\\n  1 0 * * * 1 a\\n  0 0 0 0\\n  0 * * 0 0 0 *\\n//').buffer, url }); $('db').value = 'Pfam · profile'; $('accession').value = 'PF00018'; 1");
    await page.wait("getProfile('PF00018', $('fetchBtn'))");
    assert.match(page.$('remote').textContent, /Loaded the profile of Demo/);
    assert.equal(page.run('SS.fromMatrix(rows)'), true)
});
