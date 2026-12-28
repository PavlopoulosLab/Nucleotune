import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/alignment.js';
import '../js/core/stats.js';
import '../js/core/tree.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS,
    leaf = (row, length = 1) => ({ row, length }),
    pair = (a, b, length = 1) => ({ length, children: [a, b] }),
    FOUR = pair(pair(leaf(0), leaf(1)), pair(leaf(2), leaf(3)), 0),
    // Eight pairs of near relatives, far from each other.
    PAIRS = (() => {
        let list = Array.from({ length: 8 }, (_, k) => pair(leaf(2 * k, .2), leaf(2 * k + 1, .2)));
        while (list.length > 1) list = Array.from({ length: list.length / 2 }, (_, k) => pair(list[2 * k], list[2 * k + 1]));
        return list[0]
    })();

test('the fewest changes on the tree that give a column its letters', () => {
    assert.equal(SS.treeChanges(FOUR, [...'KKKK']), 0);
    assert.equal(SS.treeChanges(FOUR, [...'KKRR']), 1);
    assert.equal(SS.treeChanges(FOUR, [...'KRKR']), 2);
    assert.equal(SS.treeChanges(FOUR, [...'KRST']), 3);
    // A row without a letter is left out, with the branch that leads to it.
    assert.equal(SS.treeChanges(FOUR, ['K', 'R', null, 'R']), 1);
    assert.equal(SS.treeChanges(FOUR, ['K', null, null, null]), 0)
});

test('one change on the branch between two groups is as likely as that branch is long', () => {
    // Two of the six units of branch length lie between the groups.
    const { p, changes } = SS.treeSplit(FOUR, [...'KKRR'], [true, true, false, false], SS.dice(1), 999);
    assert.equal(changes, 1);
    assert.ok(Math.abs(p - 1 / 3) < .1, String(p))
});

test('the same change in many separate branches is more than the tree explains', () => {
    const inFirst = Array.from({ length: 16 }, (_, j) => j % 2 === 0),
        apart = Array.from({ length: 16 }, (_, j) => j % 2 ? 'R' : 'K'),
        halves = Array.from({ length: 16 }, (_, j) => j < 8 ? 'K' : 'R'),
        again = SS.treeSplit(PAIRS, apart, inFirst, SS.dice(1), 9999, 2);
    assert.equal(again.changes, 8);
    // Every pair differs. With an alphabet of two letters, of the 256 ways to turn the pairs, two put one letter in the first row of each.
    assert.ok(Math.abs(again.p - 2 / 256) < .003, String(again.p));
    // With more letters to change to, the same two in every pair are rarer still.
    assert.ok(SS.treeSplit(PAIRS, apart, inFirst, SS.dice(1), 9999).p < again.p);
    const once = SS.treeSplit(PAIRS, halves, halves.map(x => x === 'K'), SS.dice(1), 9999);
    assert.equal(once.changes, 1);
    assert.ok(once.p > .05, String(once.p));
});

test('a clear answer needs few versions, a rare one gets them all, and the same draw gives the same p', () => {
    const inFirst = Array.from({ length: 16 }, (_, j) => j < 8),
        any = [...'KRKRKRKRKRKRKRKR'],
        a = SS.treeSplit(PAIRS, any, inFirst, SS.dice(3), 9999),
        b = SS.treeSplit(PAIRS, any, inFirst, SS.dice(3), 9999);
    assert.deepEqual(a, b);
    assert.ok(a.versions < 200 && a.p > .3, JSON.stringify(a));
    const rare = SS.treeSplit(PAIRS, inFirst.map((_, j) => j % 2 ? 'R' : 'K'), inFirst.map((_, j) => j % 2 === 0), SS.dice(1), 2000);
    assert.equal(rare.versions, 2000)
});

test('columns that evolved without regard to two branches seldom seem to differ', () => {
    // Letters change along the tree at one rate, blind to the groups. The rows of a half are relatives.
    const random = SS.dice(5),
        inFirst = Array.from({ length: 16 }, (_, j) => j < 8);
    let wrong = 0, naive = 0, tested = 0;
    while (tested < 300) {
        const letters = [],
            walk = (n, x) => {
                if (random() < 1 - Math.exp(-.35 * n.length)) x = 'KRST'[Math.floor(random() * 4)];
                n.children ? n.children.forEach(c => walk(c, x)) : letters[n.row] = x
            };
        walk(PAIRS, 'K');
        if (new Set(letters).size < 2) continue;
        tested++;
        const names = [...new Set(letters)],
            count = g => names.map(x => letters.filter((y, j) => y === x && inFirst[j] === g).length);
        wrong += SS.treeSplit(PAIRS, letters, inFirst, random, 199).p <= .05;
        naive += SS.exactSplit(count(true), count(false)) <= .05
    }
    assert.ok(wrong / tested < .09, wrong + ' of ' + tested);
    assert.ok(naive / tested > .2, 'the exact test alone: ' + naive)
});

const wait = page => call => new Promise((ended, failed) => {
    page.give('workDone', ended);
    page.give('workFailed', failed);
    page.run('(' + call + '.then(workDone, workFailed), 1)')
});

test('the two families of globins differ in many columns, and the tree explains them', async () => {
    const page = openStudio({ url: '?view=science' }),
        { $, run } = page;
    run("(pick(shelf.findIndex(x => x[0] === 'Sixteen globins')), breathe = () => Promise.resolve(), tab(4), 1)");
    assert.match($('splitSizes').textContent, /one branch of the tree/);
    await wait(page)('compareGroups()');
    assert.ok(run('split.clear.length') > 40);
    assert.ok(run('split.beyond.length') <= 3, run('split.beyond.length'));
    assert.match($('splitNote').textContent, /by more than the tree explains\. \d+ differ if the rows are taken as independent, which relatives are not/);
    assert.match($('splitList').textContent, /Changes/);
    $('splitCsv').onclick();
    const head = page.downloads.at(-1).text.split('\r\n')[0];
    assert.match(head, /"changes_on_tree","p_tree","p_tree_corrected"/)
});

test('the same letter in the first group of many branches is found', async () => {
    // Sixteen pairs of rows. Within a pair only column 3 differs, by group.
    const letters = 'ACDEFGHIKLMNPQRSTVWY', random = SS.dice(2),
        body = Array.from({ length: 16 }, () => Array.from({ length: 60 }, () => letters[Math.floor(random() * 6)]).join('')),
        page = openStudio(),
        { $, run } = page;
    page.give('T', Array.from({ length: 32 }, (_, j) => '>r' + j + '\n' + body[j >> 1].slice(0, 2) + (j % 2 ? 'R' : 'K') + body[j >> 1].slice(3)).join('\n'));
    run("($('type').value = 'Protein', load(T), breathe = () => Promise.resolve(), tab(4), 1)");
    run('(firstGroup = new Set(rows.flatMap((_, j) => j % 2 ? [] : [j])), showSplitGroups(), 1)');
    assert.doesNotMatch($('splitSizes').textContent, /one branch of the tree/);
    await wait(page)('compareGroups()');
    assert.deepEqual(run('split.beyond.map(c => c.i)'), [2]);
    assert.equal(run('split.beyond[0].changes'), 16);
    assert.match($('splitNote').textContent, /^1 of the \d+ columns that vary differs between the groups by more than the tree explains/)
});
