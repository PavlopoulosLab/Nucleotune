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

test('selenocysteine and pyrrolysine, which have no BLOSUM62 score and no Miyata distance, are left out of these two', () => {
    // Column 7 has U against H, and column 10 has O against M and W.
    const rare = ['ACDEFGUIKO', 'ACDEFGHIKM', 'ACDEYGHRKM', 'ACDEYGHRKW'],
        found = SS.bioDistances(rare, 'Protein'),
        without = SS.bioDistances(rare.map(s => s.replace(/[UO]/g, 'X')), 'Protein');
    for (const [name, D] of Object.entries(found)) assert.ok(D.flat().every(Number.isFinite), name);
    for (const name of ['BLOSUM62 similarity', 'Physicochemical properties']) assert.deepEqual(found[name], without[name], name);
    assert.equal(found['BLOSUM62 similarity'][0][1], 0, 'alike in every column that has a score');
    // They are residues all the same, so they count for the identity.
    assert.ok(Math.abs(found['Sequence identity'][0][1] - .2) < 1e-12);
    // Nothing but such columns: as far apart as rows without a shared column.
    const only = SS.bioDistances(['U-', 'C-', '-A'], 'Protein');
    assert.equal(only['BLOSUM62 similarity'][0][1], only['BLOSUM62 similarity'][0][2]);
    assert.equal(only['Physicochemical properties'][0][1], only['Physicochemical properties'][0][2])
});

test('ranks come to an end when a distance is not a number', { timeout: 5000 }, async () => {
    // In a process of its own, because a loop that never ends would stop the tests too.
    const { spawnSync } = await import('node:child_process'),
        files = ['alignment', 'stats', 'testing', 'likeness'].map(f => new URL('../js/core/' + f + '.js', import.meta.url).href),
        code = 'for (const f of ' + JSON.stringify(files) + ') await import(f); const D = [[0, NaN, 1], [NaN, 0, 2], [1, 2, 0]]; console.log(SS.distanceFit(D, D), SS.mantel(D, D, SS.dice(1), 9)?.p)',
        done = spawnSync(process.execPath, ['--input-type=module', '-e', code], { timeout: 4000, encoding: 'utf8' });
    assert.equal(done.signal, null, 'it did not end');
    assert.equal(done.status, 0, done.stderr)
});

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

test('a protein alignment with selenocysteine is compared like any other', async () => {
    const page = openStudio({ url: '?lib=0&view=stats' }), { run, $ } = page;
    page.give('setTimeout', setTimeout);
    run("$('type').value = 'Protein'; load(" + JSON.stringify(['ACDEFGUIKL', 'ACDEFGHIKM', 'ACDEYGHRKM', 'WCDPYGNRKM'].map((x, i) => '>r' + i + '\n' + x).join('\n')) + ", 'x'); 1");
    $('testShuffles').value = '199';
    assert.ok(run("Object.values(SS.bioDistances(likeRows(), kind)).every(D => D.flat().every(Number.isFinite))"), 'or the next step would never end');
    await page.wait('compareLikeness()');
    assert.equal(run('likeness.cells.filter(c => c.r !== null).length'), 5 * 5, 'all but rhythm, where all rows are alike');
    assert.doesNotMatch($('likeTable').innerHTML, /NaN/)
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
