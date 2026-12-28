// The motif network drawn in the app: rows, molecular motifs, the musical motifs they play and their chords.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/figures.js';
import '../js/core/motifs.js';
import '../js/core/netview.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS,
    rows = [{ name: 'One' }, { name: 'Two' }, { name: 'Three' }, { name: 'Empty' }],
    motifs = [
        { text: 'H-R-D', kind: 'Known motif', count: 3, expected: 1e-3, order: 1e-4, places: [{ row: 0, columns: [1, 2, 3] }, { row: 0, columns: [7, 8, 9] }, { row: 1, columns: [1, 2, 3] }], chords: ['C', 'F', 'C'], degrees: [0, 3, 0] },
        { text: 'G-x-G', kind: 'Known motif', count: 1, expected: .5, order: .5, places: [{ row: 2, columns: [4, 5, 6] }], chords: ['G'], degrees: [4] }
    ],
    ids = g => g.nodes.map(n => n.id).sort();

test('the graph has the rows that hold a motif, the motifs, one progression for each and every chord once', () => {
    const g = SS.netGraph(rows, motifs);
    assert.deepEqual(ids(g), ['c0', 'c3', 'c4', 'm0', 'm1', 'r0', 'r1', 'r2', 't0', 't1']);
    const link = (a, b) => g.links.find(l => l.a === a && l.b === b)?.weight;
    assert.equal(link('r0', 'm0'), 2, 'held twice');
    assert.equal(link('m0', 't0'), 3);
    assert.equal(link('t0', 'c0'), 3, 'a chord that comes twice in a progression has one link');
    assert.equal(link('r2', 'm0'), undefined);
    assert.deepEqual(g.nodes.filter(n => n.common).map(n => n.id), ['m1'], 'a motif that its letters would often give is marked')
});

test('motifs that do not stand out can be left out, with the rows and chords only they lead to', () => {
    assert.deepEqual(ids(SS.netGraph(rows, motifs, { standing: true })), ['c0', 'c3', 'm0', 'r0', 'r1', 't0'])
});

test('a node lights up everything on the ways that pass through it', () => {
    const g = SS.netGraph(rows, motifs);
    assert.deepEqual([...SS.netWays(g, 'm0')].sort(), ['c0', 'c3', 'm0', 'r0', 'r1', 't0']);
    assert.deepEqual([...SS.netWays(g, 'c4')].sort(), ['c4', 'm1', 'r2', 't1']);
    assert.deepEqual([...SS.netWays(g, 'r0')].sort(), ['c0', 'c3', 'm0', 'r0', 't0'], 'not the other rows of its motif')
});

test('in columns no two nodes overlap; the free layout keeps apart and is the same each time', () => {
    const many = Array.from({ length: 64 }, (_, i) => ({ name: 'Row ' + i })),
        big = Array.from({ length: 8 }, (_, k) => ({ ...motifs[k % 2], places: many.map((_, row) => ({ row, columns: [k * 5, k * 5 + 1] })) })),
        clash = g => g.nodes.flatMap((a, i) => g.nodes.slice(i + 1).filter(b => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2).map(b => a.id + ' ' + b.id));
    const g = SS.netColumns(SS.netGraph(many, big));
    assert.deepEqual(clash(g), []);
    assert.ok(g.nodes.every(n => n.x - n.w / 2 >= 0 && n.x + n.w / 2 <= g.width && n.y - n.h / 2 >= 0 && n.y + n.h / 2 <= g.height));
    const free = () => SS.netFree(SS.netGraph(many, big));
    const a = free(), b = free();
    assert.deepEqual(a.nodes.map(n => [n.x, n.y]), b.nodes.map(n => [n.x, n.y]));
    assert.deepEqual(clash(a), []);
    assert.ok(a.nodes.every(n => Number.isFinite(n.x) && Number.isFinite(n.y)))
});

