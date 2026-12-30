import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { openStudio, read } from './helpers/studio.js';

const inside = (run, box, id) => run(`(() => { for (let e = $('${id}'); e; e = e.parentElement) if (e.id === '${box}') return true; return false })()`);

test('one way in is in sight at a time, and there is always one', () => {
    const { run, $ } = openStudio();
    const open = () => run("['library', 'importer', 'lookup'].filter(id => !$(id).hidden)"),
        pressed = () => run("['browse', 'open', 'byId'].filter(id => $(id).getAttribute('aria-pressed') === 'true')");
    for (const [button, box] of [['browse', 'library'], ['open', 'importer'], ['byId', 'lookup'], ['byId', 'lookup'], ['browse', 'library']]) {
        $(button).onclick();
        assert.deepEqual([open(), pressed()], [[box], [button]])
    }
});

test('one kind of example is in sight at a time, and loading one leaves it there', () => {
    const { run, $ } = openStudio();
    const shown = () => run("SHELVES.map(s => s[1]).filter(id => !$(id).hidden)");
    assert.deepEqual(shown(), ['shelf3d'], 'the examples with structures come first');
    assert.equal(run("$('shelves').children[0].textContent"), 'With 3D');
    run("(ACTIONS.shelf('singleRNA'), pick(1), 1)");
    assert.deepEqual(shown(), ['singleRNA']);
    assert.equal($('library').hidden, false)
});

test('one button opens every kind of file', async () => {
    const page = openStudio({ url: '?lib=0', agreed: true }),
        { run, $ } = page,
        choose = (name, text) => $('fasta').onchange.call({ files: [{ name, size: text.length, text: async () => text }], value: '' });
    page.give('opened', []);
    run('(openStructures = files => { opened.push(files[0].name) }, 1)');
    await choose('mine.fasta', '>a\nACGT\n>b\nACGA');
    assert.equal(run('rows.length'), 2);
    await choose('calls.csv', 'column,ref,alt\n2,C,T');
    assert.match(run("$('variants').value"), /2,C,T/);
    await choose('1A3N.cif', 'data_');
    assert.deepEqual(run('opened'), ['1A3N.cif'])
});

test('Help on the live score shows it, whatever stood in its place', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science' });
    assert.equal($('notes').hidden, true);
    run("($('helpLaunch').onclick(), $('manualNav').onclick({ target: $('manualNav').querySelectorAll('button')[19] }), $('manualGo').onclick(), 1)");
    assert.equal($('notes').hidden, false);
    assert.equal(run('view'), 'music', 'only the musician has the score')
});

test('range, search and what is shown are in labelled sets', () => {
    const { run } = openStudio();
    assert.deepEqual(run("document.querySelectorAll('#p17 [role=group]').map(g => g.getAttribute('aria-label'))"), ['Range', 'Jump', 'Find', 'Show']);
    for (const [set, ids] of Object.entries({ 0: ['from', 'to', 'region', 'entire'], 1: ['jump', 'prev', 'next'], 2: ['motif', 'find'], 3: ['letters'] }))
        for (const id of ids) assert.ok(run("document.querySelectorAll('#p17 [role=group]')[" + set + "].all().some(e => e.id === '" + id + "')"), id)
});

test('what few people need is folded away at first, and stays open for those who use it', () => {
    const page = openStudio(), { $ } = page;
    for (const id of ['paletteBox', 'forecastBox', 'freqBox', 'columnsBox']) assert.equal($(id).open, false, id);
    $('columnsBox').open = true;
    $('columnsBox').ontoggle();
    const again = openStudio({ localStorage: page.localStorage }).$;
    assert.deepEqual(['columnsBox', 'freqBox'].map(id => again(id).open), [true, false])
});

test('a tab opens with all its sections closed, so that everything it offers is in sight', () => {
    const { run } = openStudio({ url: '?lib=0&view=science' });
    run('(tab(18), 1)');
    run("($('tabs').querySelector('[data-view-button=data]').click(), 1)");
    assert.equal(run('view'), 'data');
    assert.deepEqual(run("pages.filter((_, i) => $('p' + i) && !$('p' + i).hidden)"), []);
    assert.deepEqual(run("tabButtons.filter(b => b.getAttribute('aria-expanded') === 'true').length"), 0)
});

