// The statistics: tests against shuffled versions, support for the tree, intervals and the corrected logo.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/alignment.js';
import '../js/core/viewer.js';
import '../js/core/tree.js';
import '../js/core/stats.js';

const { SS } = globalThis;
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, a + ' is not within ' + by + ' of ' + b);
const pairsOf = s => Array.from(s.slice(1), (x, i) => s[i] + x).sort().join();

test('the interval of a share is Wilson\'s', () => {
    // Wilson score intervals from the closed formula, with z = 1.959964.
    const [low, high] = SS.wilson(122, 142);
    near(low, .7924, 1e-4);
    near(high, .9069, 1e-4);
    assert.equal(SS.wilson(0, 10)[0], 0);
    assert.equal(SS.wilson(10, 10)[1], 1);
    assert.equal(SS.wilson(0, 0), null)
});

test('p values are corrected for the number of tests, and never fall below the raw ones', () => {
    const fixed = SS.correctedP([.001, .137, .008]);
    near(fixed[0], .003);
    near(fixed[1], .137);
    near(fixed[2], .012);
    // A larger raw value never gets a smaller corrected one.
    SS.correctedP([.01, .02, .021]).forEach(p => near(p, .021));
    assert.deepEqual(SS.correctedP([.9]), [.9])
});

test('a shuffle keeps the letters, and the stricter one keeps every pair of neighbors', () => {
    const random = SS.dice(3),
        seq = 'GPPGAPGERGPPGLKGEPGSPGMDGAAGPPGRDGPPG',
        made = new Set;
    for (let i = 0; i < 50; i++) {
        const plain = SS.shuffleLetters(seq, random),
            strict = SS.shufflePairs(seq, random);
        assert.equal([...plain].sort().join(''), [...seq].sort().join(''));
        assert.equal(pairsOf(strict), pairsOf(seq));
        made.add(strict)
    }
    assert.ok(made.size > 40);
    for (const s of ['', 'A', 'AC', 'AAAA']) assert.equal(SS.shufflePairs(s, random), s);
    assert.equal(SS.dice(5)(), SS.dice(5)())
});

test('every order that keeps the pairs is equally likely', () => {
    // AABAACA has 7 letters. All orders with the same pairs, found by trying every one.
    const seq = 'AABAACA',
        all = new Set,
        walk = (left, made) => left.length ? [...left].forEach((x, i) => walk(left.slice(0, i) + left.slice(i + 1), made + x)) : pairsOf(made) === pairsOf(seq) && all.add(made);
    walk(seq, '');
    const random = SS.dice(1),
        seen = Object.fromEntries([...all].map(s => [s, 0]));
    for (let i = 0; i < 6000; i++) seen[SS.shufflePairs(seq, random)]++;
    for (const [s, n] of Object.entries(seen)) near(n / 6000, 1 / all.size, .03)
});

test('long runs of one letter are shuffled at once', () => {
    const seq = [...'ACGTN'].map(x => x.repeat(150)).join(''),
        random = SS.dice(1),
        start = performance.now();
    for (let i = 0; i < 20; i++) assert.equal(pairsOf(SS.shufflePairs(seq, random)), pairsOf(seq));
    const took = performance.now() - start;
    assert.ok(took < 1500, Math.round(took) + ' ms')
});

test('the strongest rhythm is found where it is', () => {
    near(SS.strongestRhythm('GPAGERGLKGSDGMQGTVGNFGHC'.repeat(4)).period, 3, .05);
    // One turn of a helix.
    const helix = Array.from({ length: 180 }, (_, i) => Math.cos(2 * Math.PI * i / 3.6) > .3 ? 'L' : 'EK'[i % 7 % 2]).join('');
    near(SS.strongestRhythm(helix).period, 3.6, .1);
    assert.equal(SS.strongestRhythm('AAAAAAAA'), null);
    assert.equal(SS.strongestRhythm('ACG'), null)
});