test('the figure holds every node and link, and saves as SVG and PDF', () => {
    const g = SS.netColumns(SS.netGraph(rows, motifs)),
        fig = SS.netFigure(g),
        svg = SS.toSvg(fig);
    assert.equal(fig.items.filter(i => i.points).length >= g.links.length, true);
    for (const t of ['One', 'H-R-D', 'Sequences', 'Molecular motifs', 'Musical motifs', 'Chords']) assert.ok(svg.includes('>' + t + '<'), t);
    assert.ok(!/NaN|undefined/.test(svg));
    assert.match(SS.toPdf(fig).constructor.name, /Uint8Array|String/)
});

test('white letters can be read on the color of every chord', () => {
    const light = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4).reduce((s, x, i) => s + x * [.2126, .7152, .0722][i], 0);
    for (const root of 'C C# D D# E F F# G G# A A# B'.split(' ')) for (const kind of ['', 'm']) assert.ok(1.05 / (light(SS.chordColor(root + kind)) + .05) >= 4.5, root + kind)
});

const DNA = "$('type').value = 'DNA'; load('>a\\nGGATCCAAAATTTTGGGGCCCCAGATCTGGATCCAAAAGCGCGCATATATGGATCCAAAA\\n>b\\nGGATCCAAAATTTTGGGGCCCCAGATCTGGATCCAAAAGCGCGCATATATGGATCCAAAA', 'Two'); 1",
    open = () => {
        const studio = openStudio({ url: '?view=music' });
        studio.run(DNA);
        studio.$('findMotifChords').click();
        studio.$('netBox').showModal = function () { this.open = true };
        studio.$('netBox').close = function () { this.open = false };
        studio.$('showNet').click();
        return studio
    },
    node = (studio, id) => studio.$('netView').querySelectorAll('[data-net]').find(n => n.getAttribute('data-net') === id);

test('the network opens in the app, and nothing is sent anywhere', () => {
    const studio = openStudio({ url: '?view=music' });
    studio.run(DNA);
    studio.$('findMotifChords').click();
    studio.give('fetch', () => { throw Error('sent') });
    studio.give('open', () => { throw Error('opened') });
    studio.$('netBox').showModal = function () { this.open = true };
    studio.$('showNet').click();
    assert.equal(studio.$('netBox').open, true);
    assert.ok(node(studio, 'r0') && node(studio, 'm0') && node(studio, 't0'));
    assert.ok(node(studio, 'm0').getAttribute('aria-label').length > 5)
});

test('from Export the motifs are looked for first', () => {
    const studio = openStudio({ url: '?view=music' });
    studio.run(DNA);
    studio.$('netBox').showModal = function () { this.open = true };
    studio.$('exportNet').click();
    assert.equal(studio.$('netBox').open, true);
    assert.ok(node(studio, 'm0'))
});

test('choosing a motif lights its ways, tells about it and offers to hear it', () => {
    const studio = open(), { run, $ } = studio;
    run("netPick('m0')");
    assert.ok(node(studio, 'm0').classList.contains('lit'));
    assert.equal(node(studio, 'm0').getAttribute('aria-pressed'), 'true');
    assert.match($('netAbout').textContent, /place/);
    run('var heard = null; listenAt = (a, b) => heard = [a, b]; var played = null; playAside = async x => played = x; 1');
    $('netHear').click();
    const first = run('motifFirst(motifFound[0])');
    assert.deepEqual(run('heard'), first);
    run("netPick('t0')");
    $('netHear').click();
    assert.ok(run('played').length >= 3, 'the chords of the progression');
    assert.ok(run('played').every(e => e.p >= 24 && e.p <= 96 && e.l > 0));
    // The same node again, or nothing: all of it is shown again.
    run("netPick('t0')");
    assert.equal($('netView').querySelectorAll('.lit').length, 0)
});

