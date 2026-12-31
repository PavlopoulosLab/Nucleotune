// Found in the review of 30 December 2026: small faults of windows and links.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { Storage } from './helpers/dom.js';
import '../js/core/musicxml.js';
import '../js/core/figures.js';
import '../js/core/engrave.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS;

test('a link made from own sequences says that it brings settings only', () => {
    const from = openStudio();
    from.run("($('type').value = 'Auto', load('>a\\nMKTAYIAKQR', 'Mine'), 1)");
    const link = from.run('shareLink()'),
        open = l => openStudio({ url: l.slice(l.indexOf('#')) }).run("$('notice').textContent");
    assert.match(open(link), /settings only/);
    assert.doesNotMatch(open(openStudio({ url: '?lib=0' }).run('shareLink()')), /settings only/)
});

test('a network without motifs is not fitted to a picture without size', () => {
    const { run } = openStudio();
    run("(netShown = { nodes: [], edges: [], width: NaN, height: -Infinity }, $('netView').setAttribute('viewBox', '0 0 1 1'), fitNet(), fitNet(true), 1)");
    assert.equal(run("$('netView').getAttribute('viewBox')"), '0 0 1 1')
});

const phone = (url, localStorage) => openStudio({ url, localStorage, has: { innerWidth: 375, innerHeight: 700, matchMedia: q => ({ matches: /max-width: (860|560)px/.test(q), addEventListener() {} }) } });

test('a phone starts with its listening modes, also with the piano kept open and on a tour', () => {
    const kept = new Storage();
    kept.setItem('ss-frame', '{"piano":true}');
    for (const page of [phone('?lib=0', kept), phone('?tour=1')]) assert.ok(page.run("$('listenAs').options.length") > 5)
});

test('Export opens at the first press, also from a closed panel with a section open, and again after the panel was closed', () => {
    const { run } = openStudio({ url: '?lib=0&view=music' });
    run("(tab(11), foldPanel(true), $('exportTop').onclick(), 1)");
    assert.deepEqual(run("[exporting, folded, $('paneTitle').textContent]"), [true, false, 'Export']);
    run("(foldPanel(true), $('exportTop').onclick(), 1)");
    assert.deepEqual(run('[exporting, folded]'), [true, false]);
    run("($('exportTop').onclick(), 1)");
    assert.equal(run('exporting'), false)
});

test('an arrow key on the edge of the panel moves only the edge', () => {
    const { run } = openStudio({ url: '?lib=0' });
    assert.equal(run("(() => { let on = true; $('panelEdge').onkeydown({ key: 'ArrowRight', preventDefault() {}, stopPropagation() { on = false } }); return on })()"), false)
});

test('the panel is closed again after a tour if it was closed before', () => {
    const { run } = openStudio({ url: '?lib=0&view=music' });
    run('(foldPanel(true), startTour(0), foldPanel(false), endTour(), 1)');
    assert.equal(run('folded'), true)
});

const css = name => readFileSync(new URL('../css/' + name, import.meta.url), 'utf8');
test('the name of the Studio is never taken from its link, a hint in a field is as dark as other small text, and Play stays in the window', () => {
    assert.doesNotMatch(css('studio.css'), /\.brand h1[^{}]*\{ display: none/);
    assert.match(css('theme.css'), /::placeholder \{ color: var\(--muted\); opacity: 1/);
    assert.match(css('studio.css'), /#bar \{[^}]*max-height: calc\(100dvh - \d+px\)/)
});

test('letters take the colors of a theme that has the same paper as the one before', () => {
    const { run } = openStudio({ url: '?lib=5' });
    run("($('type').value = 'DNA', load('>a\\nACGTACGT\\n>b\\nACGTACGT', 'x'), $('palette').value = 'Letters', P.cursor = '#ffffff', teal = '#64e3c2', 1)");
    const before = run("colorOf('A', 0)");
    run("(teal = '#2ec4a0', 1)");
    assert.notEqual(run("colorOf('A', 0)"), before)
});

test('the buttons that size the logo follow the logo that is open', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science' });
    run("(showStage('logo'), 1)");
    for (let i = 0; i < 20; i++) run("($('logoSmaller').onclick(), 1)");
    assert.equal($('logoSmaller').disabled, true);
    run("(load('>a\\nMKTAYIAKQR\\n>b\\nMKTAYIAKQR', 'x'), showStage('logo'), drawLogoView(), 1)");
    assert.ok(run('logoCell') > 0);
    assert.equal($('logoSmaller').disabled, false)
});

test('two fingers on the network zoom it, and its nodes stay', () => {
    const { run, $, fire } = openStudio({ url: '?lib=0&view=music' });
    run("(showStage('network'), 1)");
    const svg = $('netView'),
        finger = (pointerId, x) => ({ pointerId, pointerType: 'touch', isPrimary: pointerId === 1, button: 0, buttons: 1, clientX: x, clientY: 100, target: svg, preventDefault() {} }),
        nodes = run('netShown.nodes.map(n => [n.x, n.y])'),
        wide = run('netFrame.w');
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500 });
    svg.onpointerdown(finger(1, 400));
    svg.onpointerdown(finger(2, 500));
    fire('pointermove', finger(1, 350));
    fire('pointermove', finger(2, 550));
    assert.ok(Math.abs(run('netFrame.w') - wide / 2) < 1e-6, 'twice as far apart is twice as large');
    assert.deepEqual(run('netShown.nodes.map(n => [n.x, n.y])'), nodes);
    fire('pointerup', finger(2, 550));
    fire('pointermove', finger(1, 100));
    assert.ok(Math.abs(run('netFrame.w') - wide / 2) < 1e-6)
});