test('the longest repeat is the longest', () => {
    const slow = s => {
        for (let k = s.length - 1; k > 0; k--)
            for (let i = 0; i + k < s.length; i++)
                if (s.indexOf(s.slice(i, i + k), i + 1) > 0) return k;
        return 0
    };
    const random = SS.dice(9);
    for (let i = 0; i < 200; i++) {
        const s = Array.from({ length: 5 + i % 60 }, () => 'ACGT'[Math.floor(random() * 4)]).join(''),
            { length, from, again } = SS.longestRepeat(s);
        assert.equal(length, slow(s), s);
        assert.ok(from < again);
        assert.equal(s.slice(from, from + length), s.slice(again, again + length))
    }
    assert.deepEqual(SS.longestRepeat('ACDE'), { length: 0, from: 0, again: 0 })
});

test('the share of shuffles that reach a value never gives p = 0', () => {
    assert.deepEqual(SS.reach(5, [1, 2, 3]), { reached: 0, p: 1 / 4 });
    assert.deepEqual(SS.reach(2, [1, 2, 3]), { reached: 2, p: 3 / 4 })
});

test('a tree of clear groups has full support, and a tree of noise has not', () => {
    const base = 'MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQAPILSRV',
        alter = (s, at, x) => [...s].map((c, i) => at.includes(i) ? x : c).join(''),
        far = alter(base, [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33], 'W'),
        seqs = [base, alter(base, [1], 'C'), far, alter(far, [2], 'C')],
        tree = SS.neighborJoining(SS.rowDistances(seqs)),
        draw = SS.treeSupport(seqs, SS.dice(2));
    for (let i = 0; i < 200; i++) draw.again();
    const pair = tree.children.find(c => c.children);
    assert.ok(draw.share(pair) > .98, draw.share(pair));
    assert.equal(draw.share({ row: 0 }), null);
    // Five rows of random letters: no grouping comes back in nearly every tree.
    const random = SS.dice(8),
        noise = Array.from({ length: 5 }, () => Array.from({ length: 40 }, () => 'ACGT'[Math.floor(random() * 4)]).join('')),
        loose = SS.treeSupport(noise, SS.dice(2));
    for (let i = 0; i < 200; i++) loose.again();
    const shares = [],
        walk = n => n.children?.forEach(c => { if (loose.share(c) !== null) shares.push(loose.share(c)); walk(c) });
    walk(SS.neighborJoining(SS.rowDistances(noise)));
    assert.ok(shares.length && Math.min(...shares) < .7, shares.join())
});

test('rows that are the same letter for letter get no support for the order among them', () => {
    const seqs = ['ACDEFGHIKL', 'ACDEFGHIKL', 'ACDEFGHIKL', 'ACDEFGHIKL', 'WCDEWGHIWL'],
        draw = SS.treeSupport(seqs, SS.dice(2)),
        tree = SS.neighborJoining(SS.rowDistances(seqs));
    for (let i = 0; i < 100; i++) draw.again();
    const inner = [],
        walk = n => n.children?.forEach(c => { if (c.children) inner.push(c); walk(c) });
    walk(tree);
    for (const n of inner) if (![1, 4].includes(SS.treeLeaves(n).length)) assert.equal(draw.share(n), 0)
});

test('support is written into the Newick file', () => {
    const tree = { children: [{ row: 0, length: 1 }, { length: 2, children: [{ row: 1, length: 1 }, { row: 2, length: 1 }] }] };
    assert.equal(SS.newick(tree, ['a', 'b', 'c'], n => n.length === 2 ? .954 : null), '(a:1.00000,(b:1.00000,c:1.00000)95:2.00000);\n');
    assert.equal(SS.newick(tree, ['a', 'b', 'c']), '(a:1.00000,(b:1.00000,c:1.00000):2.00000);\n')
});