test('the pressed tab and the title of the panel follow the section that is open', () => {
    const { run, $ } = openStudio(),
        marked = () => [run("Array.from($('tabs').querySelectorAll('[aria-pressed=true]')).map(e => e.textContent)"), $('paneTitle').textContent];
    run('(tab(3), 1)');
    assert.deepEqual(marked(), [['Music'], 'Music']);
    run('(tab(9), 1)');
    assert.deepEqual(marked(), [['Analysis'], 'Analysis']);
    run('(tab(15), 1)');
    assert.deepEqual(marked(), [['Data'], 'Data'])
});


test('a section of another tab brings that tab with it', () => {
    for (const [from, i, to] of [['music', 30, 'stats'], ['science', 14, 'music'], ['music', 8, 'science'], ['music', 15, 'data'], ['data', 10, 'science']]) {
        const { run, $ } = openStudio({ url: '?lib=0&view=' + from });
        run(`(tab(${i}), 1)`);
        assert.equal(run('view'), to);
        assert.equal(run('page'), i);
        assert.equal(run(`partOf(${i}).hidden || $('p${i}').hidden`), false)
    }
});

test('each tab opens on its first section, and a link can still open any other', () => {
    for (const [url, shown] of [['', 'Load sequences'], ['?lib=0&view=science', 'Conserved stretches'], ['?lib=0&view=data', 'Load sequences'], ['?lib=0&view=stats&tab=9', 'Two or three rows'], ['?tab=0', 'Key and harmony']]) {
        const { run } = openStudio({ url });
        assert.equal(run('pages[page]'), shown, url);
        assert.deepEqual(run("pages.filter((_, i) => $('p' + i) && !$('p' + i).hidden)"), [shown], url)
    }
});

test('quick start is two ways to compare, beside the listening mode', () => {
    const { run } = openStudio();
    assert.deepEqual(run("$('easy').querySelectorAll('button').map(b => b.textContent)"), ['Compare rows', 'Hear differences'])
});

test('each workspace shows its groups as tabs side by side, one at a time', () => {
    const { run } = openStudio(),
        shown = () => run("Array.from($('groupTabs').children).filter(b => !b.hidden).map(b => b.textContent + (b.getAttribute('aria-selected') === 'true' ? '*' : ''))"),
        sections = () => run("$('panes').querySelectorAll('.part').filter(p => !p.hidden && !p.classList.contains('none')).map(p => p.querySelector('button').textContent)");
    run("(setView('data'), 1)");
    assert.deepEqual(shown(), ['Import*', 'Dataset', 'Projects']);
    assert.deepEqual(sections(), ['Load sequences', 'Align sequences']);
    run("($('groupDataset').click(), 1)");
    assert.deepEqual(shown(), ['Import', 'Dataset*', 'Projects']);
    assert.ok(sections().includes('Range and search') && !sections().includes('Load sequences'));
    // A section of the other group brings its group to the front.
    run('(tab(15), 1)');
    assert.deepEqual(shown(), ['Import*', 'Dataset', 'Projects']);
    run("(setView('music'), 1)");
    assert.deepEqual(shown(), ['Compose*', 'Arrange', 'Perform', 'Mix']);
    run("(setView('science'), 1)");
    assert.deepEqual(shown(), ['Sequences*', 'Profiles', 'Structures']);
    assert.deepEqual(run("$('panes').querySelectorAll('.part').filter(p => !p.dataset.group).length"), 0)
});

test('Help opens the panel and the fold that hold its topic', () => {
    const { run, $ } = openStudio();
    for (const [i, box] of [[27, 'forecastBox']]) {
        run("(tab(4), setView('music'), 1)");
        run("($('helpLaunch').onclick(), $('manualNav').onclick({ target: $('manualNav').querySelectorAll('button')[" + i + "] }), $('manualGo').onclick(), 1)");
        assert.equal(run('pages[page]'), 'Find the best notes', box)
    }
    assert.equal($('forecastBox').open, true)
});

