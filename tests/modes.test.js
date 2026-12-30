import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

// Whether a control is there in a tab. Inside the panel a section belongs to one tab and shows all its parts there.
// Around the picture a mark shows a control in that tab only.
const has = (run, view, id) => run(`(() => {
    let inPanes = false;
    for (let e = $('${id}'); e; e = e.parentElement) if (e.id === 'panes') inPanes = true;
    for (let e = $('${id}'); e; e = e.parentElement) {
        const c = e.classList;
        if (c.contains('stats-only') && '${view}' !== 'stats') return false;
        if (!inPanes && c.contains('science-only') && '${view}' !== 'science') return false;
        if (!inPanes && c.contains('music-only') && '${view}' !== 'music') return false;
        if (/^p\\d+$/.test(e.id ?? '') && !EXPORTS.includes(+e.id.slice(1)) && !VIEW_TABS['${view}'].includes(+e.id.slice(1))) return false
    }
    return true })()`),
    TABS = ['data', 'music', 'science', 'stats'];

test('a musician gets a plain alignment, whatever a scientist chose for it', () => {
    const { run } = openStudio(),
        $ = id => run(`({ hidden: $('${id}').hidden })`);
    run("(setView('science'), $('type').value = 'Protein', load('>a\\nMKVLA\\n>b\\nMKVLG\\n>c\\nMRILG'), $('logo').checked = $('summary').checked = true, $('shade').value = 'In every row', $('rowOrder').value = 'Tree', $('letters').value = 'Only differences', $('palette').value = 'Clustal X', draw())");
    assert.equal($('gridFoot').hidden, false);
    assert.equal(run('treeShown()'), true);
    run("setView('music')");
    assert.equal($('gridFoot').hidden, true);
    assert.equal(run('treeShown()'), false);
    assert.deepEqual(run('viewOrder()'), run('rows.map((_, i) => i)'));
    assert.equal(run("colorOf('A', 0)"), run("themed('A')"));
    // The scientist finds it as it was.
    run("setView('science')");
    assert.equal(run('treeShown()'), true);
    assert.equal(run("$('palette').value"), 'Clustal X')
});

test('every control is in one tab only', () => {
    const { run } = openStudio(),
        WHERE = {
            data: ['fasta', 'accession', 'blast', 'jump', 'motif', 'from', 'to', 'hearList', 'project', 'share'],
            music: ['style', 'fxReverb', 'editor', 'deskFx', 'map', 'mapBy', 'findNotes', 'fit', 'rare', 'consLoud', 'showMoving', 'showSheet', 'showWaves', 'pianoOpen'],
            science: ['palette', 'shade', 'rowOrder', 'logo', 'summary', 'trackKey', 'treeToggle', 'showStructure', 'showMaps', 'vcf', 'variantRef', 'landPlot', 'methods', 'logoSee'],
            stats: ['selfMap', 'chanceGo', 'duoA', 'coupledGo', 'supportGo', 'fft', 'showPlots', 'plotKind', 'cmpA', 'beginStudy']
        };
    for (const [home, ids] of Object.entries(WHERE)) for (const id of ids) assert.deepEqual(TABS.filter(v => has(run, v, id)), [home], id);
    // The play bar, the listening menu and the exports are the same everywhere.
    for (const id of ['play', 'tempo', 'listenAs', 'wav', 'video', 'pdfScore', 'midi', 'figSave', 'colcsv']) assert.deepEqual(TABS.filter(v => has(run, v, id)), TABS, id)
});

test('the moving score and the piano are only in Music', () => {
    const { run } = openStudio();
    run("(setView('music'), $('pianoOpen').click(), setView('science'))");
    assert.deepEqual(run("[$('piano').hidden, $('notes').hidden, document.body.dataset.show]"), [true, true, 'rows']);
    // The musician finds the piano open, as it was.
    run("setView('music')");
    assert.deepEqual(run("[$('piano').hidden, document.body.dataset.show]"), [false, 'score'])
});

test('what a musician played or switched on does not sound among the data of a scientist', () => {
    const { run } = openStudio();
    run("(setView('music'), pick(7), take = [{ at: 2, length: 1, p: 60, v: 1, sound: 'Piano' }], $('click').checked = true, refresh())");
    assert.equal(run("events().filter(e => e.src === 'You').length"), 1);
    assert.equal(run('clicking()'), true);
    run("setView('science')");
    assert.equal(run("events().filter(e => e.src === 'You').length"), 0);
    assert.equal(run('clicking()'), false);
    run('holdKey(60)');
    assert.equal(run('held.size'), 0);
    run("setView('music')");
    assert.equal(run("events().filter(e => e.src === 'You').length"), 1)
});

test('every workspace has every listening mode, and Biology and Analysis start with the data itself', () => {
    const { run } = openStudio(),
        offered = () => run("Array.from($('mode').options).filter(o => !o.hidden).map(o => o.value)");
    run('pick(7)');
    assert.ok(offered().includes('Entropy') && offered().includes('Codons'));
    for (const v of ['science', 'stats']) assert.equal(run(`(setView('${v}'), val('mode'))`), 'Direct', v)
});

test('Help opens the piano for a scientist by going to the musician view', () => {
    const { run } = openStudio();
    run("(setView('science'), $('helpLaunch').onclick(), $('manualNav').onclick({ target: [...$('manualNav').querySelectorAll('button')].find(b => SS_DOCS[+b.dataset.id].target === 'piano') }), $('manualGo').onclick())");
    assert.equal(run('view'), 'music');
    assert.equal(run("$('piano').hidden"), false)
});
