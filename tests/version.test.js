// Release version, build date and algorithm versions: in Help, in reports and in sessions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openStudio } from './helpers/studio.js';
import { fingerprint } from '../tools/stamp.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8'),
    DATE = /\b\d{1,2} [A-Z][a-z]+ 20\d\d\b/,
    open = (options = {}) => openStudio({ url: '?lib=0&view=stats', ...options }),
    OLD = { id: '7', test: 'Patterns in one sequence', label: 'Older', kind: 'Protein', rows: 3, from: 0, to: 9, says: ['An older result.'], spots: [], key: 'abc', settings: 's', made: '2026-12-25 10:00 UTC' };

test('the release version is that of package.json, and the build date belongs to these very files', () => {
    const { run } = open(),
        build = run('SS.BUILD');
    assert.equal(build.version, JSON.parse(read('package.json')).version);
    assert.match(build.date, /^20\d\d-\d\d-\d\d$/);
    assert.equal(build.id, fingerprint(), 'The app changed after its build date was set. Run: npm run stamp')
});

test('Help says the version, the build date and every algorithm, in the Studio and on its own page', () => {
    const studio = open(),
        help = openStudio({ file: 'help.html' });
    for (const { run } of [studio, help]) {
        const topic = run("SS_DOCS.find(d => d.title === 'About this version')"),
            { version, id } = run('SS.BUILD');
        for (const say of [version, id, ...run('Object.values(SS.ALGORITHMS).map(a => a.name)')]) {
            assert.ok(topic.html.includes(say), say);
            assert.ok(topic.index.includes(say.toLowerCase()), 'the search finds ' + say)
        }
        assert.match(topic.html, DATE)
    }
    // The page has it in its list of contents and at its foot.
    const n = help.run("SS_DOCS.findIndex(d => d.title === 'About this version') + 1");
    assert.ok(read('help.html').includes('href="#topic-' + n + '"'));
    assert.match(help.$('version').textContent, DATE)
});

test('a session says what it was saved with, and still opens', async () => {
    const first = open();
    first.$('project').click();
    const text = first.downloads.at(-1).text,
        { build, version } = JSON.parse(text);
    assert.equal(version, 1, 'the number of the file format stays');
    assert.deepEqual([build.version, build.date, build.id], Object.values(first.run('[SS.BUILD.version, SS.BUILD.date, SS.BUILD.id]')));
    assert.deepEqual(build.algorithms, first.run('Object.fromEntries(Object.values(SS.ALGORITHMS).map(a => [a.name, a.version]))'));
    const second = open({ url: '' });
    second.run('openSession(' + JSON.stringify(text) + '); 1');
    assert.equal(second.run('raw'), first.run('raw'));
    // It is no part of the work, so that Undo and the kept copy do not take a new build for a change.
    assert.equal(first.run("'build' in projectState()"), false)
});

const later = async page => { for (let i = 0; i < 80; i++) await new Promise(r => setTimeout(r)) };

test('a result keeps the versions it was made with, also in a later build', async () => {
    const page = open(), { run, $ } = page;
    run("breathe = () => Promise.resolve(); analysis(); (testChance(), 1)");
    await later();
    const [r] = run('foundResults');
    assert.deepEqual(r.by, { version: run('SS.BUILD.version'), date: run('SS.BUILD.date'), algorithm: run('SS.ALGORITHMS.patterns.version') });
    const session = run('sessionText()');
    // The same session in a later build.
    const next = open({ url: '' });
    next.run("SS.BUILD.version = '9.9.9'; SS.BUILD.date = '2030-01-02'; SS.ALGORITHMS.patterns.version = 5; openSession(" + JSON.stringify(session) + '); 1');
    assert.deepEqual(next.run('foundResults[0].by'), r.by);
    next.$('resultPage').click();
    const html = next.downloads.at(-1).text;
    assert.ok(html.includes('Nucleotune ' + r.by.version + ','), 'the result has its own version');
    assert.ok(html.includes('9.9.9'), 'and the page that of the build that saved it');
    next.$('resultCsv').click();
    const [head, line] = next.downloads.at(-1).text.split('\r\n');
    assert.match(head, /"made","app_version","build_date","algorithm_version"$/);
    assert.ok(line.endsWith('"' + r.by.version + '","' + r.by.date + '","' + r.by.algorithm + '"'), line);
    // The same test by a newer algorithm is another result, even with the same words.
    next.run("keepResult(foundResults[0].test, foundResults[0].says, { settings: foundResults[0].settings, from: foundResults[0].from, to: foundResults[0].to }); 1");
    assert.equal(next.run('foundResults.length'), 2)
});