test('no text in the Studio is set smaller than 13 pixels, and running text is 15 or more', () => {
    const css = read('css/studio.css'),
        sizes = [...css.matchAll(/font(?:-size)?:[^;]*?\b(\d+)px/g)].map(m => +m[1]);
    assert.ok(Math.min(...sizes) >= 13, String(Math.min(...sizes)));
    assert.match(css, /^body \{[^}]*font-size: 16px/m);
    assert.match(css, /^small, \.hint, p, label \{[^}]*font-size: 15px/m)
});

const names = (run, id) => run("Array.from($('" + id + "').children).filter(e => !e.hidden).map(e => e.textContent)");

test('no panel is left without a tab, and none is in two', () => {
    // Number 7 was the Guide, and 9 is part of Two or three rows now. They are kept so that the numbers
    // in links and saved work stay the same.
    const { run } = openStudio(),
        all = run('pages.length - 2');
    for (const view of ['data', 'music', 'science', 'stats']) assert.equal(run("new Set(VIEW_TABS." + view + ").size === VIEW_TABS." + view + ".length"), true, view);
    // The export sections open over every workspace, so they are in none.
    assert.equal(run('[...Object.values(VIEW_TABS), EXPORTS].flat().length'), all);
    assert.equal(run('new Set([...Object.values(VIEW_TABS), EXPORTS].flat()).size'), all)
});

test('codon settings are beside the listening mode, only while it reads codons', () => {
    const { run, $ } = openStudio({ url: '?lib=2' });
    for (const id of ['frame', 'frameStop', 'frameVoices']) assert.ok(inside(run, 'listenBox', id), id);
    assert.equal($('codonSettings').hidden, true);
    run("($('mode').value = 'Codons', $('mode').onchange(), 1)");
    assert.equal($('codonSettings').hidden, false);
    run("($('mode').value = 'Direct', $('mode').onchange(), 1)");
    assert.equal($('codonSettings').hidden, true)
});

test('the mixer and Rows and reference say that they are the same switches', () => {
    const { run, $ } = openStudio();
    assert.match(run("$('p1').textContent"), /Rows and reference/);
    assert.match(run("$('rowsBox').textContent"), /Mixer/);
    run("(document.querySelectorAll('#p1 [data-do]').find(b => b.dataset.do === 'rows').click(), 1)");
    assert.equal(run('pages[page]'), 'Rows and reference')
});

test('in Science a column of five letters is five notes, each on the instrument of its row', () => {
    const { run } = openStudio();
    run("(setView('science'), $('mode').value = 'Direct', $('mode').onchange(), $('type').value = 'Protein', load('>a\\nA\\n>b\\nR\\n>c\\nN\\n>d\\nD\\n>e\\nC', 'five'), rows.forEach((r, i) => r.sound = ['Piano', 'Violin', 'Flute', 'Harp', 'Bells'][i]), refresh(), 1)");
    const notes = run('events().map(e => [e.sound, e.p])');
    assert.deepEqual(notes.map(n => n[0]), ['Piano', 'Violin', 'Flute', 'Harp', 'Bells']);
    assert.equal(new Set(notes.map(n => n[1])).size, 5);
    run("(load(Array.from({ length: 64 }, (_, i) => '>r' + i + '\\nA').join('\\n'), 'most'), 1)");
    assert.equal(run('events().length'), 64)
});

test('no two elements share an id', () => {
    const { run } = openStudio(),
        ids = run("document.querySelectorAll('[id]').map(e => e.id)");
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [])
});

test('the settings sit in a menu that closes after use, and sessions are in Data', () => {
    const studio = openStudio(),
        { $ } = studio,
        inside = $('menu').querySelectorAll('[id]').map(e => e.id);
    for (const id of ['explain']) assert.ok(inside.includes(id), id);
    for (const id of ['helpLaunch', 'undo', 'redo', 'project', 'share', 'restore']) assert.ok(!inside.includes(id), id);
    assert.equal(studio.run("VIEW_TABS.data.includes(32) && !!$('p32').querySelector('#project')"), true);
    $('menuOpen').click();
    assert.equal($('menuOpen').getAttribute('aria-expanded'), 'true');
    assert.ok($('menu').classList.contains('open'));
    studio.run("document.dispatchEvent({ type: 'click', target: $('explain') })");
    assert.equal($('menuOpen').getAttribute('aria-expanded'), 'false');
    $('menuOpen').click();
    studio.fire('keydown', { key: 'Escape', code: 'Escape', target: { tagName: 'BODY' }, preventDefault() {} });
    assert.ok(!$('menu').classList.contains('open'))
});

