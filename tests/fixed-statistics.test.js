// Found in the review of 30 December 2026: results that claimed more than the data say.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const BASES = 'GATTACAGGCTCATTGCCAGTACCTGA',
    own = (text, type, view = 'stats') => {
        const page = openStudio({ url: '?view=' + view, agreed: true });
        page.run(`($('type').value = '${type}', load(${JSON.stringify(text)}, 'Mine'), 1)`);
        return page
    },
    // A sequence of letters in a fixed random order.
    made = (n, letters, seed) => openStudio.dice?.(n) ?? Array.from({ length: n }, () => letters[Math.floor((seed = seed * 16807 % 2147483647) / 2147483647 * letters.length)]);

test('the local rhythm names the period that is there, not the shortest one', () => {
    const { run } = openStudio();
    let right = 0;
    for (let k = 1; k <= 20; k++) {
        const s = made(300, 'ACGT', k * 7919);
        for (let i = 0; i + 2 < 300; i += 10) s[i] = s[i + 1] = s[i + 2] = 'A';
        const p = run(`(({ periods, power }) => { const top = power.map(r => Math.max(...r)); return periods[top.indexOf(Math.max(...top))] })(SS.localPeriods('${s.join('')}', Array.from({ length: 29 }, (_, i) => i + 2)))`);
        right += p === 10
    }
    assert.ok(right >= 19, right + ' of 20')
});

test('a row of three letters is not clearly closer than one of a hundred', () => {
    const { run } = openStudio();
    run("(globalThis.ref = 'MKTAYIAKQR'.repeat(10), globalThis.full = ref.slice(0, 90) + 'WWWWWWWWWW', 1)");
    const gap = (a, b) => run(`SS.identityGap(ref, ${a}, ${b}, SS.dice(1), 500, 'Protein')`),
        few = gap("'MKT' + '-'.repeat(97)", 'full');
    assert.ok(few.low < 0 && few.high > 0, JSON.stringify(few));
    const many = gap('ref', 'full');
    assert.ok(many.low > .03 && many.low < .05, 'the interval of Newcombe: ' + many.low);
    const back = gap('full', 'ref');
    assert.ok(Math.abs(back.high + many.low) < 1e-12)
});

test('a run of N is no repeat, no rhythm and no part of its own', async () => {
    const seq = BASES + 'N'.repeat(30) + BASES.split('').reverse().join(''),
        page = own('>a\n' + seq, 'DNA');
    page.give('setTimeout', setTimeout);
    await page.wait('testChance()');
    const repeat = page.run("findings.find(f => f.what === 'Repeat')");
    assert.ok(repeat.value < 9, 'longest repeat ' + repeat.value);
    assert.doesNotMatch(page.$('chanceList').innerHTML, /NNN/);
    // The places are those of the row.
    const at = page.run("findings.find(f => f.what === 'Repeat').places.map(i => rows[0].seq.substr(findings.find(f => f.what === 'Repeat').columns[i], findings.find(f => f.what === 'Repeat').size))");
    assert.equal(at[0], at[1]);
    assert.equal(page.run('changeValues().values.includes("N")'), false);
    assert.deepEqual(page.run(`SS.repeats('${BASES + 'N'.repeat(40) + 'CGTA' + 'N'.repeat(40)}', 24, .8, 30, 'DNA')`), []);
    assert.deepEqual(page.run(`SS.rowRepeats('${BASES + 'N'.repeat(40) + 'CGTATTGCA' + 'N'.repeat(40)}', 'DNA')`), [])
});

test('letters around a stretch that was not read keep their distance', () => {
    const { run } = openStudio(),
        unit = 'ACGTTGCAGT', whole = unit.repeat(12),
        hole = [...whole].map((x, i) => i >= 50 && i < 67 ? null : x);
    assert.ok(Math.abs(run('SS.strongestRhythm(' + JSON.stringify(hole) + ').period') - run(`SS.strongestRhythm('${whole}').period`)) < .05)
});

test('two differences are no cluster by a chi-square on empty windows', () => {
    const a = made(200, 'ACDEFGHIKLMNPQRSTVWY', 5), b = [...a];
    for (const i of [3, 11]) b[i] = a[i] === 'W' ? 'Y' : 'W';
    const page = own('>a\n' + a.join('') + '\n>b\n' + b.join(''), 'Protein'),
        two = page.run('twoRows(rows[0].seq, rows[1].seq)');
    // Both fall into one of the ten windows with p = 19 / 199.
    assert.equal(two.exact, true);
    assert.ok(Math.abs(two.p - 19 / 199) < .015, String(two.p));
    assert.deepEqual(page.run('twoRows(rows[0].seq, rows[1].seq).p'), two.p, 'the same each time')
});

test('two equal rows on one note have no distance in their periods', () => {
    const { run } = openStudio();
    assert.equal(run("SS.soundDistances(['AGAGAGAG', 'AGAGAGAG', 'ACGTTACG'], { A: 60, G: 60, C: 62, T: 67 })['Period spectrum'][0][1]"), 0)
});

test('the listening mode Sequence logo leaves the correction for few rows on', () => {
    const page = openStudio({ url: '?lib=0&view=science' });
    page.$('listenAs').value = 'Sequence logo';
    page.$('listenAs').onchange();
    assert.deepEqual(page.run("[inLogo(), $('logoFix').checked, $('logoFew').checked]"), [true, true, true]);
    assert.equal(openStudio({ url: '?lib=0&view=science&mode=Sequence%20logo' }).run("$('logoFix').checked"), true)
});

test('every section with a topic of its own has a ? beside it, and the tour topic leads to the tours', () => {
    const page = openStudio();
    for (const i of [34, 35, 36, 37, 38, 39, 40, 42, 44]) assert.ok(page.run(`!!tabButtons[${i}].parentElement.querySelector('.helpTopic')`), page.run(`pages[${i}]`));
    assert.equal(page.run("SS_DOCS.find(d => d.title.startsWith('Tours')).target"), 'library')
});
