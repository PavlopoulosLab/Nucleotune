// Statistics on two, three and many rows: the chi-square tail, eigenvectors, ordinations, the three-row tests,
// covarying columns, the site-independent energy and the landscape of conserved letters.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../js/core/alignment.js';
import '../js/core/stats.js';
import '../js/core/motifs.js';
import '../js/core/multi.js';
import { openStudio } from './helpers/studio.js';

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
    // Few changes get an exact p. Of the 256 ways 8 changes can fall on two rows, 74 are as uneven as 6 and 2.
    near(t.rate.p, 74 / 256, 1e-12);
    // Expected 3 each: (9 + 1 + 4) / 3. Of the 3 ** 9 ways, 3261 are no likelier than 6, 2 and 1.
    near(t.odd.chi2, 14 / 3);
    near(t.odd.p, 3261 / 19683, 1e-12);
    assert.deepEqual([t.rate.exact, t.odd.exact], [true, true]);
    // Gaps and unknown letters are left out, and without changes there is no test.
    const none = SS.threeRows('AN-A', 'AAAA', 'AAAA', 'DNA');
    assert.deepEqual([none.sites, none.rate, none.odd], [2, null, null])
});

test('a window between three rows is a point of the triangle', () => {
    const [w] = SS.threeWindows(['AAAAAAAAAA', 'AAAAAAAAAA', 'TTTTTAAAAA'], 10, 'DNA');
    assert.deepEqual([w.ab, w.ac, w.bc], [0, .5, .5]);
    // Only the third row differs, so it stands out.
    assert.deepEqual(w.share, [0, 0, 1]);
    // Rows as far apart from each other lie in the middle, and so do rows that are all the same.
    for (const rows of [['AAAA', 'CCCC', 'GGGG'], ['AAAA', 'AAAA', 'AAAA']]) SS.threeWindows(rows, 4, 'DNA')[0].share.forEach(x => near(x, 1 / 3, 1e-12));
    // A to B 1, A to C .75, B to C .75: the shares are 1, 1 and .5 parts of 2.5.
    const [mixed] = SS.threeWindows(['AAAA', 'CCCC', 'ACGG'], 4, 'DNA');
    assert.deepEqual([mixed.ab, mixed.ac, mixed.bc], [1, .75, .75]);
    mixed.share.forEach((x, k) => near(x, [.4, .4, .2][k], 1e-12))
});

test('with few changes the tests of three rows are exact, and with many they are the chi-square', () => {
    const rowsWith = (x, y, z) => ['C'.repeat(x) + 'A'.repeat(y + z), 'A'.repeat(x) + 'C'.repeat(y) + 'A'.repeat(z), 'A'.repeat(x + y) + 'C'.repeat(z)],
        t = (...n) => SS.threeRows(...rowsWith(...n), 'DNA');
    near(t(4, 0, 0).rate.p, 2 / 16, 1e-12);
    near(t(3, 0, 0).odd.p, 3 / 27, 1e-12);
    near(t(5, 5, 5).odd.p, 1, 1e-12);
    near(t(3, 3, 0).rate.p, 1, 1e-12);
    // 24 changes are few, 25 are not.
    assert.equal(t(18, 6, 0).rate.exact, true);
    const many = t(20, 5, 0).rate;
    assert.equal(many.exact, false);
    near(many.p, SS.chiSquareP(9, 1), 1e-12);
    assert.equal(t(20, 5, 1).odd.exact, false)
});

test('every module takes the same letters for known ones', () => {
    for (const kind of ['Protein', 'DNA', 'RNA'])
        for (const x of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ-.*') {
            const known = SS.isKnown(x, kind);
            assert.equal(SS.windowDistances([x, x], 1, 1, kind).d[0][0] !== null, known, kind + ' ' + x + ' in windows');
            assert.equal(SS.threeRows(x, x, x, kind).sites === 1, known, kind + ' ' + x + ' in three rows');
            assert.equal(SS.columnBits([{ seq: x }, { seq: x }], kind)[0] > 0, known, kind + ' ' + x + ' in blocks')
        }
});