test('the difference of two identities has an interval', () => {
    const ref = 'A'.repeat(100),
        close = 'A'.repeat(90) + 'C'.repeat(10),
        far = 'A'.repeat(50) + 'C'.repeat(50),
        { gap, low, high } = SS.identityGap(ref, close, far, SS.dice(4));
    near(gap, .4);
    // The rows differ in 40 of 100 columns, so the standard error is sqrt(.4 * .6 / 100) = .049.
    near(low, .4 - 1.96 * .049, .02);
    near(high, .4 + 1.96 * .049, .02);
    assert.deepEqual(SS.identityGap(ref, close, close, SS.dice(4)), { gap: 0, low: 0, high: 0 });
    assert.equal(SS.identityGap('AA--', 'AA--', '--AA', SS.dice(4)), null)
});

test('the logo correction is the entropy that a few letters lack', () => {
    // By hand: two draws from four letters are equal once in four, so the mean entropy is 3/4 of a bit.
    near(SS.fewRows(2, 'DNA'), 2 - .75);
    near(Math.log2(20) - SS.fewRows(3, 'Protein'), 1.49, .01);
    near(Math.log2(20) - SS.fewRows(64, 'Protein'), 4.09, .01);
    near(SS.fewRows(1, 'DNA'), 2);
    assert.equal(SS.fewRows(0, 'DNA'), 0);
    // For many letters it nears the usual (s - 1) / (2 n ln 2).
    near(SS.fewRows(2000, 'DNA'), 3 / (2 * 2000 * Math.LN2), 1e-5);
    const column = { c: { A: 3 }, n: 3, h: 0 };
    near(SS.logo(column, 'DNA', 3)[0].bits, 2);
    near(SS.logo(column, 'DNA', 3, true)[0].bits, 2 - SS.fewRows(3, 'DNA'))
});

test('the exact test of two groups agrees with Fisher and with trying every split', () => {
    // Fisher's tea: 3 of 4 against 1 of 4.
    near(SS.exactSplit([3, 1], [1, 3]), 34 / 70);
    near(SS.exactSplit([8, 0], [0, 8]), 2 / 12870);
    near(SS.exactSplit([3, 0], [0, 3]), .1);
    const slow = (a, b) => {
            const letters = a.flatMap((x, i) => Array(x + b[i]).fill(i)),
                left = a.reduce((s, x) => s + x, 0),
                times = {},
                name = list => a.map((_, i) => list.filter(x => x === i).length).join(),
                pick = (from, list) => {
                    if (list.length === left) return times[name(list)] = (times[name(list)] ?? 0) + 1;
                    for (let i = from; i < letters.length; i++) pick(i + 1, [...list, letters[i]])
                };
            pick(0, []);
            const all = Object.values(times).reduce((s, x) => s + x, 0);
            return Object.values(times).filter(x => x <= times[a.join()]).reduce((s, x) => s + x, 0) / all
        },
        random = SS.dice(6);
    for (let i = 0; i < 40; i++) {
        const k = 2 + i % 4,
            [a, b] = [0, 1].map(() => Array.from({ length: k }, () => Math.floor(random() * 4)));
        a[0]++;
        b[1]++;
        near(SS.exactSplit(a, b), slow(a, b), 1e-9)
    }
    // Sixty-four rows with twenty letters.
    const start = performance.now(),
        p = SS.exactSplit([1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0], [9, 7, 5, 3, 1, 1, 1, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1]);
    assert.ok(p > 0 && p < 1);
    assert.ok(performance.now() - start < 1500, performance.now() - start)
});

test('a column of two groups leaves gaps out, and needs something to compare', () => {
    const seqs = ['AK-', 'AK-', 'AT-', 'A-C'],
        first = [true, true, false, false];
    assert.equal(SS.splitColumn(seqs, first, 0), null);
    assert.deepEqual(SS.splitColumn(seqs, first, 1).count, { K: [2, 0], T: [0, 1] });
    assert.equal(SS.splitColumn(seqs, first, 2), null)
});

