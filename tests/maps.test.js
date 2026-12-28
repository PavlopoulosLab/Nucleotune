// The Maps tab, the wrapped alignment and the track of helices and strands.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';
import '../js/core/alignment.js';
import '../js/core/multi.js';
import '../js/core/maps.js';

const { SS } = globalThis;
const near = (a, b, by = 1e-5) => assert.ok(Math.abs(a - b) <= by, a + ' is not within ' + by + ' of ' + b);

test('a dot plot finds the diagonal of a sequence with itself, and a stretch that moved', () => {
    const seq = 'MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQ',
        { n, m, values } = SS.dotPlot(seq, seq, 7);
    assert.deepEqual([n, m], [33, 33]);
    for (let i = 3; i < 30; i++) near(values[i * m + i], 1);
    // Counted by hand for one pair away from the diagonal.
    const at = (i, j) => [-3, -2, -1, 0, 1, 2, 3].filter(d => seq[i + d] && seq[i + d] === seq[j + d]).length / 7;
    for (const [i, j] of [[8, 20], [15, 4], [0, 9], [32, 1]]) near(values[i * m + j], at(i, j));
    const moved = SS.dotPlot('AAAAWWYHKC', 'WWYHKCAAAA', 3);
    near(moved.values[6 * moved.m + 2], 1);
    // Gaps are left out, and each letter knows its column.
    assert.deepEqual(SS.dotPlot('A-CG', 'AC-G', 1).columnsA, [0, 2, 3])
});

test('contacts and differences come from the distances inside each structure', () => {
    const a = [[0, 0, 0], [3, 4, 0], null, [0, 0, 12]],
        map = SS.contactMap(a);
    near(map[1], 5);
    near(map[4], 5);
    assert.ok(Number.isNaN(map[2]));
    // The second one is turned and shifted, and its last residue lies 3 farther out.
    const b = [[10, 0, 0], [6, 3, 0], [9, 9, 9], [10, 0, 15]],
        { columns, values } = SS.distanceDifference(a, b, [0, 1, 2, 3], [0, 1, 2, 3]);
    assert.deepEqual(columns, [0, 1, 3]);
    near(values[1], 0);
    near(values[2], 3)
});

test('identity counts the columns that both rows have', () => {
    assert.deepEqual(SS.identities(['ACGT', 'AC-A', '--G-']), [[1, 2 / 3, 1], [2 / 3, 1, null], [1, null, 1]])
});

test('rows become points that keep their distances where a plane can hold them', () => {
    const spots = [[0, 0], [3, 0], [3, 4], [-1, 2], [6, -2]],
        D = spots.map(a => spots.map(b => Math.hypot(a[0] - b[0], a[1] - b[1]))),
        { points, share } = SS.rowPoints(D);
    points.forEach((a, i) => points.forEach((b, j) => near(Math.hypot(a[0] - b[0], a[1] - b[1]), D[i][j], 1e-7)));
    near(share, 1);
    // Four rows that are all equally far apart need three directions, all of the same size.
    near(SS.rowPoints([0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => +(i !== j)))).share, 2 / 3);
    // Equal rows lie on one spot.
    assert.deepEqual(SS.rowPoints([[0, 0], [0, 0]]), { points: [[0, 0], [0, 0]], share: 1 })
});

const open = (extra = '') => {
    const page = openStudio({ url: '?view=science' });
    page.run("($('type').value = 'Protein', load('>one\\nMKTAYIAKQRQISFVKSHFS\\n>two\\nMKTAYLAKQR-ISFVRSHFS\\n>three\\nMQTAYIAKERQISFVKSH--'), 1)");
    page.run(extra + ';1');
    return page
};

test('Maps is for the scientist, and is remembered there', () => {
    const page = open(), { $, run } = page;
    $('showMaps').click();
    assert.deepEqual([run('document.body.dataset.show'), $('maps').hidden, $('aligncard').hidden], ['maps', false, false]);
    run("(setView('music'), 1)");
    assert.equal($('maps').hidden, true);
    run("(setView('science'), 1)");
    assert.equal($('maps').hidden, false);
    assert.deepEqual(run('VIEW_STAGES.science'), ['rows', 'structure', 'logo', 'maps', 'network'])
});

test('each map says what it shows, and those that need structures say so', () => {
    const { $, run } = open("$('showMaps').click()");
    const choose = kind => run(`($('mapKind').value = '${kind}', $('mapKind').onchange(), 1)`);
    choose('Similarity of rows');
    assert.match($('mapNote').textContent, /Click/);
    assert.equal($('mapOne').parentElement.hidden, true);
    choose('Dot plot');
    assert.equal($('mapOne').parentElement.hidden, false);
    assert.match($('mapNote').textContent, /diagonal/i);
    assert.ok(!$('mapNote').classList.contains('need'));
    for (const kind of ['Contact map', 'Distance difference']) {
        choose(kind);
        assert.match($('mapNote').textContent, /structure/);
        assert.ok($('mapNote').classList.contains('need'), 'so that a phone shows it too')
    }
});

