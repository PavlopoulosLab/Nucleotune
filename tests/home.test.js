import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { openStudio, read } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

function core() {
    const context = {};
    vm.createContext(context);
    vm.runInContext(read('js/core/tune.js'), context);
    return code => JSON.parse(vm.runInContext('JSON.stringify(' + code + ')', context))
}

function themeFor(stored) {
    const root = { dataset: {} },
        menu = { options: [], append(o) { this.options.push(o) } },
        bar = {},
        store = { ...stored };
    vm.runInNewContext(read('js/theme.js'), {
        document: { documentElement: root, readyState: 'complete', querySelectorAll: () => [menu], querySelector: () => ({ setAttribute: (_, v) => bar.color = v }), dispatchEvent() {} },
        localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => store[k] = v },
        CustomEvent: class {},
        Option: class { constructor(name, value) { this.value = value } }
    });
    return { root, store, bar, choose: theme => { menu.value = theme; menu.onchange() } }
}

test('the theme is light until the visitor picks dark, and the pick is kept', () => {
    const { root, store, choose } = themeFor({});
    assert.equal(root.dataset.theme, 'light');
    choose('dark');
    assert.equal(root.dataset.theme, 'dark');
    assert.equal(themeFor(store).root.dataset.theme, 'dark');
    choose('light');
    assert.equal(root.dataset.theme, 'light')
});

test('every page is light before any script runs', () => {
    for (const page of ['index.html', 'studio.html', 'explore.html', 'help.html', 'about.html']) assert.match(read(page), /<html lang="en" data-theme="light">/)
});

test("a phone's browser bar takes the page background of each theme", () => {
    const css = read('css/theme.css'),
        [light, dark] = [...css.matchAll(/--bg: (#\w+);/g)].map(m => m[1]),
        { bar, choose } = themeFor({});
    assert.equal(bar.color, light);
    choose('dark');
    assert.equal(bar.color, dark)
});

test('a name becomes amino acids, and letters without one rest', () => {
    const run = core();
    const notes = run("SS.tune(SS.letters('José B.'), 'protein')");
    assert.deepEqual(notes.map(n => n.letter), ['J', 'O', 'S', 'E', 'B']);
    assert.deepEqual(notes.map(n => n.name), [null, null, 'serine', 'glutamic acid', null]);
    assert.deepEqual(notes.map(n => n.pitch === null), [true, true, false, false, true]);
    assert.equal(run("SS.letters('Γιώργος 123')"), '')
});

test('water-loving residues sound higher, and each base has its own pitch', () => {
    const run = core(),
        pitch = x => run(`SS.tune('${x}', 'protein')[0].pitch`);
    assert.ok(pitch('F') < pitch('G') && pitch('G') < pitch('R'));
    assert.equal(new Set(run("SS.tune('ACGT', 'dna')").map(n => n.pitch)).size, 4)
});

test('the front page plays the same sequences as the library', () => {
    const run = core(),
        { run: studio } = openStudio();
    for (const [key, i] of [['insulin', 7], ['hemoglobin', 1], ['mitochondrion', 2], ['glow', 10], ['silk', 12], ['telomere', 17], ['micro', 23]])
        assert.equal(run(`SS.SONGS.${key}.sequence`), studio(`(pick(${i}), rows[0].seq.replace(/-/g, ''))`), key)
});

test('every studio link on the front page opens what it names', () => {
    const page = read('index.html'),
        links = [...page.matchAll(/href="(studio\.html\?[^"]+)"/g)].map(m => m[1].replaceAll('&amp;', '&'));
    assert.ok(links.filter(l => l.includes('style=')).length === 35);
    for (const link of links.filter(l => l.includes('style='))) {
        const { run } = openStudio({ url: link.replace('studio.html', '') }),
            i = Number(new URLSearchParams(link.split('?')[1]).get('style'));
        assert.equal(run("val('style')"), run(`styles[${i}][0]`));
        assert.ok(page.includes(run(`esc(styles[${i}][0])`)), link)
    }
});

test('the front page says both ways, and its four entries each open their workspace with an example', () => {
    const page = read('index.html'),
        ways = [.../class="wrap ways"[^]*?<\/nav>/.exec(page)[0].matchAll(/href="studio\.html([^"]+)"><b>([^<]+)/g)].map(m => [m[2], openStudio({ url: m[1].replaceAll('&amp;', '&') }).run("[view, rows.length > 1, val('mode'), page, tuneMusic?.tracks.length ?? 0, $('paneSays').textContent]")]);
    assert.match(page, /From sequences to music\. From music to sequences\./);
    assert.deepEqual(ways.map(([name, [view, many, , , tracks, says]]) => [name, view, many, tracks, says]), [
        ['Make music', 'music', true, 0, 'Compose and perform'], ['Explore biology', 'science', true, 0, 'Explore and interpret'],
        ['Convert music', 'music', true, 2, 'Compose and perform'], ['Analyze patterns', 'stats', true, 0, 'Measure and compare']]);
    assert.deepEqual([ways[2][1][3], ways[3][1][3]], [21, 4])
});

test('the links to a property mapping select it, also with the old address', () => {
    const plays = url => openStudio({ url }).run("[view, val('mode')]"),
        address = page => read(page).match(/href="studio\.html(\?[^"]*method=4[^"]*)"/)[1].replaceAll('&amp;', '&');
    for (const url of [address('index.html'), address('help.html'), '?lib=0&view=science&method=4&tab=8']) assert.deepEqual(plays(url), ['science', 'V · Simultaneous rows'], url)
});

test('two quick clicks on the front page start one player, one drawing loop, and Stop ends both', async () => {
    const { $, give, document = $('hear').top() } = openStudio({ file: 'index.html' }),
        timers = new Set(),
        settle = () => new Promise(r => setTimeout(r, 5));
    let frames = [];
    give('AudioContext', FakeAudio);
    give('setInterval', f => (timers.add(f), f));
    give('clearInterval', f => timers.delete(f));
    give('requestAnimationFrame', f => frames.push(f));
    const songs = document.querySelectorAll('[data-song]'),
        tick = () => { const due = frames; frames = []; due.forEach(f => f()) };
    $('hear').click();
    $('hear').click();
    await settle();
    assert.equal(timers.size, 1);
    // Every change of molecule ends the loop that was drawing.
    for (const b of songs.slice(1, 4)) {
        b.click();
        await settle()
    }
    tick();
    assert.equal(frames.length, 1);
    $('hear').click();
    assert.equal(timers.size, 0);
    tick();
    assert.equal(frames.length, 0)
});

test('a page that comes back, or another tab, follows the theme picked since', () => {
    const root = { dataset: {} }, store = {}, on = {};
    vm.runInNewContext(read('js/theme.js'), {
        document: { documentElement: root, readyState: 'complete', querySelectorAll: () => [], querySelector: () => null, dispatchEvent() {} },
        localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => store[k] = v },
        CustomEvent: class {},
        addEventListener: (type, f) => on[type] = f
    });
    store['ss-theme'] = 'dark';
    on.pageshow({ persisted: false });
    assert.equal(root.dataset.theme, 'light');
    on.pageshow({ persisted: true });
    assert.equal(root.dataset.theme, 'dark');
    store['ss-theme'] = 'contrast';
    on.storage({ key: 'ss-theme' });
    assert.equal(root.dataset.theme, 'contrast')
});
