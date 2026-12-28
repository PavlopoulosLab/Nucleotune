// The Results view: what the tests found, kept over a session.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const real = page => page.give('setTimeout', setTimeout);
async function tested() {
    const page = openStudio({ url: '?lib=0' });
    real(page);
    page.run("setView('stats'); $('shuffles') && 1; 1");
    page.run('globalThis.done = 0; testChance().then(() => findBorders()).then(() => done = 1); 1');
    for (let k = 0; k < 400 && !page.run('done'); k++) await new Promise(r => setTimeout(r, 25));
    return page
}

test('a finished test leaves its result, with its numbers, its range and its settings', async () => {
    const page = await tested(), { run, $ } = page;
    assert.deepEqual(run('foundResults.map(r => r.test)'), ['Patterns in one sequence', 'Borders in one sequence']);
    const [r] = run('foundResults');
    assert.deepEqual([r.from, r.to, r.label, r.rows], run('[A, B, label, rows.length]'));
    // The very words and numbers of the section, not new ones.
    assert.deepEqual(r.says.length, run('findings.length'));
    assert.ok(run('findings.every((f, k) => foundResults[0].says[k].startsWith(sentenceOf(f)) && foundResults[0].says[k].includes(showP(f.corrected)))'));
    assert.match(r.settings, /shuffled versions.*start number/);
    // Borders get more versions near their limit, and no correction.
    assert.match(run('foundResults[1].settings'), /999 shuffled versions, or 9,999 near the limit, start number 1, not corrected$/);
    // The same test again gives the same result, which is not listed twice.
    run('globalThis.done = 0; testChance().then(() => done = 1); 1');
    for (let k = 0; k < 400 && !run('done'); k++) await new Promise(r => setTimeout(r, 25));
    assert.equal(run('foundResults.length'), 2);
    $('showResults').click();
    assert.equal($('resultStage').hidden, false);
    assert.match($('resultList').innerHTML, /Patterns in one sequence[^]*Borders in one sequence/)
});

test('a result leads back to its place and plays it, and says so when the sequences are others', async () => {
    const page = await tested(), { run, $ } = page;
    run("$('from').value = 5; $('to').value = 20; range(); globalThis.heard = null; listenAt = (a, b) => heard = [a, b]; 1");
    run('hearResult(foundResults[0].id); 1');
    assert.deepEqual(run('heard'), run('[foundResults[0].from, foundResults[0].to]'));
    run("load('>a\\nACDEFG\\n>b\\nACDEFG', 'Other'); 1");
    assert.equal(run('foundResults.length'), 2, 'they stay when other sequences come');
    run("setView('stats'); showStage('results'); 1");
    assert.match($('resultList').innerHTML, /other sequences/);
    run('heard = null; hearResult(foundResults[0].id); 1');
    assert.equal(run('heard'), null)
});

test('results are saved with the session, are no step of Undo, and leave as one file', async () => {
    const page = await tested(), { run, $, downloads } = page;
    run("remember(); $('tempo').value = 91; $('tempo').onchange?.(); refresh(); remember(); 1");
    const text = run('sessionText()');
    run("$('undo').click(); 1");
    assert.equal(run('foundResults.length'), 2);
    const again = openStudio({ url: '?lib=0' });
    again.run('openProject(' + text + '); 1');
    assert.deepEqual(again.run('foundResults'), run('foundResults'));
    // A damaged list is left out.
    again.run("KEPT.results.set([{ id: 'x' }, null, 7]); 1");
    assert.equal(again.run('foundResults.length'), 2);
    $('resultCsv').click();
    const file = String(downloads.at(-1).text);
    assert.match(file, /Patterns in one sequence/);
    $('resultPage').click();
    assert.match(downloads.at(-1).text, /<h1>Results/)
});

test('chosen results alone are saved or removed', async () => {
    const page = await tested(), { run, $, downloads } = page;
    run('pickResult(foundResults[0].id, true); 1');
    $('resultCsv').click();
    assert.doesNotMatch(downloads.at(-1).text, /Borders in one sequence/);
    $('resultDrop').click();
    assert.deepEqual(run('foundResults.map(r => r.test)'), ['Borders in one sequence']);
    run('undropResults(); 1');
    assert.equal(run('foundResults.length'), 2)
});

test('the result of two groups says which tests were made, not that sequences were shuffled', async () => {
    const page = openStudio({ url: '?lib=0&view=stats' }), { run } = page;
    real(page);
    run("$('type').value = 'Protein'; load(" + JSON.stringify(['ACDEFGHIKL', 'ACDEFGHIKM', 'ACDEYGHRKM', 'WCDPYGNRKM', 'WCDPYGNRKL', 'WCDPYSNRKL'].map((x, i) => '>r' + i + '\n' + x).join('\n')) + ", 'x'); firstGroup = new Set([0, 1, 2]); 1");
    await page.wait('compareGroups()');
    const { settings } = run('foundResults.at(-1)');
    assert.equal(settings, 'exact test, and up to 9,999 simulated columns on the tree, start number 1, correction Benjamini and Hochberg')
});
