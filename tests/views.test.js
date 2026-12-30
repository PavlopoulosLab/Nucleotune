import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const sources = "[...new Set(events().map(e => e.src.split(' ')[0]))]";
const letters = 'rows.reduce((n, r) => n + [...r.seq].filter(x => !gap(x)).length, 0)';
// Every letter of every row sounds once, on its mapped note, exactly on its column.
const faithful = run => {
    assert.deepEqual(run(sources), ['Row']);
    assert.equal(run('events().length'), run(letters));
    assert.ok(run('events().every(e => e.p === map[rows[+e.src.slice(4) - 1].seq[e.i]] && Math.abs(e.at - e.i * timing().dt) < 1e-9)'))
};

test('Music and Data play the arranged music, and Biology and Analysis the data itself', () => {
    for (const url of ['?lib=0', '?lib=0&view=data']) {
        const { run, $ } = openStudio({ url });
        assert.equal($('mode').value, 'Arranged', url);
        assert.ok(run(sources).includes('Harmony'), url)
    }
    for (const url of ['?lib=0&view=science', '?lib=0&view=stats', '?lib=0&view=stats&tab=9']) {
        const { run, $ } = openStudio({ url });
        assert.equal($('mode').value, 'Direct', url);
        faithful(run)
    }
    const { run } = openStudio();
    const before = run('events()');
    run("setView('data')");
    assert.deepEqual(run('events()'), before, 'Data saves what the musician made')
});

test('new data in the Biology tab is still heard as it is, and its arrangement waits in Music', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science' });
    run('pick(1)');
    assert.equal($('mode').value, 'Direct');
    faithful(run);
    run("setView('music')");
    assert.equal($('mode').value, 'Arranged')
});

test('a link can ask for Direct', () => {
    faithful(openStudio({ url: '?demo=1&view=science&tab=4&mode=Direct' }).run)
});

test('going back to Music restores the arrangement exactly', () => {
    const { run, $ } = openStudio();
    run("preset(2); $('human').value = 20; $('stops').value = '3, 9-11'; refresh()");
    const before = run('events()');
    run("setView('science')");
    $('mode').value = 'Direct';
    $('mode').onchange();
    assert.notDeepEqual(run('events()'), before);
    run("setView('music')");
    assert.deepEqual(run('events()'), before);
    assert.equal($('mode').value, 'Arranged')
});

test('an example loaded in Science still has its arrangement waiting in Music', () => {
    const expected = openStudio();
    expected.run('pick(0)');
    const { run } = openStudio();
    run("setView('science'); pick(0); setView('music')");
    assert.deepEqual(run('events()'), expected.run('events()'))
});

test('Science keeps its own listening choice while the same data stays loaded', () => {
    const { run, $ } = openStudio();
    run("pick(0); setView('science'); chooseBio(4); setView('music')");
    assert.equal($('mode').value, 'Arranged');
    run("setView('science')");
    assert.equal($('mode').value, 'V · Simultaneous rows');
    run("setView('music'); pick(2); setView('science')");
    assert.equal($('mode').value, 'Direct')
});

test('a mapping of properties plays in the workspace where it is chosen, which keeps its place', () => {
    const { run, $ } = openStudio();
    run("(setView('music'), pick(0), 1)");
    $('mode').value = 'I · Hydrophobicity';
    $('mode').onchange();
    assert.deepEqual([run('view'), run('pages[page]')], ['music', 'Style and tempo']);
    run("(setView('science'), tab(19), 1)");
    $('mode').value = 'I · Hydrophobicity';
    $('mode').onchange();
    assert.deepEqual([run('view'), run('page')], ['science', 19]);
    assert.equal($('mode').value, 'I · Hydrophobicity');
    // Each tab keeps its own: the Music still hears the mapping chosen there.
    run("setView('music')");
    assert.equal($('mode').value, 'I · Hydrophobicity')
});

test('the page says what each listening mode is, and where to hear the data', () => {
    const { run, $ } = openStudio();
    run("setView('science')");
    assert.match($('soundNote').textContent, /letter plays/i);
    $('mode').value = 'Arranged';
    $('mode').onchange();
    assert.match($('soundNote').textContent, /generated.*Direct/)
});

test('a share link reproduces the sound of the view it was made in', () => {
    for (const setup of ["pick(0); setView('science'); chooseBio(1)", 'pick(1); preset(4)', "demo(1); setView('science'); $('mode').value = 'Differences'; refresh()"]) {
        const sender = openStudio();
        sender.run("setView('music'); " + setup);
        const hash = '#s=' + sender.run('SS.encodeSettings(collectState())'),
            receiver = openStudio({ url: hash });
        assert.equal(receiver.run('view'), sender.run('view'));
        assert.deepEqual(receiver.run('events()'), sender.run('events()'), setup)
    }
});

test('a project reopens in the view it was saved in, with both sounds', async () => {
    const sender = openStudio();
    sender.run("pick(0); $('swing').value = 40; refresh()");
    const music = sender.run('events()');
    sender.run("setView('science'); chooseBio(4)");
    const science = sender.run('events()');
    sender.$('project').click();
    const receiver = openStudio();
    await receiver.$('restore').onchange.call({ files: [{ text: async () => sender.downloads.at(-1).text }], value: '' });
    assert.equal(receiver.run('view'), 'science');
    assert.deepEqual(receiver.run('events()'), science);
    receiver.run("setView('music')");
    assert.deepEqual(receiver.run('events()'), music)
});

test('an older project file without a view opens with its recorded sound', async () => {
    const sender = openStudio();
    sender.run('pick(0); preset(2)');
    sender.$('project').click();
    const { view, sounds, ...old } = JSON.parse(sender.downloads.at(-1).text);
    const receiver = openStudio();
    receiver.run("setView('science')");
    await receiver.$('restore').onchange.call({ files: [{ text: async () => JSON.stringify(old) }], value: '' });
    assert.deepEqual(receiver.run('events()'), sender.run('events()'))
});

test('every panel card with a help topic has its Help button', () => {
    const { run } = openStudio(),
        labels = run("document.querySelectorAll('.helpTopic').map(b => b.getAttribute('aria-label'))");
    for (const title of ['Drop files, share settings, compare rows', 'Save a figure', 'Music tab, keyboard and MIDI', 'Exports and reproducibility'])
        assert.ok(labels.includes('Help for ' + title), title)
});

test('each section and card opens the help topic written for it', () => {
    const { run } = openStudio(),
        help = expr => run(`Array.from(${expr}.querySelectorAll('.helpTopic')).map(b => b.getAttribute('aria-label').slice(9))`);
    for (const [i, topic] of [[8, 'Research mappings I to V'], [22, 'Research mappings I to V'], [24, 'Find and replay regions'], [26, 'Exports and reproducibility'], [16, 'Overview, rows and the tree']]) assert.deepEqual(help(`partOf(${i})`), [topic], topic);
    assert.deepEqual(help("$('p25')"), ['Listening experiment'])
});
