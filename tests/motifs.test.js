// Motifs: the pattern language, the known list, words that come back, conserved blocks and the shared motif.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/alignment.js';
import '../js/core/viewer.js';
import '../js/core/stats.js';
import '../js/core/motifs.js';

const { SS } = globalThis;
const rowsOf = (...seqs) => seqs.map((seq, i) => ({ name: 'r' + i, seq }));

test('a motif may leave the number of letters open, and the shortest fit counts', () => {
    const [hit, ...more] = SS.findMotif(rowsOf('AACAACMMMMMMMMMMMMHLLLHAA'), 'C-x(2,4)-C-x(12)-H-x(3,5)-H', 'Protein');
    assert.deepEqual([hit.from, hit.to, more.length], [2, 22, 0]);
    // Gaps are stepped over, and the columns of the letters are kept.
    assert.deepEqual(SS.findMotif(rowsOf('AC--GGCA'), 'C-x(1,3)-C', 'Protein')[0].columns, [1, 4, 5, 6]);
    for (const wrong of ['x(3,2)', 'x(0)', '', 'x(', 'A(99)-A(99)']) assert.throws(() => SS.findMotif(rowsOf('AAA'), wrong, 'Protein'), /Write the motif/, wrong)
});

test('every known motif can be read, and names its source', () => {
    for (const m of SS.KNOWN_MOTIFS) {
        assert.ok(SS.motifSteps(m.pattern, m.kind === 'Protein').length, m.name);
        assert.match(m.doi, /^10\.\d{4,}\/\S+$/, m.name);
        assert.match(m.source, / \d{4}$/, m.name)
    }
});

test('known motifs are found with the number that chance would give', () => {
    // The P-loop of human HRAS, GAGGVGKS.
    const list = SS.knownMotifs(rowsOf('MTEYKLVVVGAGGVGKSALTIQLIQNHFVDEYDPTIEDSYRKQVVIDGETCLLDILDTAG'), 'Protein', 0, 59),
        loop = list.find(m => m.name.startsWith('P-loop'));
    assert.equal(loop.count, 1);
    assert.deepEqual(loop.places[0].columns, [9, 10, 11, 12, 13, 14, 15, 16]);
    assert.ok(loop.expected < .05 && loop.p < .05);
    assert.ok(list.every(m => m.q >= m.p && m.q <= 1));
    // Outside the range there is nothing, and RNA is read as DNA.
    assert.equal(SS.knownMotifs(rowsOf('MTEYKLVVVGAGGVGKSALT'), 'Protein', 12, 19).some(m => m.name.startsWith('P-loop')), false);
    assert.ok(SS.knownMotifs(rowsOf('GGCCAAUAAAGGCC'), 'RNA', 0, 13).some(m => m.name === 'Polyadenylation signal'))
});

test('the chance of k or more follows the Poisson distribution', () => {
    assert.equal(SS.atLeast(0, 2), 1);
    assert.ok(Math.abs(SS.atLeast(1, 1) - (1 - Math.exp(-1))) < 1e-12);
    assert.ok(Math.abs(SS.atLeast(3, .5) - .014387677966970713) < 1e-12);
    assert.ok(SS.atLeast(12, .1) > 0 && SS.atLeast(12, .1) < 1e-18)
});

test('words that come back are found once, in their longest form', () => {
    const seq = 'MKLWHPQRSTADEWHPQRGGNNCCVVAAWHPQRLIMK',
        found = SS.repeatedWords(rowsOf(seq), 0, seq.length - 1);
    assert.equal(found[0].text, 'WHPQR');
    assert.deepEqual(found[0].places.map(p => p.columns[0]), [3, 13, 28]);
    assert.ok(!found.some(f => f.text === 'HPQR'));
    // One long run of a letter is no word that comes back by surprise.
    assert.deepEqual(SS.repeatedWords(rowsOf('AAAAAAAAAAAA'), 0, 11), [])
});

test('shuffled sequences seldom have words that come back', () => {
    const random = SS.dice(3),
        letters = 'ACDEFGHIKLMNPQRSTVWY'.repeat(10);
    let found = 0;
    for (let i = 0; i < 40; i++) found += SS.repeatedWords(rowsOf(SS.shuffleLetters(letters, random)), 0, 199).length > 0;
    assert.ok(found <= 6, found + ' of 40')
});

test('a conserved block stands out from changing columns, and even columns have none', () => {
    const random = SS.dice(5),
        any = n => Array.from({ length: n }, () => 'ACDEFGHIKLMNPQRSTVWY'[Math.floor(random() * 20)]).join(''),
        rows = rowsOf(...Array.from({ length: 8 }, () => any(20) + 'WCHWCH' + any(20))),
        [block] = SS.conservedBlocks(rows, 'Protein', 0, 45, 6, SS.dice(1), 199);
    assert.equal(block.text, 'WCHWCH');
    assert.deepEqual(block.places[0].columns, [20, 21, 22, 23, 24, 25]);
    assert.ok(block.p < .05);
    assert.deepEqual(SS.conservedBlocks(rowsOf('ACDEFGHIKLMN', 'ACDEFGHIKLMN', 'ACDEFGHIKLMN'), 'Protein', 0, 11, 4, SS.dice(1), 99), [])
});

test('the shared motif is found at another place in each sequence, the same way every time', () => {
    const random = SS.dice(9),
        any = n => Array.from({ length: n }, () => 'ACGT'[Math.floor(random() * 4)]),
        at = [5, 22, 13, 30, 2, 17, 26, 9],
        lists = at.map(k => [...any(k), ...'TGACGTCATC', ...any(40 - k)]),
        found = SS.sharedMotif(lists, 10, SS.dice(1));
    assert.ok(found.at.filter((x, i) => x === at[i]).length >= 7, String(found.at));
    assert.deepEqual(SS.sharedMotif(lists, 10, SS.dice(1)), found)
});
