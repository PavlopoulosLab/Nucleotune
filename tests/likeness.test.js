// Does likeness in sound follow likeness in biology? Distances between rows, Mantel tests, trees and shuffled note maps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
for (const f of ['alignment', 'circle', 'fitschemes', 'properties', 'stats', 'tree', 'melody', 'align', 'testing', 'likeness']) await import('../js/core/' + f + '.js');
const { SS } = globalThis;

test('corrections for many tests: Holm, Bonferroni, Benjamini and Hochberg, or none', () => {
    const p = [.01, .04, .03, .005], near = (a, b) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-12, a.join()));
    near(SS.adjustP(p, 'Holm'), [.03, .06, .06, .02]);
    near(SS.adjustP(p, 'Bonferroni'), [.04, .16, .12, .02]);
    near(SS.adjustP(p, 'Benjamini and Hochberg'), [.02, .04, .04, .02]);
    near(SS.adjustP(p, 'None'), p)
});

test('Cramér\'s V goes from 0 for the same letters to 1 for none in common', () => {
    assert.equal(SS.cramersV({ A: [4, 4], C: [2, 2] }), 0);
    assert.equal(SS.cramersV({ A: [4, 0], C: [0, 6] }), 1);
    assert.ok(Math.abs(SS.cramersV({ A: [3, 1], C: [1, 3] }) - .5) < 1e-12);
    assert.equal(SS.cramersV({ A: [3, 1] }), 0)
});

const seqs = ['ACDEFGHIKL', 'ACDEFGHIKM', 'ACDEYGHRKM', 'WCDPYGNRKM', 'WC-PYSNRRM'],
    map = Object.fromEntries([...'ACDEFGHIKLMNPQRSTVWY'].map((x, i) => [x, 48 + 2 * i]));

test('every distance is 0 from a row to itself, the same both ways, and grows with the changes', () => {
    const all = { ...SS.bioDistances(seqs, 'Protein'), ...SS.soundDistances(seqs, map) };
    assert.deepEqual(Object.keys(all), ['Sequence identity', 'BLOSUM62 similarity', 'Composition', 'Physicochemical properties', 'Evolutionary distance', 'Pitch intervals', 'Dynamic time warping', 'Note names (chroma)', 'Period spectrum', 'Melodic contour', 'Rhythm']);
    for (const [name, D] of Object.entries(all)) {
        for (let a = 0; a < 5; a++) {
            assert.ok(Math.abs(D[a][a]) < 1e-9, name);
            for (let b = 0; b < 5; b++) assert.ok(D[a][b] === D[b][a] && D[a][b] >= 0 && Number.isFinite(D[a][b]), name + ' ' + D[a][b])
        }
        if (name !== 'Rhythm') assert.ok(D0(D) < D[0][3], name)
    }
    assert.ok(all.Rhythm[0][4] > 0 && all.Rhythm[0][1] === 0)
});
const D0 = D => D[0][1];

test('the Mantel test finds a relation that is there and none in noise', () => {
    const random = SS.dice(3), points = Array.from({ length: 12 }, () => random()), noise = Array.from({ length: 12 }, () => random()),
        apart = x => x.map(a => x.map(b => Math.abs(a - b)));
    const same = SS.mantel(apart(points), apart(points).map(r => r.map(x => x * x)), SS.dice(1), 199);
    assert.ok(same.r > .99 && same.p === .005 && same.shuffled.length === 199);
    assert.ok(SS.mantel(apart(points), apart(noise), SS.dice(1), 199).p > .02);
    assert.equal(SS.mantel([[0, 1], [1, 0]], [[0, 1], [1, 0]], SS.dice(1), 9), null, 'three rows at least')
});

test('two trees of the rows are compared by their branches and by the heights where rows meet', () => {
    const D = [[0, 1, 4, 5], [1, 0, 4, 5], [4, 4, 0, 2], [5, 5, 2, 0]], tree = SS.upgma(D);
    assert.deepEqual(SS.clades(tree).map(x => x.join()).sort(), ['0,1', '2,3']);
    const c = SS.cophenetic(tree, 4);
    assert.deepEqual([c[0][1], c[2][3], c[0][2], c[1][3]], [1, 2, 4.5, 4.5]);
    assert.equal(SS.sharedClades(tree, tree), 1);
    assert.equal(SS.sharedClades(tree, SS.upgma([[0, 4, 1, 5], [4, 0, 5, 1], [1, 5, 0, 5], [5, 1, 5, 0]])), 0)
});

test('the page compares every biological distance with every musical one, and with shuffled maps', async () => {
    const page = openStudio({ url: '?lib=0&view=stats' }), { run, $ } = page;
    page.give('setTimeout', setTimeout);
    run("$('type').value = 'Protein'; load(" + JSON.stringify(seqs.map((x, i) => '>r' + i + '\n' + x).join('\n')) + ", 'x'); 1");
    $('testShuffles').value = '199';
    await page.wait('compareLikeness()');
    const found = run('likeness.cells.length');
    assert.equal(found, 5 * 6);
    assert.ok(run("likeness.cells.find(c => c.bio === 'Sequence identity' && c.sound === 'Pitch intervals').r") > .7);
    assert.match($('likeTable').innerHTML, /Sequence identity/);
    assert.match($('likePlot').innerHTML, /<circle/);
    assert.match($('likeNote').textContent, /199/);
    await page.wait('shuffleMaps()');
    assert.equal(run('likeness.maps.length'), 99);
    assert.match($('likeMaps').textContent, /of 99 shuffled note maps/);
    $('likeCsv').click();
    assert.match(page.downloads.at(-1).text ?? page.downloads.at(-1).blob?.text ?? '', /mantel_r/);
    $('likeR').click();
    run("load('>a\\nACDEF\\n>b\\nACDEF', 'x'); 1");
    assert.equal(run('likeness'), null);
    await page.wait('compareLikeness()');
    assert.match($('likeNote').textContent, /four rows/i)
});

test('the number of shuffles, the seed and the correction are the visitor\'s, for every test', async () => {
    const page = openStudio({ url: '?lib=0&view=stats' }), { run, $ } = page;
    page.give('setTimeout', setTimeout);
    assert.deepEqual(run('[shuffles(), val("testSeed"), val("testCorrect")]'), [999, '1', 'Benjamini and Hochberg']);
    const test = async () => (await page.wait('testChance()'), run('findings.map(f => [f.shuffled.length, f.p, f.corrected, f.shuffled.slice(0, 5).join()])'));
    $('testShuffles').value = '199';
    const a = await test();
    assert.equal(a[0][0], 199);
    assert.deepEqual(await test(), a);
    $('testSeed').value = '7';
    const b = await test();
    assert.notEqual(b[0][3], a[0][3]);
    $('testCorrect').value = 'None';
    assert.ok((await test()).every(f => f[1] === f[2]));
    assert.match($('chanceNote').textContent, /199 shuffled/)
});