test('the biggest change lies where the mix or the mean changes', () => {
    assert.equal(SS.biggestChange([...'ACACACACACACGTGTGTGTGTGTGT'], 5).at, 12);
    assert.equal(SS.biggestChange([1, 2, 1, 2, 1, 2, 8, 9, 8, 9, 8, 9, 8], 3).at, 6);
    // Its size, by the formula: n times the entropy of all, less those of the two sides. Here 12 bits.
    near(SS.biggestChange([...'AAAAAACCCCCC'], 3).value, 12);
    assert.equal(SS.biggestChange([...'ACGT'], 3), null);
    // In shuffled letters, each cut keeps the shortest side.
    const random = SS.dice(3);
    for (let i = 0; i < 50; i++) {
        const { at } = SS.biggestChange(SS.shuffleList([...'AAAAACCCCCGGGGGTTTTT'], random), 6);
        assert.ok(at >= 6 && at <= 14)
    }
});

const { openStudio } = await import('./helpers/studio.js');
// Eight letters that come back every eight places, and three relatives.
const REPEATED = 'MKTAYIAK'.repeat(5),
    studio = (fasta = '>one\n' + REPEATED + '\n>two\n' + REPEATED.replace('Y', 'W') + '\n>three\n' + REPEATED.replaceAll('T', 'S') + '\n>four\n' + REPEATED.replaceAll('T', 'S').replace('I', 'V')) => {
        const page = openStudio({ url: '?view=science' });
        page.run("($('type').value = 'Protein', load(" + JSON.stringify(fasta) + "), breathe = () => Promise.resolve(), 1)");
        // Waits for work that the page does in pieces.
        page.wait = code => new Promise((ended, failed) => {
            page.give('workDone', ended);
            page.give('workFailed', failed);
            page.run('(' + code + ').then(workDone, workFailed), 1')
        });
        return page
    };

test('a rhythm that is there is told from chance, in words, with a picture and a button', async () => {
    const { $, run, wait } = studio();
    run('(tab(4), 1)');
    $('chanceMotif').value = 'WWW';
    await wait('testChance()');
    assert.deepEqual(run('findings.map(f => f.what)'), ['Rhythm', 'Repeat', 'Motif']);
    const [rhythm, repeat, motif] = run('findings');
    assert.equal(repeat.size, 32);
    assert.ok(repeat.corrected < .01 && rhythm.corrected < .01);
    assert.equal(motif.p, 1);
    const said = $('chanceList').textContent;
    assert.match(said, /The longest repeat has 32 letters/);
    assert.match(said, /The motif WWW does not occur/);
    assert.equal(run("document.querySelectorAll('#chanceList svg').length"), 3);
    assert.equal(run("document.querySelectorAll('#chanceList .verdict.sure').length"), 2);
    // The motif that is not there has nothing to hear.
    assert.equal(said.match(/Hear /g).length, 2);
    assert.equal($('chanceCsv').disabled, false)
});

test('findings go when the range, the choice or the sequences change', async () => {
    for (const change of ["($('to').value = 30, range(), 1)", "($('chanceKeep').value = 'Pairs of letters', $('chanceKeep').dispatchEvent({ type: 'change' }), 1)", "(load('>x\\nACDEFGHIKLMNPQRSTVWY'), 1)"]) {
        const { $, run, wait } = studio();
        run('(tab(4), 1)');
        await wait('testChance()');
        assert.ok(run('findings.length'));
        run(change);
        run('(tab(4), 1)');
        assert.equal(run('findings.length'), 0, change);
        assert.equal($('chanceList').textContent, '');
        assert.match($('chanceNote').textContent, /Compare again/)
    }
});

test('what cannot be tested says why', async () => {
    const say = async (fasta, motif = '') => {
        const { $, run, wait } = studio(fasta);
        run('(tab(4), 1)');
        $('chanceMotif').value = motif;
        await wait('testChance()');
        return $('chanceNote').textContent
    };
    assert.match(await say('>a\nMKT'), /12 letters or more/);
    assert.match(await say('>a\nAAAAAAAAAAAAAAAA'), /only one kind of letter/);
    assert.match(await say('>a\n' + 'MKTAYIAKQR'.repeat(501)), /5,010 letters/);
    assert.match(await say('>a\n' + REPEATED, 'N-{'), /Write the motif as letters/)
});