test('rows as points: near ones share more letters, and a click plays the row without touching the mix', () => {
    const { $, run } = open("load('>one\\nMKTAYIAKQRQISFVKSHFS\\n>two\\nMKTAYLAKQRMISFVRSHFS\\n>three\\nMQTAYIAKERQISFVKSHLL'); $('showMaps').click()");
    run("($('mapKind').value = 'Rows as points', $('mapKind').onchange(), 1)");
    assert.equal($('mapOne').parentElement.hidden, true);
    assert.match($('mapNote').textContent, /nearer two points/);
    assert.equal($('mapPng').disabled, false);
    const spots = run('pointSpots'),
        D = run('SS.rowDistances(rows.map(r => r.seq))'),
        far = (a, b) => Math.hypot(spots[a].x - spots[b].x, spots[a].y - spots[b].y);
    // Three rows without gaps always fit a plane, so the picture keeps their distances to scale.
    near(far(0, 1) / far(0, 2), D[0][1] / D[0][2], 1e-3);
    run('(globalThis.asideNotes = null, playAside = list => (asideNotes = list, Promise.resolve()), 1)');
    const before = run('JSON.stringify([A, B, pos, rows.map(r => r.mute)])');
    $('mapCanvas').onclick({ target: $('mapCanvas'), clientX: spots[1].x + 3, clientY: spots[1].y });
    assert.ok(run('asideNotes.length') > 10);
    assert.match($('mapNow').textContent, /You hear the first \d+ letters/);
    assert.equal(run('JSON.stringify([A, B, pos, rows.map(r => r.mute)])'), before);
    // Back in another map the points are gone.
    run("($('mapKind').value = 'Dot plot', $('mapKind').onchange(), 1)");
    assert.equal(run('pointSpots.length'), 0)
});

test('a click on a map goes to that place, or compares those two rows', () => {
    const page = open("$('showMaps').click()"), { $, run } = page;
    page.give('AudioContext', FakeAudio);
    run("($('mapKind').value = 'Dot plot', $('mapKind').onchange(), 1)");
    const box = run('mapBox');
    $('mapCanvas').onclick({ target: $('mapCanvas'), clientX: box.x + box.w * 10.5 / 20, clientY: box.y + 5 });
    assert.equal(run('pos'), 10);
    run("($('mapKind').value = 'Similarity of rows', $('mapKind').onchange(), 1)");
    const b = run('mapBox');
    $('mapCanvas').onclick({ target: $('mapCanvas'), clientX: b.x + b.w * 2.5 / 3, clientY: b.y + b.h * .5 / 3 });
    assert.deepEqual([run('comparing()'), $('cmpA').value, $('cmpB').value, run('document.body.dataset.show'), run('view')], [true, '0', '2', 'maps', 'science'])
});

test('the wrapped alignment has the whole length, and a click goes to its column', () => {
    const { $, run } = open("$('layoutAs').value = 'Wrapped'; draw()");
    assert.deepEqual([$('wrapBox').hidden, $('gridBox').hidden], [false, true]);
    const w = run('wrapped');
    assert.ok(w.per % 10 === 0 || w.per >= 20);
    assert.equal(w.blocks[0], 0);
    $('wrap').onclick({ target: $('wrap'), clientX: w.left + w.z * 7.5, clientY: 30 });
    assert.equal(run('pos'), 7);
    // The musician and the other pictures keep the one line that moves along.
    run("(setView('music'), 1)");
    assert.equal($('gridBox').hidden, false);
    run("(setView('science'), $('layoutAs').value = 'One line', draw(), 1)");
    assert.equal($('wrapBox').hidden, true)
});

test('a very long alignment wraps only around the place that plays', () => {
    const { run } = open("$('type').value = 'DNA'; load(Array.from({ length: 30 }, (_, k) => '>r' + k + '\\n' + 'ACGT'.repeat(1500)).join('\\n')); $('layoutAs').value = 'Wrapped'; seek(3000)");
    const { blocks, per } = run('wrapped');
    assert.ok(blocks.length * per * 30 <= 45000);
    assert.ok(blocks[0] <= 3000 && blocks.at(-1) + per > 3000);
    assert.ok(blocks[0] > 0)
});

