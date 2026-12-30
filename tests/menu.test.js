// The frame of the Studio: one menu, the same in both views, what you look at in the middle, and one panel of sections.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const inside = (run, box, id) => run(`(() => { for (let e = $('${id}'); e; e = e.parentElement) if (e.id === '${box}') return true; return false })()`),
    menu = run => run("Array.from($('tabs').children).map(b => b.textContent)"),
    parts = run => run("[...Array.from($('groupTabs').children).filter(b => !b.hidden && !$('groupTabs').hidden).flatMap(b => (b.click(), ['## ' + b.textContent, ...Array.from($('panes').children).filter(e => !e.hidden && !e.classList.contains('none')).map(e => e.querySelector('button').textContent)])), ...($('groupTabs').hidden ? Array.from($('panes').children).filter(e => !e.hidden && !e.classList.contains('none')).map(e => e.querySelector('button').textContent) : [])]"),
    sections = run => run("Array.from($('panes').children).filter(e => !e.hidden && !e.classList.contains('none')).map(e => e.querySelector('button').textContent)"),
    open = run => run("pages.filter((_, i) => $('p' + i) && !$('p' + i).hidden)"),
    choose = (run, title) => run("(Array.from($('tabs').children).find(b => b.textContent === '" + title + "').click(), 1)");

// Each tab has its own sections, and no section is in two tabs.
const TABS = {
    Data: ['## Import', 'Load sequences', 'Align sequences', '## Dataset', 'Rows and reference', 'Range and search', '## Projects', 'Sessions and sharing'],
    Music: ['## Compose', 'Style and tempo', 'Key and harmony', 'Motif melodies', 'Note map', 'Find the best notes', 'Note editor', 'Music to sequence', 'Letter groups', 'Which notes sound',
        '## Arrange', 'Song form', 'Rhythm and rests', 'Versions', '## Perform', 'Piano and MIDI', 'Your recordings', '## Mix', 'Mixer', 'Effects'],
    Biology: ['## Sequences', 'Conserved stretches', 'Protein annotations', 'Variants', 'Find regions', '## Profiles', 'Sequence logo', 'Sound from properties', 'Your own values', '## Structures', 'Protein structures'],
    Analysis: ['## Statistics', 'Tests', 'Test settings', 'Measurements', '## Signal processing', 'Periodicity', 'Repeats and melody', '## Comparisons', 'Two or three rows', 'Many rows', 'Biology against sound', '## Experiments', 'Listening studies', 'Note maps compared']
};

test('the top of the page has four tabs, the same wherever you are', () => {
    const { run } = openStudio({ url: '?lib=0' }), four = Object.keys(TABS);
    assert.deepEqual(menu(run), four);
    run("(setView('science'), 1)");
    assert.deepEqual(menu(run), four)
});

test('each tab lists its own sections, in groups where it has more than one', () => {
    const { run } = openStudio({ url: '?lib=0' });
    for (const [name, list] of Object.entries(TABS)) {
        choose(run, name);
        assert.deepEqual(parts(run), list, name)
    }
    const all = Object.values(TABS).flat().filter(t => !t.startsWith('## '));
    assert.equal(new Set(all).size, all.length)
});

test('a section heading says whether it is open, and opening one closes the other', () => {
    const { run } = openStudio({ url: '?lib=0' }),
        state = () => run("Array.from($('panes').querySelectorAll('.part')).filter(e => !e.hidden).map(e => e.querySelector('button').getAttribute('aria-expanded'))");
    choose(run, 'Music');
    assert.ok(state().every(s => s === 'false'));
    run("(tabButtons[1].click(), 1)");
    assert.deepEqual(open(run), ['Mixer']);
    assert.deepEqual(state().filter(s => s === 'true').length, 1);
    run("(tabButtons[0].click(), 1)");
    assert.deepEqual(open(run), ['Key and harmony']);
    assert.equal(run("tabButtons[1].getAttribute('aria-controls')"), 'p1')
});

test('the page itself never moves when something is chosen, only the panel does', () => {
    const { run } = openStudio({ url: '?lib=0' });
    run("(globalThis.moves = 0, scrollTo = () => moves++, 1)");
    for (const word of menu(run)) choose(run, word);
    run('(pick(1), 1)');
    assert.equal(run('moves'), 0)
});

test('the score and the letters are outside the panel, whichever section is open', () => {
    const { run } = openStudio({ url: '?lib=0' });
    for (const id of ['dataLabel', 'score', 'sheetView', 'grid', 'overview', 'place', 'zoom', 'palette', 'logo', 'enlarge']) assert.ok(inside(run, 'screen', id) && !inside(run, 'panel', id), id);
    for (const id of ['play', 'stop', 'glide', 'seek', 'volume', 'loop', 'pianoOpen', 'keys', 'takeRecord']) assert.ok(inside(run, 'bar', id), id)
});