test('hearing a finding leaves the range and the mix alone, and marks one letter of each period', async () => {
    const { run, wait } = studio();
    run('(tab(4), 1)');
    await wait('testChance()');
    const before = run('JSON.stringify([A, B, rows.map(r => r.mute)])'),
        notes = run('findingNotes(findings[0])'),
        ticks = notes.filter(n => n.sound === 'Drums').map(n => Math.round(n.at / .16));
    assert.ok(ticks.length > 3);
    const period = run('findings[0].period');
    ticks.slice(1).forEach((t, i) => assert.ok(Math.abs(t - ticks[i] - period) <= 1));
    // Two places of 32 letters, with a pause of three between them.
    const twice = run('findingNotes(findings[1])').map(n => Math.round(n.at / .16));
    assert.deepEqual([twice[0], twice[31], twice[32], twice.at(-1)], [0, 31, 35, 66]);
    assert.equal(run('JSON.stringify([A, B, rows.map(r => r.mute)])'), before)
});

test('the tree shows how sure its branches are, and forgets it with new sequences', async () => {
    const { $, run, wait } = studio();
    assert.equal($('supportFadeBox').hidden, true);
    await wait('testBranches()');
    assert.equal(run('treeShown()'), true);
    assert.equal(run('support.rounds'), 1000);
    assert.match($('branch').textContent, /support \d+/);
    assert.match($('supportNote').textContent, /From 1000 trees/);
    assert.equal($('supportFadeBox').hidden, false);
    assert.match(run('SS.newick(rowTree(), rows.map(r => r.name), shareOf)'), /\)\d+:/);
    run("(load('>a\\nACDE\\n>b\\nACDF\\n>c\\nACWW'), 1)");
    assert.equal(run('supportOf()'), null);
    assert.equal($('supportGo').disabled, true);
    assert.match($('supportNote').textContent, /only one possible tree/)
});

test('identities have intervals, and the question which row is closer has an answer', () => {
    const { $, run, wait } = studio();
    run('(tab(4), 1)');
    assert.equal(run("document.querySelectorAll('.track').length"), 3);
    // 39 of 40 letters are equal.
    assert.match($('near').textContent, /two98% 87% to 100%/);
    assert.match($('nearGap').textContent, /two is closer than three by 10\.0 percentage points/);
    $('nearB').value = $('nearA').value;
    $('nearB').dispatchEvent({ type: 'change' });
    assert.match($('nearGap').textContent, /two different rows/);
    run('(tab(9), 1)');
    assert.match($('cmpStats').textContent, /87 to 100%95% interval/)
});

test('the logo is corrected unless asked otherwise, and the choice is kept with the work', () => {
    const { $, run, wait } = studio();
    assert.equal($('logoFix').checked, true);
    assert.equal($('logoFixLabel').hidden, true);
    run("($('logo').checked = true, draw(), 1)");
    assert.equal($('logoFixLabel').hidden, false);
    assert.equal(run('projectState().settings.logoFix'), true);
    for (const id of ['chanceRow', 'chanceMotif', 'nearA', 'supportFade', 'changeRow', 'changeBy', 'splitFrom']) assert.equal(run('projectState().settings.' + id), undefined, id)
});

// The first half holds only letters that repel water, the second only charged ones.
const TWO_PARTS = '>one\n' + 'LIVALVAILVIALLVAIVLA' + 'KDERKEDRKEDDKRREKDEK';