test('a second finger or the right button does not turn a 3D plot', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=stats' }),
        at = (x, more = {}) => ({ pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0, buttons: 1, clientX: x, clientY: 10, target: { setPointerCapture() {} }, ...more }),
        second = { pointerId: 2, isPrimary: false };
    $('plotCanvas').onpointerdown(at(10));
    $('plotCanvas').onpointermove(at(60));
    const yaw = run('plotTurn.yaw');
    $('plotCanvas').onpointerdown(at(300, second));
    $('plotCanvas').onpointermove(at(310, second));
    assert.equal(run('plotTurn.yaw'), yaw);
    $('plotCanvas').onpointermove(at(60));
    assert.equal(run('plotTurn.yaw'), yaw);
    $('plotCanvas').onpointerup(at(60));
    $('plotCanvas').onpointerdown(at(10, { button: 2, buttons: 2 }));
    assert.equal(run('dragFrom'), null)
});

test('the surface of a very long alignment is drawn with as many squares as a picture can show', () => {
    const { run } = openStudio();
    const drawn = run(`(() => {
        let filled = 0;
        const g = new Proxy({}, { get: (o, k) => k === 'fill' ? () => filled++ : k === 'measureText' ? () => ({ width: 1 }) : o[k] ?? (() => {}), set: (o, k, v) => (o[k] = v, true) }),
            n = 5000, grid = Array.from({ length: 4 }, () => Array(n).fill(.5));
        paintSurface(g, 400, 300, 200, { grid, axes: ['a', 'b', 'c'], ends: [[1, n], [1, 4], [0, 1]] }, { lines: [0, 1, 2, 3], zr: { lo: 0, hi: 1, at: v => v }, ranges: [{ lo: 1, hi: n }, { lo: 1, hi: 4 }, { lo: 0, hi: 1 }], X: k => k / n, Y: r => r / 4 });
        return filled
    })()`);
    assert.ok(drawn > 500 && drawn <= 900, String(drawn))
});

test('the treble clefs of two staves in one system do not touch', () => {
    // High notes only, so that the notes themselves ask for no room below the upper staff.
    const part = name => ({ name, program: 0, drums: false, notes: [{ at: 0, length: 1, p: 76 }] }),
        page = SS.engrave(SS.scorePlan({ title: 'T', tempo: 90, beats: 4, unit: 4, columns: 8, perBar: 8, parts: [part('a'), part('b')] })).page(0),
        lines = page.items.filter(i => i.points?.length === 2 && Math.abs(i.points[0][1] - i.points[1][1]) < .01).map(i => i.points[0][1]),
        ys = [...new Set(lines.map(y => Math.round(y * 100) / 100))].sort((a, b) => a - b),
        space = ys[1] - ys[0],
        gap = Math.max(...ys.slice(1).map((y, i) => y - ys[i]));
    assert.ok(gap / space > 3.7, 'a clef stands out two spaces above and nearly two below: ' + gap / space)
});

test('no two scripts of a page use one name for two things, which a browser answers by leaving a script out', () => {
    for (const page of ['index.html', 'studio.html', 'explore.html', 'help.html', 'about.html']) {
        const files = [...readFileSync(new URL('../' + page, import.meta.url), 'utf8').matchAll(/<script src="(js\/[^"?]+)/g)].map(m => m[1]),
            all = files.map(f => readFileSync(new URL('../' + f, import.meta.url), 'utf8')).join('\n;\n');
        assert.doesNotThrow(() => new Script(all, { filename: page }))
    }
});
