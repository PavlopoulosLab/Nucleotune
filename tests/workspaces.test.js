// Four workspaces, one export menu, one search field and one menu of listening modes, the same wherever you are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const inside = (run, box, id) => run(`(() => { for (let e = $('${id}'); e; e = e.parentElement) if (e.id === '${box}') return true; return false })()`),
    shown = run => run("Array.from($('panes').children).filter(e => !e.hidden && !e.classList.contains('none')).map(e => e.querySelector('button').textContent)");

test('Export opens over any workspace and leaves the workspace, its sound and its place alone', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    for (const [view, mode] of [['science', 'Direct'], ['music', 'Arranged']]) {
        run(`(setView('${view}'), seek(9), 1)`);
        $('exportTop').click();
        assert.deepEqual(shown(run), ['Sound and video', 'Sheet music and MIDI', 'Figures', 'Tables and sequences']);
        assert.deepEqual(run("[view, val('mode'), pos]"), [view, mode, 9]);
        assert.equal($('paneTitle').textContent, 'Export');
        assert.equal($('exportTop').getAttribute('aria-pressed'), 'true');
        run('(tab(27), 1)');
        assert.deepEqual(run('[view, exporting]'), [view, true]);
        // The same button leads back to the sections of the workspace.
        $('exportTop').click();
        assert.equal(run('exporting'), false);
        assert.ok(!shown(run).includes('Figures'))
    }
});

test('Export says whose sound it saves', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    run("(setView('science'), $('exportTop').click(), 1)");
    assert.match($('exportSays').textContent, /Biology.*Direct/);
    run("(setView('music'), $('exportTop').click(), 1)");
    assert.match($('exportSays').textContent, /Music.*Arranged/)
});

test('the header saves, loads and shares the session from everywhere, and Export does too', async () => {
    const page = openStudio({ url: '?lib=0', agreed: true }), { run, $, fire } = page;
    run("(setView('stats'), $('tempo').value = 151, refresh(), 1)");
    assert.equal($('sessionMenu').hidden, true);
    $('sessionOpen').click();
    assert.equal($('sessionMenu').hidden, false);
    assert.equal($('sessionOpen').getAttribute('aria-expanded'), 'true');
    fire('keydown', { key: 'Escape', target: $('sessionOpen') });
    assert.equal($('sessionMenu').hidden, true);
    $('saveTop').click();
    $('exportSession').click();
    assert.equal(page.downloads.length, 2);
    const text = run('sessionText()');
    run("(pick(3), 1)");
    page.give('file', { name: 'mine.json', size: text.length, text: async () => text });
    for (const id of ['loadTop', 'exportLoad']) {
        run('(pick(3), 1)');
        await page.wait(`$('${id}').onchange.call({ files: [file], value: '' })`);
        assert.equal(run('num(\'tempo\')'), 151, id)
    }
    let asked = 0;
    page.give('asked', () => asked++);
    run("$('shareBox').showModal = asked; 1");
    $('shareTop').click();
    $('exportShare').click();
    assert.equal(asked, 2);
    $('projectsTop').click();
    assert.deepEqual(run('[view, pages[page]]'), ['data', 'Sessions and sharing'])
});

test('moving a control on the page is no change to the work', () => {
    const { run } = openStudio({ url: '?lib=0' }), before = run('JSON.stringify(projectState())');
    run("$('p0').append($('seed').parentElement); 1");
    assert.equal(run('JSON.stringify(projectState())'), before)
});

test('the logo mode goes on while the alignment is looked at', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science' });
    $('showLogo').click();
    $('logoHear').click();
    run("(showStage('rows'), 1)");
    assert.deepEqual(run("[val('mode'), val('listenAs')]"), ['Sequence logo', 'Sequence logo'])
});

test('the header saves the session from everywhere', () => {
    const studio = openStudio({ url: '?lib=0' });
    studio.run("(setView('stats'), 1)");
    studio.$('saveTop').click();
    assert.equal(studio.downloads.length, 1);
    assert.equal(studio.run('view'), 'stats')
});