test('a border is found where the letters change, and marked, heard and saved', async () => {
    const { $, run, wait } = studio(TWO_PARTS);
    run('(tab(4), 1)');
    for (const by of ['Letters', 'Water affinity']) {
        $('changeBy').value = by;
        await wait('findBorders()');
        assert.deepEqual(run('parts.map(p => [p.from, p.to])'), [[0, 19], [20, 39]], by);
        // None of the 999 shuffled versions reaches it, and the sequence itself counts as one.
        assert.equal(run('parts[0].p'), 1 / 1000, by)
    }
    assert.match($('changeNote').textContent, /^1 border in 40 letters/);
    assert.match($('changeList').textContent, /1 to 20 average water affinity 3\.\d, repels water/);
    assert.match($('changeList').textContent, /21 to 40 average water affinity −\d\.\d, attracts water/);
    // Twenty letters on each side, with a tick where the second part begins.
    const notes = run('borderNotes(0)'),
        tick = notes.find(n => n.sound === 'Drums');
    assert.equal(notes.length, 41);
    assert.equal(Math.round(tick.at / .16), 20);
    assert.ok(notes.filter(n => n !== tick).every(n => n.pan === (n.at < tick.at ? -.5 : .5)));
    assert.equal($('changeCsv').disabled, false);
    run("($('to').value = 30, range(), 1)");
    run('(tab(4), 1)');
    assert.equal(run('parts.length'), 0);
    assert.match($('changeNote').textContent, /Search again/)
});

test('a border near the limit is tested with more shuffles, so the borders of p53 do not hang on the draw', async () => {
    const { $, run, wait } = studio(TWO_PARTS);
    run("(pick(shelf.findIndex(x => x[2] === 'P04637')), tab(4), 1)");
    for (const seed of [1, 2, 3]) {
        run('(diceBefore = globalThis.diceBefore ?? SS.dice, SS.dice = () => diceBefore(' + seed + '), 1)');
        await wait('findBorders()');
        assert.deepEqual(run('parts.slice(0, -1).map(p => p.to + 1)'), [62, 89, 100], 'seed ' + seed);
        assert.ok(run('parts.slice(0, -1).every(p => p.p < .01)'))
    }
    assert.match($('changeNote').textContent, /^3 borders in 393 letters/);
    assert.match($('changeHow').textContent, /goes on to ten times as many versions/)
});

test('borders by the agreement of the rows are forgotten when another row changes', async () => {
    const { $, run, wait } = studio('>a\n' + 'A'.repeat(60) + '\n>b\n' + 'A'.repeat(30) + 'C'.repeat(30) + '\n>c\n' + 'A'.repeat(30) + 'G'.repeat(30));
    run("(tab(4), $('changeBy').value = CHANGE_BY.share, 1)");
    await wait('findBorders()');
    assert.deepEqual(run('parts.map(p => p.to)'), [29, 59]);
    // The first row stays as it is, and the others now agree everywhere.
    run("(load('>a\\n" + 'A'.repeat(60) + "\\n>b\\n" + 'A'.repeat(60) + "\\n>c\\n" + 'A'.repeat(60) + "'), tab(4), 1)");
    assert.equal(run('parts.length'), 0);
    assert.match($('changeNote').textContent, /Search again/)
});

test('letters without a pattern have no border, and what cannot be searched says why', async () => {
    const say = async fasta => {
        const { $, run, wait } = studio(fasta);
        run('(tab(4), 1)');
        await wait('findBorders()');
        return $('changeNote').textContent
    };
    assert.match(await say('>a\n' + 'ACDEFGHIKLMNPQRSTVWY'.repeat(4)), /No border found/);
    assert.match(await say('>a\nMKTAYIAK'), /20 letters or more/);
    assert.match(await say('>a\n' + 'A'.repeat(40)), /Everything in this range is the same/)
});

test('in shuffled letters a border is rarely found', async () => {
    const { run, wait } = studio('>x\n' + REPEATED);
    run('(tab(4), 1)');
    let found = 0;
    for (let i = 0; i < 40; i++) {
        run(`(load('>x\\n' + SS.shuffleLetters('${'ACDEFGHIKL'.repeat(6)}', SS.dice(${i + 10}))), tab(4), 1)`);
        await wait('findBorders()');
        found += run('parts.length') > 0
    }
    assert.ok(found <= 2, found)
});

// Ten rows. Column 2 has K in one half and R in the other, and column 5 varies in both alike.
const TEN = Array.from({ length: 10 }, (_, j) => '>r' + j + '\nM' + (j < 5 ? 'K' : 'R') + 'TA' + 'YF'[j % 2] + 'IAKQR').join('\n');