test('the energy of many long rows is ready at once, and each row is compared with the others only', () => {
    const random = SS.dice(4),
        make = (n, L) => Array.from({ length: n }, () => Array.from({ length: L }, () => 'ACDEFGHIKLMNPQRSTVWYX-'[Math.floor(random() * 22)]).join('')),
        few = make(5, 30);
    // The definition, written out.
    SS.siteEnergy(few).forEach((e, r) => {
        let energy = 0;
        for (let c = 0; c < 30; c++) {
            const others = few.filter((_, k) => k !== r).map(s => s[c]).filter(x => SS.isKnown(x, 'Protein'));
            if (SS.isKnown(few[r][c], 'Protein') && others.length) energy -= Math.log((others.filter(x => x === few[r][c]).length + 1 / 20) / (others.length + 1))
        }
        near(e.energy, energy, 1e-9)
    });
    const seqs = make(64, 12000),
        start = performance.now();
    SS.siteEnergy(seqs);
    const took = performance.now() - start;
    assert.ok(took < 1200, Math.round(took) + ' ms')
});

test('a letter pulls only on the places within its reach', () => {
    // Two rows with one letter each, in the first column.
    const { depth } = SS.landscape(['A' + '-'.repeat(9), 'A' + '-'.repeat(9)], 'Protein', { reach: 3 });
    near(depth[0][0], -1 - 1 / Math.sqrt(2), 1e-12);
    near(depth[0][3], -1 / Math.sqrt(10) - 1 / Math.sqrt(11), 1e-12);
    assert.deepEqual(depth[0].slice(4), [0, 0, 0, 0, 0, 0]);
    // And to the left as to the right.
    const back = SS.landscape(['-'.repeat(9) + 'A', '-'.repeat(9) + 'A'], 'Protein', { reach: 3 }).depth[0];
    near(back[6], depth[0][3], 1e-12);
    assert.equal(back[5], 0)
});

test('the share that axes of distances hold is counted in one way', () => {
    // One pair of points is farther apart than any space allows, so some axes are negative.
    const D = [[0, 1, 1, 3], [1, 0, 1, 1], [1, 1, 0, 1], [3, 1, 1, 0]],
        { explained } = SS.mds(D, 2),
        { share } = openStudio().run('SS.rowPoints(' + JSON.stringify(D) + ')');
    near(share, explained[0] + explained[1], 1e-9)
});

test('two columns that change together come first, without a claim that it is no accident', () => {
    // 40 rows. Columns 0 and 3 always change together; columns 1 and 2 are noise with the same letters.
    const random = SS.dice(7),
        seqs = Array.from({ length: 40 }, (_, r) => {
            const x = r % 2 ? 'A' : 'G',
                y = random() < .5 ? 'C' : 'T',
                z = random() < .5 ? 'C' : 'T';
            return x + y + z + (x === 'A' ? 'K' : 'E') + 'M'
        });
    const { columns, pairs } = SS.coupledColumns(seqs, 'Protein');
    assert.equal(columns, 4);
    assert.deepEqual([pairs[0].a, pairs[0].b], [0, 3]);
    near(pairs[0].mi, Math.log(2), 1e-9);
    assert.ok(pairs[0].score > 3 * Math.abs(pairs[1].score));
    assert.deepEqual(Object.keys(pairs[0]), ['a', 'b', 'score', 'mi'])
});

test('the row with letters the family does not use has the highest energy', () => {
    const seqs = ['MKVLAAGIVG', 'MKVLAAGIVG', 'MKILAAGLVG', 'MKVLSAGIVG', 'WPDEQRHYCN'],
        e = SS.siteEnergy(seqs);
    const worst = e.reduce((m, x, i) => x.perSite > e[m].perSite ? i : m, 0);
    assert.equal(worst, 4);
    assert.deepEqual(Object.keys(e[4]), ['energy', 'sites', 'perSite']);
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
    // In a long alignment, neighboring columns are averaged into fewer.
    assert.equal(SS.landscape([ 'A'.repeat(1000), 'A'.repeat(1000)], 'Protein', { most: 100 }).columns, 100)
});

/* the plots in the middle */
// Rows of DNA that part between columns 41 and 60.
const dna = (n, L = 120) => Array.from({ length: n }, (_, j) => '>r' + (j + 1) + '\\n' + Array.from({ length: L }, (_, i) => 'ACGT'[(i * 7 + (i > 40 && i < 60 ? j * i : 0) + (i % 11 === j ? 3 : 0)) % 4]).join('')).join('\\n'),
    plots = n => {
        const page = openStudio({ url: '?view=stats' });
        page.run(`($('type').value = 'DNA', load('${dna(n)}'), showStage('plots'), 1)`);
        return { ...page, choose: name => page.run(`($('plotKind').value = '${name}', $('plotKind').onchange(), 1)`) }
    },
    picked = "['plotA', 'plotB', 'plotC'].map(id => +val(id))",
    // Keeps the colors that a surface is filled and stroked with.
    WATCH = `(globalThis.inks = [], surface = () => [new Proxy({ measureText: t => ({ width: 7 * String(t).length }), fill() { inks.push(this.fillStyle) }, stroke() { inks.push(this.strokeStyle) } }, { get: (o, k) => o[k] ?? (() => {}) }), 800], 1)`;

