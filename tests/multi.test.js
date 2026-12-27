// Statistics on two, three and many rows: the chi-square tail, eigenvectors, ordinations, the three-row tests,
// covarying columns, the site-independent energy and the landscape of conserved letters.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/stats.js';
import '../js/core/multi.js';

const { SS } = globalThis;
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, a + ' is not within ' + by + ' of ' + b);
const dist = (p, q) => Math.hypot(...p.map((x, k) => x - q[k]));

test('the chi-square tail matches the tables', () => {
    near(SS.chiSquareP(3.841459, 1), .05, 1e-6);
    near(SS.chiSquareP(5.991465, 2), .05, 1e-6);
    near(SS.chiSquareP(18.307038, 10), .05, 1e-6);
    near(SS.chiSquareP(.454936, 1), .5, 1e-6);
    near(SS.chiSquareP(40, 3), 1.0658e-8, 1e-11);
    assert.equal(SS.chiSquareP(0, 4), 1)
});

test('eigenvalues and vectors of a symmetric matrix, largest first', () => {
    const { values, vectors } = SS.eigenSymmetric([[2, 1, 0], [1, 2, 0], [0, 0, 5]]);
    values.forEach((v, k) => near(v, [5, 3, 1][k], 1e-9));
    near(Math.abs(vectors[0][2]), 1, 1e-9);
    near(Math.abs(vectors[1][0]), Math.SQRT1_2, 1e-9);
    near(vectors[1][0], vectors[1][1], 1e-9)
});

test('scaling distances into three dimensions keeps distances that three dimensions can hold', () => {
    const points = [[0, 0, 0], [3, 0, 0], [0, 4, 0], [0, 0, 2], [1, 1, 1]],
        D = points.map(p => points.map(q => dist(p, q))),
        { coords, explained } = SS.mds(D, 3);
    for (let i = 0; i < 5; i++)
        for (let j = 0; j < 5; j++) near(dist(coords[i], coords[j]), D[i][j], 1e-6);
    near(explained.reduce((a, b) => a + b, 0), 1, 1e-9)
});

test('the first principal component parts two families of rows', () => {
    const seqs = ['AAAAAAAAAA', 'AAAAAAAAAC', 'AAAAAAAACA', 'TTTTTTTTTT', 'TTTTTTTTTG', 'TTTTTTTTGT'],
        { coords, explained } = SS.pca(seqs);
    const first = coords.map(c => c[0]);
    assert.ok(first.slice(0, 3).every(x => Math.sign(x) === Math.sign(first[0])));
    assert.ok(first.slice(3).every(x => Math.sign(x) === -Math.sign(first[0])));
    assert.ok(explained[0] > .8 && explained[0] > explained[1]);
    assert.ok(explained.reduce((a, b) => a + b, 0) <= 1 + 1e-9)
});

test('distances in windows count only columns where both rows have a letter', () => {
    const w = SS.windowDistances(['AAAAAAAA', 'AAAATTTT', 'AA--AAAA'], 4, 4, 'DNA');
    assert.deepEqual(w.starts, [0, 4]);
    assert.deepEqual(w.pairs, [[0, 1], [0, 2], [1, 2]]);
    assert.deepEqual(w.d, [[0, 0, 0], [1, 0, 1]]);
    // Fewer than half a window in common gives nothing.
    assert.deepEqual(SS.windowDistances(['AAAA', '---A'], 4, 4, 'DNA').d, [[null]])
});

