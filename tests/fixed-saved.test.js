// Found in the review of 30 December 2026: what is saved, exported and brought back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const globins = () => {
        const page = openStudio({ url: '?lib=0', agreed: true, has: { setTimeout: f => setTimeout(f, 0) } });
        page.run("(pick(shelf.findIndex(x => x[0] === 'Sixteen globins')), setView('stats'), tab(4), 1)");
        return page
    },
    choose = (page, list) => page.run(`(document.querySelectorAll('[data-split]').forEach((b, j) => { b.checked = ${JSON.stringify(list)}.includes(j); b.onchange() }), 1)`),
    group = page => page.run('[...firstGroup].sort((a, b) => a - b)'),
    change = (page, id, value) => page.run(`(remember(), $('${id}').value = '${value}', $('${id}').dispatchEvent(new Event('change', { bubbles: true })), refresh(), remember(), 1)`);

test('Undo leaves the two groups and the finished tests alone where the letters are the same', async () => {
    const page = globins(), { run } = page;
    choose(page, [0, 3, 5]);
    run("($('from').value = 20, $('to').value = 60, range(), $('testShuffles').value = '199', $('chanceRow').value = '3', $('changeRow').value = '3', 1)");
    await page.wait('testChance()');
    await page.wait('findBorders()');
    await page.wait('compareGroups()');
    await page.wait('testBranches(false)');
    const now = () => run("[findings.length, $('chanceNote').textContent, $('changeNote').textContent, !!split, !!supportOf(), val('chanceRow'), val('changeRow'), val('splitFrom')]"),
        before = now();
    assert.equal(before[3] && before[4], true);
    change(page, 'sustain', 99);
    run('(undo(), 1)');
    assert.deepEqual(group(page), [0, 3, 5]);
    assert.deepEqual(now(), before);
    // Another range is another question.
    run("($('to').value = 80, range(), remember(), 1)");
    assert.equal(run('!!split'), false)
});

test('groups chosen by hand are undone, and go along with a session', () => {
    const page = globins(),
        first = group(page);
    page.run('(remember(), 1)');
    choose(page, [0, 3, 5]);
    page.run('(remember(), 1)');
    const text = page.run('sessionText()');
    page.run('(undo(), 1)');
    assert.deepEqual(group(page), first);
    page.run('(redo(), 1)');
    assert.deepEqual(group(page), [0, 3, 5]);
    const other = openStudio({ agreed: true });
    other.run(`(openSession(${JSON.stringify(text)}), setView('stats'), tab(4), 1)`);
    assert.deepEqual(group(other), [0, 3, 5]);
    assert.equal(other.run("$('splitFrom').value"), 'own')
});

// The triplets of each measure fill thirds of an eighth, a quarter or a half note.
const loose = xml => {
    let count = 0;
    for (const [, bar] of xml.matchAll(/<measure[^>]*>([\s\S]*?)<\/measure>/g)) {
        let sum = 0;
        for (const [, note] of bar.matchAll(/<note>([\s\S]*?)<\/note>/g)) {
            if (note.includes('<chord/>')) continue;
            if (note.includes('time-modification')) sum += +/<duration>(\d+)/.exec(note)[1];
            else {
                if (sum % 12) count++;
                sum = 0
            }
        }
        if (sum % 12) count++
    }
    return count
};
test('a score has no triplet that is not filled', () => {
    const { run } = openStudio({ url: '?lib=0', agreed: true }),
        found = [];
    run("($('style').value = 'First light', $('style').onchange(), 1)");
    for (const meter of ['4/4', '3/4', '6/8', '7/8', '9/8', '5/4'])
        for (const step of ['Quarter note', 'Eighth note', 'Eighth triplet'])
            for (const arp of ['Off', 'Quarter notes', 'Eighth notes', 'Sixteenth notes']) {
                run(`($('meter').value = '${meter}', $('step').value = '${step}', $('arp').value = '${arp === 'Off' ? 'Off' : 'Up'}', ${arp === 'Off' ? 0 : `$('arpRate').value = '${arp}'`}, refresh(), 1)`);
                const n = loose(run('scoreText()'));
                if (n) found.push([meter, step, arp, n].join(' '))
            }
    assert.deepEqual(found, [])
});