test('a plot is worked out once, and again only when something it shows changes', () => {
    const { $, run, choose } = plots(4);
    run('(globalThis.made = 0, makePlot = (f => name => (made++, f(name)))(makePlot), globalThis.lettersDrawn = 0, drawAlignLetters = (f => (...a) => (lettersDrawn++, f(...a)))(drawAlignLetters), 1)');
    choose('Every two rows along the alignment');
    const option = run('(globalThis.firstOption = $("plotA").options[1], made)');
    assert.deepEqual([option, run('lettersDrawn')], [1, 1]);
    run('(seek(5), seek(6), draw(), plotTurn.yaw += .3, drawPlots(), 1)');
    assert.deepEqual([run('made'), run('lettersDrawn'), run('firstOption === $("plotA").options[1]')], [1, 1, true]);
    assert.equal($('plotAlignNow').style.left, '66px', 'only the mark moves over the letters');
    run("($('plotC').value = '3', $('plotC').onchange(), $('plotB').value = '2', $('plotB').onchange(), 1)");
    assert.deepEqual([run('made'), run('lettersDrawn')], [3, 2]);
    // New rows make a new plot, and nothing names a point of the old one.
    $('plotNow').textContent = 'r1, column 4';
    run(`(load('${dna(3, 90)}'), 1)`);
    assert.deepEqual([run('made'), $('plotNow').textContent, run('plotMade.grid.length')], [4, '', 3])
});

test('A, B and C are three different rows after any alignment, and a choice that still fits is kept', () => {
    const { $, run, choose } = plots(2);
    choose('Three rows, window by window');
    assert.deepEqual(run(picked), [0, 1, 1]);
    run(`(load('${dna(4)}'), 1)`);
    assert.deepEqual([run(picked), run('plotMade.empty ?? null')], [[0, 1, 2], null]);
    run(`($('plotA').value = '3', $('plotA').onchange(), load('${dna(4, 90)}'), 1)`);
    assert.deepEqual(run(picked), [3, 1, 2]);
    run(`(load('${dna(3)}'), 1)`);
    assert.deepEqual(run(picked), [0, 1, 2])
});

test('one pair of rows is a line, and the chosen pair has its color wherever it stands', () => {
    const { $, run, choose } = plots(2);
    run(WATCH);
    choose('Every two rows along the alignment');
    assert.deepEqual([run('plotMade.grid.length'), run('inks.includes(teal)')], [1, true]);
    for (const [a, b] of [[1, 2], [0, 1]]) {
        run(`(load('${dna(3)}'), $('plotA').value = '${a}', $('plotB').value = '${b}', inks.length = 0, drawPlots(), 1)`);
        assert.equal(run('inks.includes(teal)'), true, 'rows ' + a + ' and ' + b)
    }
    // One window, and a range that ends before the window does.
    run('(A = 99, B = 108, inks.length = 0, drawPlots(), 1)');
    assert.deepEqual([run('plotMade.grid[0].length'), run('inks.includes(teal)')], [1, true]);
    assert.match(run('plotMade.pointName(0, 0)'), /columns 100 to 109:/);
    // Very many pairs are thinned, never the chosen one.
    run(`(load('${dna(25, 60)}'), $('plotA').value = '3', $('plotB').value = '8', inks.length = 0, drawPlots(), 1)`);
    assert.deepEqual([run('plotMade.grid.length'), run('new Set(plotSpots.map(s => s.label.split(",")[0])).size < 153'), run('inks.includes(teal)')], [300, true, true]);
    assert.match($('plotNote').textContent, /only some are drawn/)
});