test('columns that tell two groups apart are found, listed and heard on two sides', async () => {
    const { $, run, wait } = studio(TEN);
    run('(tab(4), 1)');
    run("(firstGroup = new Set([0, 1, 2, 3, 4]), showSplitGroups(), 1)");
    assert.match($('splitSizes').textContent, /^5 rows against the other 5\. One of the groups is one branch of the tree/);
    await wait('compareGroups()');
    assert.deepEqual(run('split.tested.map(c => c.i)'), [1, 4]);
    assert.deepEqual(run('split.clear.map(c => c.i)'), [1]);
    // Two of the 252 ways to deal five K and five R, corrected for two columns.
    near(run('split.clear[0].corrected'), 4 / 252);
    // One change on one branch sets the halves apart.
    assert.match($('splitNote').textContent, /^None of the 2 columns that vary differ between the groups by more than the tree explains\. 1 differs if the rows are taken as independent, which relatives are not\. In 1 of them/);
    assert.match($('splitList').textContent, /2K 5R 51\d.*0\.016/);
    assert.deepEqual(run('splitNotes()').map(n => n.pan), [-.8, .8]);
    // Another choice of rows makes the result stale.
    const box = run('1') && $('splitRows').querySelectorAll('input')[0];
    box.checked = false;
    box.onchange();
    assert.equal(run('split'), null);
    assert.equal($('splitFrom').value, 'own');
    assert.match($('splitNote').textContent, /Compare again/);
    assert.match($('splitSizes').textContent, /4 rows against the other 6/)
});

test('too few rows are told so before anything is compared', () => {
    const three = studio('>a\nMKTAYIAKQRQI\n>b\nMKTAYIAKQRQV\n>c\nMRTAYIAKQRQI');
    three.run('(tab(4), 1)');
    assert.match(three.$('splitFew').textContent, /four rows or more/);
    assert.equal(three.$('splitWorks').hidden, true);
    // Two against two: a third is the smallest p of the exact test.
    const { $, run } = studio();
    run('(tab(4), 1)');
    run('(firstGroup = new Set([0, 1]), showSplitGroups(), 1)');
    assert.match($('splitSizes').textContent, /exact test cannot tell any column from chance: its smallest p is 0\.33/);
    run('(firstGroup = new Set, showSplitGroups(), 1)');
    assert.equal($('splitGo').disabled, true)
});

test('the sixteen globins fall into their two families', async () => {
    const page = openStudio({ url: '?view=science' }),
        { $, run } = page;
    run("(pick(shelf.findIndex(x => x[0] === 'Sixteen globins')), breathe = () => Promise.resolve(), tab(4), 1)");
    assert.equal(run('rows.length'), 16);
    assert.ok(run('rows.every(r => r.seq.length === 149)'));
    const names = run('[...firstGroup].map(j => rows[j].name.slice(0, 3))');
    assert.deepEqual(names, Array(8).fill(names[0]));
    await new Promise((ended, failed) => {
        page.give('workDone', ended);
        page.give('workFailed', failed);
        page.run('(compareGroups().then(workDone, workFailed), 1)')
    });
    assert.ok(run('split.clear.length') > 40);
    assert.ok(run('split.clear.every(c => c.p <= c.corrected)'))
});

test('a line, not a fold, shares the room between the plot and the alignment of its rows, and is kept', () => {
    const page = openStudio({ url: '?lib=0&view=stats' }), { run, $ } = page;
    assert.equal(run("$('plotAlign').tagName"), 'DIV', 'no longer a fold');
    assert.equal($('plotAlignGrip').getAttribute('role'), 'separator');
    $('plotAlignGrip').onkeydown({ key: 'End', preventDefault() {} });
    assert.equal(run("$('plotAlign').classList.contains('shut')"), true, 'dragged to the bottom, the rows go away');
    assert.equal(page.localStorage.getItem('ss-plot-align-h'), '0');
    $('plotAlignGrip').ondblclick();
    assert.equal(run("$('plotAlign').classList.contains('shut')"), false);
    assert.equal(page.localStorage.getItem('ss-plot-align-h'), null, 'the usual height is not stored')
});