test('a recording with two instruments has a staff for each', () => {
    const { run } = openStudio({ url: '?lib=0', agreed: true }),
        parts = run(`(() => {
            const was = events;
            globalThis.__e = [{ i: 0, at: 0, l: .4, p: 60, v: 1, pan: 0, sound: 'Piano', src: 'You' }, { i: 1, at: .5, l: .4, p: 72, v: 1, pan: 0, sound: 'Flute', src: 'You' }];
            plan.forEach((x, k) => x.a = k ? [] : __e);
            return scoreData().parts.map(p => [p.name, p.instrument, p.notes.length])
        })()`);
    assert.deepEqual(parts, [['You', 'Piano', 1], ['You, flute', 'Flute', 1]])
});

test('a table saved with tabs is as safe in a spreadsheet as one with commas', () => {
    const { run } = openStudio();
    assert.equal(run(String.raw`SS.tsv([['a', '=HYPERLINK("x")'], ['-1.5', 'b\tc\nd']])`), 'a\t\'=HYPERLINK("x")\r\n-1.5\tb c d')
});

test('the numbers of drums are the same in every file', () => {
    const { run, downloads } = openStudio({ url: '?lib=0', agreed: true });
    run("($('style').value = 'First light', $('style').onchange(), $('back2').value = '60', $('sound2').value = 'Latin percussion', refresh(), 1)");
    const kit = run("Object.values(KIT_NOTES['Latin percussion']).map(x => x[0])"),
        drums = run("(a => a.notes().filter(n => n.instrument === 'Drums').map(n => n.midi))(API_READS)");
    assert.ok(drums.length && drums.every(p => kit.includes(p)), drums.slice(0, 9).join());
});

test('a link carries the settings of the tests and searches, and a style leaves them alone', () => {
    const from = openStudio({ url: '?lib=0' });
    from.run("($('testShuffles').value = '4999', $('testCorrect').value = 'Bonferroni', $('minSpan').value = '22', $('fraction').value = '70', 1)");
    const link = from.run('shareLink()'),
        now = "[val('testShuffles'), val('testCorrect'), val('minSpan'), val('fraction')]",
        to = openStudio({ url: link.slice(link.indexOf('#')) });
    assert.deepEqual(to.run(now), ['4999', 'Bonferroni', '22', '70']);
    to.run('(preset(3), refresh(), 1)');
    assert.deepEqual(to.run(now), ['4999', 'Bonferroni', '22', '70'])
});

test('the API makes no file where nothing sounds', () => {
    const { run } = openStudio({ agreed: true });
    run("($('type').value = 'DNA', load('>a\\n----\\n>b\\n--A-', 'x'), $('to').value = 2, range(), 1)");
    assert.equal(run('events().length'), 0);
    for (const name of ['midi', 'musicxml']) assert.match(run(`(() => { try { API_READS.${name}(); return '' } catch (e) { return e.message } })()`), /Nothing sounds/)
});

test('Greek letters of a name are written out in a PDF', () => {
    const { run } = openStudio(),
        made = run("SS.pdfPage({ width: 100, height: 100, items: [{ text: 'β-globin Σ', x: 1, y: 9, size: 10, fill: '#000000' }] }).stream");
    assert.ok(made.includes('<' + Buffer.from('beta-globin Sigma').toString('hex') + '>'), made)
});

test('a link leaves out the settings of tests that nobody changed, and what it leaves out is what the page starts with', () => {
    const { run } = openStudio({ url: '?lib=0' });
    assert.deepEqual(JSON.parse(run('JSON.stringify(Object.fromEntries(Object.keys(SHARED_TESTS).map(id => [id, val(id)])))')), JSON.parse(run('JSON.stringify(SHARED_TESTS)')));
    assert.deepEqual(Object.keys(JSON.parse(run('JSON.stringify(shrink(collectState()).c)'))).filter(id => id in JSON.parse(run('JSON.stringify(SHARED_TESTS)'))), [])
});