test('an older result without versions opens once, says so, and what is damaged is left out', () => {
    const { run, $, downloads } = open(),
        list = [OLD, { ...OLD, id: '8', says: ['Another.'], by: { version: '<img src=x>', date: '2026-12-28', algorithm: 1 } }];
    for (let i = 0; i < 2; i++) run('KEPT.results.set(' + JSON.stringify(list) + '); 1');
    assert.equal(run('foundResults.length'), 2);
    assert.deepEqual(run('foundResults.map(r => r.by ?? null)'), [null, null]);
    $('resultPage').click();
    const html = downloads.at(-1).text;
    assert.equal(html.match(/version not recorded/g).length, 2);
    assert.ok(!html.includes('<img'))
});

test('the analysis report lists the algorithms it used with their versions', async () => {
    const page = open(), { run } = page;
    run('breathe = () => Promise.resolve(); 1');
    const files = await page.wait('reportFiles(true)').then(x => JSON.parse(JSON.stringify(x))),
        html = files.find(f => f.name === 'report.html').text,
        part = html.split('<h2>Versions</h2>')[1].split('<h2>')[0];
    assert.ok(html.includes('Nucleotune ' + run('SS.BUILD.version')));
    assert.match(html, DATE);
    for (const id of ['columns', 'patterns', 'borders', 'tree']) assert.ok(part.includes(run('SS.ALGORITHMS.' + id + '.name')), id);
    assert.ok(!part.includes(run('SS.ALGORITHMS.groups.name')), 'groups were not compared');
    assert.equal(JSON.parse(files.find(f => f.name === 'session.json').text).build.version, run('SS.BUILD.version'))
});

test('every part of the report and every kept test names an algorithm of the list', () => {
    const { run } = open(),
        all = run('SS.ALGORITHMS'),
        parts = [...read('js/features/report.js').matchAll(/ part\((null|'\w+'|\[[^\]]*\]), /g)].map(m => m[1]),
        kept = [...read('js/features/results.js').matchAll(/keepResult\('([^']+)'/g)].map(m => m[1]);
    assert.equal(parts.length, read('js/features/report.js').match(/ part\(/g).length, 'a part without its algorithms');
    for (const [, id] of parts.join().matchAll(/'(\w+)'/g)) assert.ok(all[id], id);
    assert.ok(kept.length > 5);
    for (const name of kept) assert.ok(Object.values(all).some(a => a.name === name), name)
});

test('the parameters in use and the report of the Explorer say it too', async () => {
    const { run, $, downloads } = open(), { version, date } = run('SS.BUILD');
    $('usedJson').click();
    assert.equal(JSON.parse(downloads.at(-1).text).build.version, version);
    $('usedCsv').click();
    assert.ok(downloads.at(-1).text.includes('"Made with","Release version","' + version + '"'));
    const explorer = openStudio({ file: 'explore.html' });
    explorer.$('saveReport').click();
    await later();
    const text = explorer.downloads.at(-1).text;
    assert.ok(text.includes('Made with: Nucleotune ' + version));
    assert.match(text.split('\n').find(l => l.startsWith('Made with')), DATE);
    assert.match(text, /Algorithm versions/)
});