test('the period of a rhythm is not rounded to the steps of the spectrum', () => {
    near(SS.strongestRhythm('ACG'.repeat(40)).period, 3, .01);
    near(SS.strongestRhythm('MKTAYIAKQRQWLDE'.repeat(7)).period * Math.round(15 / SS.strongestRhythm('MKTAYIAKQRQWLDE'.repeat(7)).period), 15, .1);
    // No period is shorter than two letters, or longer than those that are tried.
    assert.equal(SS.strongestRhythm(('A'.repeat(16) + 'C'.repeat(16)).repeat(3).slice(0, 90)).period, 30);
    assert.ok(SS.strongestRhythm('AC'.repeat(30)).period >= 2)
});

test('unknown letters do not tell two groups apart', () => {
    const rows = ['N', 'N', 'N', 'A', 'A', 'A'];
    assert.equal(SS.splitColumn(rows, rows.map(x => x === 'N'), 0, 'DNA'), null);
    assert.ok(SS.splitColumn(rows, rows.map(x => x === 'N'), 0))
});

test('p values on both sides of 0.05 are not written alike', () => {
    const { run } = studio();
    assert.deepEqual(run('[.046, .054, .0004, .2].map(showP)'), ['0.046', '0.054', '0.0004', '0.20'])
});

test('a stretch that one row has is no agreement of the rows', () => {
    const { run } = studio('>r0\n' + 'MKTAYI'.repeat(10) + '\n' + Array.from({ length: 9 }, (_, j) => '>r' + (j + 1) + '\n' + 'MKTAYI'.repeat(5)).join('\n'));
    run("(tab(4), $('changeBy').value = CHANGE_BY.share, 1)");
    const { values } = run('changeValues()');
    assert.deepEqual([values[0], values[40]], [1, .1])
});

test('borders and groups of an alignment go with it', async () => {
    const { run, wait } = studio('>a\n' + 'A'.repeat(60) + 'W'.repeat(60) + '\n>b\n' + 'A'.repeat(60) + 'W'.repeat(60) + '\n>c\n' + 'A'.repeat(120) + '\n>d\n' + 'A'.repeat(120));
    run('(tab(4), 1)');
    assert.equal(run('groupsReady()'), true);
    await wait('findBorders()');
    assert.ok(run('parts.length') > 1);
    run("(tab(18), rectBefore = rect, lines = 0, rect = (...a) => (a[4] === 4 && a[5] === 53 && lines++, rectBefore(...a)), draw(), 1)");
    const drawn = run('lines');
    run("(load('>a\\n' + 'MKTAYIAKQR'.repeat(12) + '\\n>b\\n' + 'MKTAYIAKQR'.repeat(12) + '\\n>c\\n' + 'MKTAYIAKQW'.repeat(12) + '\\n>d\\n' + 'MKTAYIAKQW'.repeat(12)), lines = 0, draw(), 1)");
    assert.ok(drawn > 0);
    assert.equal(run('lines'), 0);
    assert.equal(run('groupsReady()'), false);
    run('(tab(4), 1)');
    assert.equal(run('groupsReady()'), true)
});

test('the alignment under a plot stays within what browsers can draw', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=stats' });
    run("(devicePixelRatio = 2, load(Array.from({ length: 40 }, (_, j) => '>r' + j + '\\n' + 'ACGT'.repeat(650)).join('\\n')), drawPlotAlign(), 1)");
    const { width, height } = $('plotAlignCanvas');
    assert.ok(width > 0 && width <= 32767 && width * height <= 16.7e6, width + ' by ' + height);
    $('plotAlignGrip').onkeydown({ key: 'ArrowUp', preventDefault() {} });
    const [low, now, high] = ['valuemin', 'valuenow', 'valuemax'].map(x => Number($('plotAlignGrip').getAttribute('aria-' + x)));
    assert.ok(low === 0 && now <= high)
});