test('while the music moves a surface is copied, and one pair of rows has its mark too', () => {
    const { run, choose } = plots(4);
    run(WATCH);
    choose('Every two rows along the alignment');
    const step = code => run(`(inks.length = 0, ${code}, inks.length)`);
    // Only the line where the music is.
    assert.equal(step('seek(30)'), 1);
    assert.ok(step('(plotTurn.yaw += .1, drawPlots())') > 10);
    run(`(load('${dna(2)}'), pos = 30, inks.length = 0, drawPlots(), 1)`);
    assert.deepEqual(run('[inks.at(-1) === P.cursor, plotMade.grid.length]'), [true, 1]);
    // From the floor to the top of the box, which stands in the same place on the screen.
    run('(globalThis.marked = [], surface = () => [new Proxy({ measureText: () => ({ width: 0 }), moveTo: (x, y) => marked.push([x, y]), lineTo: (x, y) => marked.push([x, y]) }, { get: (o, k) => o[k] ?? (() => {}) }), 800], drawPlots(), 1)');
    const [low, high] = run('marked.slice(-2)');
    near(low[0], high[0]);
    assert.ok(low[1] - high[1] > 50)
});

test('rows without letters are said to have none', () => {
    const { $, run, choose } = plots(3);
    run("(load('>a\\n' + 'ACGT'.repeat(5) + '-'.repeat(20) + '\\n>b\\n' + 'ACGT'.repeat(5) + '-'.repeat(20)), A = 20, B = 39, 1)");
    choose('Every two rows along the alignment');
    assert.equal($('plotNote').textContent, 'No window has enough letters in two rows.')
});

test('a plot is seen from above, and the depth of the landscape ends where the data does', () => {
    const { run, choose } = plots(4);
    choose('Conservation landscape');
    // The top is nearer than the floor, and what is near stands lower in the picture.
    const [top, floor, near, far] = run('[[0, 0, 1], [0, 0, -1], [-1, -1, 0], [1, 1, 0]].map(p => project(p, 0, 0, 1))');
    assert.ok(top[2] < floor[2] && top[1] < floor[1]);
    assert.ok(near[2] < far[2] && near[1] > far[1]);
    assert.deepEqual(run('plotMade.ends[2].map(Number)'), run('[Math.min, Math.max].map(f => +f(...plotMade.grid.flat()).toFixed(1))'));
    assert.ok(run('plotMade.ends[2][1]') < 0)
});

test('the landscape depends on the order of the rows, and the app says what its depth does not mean', () => {
    const seqs = ['MKVL', 'MKVL', 'GGGG', 'MKVL'], at = list => SS.landscape(list, 'Protein').deepest;
    assert.notEqual(at(seqs), at([seqs[2], seqs[0], seqs[1], seqs[3]]));
    const { $, run, choose } = plots(4), limits = /order of the rows.*smoothing.*neither a physical energy nor a measure of evolution/;
    choose('Conservation landscape');
    assert.match($('plotNote').textContent, limits);
    run('showLandscape()');
    assert.match($('landNote').textContent, limits);
    const help = readFileSync(new URL('../js/data/manual.js', import.meta.url), 'utf8');
    assert.equal(help.includes('order of the rows, on how far the pull of a letter reaches'), true);
    assert.equal(help.split('neither a physical energy nor a measure of evolution').length, 3, 'in the page and in the search text')
});

test('the button of the landscape in the Biology tab opens its plot in the Analysis tab', () => {
    const { $, run } = plots(4);
    run("setView('science')");
    $('landPlot').onclick();
    assert.equal(run('view'), 'stats');
    assert.equal(run('document.body.dataset.show'), 'plots');
    assert.match($('plotNote').textContent, /^The alignment as a plane/)
});

test('turning a plot by hand, by touch and by keys leaves the place in the sequence alone', () => {
    const { $, run, choose } = plots(4),
        canvas = $('plotCanvas'),
        key = (more = {}) => {
            const e = { key: 'ArrowRight', target: canvas, prevented: false, passed: true, preventDefault() { this.prevented = true }, stopPropagation() { this.passed = false }, ...more };
            canvas.onkeydown(e);
            return [e.prevented, e.passed]
        };
    choose('Conservation landscape');
    assert.deepEqual(key(), [true, false]);
    assert.deepEqual(key({ metaKey: true }), [false, true]);
    const yaw = run('plotTurn.yaw');
    canvas.onpointerdown({ clientX: 10, clientY: 10 });
    canvas.onpointercancel({});
    canvas.onpointermove({ clientX: 110, clientY: 10 });
    assert.equal(run('plotTurn.yaw'), yaw);
    canvas.onwheel({ deltaX: 40, deltaY: 0, preventDefault() {} });
    assert.equal(run('plotTurn.zoom'), 1, 'sideways is no zoom');
    canvas.onwheel({ deltaY: 1, preventDefault() {} });
    assert.ok(run('plotTurn.zoom') > .99 && run('plotTurn.zoom') < 1);
    // What a tapped point plays is said under the plot, and stays when the finger leaves.
    choose('Rows by distance');
    run('(playAside = () => Promise.resolve(), $("mapNow").textContent = "", hearPoint(1), 1)');
    canvas.onpointerleave({ pointerType: 'touch' });
    assert.match($('plotNow').textContent, /You hear the first 40 letters of r2/);
    assert.equal($('mapNow').textContent, '');
    canvas.onpointerleave({ pointerType: 'mouse' });
    assert.equal($('plotNow').textContent, '')
});