test('a musician starts with the score and keeps what was chosen, and a scientist has the alignment', () => {
    const { run, $ } = openStudio({ url: '?lib=0' }),
        shown = () => ['showMoving', 'showSheet', 'showRows', 'showWaves'].find(id => $(id).getAttribute('aria-pressed') === 'true');
    assert.equal(shown(), 'showMoving');
    assert.equal($('notes').hidden, false);
    run("(setView('science'), 1)");
    assert.equal(shown(), 'showRows');
    assert.equal($('notes').hidden, true);
    run("(setView('music'), 1)");
    $('showSheet').click();
    run("(setView('science'), 1)");
    run("(setView('music'), 1)");
    assert.equal(shown(), 'showSheet');
    // The letters are under every picture of the musician, so the alignment alone is not offered there.
    assert.ok($('showRows').classList.contains('science-only'));
    run("(showStage('rows'), 1)");
    assert.equal(run('document.body.dataset.show'), 'score')
});

test('the piano is a drawer above the play bar, closed at first and remembered', () => {
    const page = openStudio({ url: '?lib=0' }), { $ } = page;
    assert.equal($('piano').hidden, true);
    assert.equal($('pianoOpen').getAttribute('aria-expanded'), 'false');
    $('pianoOpen').click();
    assert.equal($('piano').hidden, false);
    assert.equal($('pianoOpen').getAttribute('aria-expanded'), 'true');
    assert.equal(openStudio({ url: '?lib=0', localStorage: page.localStorage }).$('piano').hidden, false)
});

test('the preview says while it plays that it is not the music', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    assert.equal($('glideNote').hidden, true);
    run('(gliding = {}, showGlide(), 1)');
    assert.equal($('glideNote').hidden, false);
    assert.match($('glideNote').textContent, /preview, not the music/i);
    run('(gliding = null, showGlide(), 1)');
    assert.equal($('glideNote').hidden, true)
});

test('every old panel number still opens the section with what was in it', () => {
    const held = { 0: 'key', 1: 'mixer', 2: 'beat', 3: 'spectrum', 4: 'chanceHow', 5: 'map', 6: 'wav', 8: 'methods', 10: 'shapeCsv', 11: 'style', 12: 'p12', 13: 'selfMap', 14: 'rollHome', 33: 'freqBox', 43: 'fft' };
    for (const [i, id] of Object.entries(held)) {
        const { run } = openStudio({ url: '?lib=0&tab=' + i });
        assert.equal(run('page'), +i);
        assert.ok(inside(run, 'p' + i, id), id);
        assert.equal(run("$('p" + i + "').hidden"), false)
    }
});

test('what one old panel held now has sections of its own', () => {
    const { run } = openStudio();
    for (const [title, ids] of Object.entries({
        'Load sequences': ['browse', 'open', 'byId', 'tourOpen', 'blast', 'library', 'importer', 'lookup'], 'Rows and reference': ['hearList', 'ref'], 'Range and search': ['from', 'to', 'jump', 'motif', 'letters'],
        'Conserved stretches': ['glideList', 'landPlot'], 'Many rows': ['manyPca', 'treeHear', 'branch'], Variants: ['variants', 'vcf', 'origin', 'variantRef'],
        Tests: ['chanceHow'], Periodicity: ['fft'], Measurements: ['regions', 'freq', 'pairs', 'columns'], 'Two or three rows': ['duoA', 'cmpA', 'cmpStats'], 'Tables and sequences': ['exportArena3D', 'exportNorma'], 'Findings from the Explorer': ['foundList'],
        'Find the best notes': ['findNotes', 'forecast', 'paletteTable'], 'Music to sequence': ['tuneMake', 'tuneFile', 'tuneCompare'], 'Letter groups': ['groupSet'], 'Which notes sound': ['rare', 'common', 'site', 'consLoud', 'lcMode'],
        'Find regions': ['findRegions'], 'Sound from properties': ['methods'], 'Listening studies': ['beginStudy'],
        'Sound and video': ['wav', 'stems', 'video'], 'Sheet music and MIDI': ['pdfScore', 'musicxml', 'midi'], Figures: ['figSave', 'gramSave'], 'Tables and sequences': ['colcsv', 'fftCsv', 'events', 'fastasave']
    })) for (const id of ids) assert.ok(inside(run, 'p' + run('pages.indexOf(' + JSON.stringify(title) + ')'), id), id + ' in ' + title)
});

test('a link to an old section number opens the section it became part of', () => {
    const { run } = openStudio({ url: '?lib=0&tab=9' });
    assert.deepEqual([run('page'), run('view')], [30, 'stats']);
    run("(setView('music'), tab(9), 1)");
    assert.deepEqual([run('page'), run('view')], [30, 'stats'])
});

test('the places that look for motifs point to one another', () => {
    const { run } = openStudio({ url: '?lib=0' }),
        links = id => run(`Array.from($('${id}').querySelectorAll('.seeAlso button'), b => b.textContent)`);
    assert.deepEqual(links('p17'), ['Find regions', 'Chords from motifs', 'Could this be chance?']);
    assert.deepEqual(links('p24'), ['Find a motif', 'Chords from motifs', 'Could this be chance?']);
    assert.deepEqual(links('p0'), ['Find a motif', 'Find regions', 'Could this be chance?']);
    assert.deepEqual(links('p4'), ['Find a motif', 'Find regions', 'Chords from motifs']);
    run("(Array.from($('p17').querySelectorAll('.seeAlso button')).find(b => b.textContent === 'Find regions').click(), 1)");
    assert.deepEqual([run('page'), run('view')], [24, 'science'])
});