test('the track of helices and strands is there only with a structure', () => {
    const { $, run } = open();
    assert.equal($('foldTrack').hidden, true);
    run("(shapes = [{ name: 'x', chain: 'A', identity: 1, exposure: Array(20).fill(.5), ca: Array.from({ length: 20 }, (_, i) => [2.3 * Math.cos(i * 1.745), 2.3 * Math.sin(i * 1.745), 1.5 * i]), trust: Array(20).fill(null), plddt: false, atoms: '' }, null, null], refresh(), 1)");
    assert.equal($('foldTrack').hidden, false);
    assert.match($('foldTrack').getAttribute('aria-label'), /helix/i);
    run("($('foldOn').checked = false, draw(), 1)");
    assert.equal($('foldTrack').hidden, true)
});

test('a map without cells says why, and the page goes on', () => {
    const { $, run } = open("load('>one\\nMKTAYIAKQRQISFVKSHFS\\n>two\\n--------------------\\n>three\\nMQTAYIAKERQISFVKSHLL'); $('showMaps').click()");
    const choose = kind => run(`($('mapKind').value = '${kind}', $('mapKind').onchange(), 1)`);
    choose('Dot plot');
    assert.equal($('mapNote').textContent, 'One of these rows has no letters.');
    run('(seek(5), 1)');
    assert.equal(run('pos'), 5);
    // Structures of the two halves have no column in common.
    run("(load('>one\\nMKTAYIAKQR----------\\n>two\\n----------QISFVKSHFS'), globalThis.oneChain = n => ({ name: 'x', chain: 'A', identity: 1, exposure: Array(n).fill(.5), ca: Array.from({ length: n }, (_, i) => [3 * i, i % 2, 0]), trust: Array(n).fill(null), plddt: false, atoms: '' }), shapes = [oneChain(10), oneChain(10)], refresh(), 1)");
    choose('Distance difference');
    assert.equal($('mapNote').textContent, 'These two structures share no column.');
    assert.equal($('mapPng').disabled, true)
});

test('a structure map follows its settings, and is refused only for a row that is in it', () => {
    const { $, run } = open("globalThis.oneChain = n => ({ name: 'x', chain: 'A', identity: 1, exposure: Array(n).fill(.5), ca: Array.from({ length: n }, (_, i) => [3 * i, i % 2, 0]), trust: Array(n).fill(null), plddt: false, atoms: '' }); shapes = [oneChain(20), oneChain(19), null]; refresh(); $('showMaps').click()");
    const choose = kind => run(`($('mapKind').value = '${kind}', $('mapKind').onchange(), 1)`);
    choose('Distance difference');
    run("($('shapeFar').value = '10', draw(), 1)");
    assert.deepEqual(run('mapMade.ends'), ['10 Å closer', '10 Å farther apart']);
    run("(load('>one\\nMKTAYIAKQRQISFVKSHFS' + '-'.repeat(2030) + '\\n>two\\n' + 'A'.repeat(2050)), shapes = [oneChain(20), oneChain(2050)], refresh(), 1)");
    choose('Contact map');
    assert.match($('mapNote').textContent, /How close residues of one lie/);
    // The key runs from the background at 30 Å over the low color to the color of a contact.
    run("(globalThis.keyInks = [], rect = (g, color, x, y, w) => w === 1 && keyInks.push(color), drawMaps(), 1)");
    assert.deepEqual(run('[keyInks.length, keyInks[0], keyInks.at(-1)]'), run('[90, css(rgb(P.bg)), css(shapeRamp()[1])]'));
    const parts = color => color.match(/[\d.]+/g).map(Number);
    parts(run('keyInks[76]')).forEach((v, k) => near(v, parts(run('css(shapeRamp()[0])'))[k], 6))
});

test('pointing at a row in Rows as points compares nothing again', () => {
    const { run } = open("$('showMaps').click(); $('mapKind').value = 'Rows as points'; $('mapKind').onchange()");
    const said = run('sayPoint(0)');
    run("(SS.rowDistances = () => { throw Error('compared again') }, 1)");
    assert.equal(run('sayPoint(0)'), said);
    assert.match(said, /^one: closest to /)
});

test('one strand has one arrowhead, also across a gap', () => {
    const { $, run } = open("load('>one\\nMKTAY---IAKQRQISF\\n>two\\nMKTAYLAKQRQISFVKS')");
    run("(shapes = [{ name: 'x', chain: 'A', identity: 1, exposure: Array(14).fill(.5), ca: Array.from({ length: 14 }, (_, i) => [3.35 * i, 0, i % 2 ? .9 : -.9]), trust: Array(14).fill(null), plddt: false, atoms: '' }, null], refresh(), 1)");
    assert.match(run("solidOf(shapes[0], 'fold')"), /^C*E{10,}C*$/);
    run(`(globalThis.heads = 0, surface = () => [new Proxy({ measureText: () => ({ width: 0 }), lineTo(x, y) { heads += y === 19 } }, { get: (o, k) => o[k] ?? (() => {}) }), 800], drawFoldTrack(), 1)`);
    assert.equal($('foldTrack').hidden, false);
    assert.equal(run('heads'), 1)
});
