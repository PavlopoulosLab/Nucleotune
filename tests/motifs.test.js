// Motifs: the pattern language, the known list, words that come back and conserved blocks.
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
    assert.ok(loop.expected < .05 && SS.standsOut(loop));
    assert.ok(list.every(m => !('p' in m) && !('q' in m)), 'no motif is given a p value');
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

test('a word that comes back is counted in every row, not only where it is a surprise', () => {
    const rows = rowsOf('MKLWHPQRSTADEWHPQRGGNNCCVVAAWHPQRLIMK', 'ACDEFGHIKLMNPQRSTVWY' + 'YWVTSRQPNMLK' + 'WHPQR', 'ACDEFGHIKLMNPQRSTVWY' + 'YWVTSRQPNMLKIHGFE'),
        [word] = SS.repeatedWords(rows, 0, 36),
        alone = SS.repeatedWords(rows.slice(0, 1), 0, 36)[0];
    assert.equal(word.text, 'WHPQR');
    assert.deepEqual([word.count, alone.count], [4, 3]);
    assert.deepEqual(word.places.map(p => p.row), [0, 0, 0, 1]);
    // Each row adds what its own letters would give, also the row without the word.
    const share = (seq, x) => [...seq].filter(l => l === x).length / seq.length,
        expected = rows.reduce((s, r) => s + (r.seq.length - 4) * [...'WHPQR'].reduce((p, x) => p * share(r.seq, x), 1), 0);
    assert.ok(Math.abs(word.expected - expected) < 1e-12)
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
    assert.ok(block.order < .05 && SS.standsOut(block));
    assert.deepEqual(SS.conservedBlocks(rowsOf('ACDEFGHIKLMN', 'ACDEFGHIKLMN', 'ACDEFGHIKLMN'), 'Protein', 0, 11, 4, SS.dice(1), 99), [])
});

test('the chance of many matches is right where hundreds are expected', () => {
    // Sums of the Poisson distribution on a log scale.
    assert.ok(Math.abs(SS.atLeast(1400, 1280) - .000493) < 1e-6);
    assert.ok(Math.abs(SS.atLeast(1200, 1280) - .988383) < 1e-6);
    assert.ok(Math.abs(SS.atLeast(820, 740) - .0019986) < 1e-7)
});

test('random sequences seldom have words that come back or a rare known motif, however many rows they are', () => {
    const random = SS.dice(3),
        any = (letters, n) => Array.from({ length: n }, () => letters[Math.floor(random() * letters.length)]).join('');
    let words = 0,
        known = 0;
    for (let i = 0; i < 20; i++) {
        words += SS.repeatedWords(rowsOf(...Array.from({ length: 10 }, () => any('ACGT', 100))), 0, 99, 10).length > 0;
        known += SS.knownMotifs(rowsOf(...Array.from({ length: 40 }, () => any('ACDEFGHIKLMNPQRSTVWY', 100))), 'Protein', 0, 99).some(m => m.order < .05)
    }
    assert.ok(words <= 2, words + ' of 20');
    assert.ok(known <= 4, known + ' of 20');
    // A pattern that nearly any sequence holds does not stand out.
    const seq = SS.shuffleLetters('ACDEFGHIKLMNPQRSTVWY'.repeat(20), SS.dice(4)),
        site = SS.knownMotifs(rowsOf(seq), 'Protein', 0, 399).find(m => m.name.startsWith('CK2'));
    assert.ok(site.count > 0 && site.expected > 1);
    assert.equal(SS.standsOut(site), false)
});

test('all four calcium loops of calmodulin are found', () => {
    const seq = 'MADQLTEEQIAEFKEAFSLFDKDGDGTITTKELGTVMRSLGQNPTEAELQDMINEVDADGNGTIDFPEFLTMMARKMKDTDSEEEIREAFRVFDKDGNGYISAAELRHVMTNLGEKLTDEEVDEMIREADIDGDGQVNYEEFVQMMTAK',
        loops = SS.knownMotifs(rowsOf(seq), 'Protein', 0, seq.length - 1).find(m => m.name.startsWith('Calcium'));
    assert.deepEqual(loops.places.map(p => p.columns[0] + 1), [21, 57, 94, 130])
});

test('a column of unknown letters says nothing', () => {
    assert.deepEqual(SS.columnBits(rowsOf('NA', 'NA'), 'DNA'), [0, 2]);
    assert.equal(SS.columnBits(rowsOf('X', 'X'), 'Protein')[0], 0)
});

test('unknown letters hide no word beside them, and make no word look rare', () => {
    const word = 'ACGTTGCA',
        n = 'N'.repeat(10),
        texts = seq => SS.repeatedWords(rowsOf(seq), 0, seq.length - 1, 10, 'DNA').map(m => m.text);
    // The longer word with N comes back as often, but it is not the finding.
    assert.deepEqual(texts('GATTACAGGCTC' + word + n + 'TTAGGCATCAGT' + word + n + 'CCATGACTGATA' + word + n + 'GTCATGCCAT'), [word]);
    // Half the letters are unknown, and the others are not rarer for it.
    const [half] = SS.repeatedWords(rowsOf('ACGTTGCACC' + 'ACGTTGCAGG' + 'N'.repeat(20)), 0, 39, 8, 'DNA'),
        [none] = SS.repeatedWords(rowsOf('ACGTTGCACC' + 'ACGTTGCAGG'), 0, 19, 8, 'DNA');
    assert.equal(half?.order, none?.order);
    // One mostly unknown column does not take the block away.
    const random = SS.dice(5),
        any = n => Array.from({ length: n }, () => 'ACDEFGHIKLMNPQRSTVWY'[Math.floor(random() * 20)]).join(''),
        [block] = SS.conservedBlocks(rowsOf(...Array.from({ length: 8 }, (_, j) => any(20) + 'WCW' + (j < 5 ? 'X' : 'H') + 'CW' + any(20))), 'Protein', 0, 45, 6, SS.dice(1), 199);
    assert.equal(block.text, 'WCWxCW')
});

test('the expected number and the order of a motif in DNA and RNA are the ones worked out by hand', () => {
    // 20 letters: 5 A and 6 T. The pattern AATAAA has 15 places, each with a chance of .25 ** 5 * .3.
    const expected = 15 * .25 ** 5 * .3;
    for (const [kind, seq] of [['DNA', 'AATAAATTTTTGGGGGCCCC'], ['RNA', 'AAUAAAUUUUUGGGGGCCCC']]) {
        const signal = SS.knownMotifs(rowsOf(seq), kind, 0, 19).find(m => m.name === 'Polyadenylation signal');
        assert.ok(Math.abs(signal.expected - expected) < 1e-12, kind + ' ' + signal.expected);
        assert.ok(Math.abs(signal.order - (1 - Math.exp(-expected))) < 1e-12, kind + ' ' + signal.order)
    }
});

test('the order of a block counts the alignment itself with its shuffled versions', () => {
    // Four conserved columns in a row among sixteen. A die that always shows 0 puts the first column last, so no shuffled
    // version has four in a row.
    const rows = rowsOf('WWWW' + 'ACDEFGHIKLMN', 'WWWW' + 'CDEFGHIKLMNA', 'WWWW' + 'DEFGHIKLMNAC'),
        [block] = SS.conservedBlocks(rows, 'Protein', 0, 15, 4, () => 0, 99);
    assert.equal(block.text, 'WWWW');
    assert.equal(block.order, 1 / 100)
});