test('findings from the Explorer have a section only while there are some', () => {
    const { run } = openStudio({ url: '?lib=0' });
    choose(run, 'Data');
    assert.ok(!sections(run).includes('Findings from the Explorer'));
    run("(sessionStorage.setItem('ss-from-explore', JSON.stringify({ text: raw, findings: [{ from: 3, note: 'Look here' }] })), refresh(), 1)");
    assert.ok(sections(run).includes('Findings from the Explorer'))
});

test('the panel is made wider by its edge, within limits, and is remembered', () => {
    const page = openStudio(), { run } = page;
    run("(panelWidth(600), keepFrame(), 1)");
    assert.equal(run("document.body.style.getPropertyValue('--panel-w')"), '600px');
    run("(panelWidth(50), 1)");
    assert.equal(run('kept.width'), 300);
    run("(panelWidth(600), keepFrame(), 1)");
    const later = openStudio({ localStorage: page.localStorage });
    assert.equal(later.run('kept.width'), 600);
    later.run("(panelWidth(0), 1)");
    assert.equal(later.run("document.body.style.getPropertyValue('--panel-w')"), '')
});

test('a strip of the mixer keeps its lesser controls folded, and stays open while you work on it', () => {
    const { run } = openStudio({ url: '?lib=0&tab=1' }),
        strip = i => `Array.from($('p1').querySelectorAll('[data-strip]')).find(e => e.dataset.strip === '${i}')`,
        fold = i => run(`[${strip(i)}.querySelector('.more').getAttribute('aria-expanded'), ${strip(i)}.classList.contains('open')]`),
        press = i => run(`(${strip(i)}.querySelector('.more').click(), 1)`);
    assert.deepEqual(fold(0), ['false', false]);
    assert.equal(run(strip(0) + ".querySelector('.extra').querySelector('input').dataset.edit"), '0 pan');
    press(0);
    press('band1');
    assert.deepEqual(fold(0), ['true', true]);
    run('(mixer(), 1)');
    assert.deepEqual(fold(0), ['true', true]);
    assert.deepEqual(fold(1), ['false', false]);
    assert.deepEqual(fold('band1'), ['true', true]);
    press(0);
    assert.deepEqual(fold(0), ['false', false])
});

test('on a phone the piano takes the place of the panel, and a section brings the panel back', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    run('(globalThis.innerWidth = 390, 1)');
    $('pianoOpen').click();
    assert.equal(run("document.body.classList.contains('playing-along')"), true);
    run('(tabButtons[1].click(), 1)');
    assert.equal($('piano').hidden, true);
    assert.equal(run("document.body.classList.contains('playing-along')"), false);
    run('(globalThis.innerWidth = 1200, 1)');
    $('pianoOpen').click();
    run('(tabButtons[5].click(), 1)');
    assert.equal($('piano').hidden, false, 'there is room for both on a computer')
});


test('the panel folds away with its button, and a tab or any choice brings it back', () => {
    const { run, $ } = openStudio({ url: '?lib=0' }),
        folded = () => run("document.body.classList.contains('folded')");
    assert.equal(folded(), false);
    $('foldPanel').click();
    assert.equal(folded(), true);
    choose(run, 'Data');
    assert.equal(folded(), false);
    $('foldPanel').click();
    run('(ACTIONS.open(1), 1)');
    assert.equal(folded(), false, 'a button that leads to a section');
    $('foldPanel').click();
    run('(startTour(1), 1)');
    assert.equal(folded(), false, 'a tour shows what it talks about')
});

test('a second press on the heading of an open section folds it', () => {
    const { run } = openStudio({ url: '?lib=0' });
    run('(tabButtons[1].click(), 1)');
    assert.deepEqual(open(run), ['Mixer']);
    run('(tabButtons[1].click(), 1)');
    assert.deepEqual(open(run), []);
    assert.equal(run("tabButtons[1].getAttribute('aria-expanded')"), 'false');
    run('(window.onresize(), redraw(), 1)');
    assert.deepEqual(open(run), [], 'a new size does not open it again');
    run('(tabButtons[1].click(), 1)');
    assert.deepEqual(open(run), ['Mixer']);
    run('(tabButtons[1].click(), ACTIONS.open(1), 1)');
    assert.deepEqual(open(run), ['Mixer'], 'a button that leads there opens it')
});

test('sheet music belongs to the musician, and a scientist who had it open gets the alignment', () => {
    const before = openStudio({ url: '?view=music' });
    before.$('showSheet').click();
    before.run("setView('science')");
    assert.equal(before.$('sheetView').hidden, true);
    before.run("setView('music')");
    assert.equal(before.$('sheetView').hidden, false, 'the musician finds it as it was left');
    // The browser may remember the choice from an earlier version.
    const later = openStudio({ url: '?view=science', localStorage: { 'ss-frame': '{"science":"sheet"}' } });
    assert.equal(later.run('document.body.dataset.show'), 'rows')
});