test('three rows: the relative rate test of Tajima and the odd one out', () => {
    // 10 columns the same, 6 where only a differs, 2 where only b differs, 1 where only c differs, 1 all different.
    const a = 'AAAAAAAAAA' + 'CCCCCC' + 'AA' + 'A' + 'A',
        b = 'AAAAAAAAAA' + 'AAAAAA' + 'GG' + 'A' + 'C',
        c = 'AAAAAAAAAA' + 'AAAAAA' + 'AA' + 'T' + 'G';
    const t = SS.threeRows(a, b, c, 'DNA');
    assert.deepEqual([t.sites, t.same, t.aOnly, t.bOnly, t.cOnly, t.allDiffer], [20, 10, 6, 2, 1, 1]);
    near(t.rate.chi2, 2);
    near(t.rate.p, .157299, 1e-5);
    // Expected 3 each: (9 + 1 + 4) / 3.
    near(t.odd.chi2, 14 / 3);
    near(t.odd.p, Math.exp(-7 / 3), 1e-9);
    // Gaps and unknown letters are left out, and without changes there is no test.
    const none = SS.threeRows('AN-A', 'AAAA', 'AAAA', 'DNA');
    assert.deepEqual([none.sites, none.rate, none.odd], [2, null, null])
});

test('a window between three rows is a point of the triangle', () => {
    const [w] = SS.threeWindows(['AAAAAAAAAA', 'AAAAAAAAAA', 'TTTTTAAAAA'], 10, 'DNA');
    assert.deepEqual([w.ab, w.ac, w.bc], [0, .5, .5]);
    // Only the third row differs, so it stands out.
    assert.deepEqual(w.share, [.25, .25, .5])
});

test('two columns that change together stand out, and shuffles say they are no accident', () => {
    // 40 rows. Columns 0 and 3 always change together; columns 1 and 2 are noise with the same letters.
    const random = SS.dice(7),
        seqs = Array.from({ length: 40 }, (_, r) => {
            const x = r % 2 ? 'A' : 'G',
                y = random() < .5 ? 'C' : 'T',
                z = random() < .5 ? 'C' : 'T';
            return x + y + z + (x === 'A' ? 'K' : 'E') + 'M'
        });
    const { columns, pairs } = SS.coupledColumns(seqs, 'Protein', { random: SS.dice(1), rounds: 99 });
    assert.equal(columns, 4);
    assert.deepEqual([pairs[0].a, pairs[0].b], [0, 3]);
    near(pairs[0].mi, Math.log(2), 1e-9);
    assert.ok(pairs[0].p <= .02, 'p ' + pairs[0].p);
    assert.ok(pairs.at(-1).p > .05)
});

test('the row with letters the family does not use has the highest energy', () => {
    const seqs = ['MKVLAAGIVG', 'MKVLAAGIVG', 'MKILAAGLVG', 'MKVLSAGIVG', 'WPDEQRHYCN'],
        e = SS.siteEnergy(seqs);
    const worst = e.reduce((m, x, i) => x.perSite > e[m].perSite ? i : m, 0);
    assert.equal(worst, 4);
    assert.ok(e[4].z > 1.5);
    assert.equal(e[0].sites, 10);
    // An unseen letter costs log(n + 1) - log(1 / 20) with n = 4 other rows.
    near(e[4].perSite, Math.log(5) + Math.log(20), 1e-9)
});

test('conserved stretches sink into wells of the landscape', () => {
    const seqs = ['ACDEFGHIKL' + 'WWWWW' + 'MNPQRSTVYA', 'LKIHGFEDCA' + 'WWWWW' + 'AYVTSRQPNM', 'CDEFGHIKLA' + 'WWWWW' + 'NPQRSTVYAM'],
        land = SS.landscape(seqs, 'Protein', { reach: 3 });
    assert.equal(land.columns, 25);
    const middle = land.depth[1].slice(10, 15),
        edge = land.depth[1].slice(0, 5);
    assert.ok(Math.min(...middle) < 1.5 * Math.min(...edge), middle + ' / ' + edge);
    assert.equal(land.deepest, Math.min(...land.depth.flat()));
    // A long alignment is summed into fewer columns.
    assert.equal(SS.landscape([ 'A'.repeat(1000), 'A'.repeat(1000)], 'Protein', { most: 100 }).columns, 100)
});