test('the layout, the motifs shown and the zoom can be changed', () => {
    const studio = open(), { run, $ } = studio,
        at = () => run("netShown.nodes.map(n => [n.x, n.y])");
    const before = at();
    $('netLayout').value = 'Free';
    $('netLayout').onchange();
    assert.notDeepEqual(at(), before);
    const wide = run('netFrame.w');
    $('netIn').click();
    assert.ok(run('netFrame.w') < wide);
    $('netFit').click();
    assert.ok(run('netFrame.w >= netShown.width - 1'));
    $('netStanding').checked = true;
    $('netStanding').onchange();
    assert.ok(run('netShown.nodes.every(n => !n.likely)'))
});

test('a node can be dragged, and moves only while the button is held', () => {
    const studio = open(), { run, $, fire } = studio,
        svg = $('netView'),
        spot = () => run("(n => [n.x, n.y])(netShown.nodes.find(n => n.id === 'm0'))");
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500 });
    const e = (x, y, buttons = 1) => ({ pointerId: 1, pointerType: 'mouse', button: 0, buttons, clientX: x, clientY: y, target: node(studio, 'm0'), preventDefault() {} }),
        before = spot();
    svg.onpointerdown(e(100, 100));
    fire('pointermove', e(130, 115));
    fire('pointermove', e(160, 130));
    const moved = spot();
    const k = run('netFrame.w') / 1000;
    assert.ok(Math.abs(moved[0] - before[0] - 60 * k) < 1e-6 && Math.abs(moved[1] - before[1] - 30 * k) < 1e-6, 'it follows the pointer all the way');
    // The release was missed: the next movement without a button ends the drag.
    fire('pointermove', e(300, 300, 0));
    assert.deepEqual(spot(), moved);
    svg.onclick(e(300, 300, 0));
    assert.equal($('netView').querySelectorAll('.lit').length, 0, 'a drag does not choose the node')
});

test('the picture is saved as a file', async () => {
    const { $, downloads } = open();
    $('netFormat').value = 'SVG';
    await $('netSave').onclick();
    assert.match(downloads.at(-1).text, /^<svg/)
});

test('the network itself is saved for other programs, with only the motifs that are shown', async () => {
    const { run, $, downloads } = open(),
        save = async format => {
            $('netFormat').value = format;
            $('netFormat').onchange();
            await $('netSave').onclick();
            return downloads.at(-1).text
        };
    const nodes = run('netShown.nodes.length'), links = run('netShown.links.length');
    const graphml = await save('GraphML');
    assert.equal(graphml.match(/<node /g).length, nodes);
    assert.equal(graphml.match(/<edge /g).length, links);
    assert.equal((await save('Links (CSV)')).split('\r\n').length, links + 1);
    assert.equal((await save('Nodes (CSV)')).split('\r\n').length, nodes + 1);
    assert.equal(JSON.parse(await save('JSON for Arena3D')).layout, 'Fruchterman-Reingold');
    assert.equal(JSON.parse(await save('JSON for NORMA')).groups.length, 3);
    assert.equal($('netDpi').disabled, true, 'only pictures have a resolution');
    $('netFormat').value = 'PNG';
    $('netFormat').onchange();
    assert.equal($('netDpi').disabled, false)
});

test('names that a file cannot take as they are come out safely', () => {
    const g = SS.netColumns(SS.netGraph([{ name: '=1+1 <b>&"' }, { name: 'Two' }, { name: 'Three' }], motifs));
    assert.ok(SS.netGraphML(g).includes('=1+1 &lt;b&gt;&amp;&quot;'));
    assert.ok(!SS.toSvg(SS.netFigure(g)).includes('<b>'))
});

test('the saved picture keeps moved nodes inside and pales what is not lit', () => {
    const g = SS.netColumns(SS.netGraph(rows, motifs));
    g.nodes[0].x = -300;
    const fig = SS.netFigure(g, SS.netWays(g, 'm0')),
        xs = fig.items.flatMap(i => i.points ?? i.shape ?? []).map(p => p[0]);
    assert.ok(Math.min(...xs) >= 0 && Math.max(...xs) <= fig.width);
    assert.notEqual(new Set(fig.items.filter(i => i.points).map(i => i.stroke)).size, new Set(SS.netFigure(g).items.filter(i => i.points).map(i => i.stroke)).size)
});