test('swiping the alignment moves along it, and stays inside the range', () => {
    const studio = openStudio();
    studio.run('(pick(0), seek(50), 1)');
    const swipe = (from, to, pointerType = 'touch') => {
        const g = studio.$('grid');
        g.dispatchEvent({ type: 'pointerdown', pointerType, clientX: from });
        g.dispatchEvent({ type: 'pointermove', pointerType, clientX: to });
        g.dispatchEvent({ type: 'pointerup', pointerType, clientX: to })
    };
    swipe(300, 300 - 22 * 5);
    assert.equal(studio.run('pos'), 55);
    swipe(100, 5000);
    assert.equal(studio.run('pos'), 0);
    swipe(300, 100, 'mouse');
    assert.equal(studio.run('pos'), 0)
});

test('the long column table is folded until it is opened, and stays as it was left', () => {
    const page = openStudio({ url: '?lib=0&view=science&tab=4' });
    assert.equal(page.$('columnsBox').open, false);
    assert.match(page.$('columns').textContent, /First 500 selected sites/, 'the table is still there');
    page.$('columnsBox').open = true;
    page.$('columnsBox').ontoggle();
    assert.equal(openStudio({ localStorage: page.localStorage }).$('columnsBox').open, true)
});

test('counts that only a biologist reads are kept for the scientist view', () => {
    const { run } = openStudio({ url: '?lib=0' });
    const names = only => run(`[...$('stats').querySelectorAll('.stat')].filter(x => x.classList.contains('science-only') === ${only}).map(x => x.querySelector('small').textContent)`);
    assert.deepEqual(names(false), ['Sequences', 'Columns']);
    assert.deepEqual(names(true), ['Conserved', 'Variable', 'Missing', 'Variant sites'], 'a protein has amino acid variants, not SNVs')
});

test('changing to the musician view leaves the other sources as they are', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science' });
    $('browse').onclick();
    run("(setView('music'), 1)");
    assert.equal($('library').hidden, false)
});

test('help on variants leads a musician to the Biology tab, where they are', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    const topic = run("SS_DOCS.findIndex(t => t.target === 'p19')");
    run("($('helpLaunch').onclick(), $('manualNav').onclick({ target: [...$('manualNav').querySelectorAll('button')].find(b => +b.dataset.id === " + topic + ") }), $('manualGo').onclick(), 1)");
    assert.equal(run('view'), 'science');
    assert.equal($('p19').hidden, false);
    assert.match(run('SS_DOCS[' + topic + '].html'), /Biology tab/)
});

test('the letter table is folded until it is opened, and stays as it was left', () => {
    const page = openStudio({ url: '?lib=0&view=science&tab=4' });
    assert.equal(page.$('freqBox').open, false);
    assert.match(page.$('freq').textContent, /Letter.*Share/, 'the table is still there');
    page.$('freqBox').open = true;
    page.$('freqBox').ontoggle();
    assert.equal(openStudio({ localStorage: page.localStorage }).$('freqBox').open, true)
});

test('the reference row is chosen beside the rows you hear, in both views and in one place', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    assert.ok(inside(run, 'p16', 'ref'));
    assert.equal(run("document.querySelectorAll('select').filter(e => e.id === 'ref').length"), 1);
    assert.match($('ref').parentElement.textContent, /^Reference row/);
    assert.ok(!$('ref').parentElement.classList.contains('science-only'));
    $('ref').value = '1';
    $('ref').onchange();
    assert.equal(run("usedParameters().Sequence['Reference row']"), run('rows[1].name'));
    assert.match($('p19').textContent, /Rows and reference/, 'the Variants panel says where else it is');
    // Variants has a picker of its own for the same reference row.
    assert.equal($('variantRef').value, '1');
    $('variantRef').value = '0';
    $('variantRef').onchange();
    assert.equal($('ref').value, '0')
});