test('the search field finds a function by what it is called, by its controls and by other words for it', () => {
    const { run, $ } = openStudio({ url: '?lib=0' }),
        find = word => (run(`($('toolFind').value = '${word}', $('toolFind').oninput(), 1)`), run("Array.from($('toolList').querySelectorAll('button')).map(b => b.textContent)"));
    assert.match(find('entropy').join(' '), /Listening mode/);
    assert.match(find('MIDI').join(' '), /Sheet music and MIDI/);
    assert.match(find('MIDI').join(' '), /Piano and MIDI/);
    assert.match(find('motif').join(' '), /Range and search/);
    assert.match(find('HMM').join(' '), /Sequence logo/);
    assert.match(find('wavelet')[0], /Repeats and melody/);
    assert.match(find('reverb')[0], /Effects/);
    assert.ok(find('a').length <= 9);
    assert.deepEqual(find('zzzz'), []);
    assert.match($('toolSaid').textContent, /Nothing/);
    find('reverb');
    run("(setView('science'), 1)");
    find('reverb');
    $('toolList').querySelectorAll('button')[0].click();
    assert.deepEqual(run('[view, pages[page]]'), ['music', 'Effects']);
    assert.equal($('toolFind').value, '')
});

test('the listening menu stands above the play bar in every workspace and says what kind of sound it is', () => {
    const { run, $ } = openStudio({ url: '?lib=0' }),
        listen = name => (run(`($('listenAs').value = '${name}', $('listenAs').onchange(), 1)`), run("[val('mode'), $('listenKind').textContent]"));
    for (const v of ['data', 'music', 'science', 'stats']) {
        run(`(setView('${v}'), 1)`);
        assert.ok(inside(run, 'bar', 'listenAs'))
    }
    run("(setView('music'), 1)");
    assert.equal($('listenAs').value, 'Arranged');
    assert.equal($('listenKind').textContent, 'Musical arrangement');
    // The rests and timing of the style go on, and the menu says so.
    assert.deepEqual(listen('Entropy'), ['Entropy', 'Analytical sonification, with musical settings']);
    run("(setView('science'), 1)");
    assert.equal($('listenAs').value, 'Direct');
    assert.deepEqual(listen('Sequence logo'), ['Sequence logo', 'Analytical sonification']);
    assert.deepEqual(listen('Hydrophobicity'), ['I · Hydrophobicity', 'Analytical sonification']);
    // Each workspace keeps what it had.
    run("(setView('music'), 1)");
    assert.equal($('listenAs').value, 'Entropy')
});

test('modes that do not fit the data are listed, switched off, with the reason', () => {
    const { run } = openStudio({ url: '?lib=0' }),
        off = name => run(`(() => { const o = Array.from($('listenAs').options).find(o => o.value === '${name}'); return [o.disabled, o.textContent] })()`);
    run("($('type').value = 'Protein', load('>a\\nMKVLA\\n>b\\nMKVLG'), 1)");
    assert.equal(off('Codons')[0], true);
    assert.match(off('Codons')[1], /DNA or RNA/);
    assert.equal(off('Hydrophobicity')[0], false);
    assert.match(off('Exposure')[1], /structure/);
    assert.match(off('Custom values')[1], /Your own values/);
    run("($('type').value = 'DNA', load('>a\\nATGAAA'), 1)");
    assert.equal(off('Codons')[0], false);
    assert.match(off('Hydrophobicity')[1], /protein/i);
    assert.match(off('Differences')[1], /two rows/)
});

test('the settings of a listening mode open beside the menu, whatever the workspace', () => {
    const { run, $ } = openStudio({ url: '?lib=2' });
    for (const id of ['codonSettings', 'logoSound', 'soundNote', 'mapFollow']) assert.ok(inside(run, 'listenBox', id), id);
    assert.equal($('listenBox').hidden, true);
    $('listenMore').click();
    assert.equal($('listenBox').hidden, false);
    assert.equal($('listenMore').getAttribute('aria-expanded'), 'true');
    $('listenMore').click();
    // A mode with settings of its own brings them up when it is chosen.
    run("(setView('science'), $('listenAs').value = 'Codons', $('listenAs').onchange(), 1)");
    assert.equal($('listenBox').hidden, false);
    assert.equal($('codonSettings').hidden, false)
});

test('tempo, loop and volume are in the play bar', () => {
    const { run } = openStudio();
    for (const id of ['tempo', 'loop', 'volume', 'play']) assert.ok(inside(run, 'bar', id), id)
});

test('sections with many controls keep the rarer ones under Advanced options', () => {
    const { run, $ } = openStudio();
    for (const [box, id] of [['p2', 'human'], ['p2', 'custom'], ['p0', 'density'], ['p3', 'fxRepeats']]) {
        assert.ok(inside(run, box, id), id);
        assert.equal(run(`$('${id}').closest('details.advanced') !== null`), true, id)
    }
    assert.equal(run("$('key').closest('details.advanced')"), null);
    assert.equal(run("Array.from(document.querySelectorAll('details.advanced')).some(d => d.open)"), false);
    assert.equal($('p2').querySelectorAll('details.advanced').length, 1)
});