test('two varying columns that go together are a pair, and columns past the limit are counted', () => {
    const [pair] = SS.coupledColumns(['AC', 'AC', 'AC', 'GT', 'GT', 'GT', 'AC', 'GT'], 'DNA').pairs;
    near(pair.score, Math.log(2));
    const made = SS.coupledColumns(['A'.repeat(30), 'C'.repeat(30), 'G'.repeat(30)], 'DNA', { longest: 10 });
    assert.deepEqual([made.columns, made.vary], [10, 30])
});

test('the last columns of a range have a window too', () => {
    const w = SS.windowDistances(['A'.repeat(35), 'A'.repeat(28) + 'C'.repeat(7)], 20, 10, 'DNA');
    assert.deepEqual(w.starts, [0, 10, 15]);
    assert.deepEqual(w.d, [[0], [.1], [.35]])
});

const stats = fasta => {
    const page = openStudio({ url: '?view=stats' });
    page.run('($("type").value = "DNA", breathe = () => Promise.resolve(), 1)');
    page.put = text => page.run('(load(' + JSON.stringify(text) + '), 1)');
    page.put(fasta);
    return page
};
const ofRows = (...seqs) => seqs.map((s, j) => '>r' + (j + 1) + '\n' + s).join('\n');

test('gaps are no clustered differences, and the last columns of the range count', () => {
    const { run } = stats(ofRows('ACGT', 'ACGT')),
        a = 'A'.repeat(400),
        even = Array.from(a, (x, i) => i < 200 ? '-' : i % 4 ? 'A' : 'C').join(''),
        two = (x, y) => run('twoRows(' + JSON.stringify(x) + ',' + JSON.stringify(y) + ')');
    assert.ok(two(a, even).p > .5);
    assert.equal(two(a, even).windows, 10);
    const end = two('A'.repeat(55), 'A'.repeat(45) + 'C'.repeat(10));
    assert.equal(end.both - end.same, 10);
    assert.ok(end.p < .001);
    // N in both rows is no agreement.
    assert.equal(two('ACNN', 'ACNN').both, 2)
});

test('two rows are compared anew after a single sequence, and results that are gone cannot be saved', () => {
    const { run, $, put } = stats(ofRows('ACGTACGTAC', 'ACGTACGTAA', 'ACGAACGTAA'));
    run('(tab(30), 1)');
    assert.equal($('duoCsv').disabled, false);
    put(ofRows('ACGT'));
    assert.deepEqual([$('duoCsv').disabled, run('duoResult')], [true, null]);
    put(ofRows('ACGTACGTAC', 'ACGTACGTAA', 'ACGAACGTAA'));
    assert.deepEqual(run("['duoA', 'duoB', 'duoC'].map(val)"), ['0', '1', '2']);
    // The same row twice, chosen by hand, stays and says so.
    $('duoB').value = '0';
    $('duoB').onchange();
    assert.match($('duoOut').textContent, /Choose different rows/);
    assert.deepEqual(['duoCsv', 'duoPlot', 'duoTriangle'].map(id => $(id).disabled), [true, true, true]);
    run('(draw(), 1)');
    assert.equal($('duoB').value, '0')
});