/* The Network among the main views */
const inHome = (run, id) => run("(() => { for (let e = $('netView'); e; e = e.parentElement) if (['netStage', 'netBox'].includes(e.id)) return e.id })()") === id,
    stage = (url = '?view=music') => {
        const studio = openStudio({ url });
        studio.run(DNA);
        studio.$('netBox').showModal = function () { this.open = true };
        studio.$('netBox').close = function () { this.open = false; this.onclose?.() };
        return studio
    };

test('Network is a view of Music and of Biology that finds the motifs by itself', () => {
    for (const name of ['music', 'science']) {
        const studio = stage('?view=' + name), { run, $ } = studio;
        assert.ok(run(`VIEW_STAGES.${name}.includes('network')`), name);
        assert.equal($('netStage').hidden, true);
        $('showNetwork').click();
        assert.deepEqual([run('document.body.dataset.show'), $('netStage').hidden, $('showNetwork').getAttribute('aria-pressed')], ['network', false, 'true'], name);
        assert.ok(inHome(run, 'netStage'));
        assert.ok(node(studio, 'm0'), 'no press on Find motifs is needed');
        assert.equal($('netBody').hidden, false);
        assert.equal($('netNone').hidden, true)
    }
    const { run } = openStudio();
    assert.ok(!run("VIEW_STAGES.data.includes('network') || VIEW_STAGES.stats.includes('network')"))
});

test('the large window borrows the network and gives it back to the view', () => {
    const studio = stage(), { run, $ } = studio;
    $('showNetwork').click();
    run("netPick('m0'); 1");
    $('exportNet').click();
    assert.ok(inHome(run, 'netBox'));
    assert.ok(node(studio, 'm0'));
    $('netClose').click();
    assert.ok(inHome(run, 'netStage'));
    assert.equal($('netBody').hidden, false);
    $('showMoving').click();
    assert.equal($('netStage').hidden, true);
    $('exportNet').click();
    assert.ok(inHome(run, 'netBox'), 'also where another view is in front')
});

test('the view follows the key and the sequences, and keeps what was moved while nothing changes', () => {
    const studio = stage(), { run, $ } = studio,
        waiting = [];
    studio.give('setTimeout', f => waiting.push(f));
    const rest = () => { while (waiting.length) waiting.shift()() };
    $('showNetwork').click();
    run("netNode('m0').x += 77; netPick('m0'); 1");
    const x = run("netNode('m0').x");
    run('refresh(); 1');
    assert.equal(run("netNode('m0').x"), x);
    assert.equal(run('netChosen'), 'm0');
    const chords = run("netShown.nodes.filter(n => n.type === 'chord').map(n => n.text).join()");
    run("$('key').value = $('key').value === 'D' ? 'E' : 'D'; refresh(); 1");
    assert.notEqual(run("netShown.nodes.filter(n => n.type === 'chord').map(n => n.text).join()"), chords);
    // Other sequences, without a motif: the view says so in place of an old picture.
    run("load('>a\\nACGT\\n>b\\nTGCA', 'Short'); 1");
    rest();
    assert.deepEqual([$('netBody').hidden, $('netNone').hidden], [true, false]);
    assert.match($('netNone').textContent, /No motif stands out/);
    run(DNA);
    rest();
    assert.equal($('netBody').hidden, false);
    assert.ok(node(studio, 'm0'))
});

test('the view does not change what is heard', () => {
    const { run, $ } = stage(),
        before = run('events()');
    $('showNetwork').click();
    assert.deepEqual(run('events()'), before)
});

test('Biology opens again on the Network it was left on', () => {
    const before = stage('?lib=0&view=science');
    before.$('showNetwork').click();
    const { run, $ } = openStudio({ url: '?lib=0&view=science', localStorage: before.localStorage });
    assert.equal(run('document.body.dataset.show'), 'network');
    assert.ok(inHome(run, 'netStage'));
    assert.notEqual($('netBody').hidden, $('netNone').hidden)
});
