// The analysis report: one archive with a page to read, the data, the session and a table for every result.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openStudio } from './helpers/studio.js';

const FAMILY = ['MKTAYIAKQRQISFVKSHFSRQ', 'MKTAYIAKQRQISFVKSHFSRE', 'MKTAYLAKQRQLSFVKSHFSRD', 'MRTGYIAKERQISWVRSHF-RQ', 'MRTGYIAKERQISWVRSHFSKE', 'MRTGYVAKERQVSWVRSHFSKD'],
    TEXT = FAMILY.map((s, i) => '>' + (i ? 'row' + i : '<b>first</b>') + '\n' + s).join('\n'),
    open = (text = TEXT) => {
        const page = openStudio();
        page.run(`$('type').value = 'Protein'; load(${JSON.stringify(text)}, 'My <i>family</i>'); breathe = () => Promise.resolve(); 1`);
        return page
    },
    made = async (page, run = true) => {
        let done, failed;
        const files = new Promise((yes, no) => (done = yes, failed = no));
        page.give('reportDone', x => done(JSON.parse(JSON.stringify(x))));
        page.give('reportFailed', failed);
        page.run(`(reportFiles(${run}).then(reportDone, reportFailed), 1)`);
        const list = await files;
        return list && Object.fromEntries(list.map(f => [f.name, f.text]))
    };

test('one press runs the tests and gathers everything in one archive', async () => {
    const page = open(),
        files = await made(page),
        html = files['report.html'];
    for (const name of ['alignment.fasta', 'session.json', 'columns.csv', 'chance-tests.csv', 'two-or-three-rows.csv', 'site-energy.csv', 'rows.nwk', 'note-events.csv']) assert.ok(files[name], name);
    assert.equal(files['alignment.fasta'].match(/^>/gm).length, 6);
    assert.equal(JSON.parse(files['session.json']).app, 'Nucleotune');
    // It says what was made, with which version, and names every file it comes with.
    assert.match(html, new RegExp('Nucleotune ' + JSON.parse(readFileSync('package.json')).version.replaceAll('.', '\\.')));
    for (const name of Object.keys(files)) if (name !== 'report.html') assert.ok(html.includes(name), name + ' is named');
    assert.match(html, /6 rows/);
    // Names of the visitor are text, and the page has no scripts.
    assert.doesNotMatch(html, /<b>first|<i>family|<script/);
    assert.match(html, /&lt;b&gt;first/);
    // Each part says how it was worked out, and the works it rests on are listed with their addresses.
    for (const say of ['Benjamini', 'Saitou', 'Felsenstein', 'https://doi.org/', 'SHA-256']) assert.ok(html.includes(say), say);
    // The limit for a border is p below 0.01, as Help says, so at most 1% would say too much.
    assert.match(html, /A border stays when fewer than 1% of 999 shuffled versions/);
    // Cited numbers and listed works match.
    const cited = new Set([...html.matchAll(/\[(\d+)\]/g)].map(m => +m[1])),
        listed = html.split('References</h2>')[1].match(/<li>/g).length;
    assert.deepEqual([...cited].sort((a, b) => a - b), Array.from({ length: listed }, (_, i) => i + 1))
});

test('groups are never chosen for the visitor, but a comparison that was made is in it', async () => {
    const page = open(),
        before = await made(page, false);
    assert.equal(before['two-groups.csv'], undefined);
    assert.match(before['report.html'], /Not in this report[\s\S]*groups/);
    page.run('analysis(); (compareGroups(), 1)');
    for (let i = 0; i < 60; i++) await new Promise(r => setTimeout(r));
    const after = await made(page, false);
    assert.ok(after['two-groups.csv']);
    assert.match(after['report.html'], /Two groups of rows[\s\S]*Fitch/)
});

test('motifs that were looked for are in it too', async () => {
    const page = open(['one', 'two', 'three', 'four'].map(n => '>' + n + '\n' + 'MKTAYIHRDLKAANWCSRQ'.repeat(3)).join('\n'));
    page.run('findMotifChords(); 1');
    const files = await made(page, false);
    assert.equal(files['motifs.csv'].trim().split(/\r?\n/).length - 1, page.run('motifFound.length'));
    assert.ok(page.run('motifFound.length') > 0)
});

test('without running tests the report says which are missing', async () => {
    const files = await made(open(), false),
        html = files['report.html'];
    assert.equal(files['chance-tests.csv'], undefined);
    assert.match(html, /Not in this report[\s\S]*shuffled/);
    assert.match(html, /Not in this report[\s\S]*Biology against sound/)
});

test('a comparison that had nothing to compare is not asked for again', async () => {
    const page = open(['one', 'two', 'three', 'four'].map(n => '>' + n + '\nMKTAYIHRDL').join('\n'));
    page.give('setTimeout', setTimeout);
    assert.match((await made(page, false))['report.html'], /Compare there first/);
    await page.wait('compareLikeness()');
    const html = (await made(page, false))['report.html'];
    assert.match(html, /Biology against sound\. All rows are equally far apart/);
    assert.doesNotMatch(html, /Compare there first/)
});

test('a single sequence and bases make a report too', async () => {
    const page = open('>one\n' + 'ACGTTGCAAC'.repeat(6));
    page.run("$('type').value = 'DNA'; $('load').onclick; 1");
    const files = await made(page);
    assert.ok(files['report.html'].includes('One sequence'));
    assert.equal(files['rows.nwk'], undefined);
    assert.equal(files['two-or-three-rows.csv'], undefined)
});

test('the report is dropped when the sequences change while it is made, and the view stays as it was', async () => {
    const page = open();
    page.run(`(() => { let n = 0; breathe = () => { if (++n === 3) load('>other\\nMKTAYIAKQR'); return Promise.resolve() } })(); 1`);
    assert.equal(await made(page), null);
    const calm = open();
    const was = calm.run('[view, page, look("rowOrder"), pos]');
    await made(calm);
    assert.deepEqual(calm.run('[view, page, look("rowOrder"), pos]'), was)
});

test('the button saves the archive', async () => {
    const page = open();
    const saved = [];
    page.give('keepName', name => saved.push(name));
    page.run("SS.download = keepName; ($('reportGo').onclick(), 1)");
    for (let i = 0; i < 200 && !saved.length; i++) await new Promise(r => setTimeout(r));
    assert.deepEqual(saved, ['nucleotune-report-my-i-family-i.zip']);
    assert.match(page.$('reportNote').textContent, /saved/i)
});