test('coupled columns and energies go with the rows and the range they came from', () => {
    const { run, $, put } = stats(ofRows('ACGTA', 'ACGTC', 'GTGTA', 'GTGTC', 'ACGTA', 'GTGTC'));
    run('(tab(31), 1)');
    $('coupledGo').click();
    assert.match($('coupledNote').textContent, /^3 varying columns were paired/);
    assert.doesNotMatch($('p31').innerHTML, /<th[^>]*>(p|z)<|Fits badly/);
    assert.match($('p31').textContent, /no p values.*common descent/);
    assert.match($('p31').textContent, /ranking and has no limit/);
    assert.ok($('coupledOut').innerHTML);
    run('(draw(), 1)');
    assert.ok($('coupledOut').innerHTML, 'playing does not clear them');
    put(ofRows('ACGT', 'ACGA'));
    assert.deepEqual([$('coupledOut').innerHTML, $('coupledNote').textContent, run('energies.length'), $('energyCsv').disabled], ['', '', 0, true]);
    put(ofRows('ACGT', 'ACGT', 'ACGT'));
    assert.match($('manySpace').textContent, /All rows are the same/);
    assert.equal($('energyCsv').disabled, false)
});

test('the statistics of many rows are not worked out again for every column that plays', () => {
    const { run } = stats(ofRows('ACGTA', 'ACGTC', 'GTGTA'));
    run('(tab(31), pcaBefore = SS.pca, pcas = 0, SS.pca = (...a) => (pcas++, pcaBefore(...a)), $("plotKind").value = PLOTS[5], draw(), pcas = 0, draw(), draw(), 1)');
    assert.equal(run('pcas'), 0);
    run("($('to').value = '4', range(), 1)");
    assert.ok(run('pcas') > 0, 'a new range is followed')
});

test('the panels count the selected range, not a column more or less', () => {
    const { run, $ } = openStudio({ url: '?view=stats' });
    // The rows differ in columns 2 and 9 only, and the range is 3 to 8.
    run("($('type').value = 'DNA', load('>a\\nACGTACGTAC\\n>b\\nATGTACGTCC\\n>c\\nATGTACGTCC'), $('from').value = 3, $('to').value = 8, range(), showDuo(), 1)");
    assert.match($('duoOut').textContent, /The same letter in 6 of 6 columns/);
    run("($('from').value = 2, $('to').value = 9, range(), showDuo(), 1)");
    assert.match($('duoOut').textContent, /The same letter in 6 of 8 columns/);
    assert.match($('duoOut').textContent, /2 changes on A against 0 on B/)
});

test('the deepest column of a long alignment is named by its place in the alignment', () => {
    const { run, $ } = openStudio({ url: '?view=stats' }),
        row = x => x.repeat(210) + 'WW' + x.repeat(108);
    // Columns 211 and 212 are conserved. From column 11 on, two columns are averaged into one.
    run("($('type').value = 'Protein', load('>a\\n" + row('A') + "\\n>b\\n" + row('C') + "\\n>c\\n" + row('D') + "'), $('from').value = 11, $('to').value = 320, range(), showLandscape(), 1)");
    assert.match($('landNote').textContent, /around column 211 \(every 2 columns averaged\)/)
});

test('the words of the three-row tests say how p was worked out', () => {
    const { run, $ } = openStudio({ url: '?view=stats' });
    run("($('type').value = 'DNA', load('>a\\nCCCCAAAAAA\\n>b\\nAAAAAAAAAA\\n>c\\nAAAAAAAAAA'), showDuo(), 1)");
    assert.match($('duoOut').textContent, /4 changes on A against 0 on B, chi-square 4\.00, exact p = 0\.125/);
    assert.match($('duoOut').textContent, /Odd one out: exact p = 0\.037\./)
});

test('the uneven split of three rows names the row with the most changes only where there is one', () => {
    const page = openStudio({ url: '?lib=0&view=stats' }), { run, $ } = page,
        says = (x, y, z) => {
            const rows = ['C'.repeat(x) + 'A'.repeat(y + z), 'A'.repeat(x) + 'C'.repeat(y) + 'A'.repeat(z), 'A'.repeat(x + y) + 'C'.repeat(z)];
            run("$('type').value = 'DNA'; load(" + JSON.stringify(rows.map((s, i) => '>row' + 'ABC'[i] + '\n' + s + 'ACGT').join('\n')) + ", 'x'); $('duoA').value = 0; $('duoB').value = 1; $('duoC').value = 2; showDuo(); 1");
            return $('duoOut').innerHTML.match(/Odd one out.*?<\/p>/)[0]
        };
    assert.match(says(20, 20, 2), /did not change equally often\.<\/p>/);
    assert.match(says(20, 3, 3), /did not change equally often\. rowA has the most changes\./);
    assert.match(says(4, 4, 4), /No sign/)
});