test('every color and size that a style asks for is defined, or has a value of its own to fall back on', () => {
    const root = new URL('../', import.meta.url),
        text = f => readFileSync(new URL(f, root), 'utf8'),
        code = ['js/features', 'js/studio', 'js'].flatMap(d => readdirSync(new URL(d + '/', root)).filter(f => f.endsWith('.js')).map(f => text(d + '/' + f))).join('\n'),
        css = readdirSync(new URL('css/', root)).map(f => text('css/' + f)).join('\n'),
        // The structure viewer puts the names of its two together while it runs.
        known = new Set(['--shape-low', '--shape-high'].concat(Array.from((css + code).matchAll(/(--[a-z0-9-]+)['"]?\s*[:,]/g), m => m[1]))),
        asked = Array.from((css + code).matchAll(/var\((--[a-z0-9-]+)\)/g), m => m[1]);
    assert.ok(asked.length > 50);
    assert.deepEqual([...new Set(asked.filter(x => !known.has(x)))], [])
});

test('a closed panel has a button at the edge that brings it back', () => {
    const page = openStudio({ url: '?lib=0' });
    page.$('foldPanel').click();
    assert.equal(page.run("document.body.classList.contains('folded')"), true);
    assert.equal(page.$('unfoldName').textContent, 'Open Music');
    page.$('unfold').click();
    assert.equal(page.run("document.body.classList.contains('folded')"), false)
});

test('the arrows move between the two group tabs, and only the chosen one is in the Tab order', () => {
    const { run } = openStudio({ url: '?view=music' }),
        press = (id, key) => run(`$('${id}').onkeydown({ key: '${key}', preventDefault() {}, stopPropagation() {} }); ['groupCompose', 'groupArrange'].map(x => [$(x).getAttribute('aria-selected'), $(x).tabIndex])`);
    assert.deepEqual(press('groupCompose', 'ArrowRight'), [['false', -1], ['true', 0]]);
    assert.deepEqual(press('groupArrange', 'Home'), [['true', 0], ['false', -1]])
});

test('a long note is cut only where a sentence ends', () => {
    const { run } = openStudio();
    for (const text of run("[...$('panes').querySelectorAll('.moreTip')].map(b => b.parentElement.childNodes.slice(0, b.parentElement.childNodes.indexOf(b)).map(n => n.textContent).join(''))")) {
        assert.match(text, /[^\s][.?]$/, text);
        assert.doesNotMatch(text, /\bal\.$/, text)
    }
});

test('beside the picture the text of the side panel is 14px, and its titles stand out from it', () => {
    const css = readFileSync(new URL('../css/studio.css', import.meta.url), 'utf8'),
        block = css.match(/@media \(min-width: 861px\) and \(pointer: fine\) \{\n([\s\S]*?)\n\}/)?.[1] ?? '',
        size = rule => +block.match(new RegExp('^\\s*' + rule.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^{]*\\{[^}]*font-size: (\\d+)px', 'm'))?.[1];
    assert.equal(size('#panel,'), 14, 'text and controls');
    assert.equal(size('#panel .part > h3 > [aria-expanded]'), 15, 'the titles of the panels');
    assert.ok(!/#(screen|tabs|dock|bigPart)\b/.test(block), 'nothing outside the panel changes')
});

test('the buttons above the picture go by the width of their own row, and Enlarge keeps its name without its word', () => {
    const css = read('css/studio.css');
    assert.match(css, /#screenTop \{[^}]*container: top \/ inline-size/);
    assert.match(css, /@container top \(max-width: 985px\) \{\n[^@]*#stageButtons button \{[^}]*font-size: 14px/);
    assert.ok(!/@media \(min-width: 861px\) and \(max-width: 1240px\) \{ #stageButtons/.test(css), 'not by the width of the window as well');
    const { $ } = openStudio();
    assert.ok($('enlarge').getAttribute('aria-label'), 'a name for when only the arrows show')
});
