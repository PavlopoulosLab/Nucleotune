// Chords from motifs: every motif gets a short progression of its own, the same wherever it occurs.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/motifchords.js';
import { openStudio } from './helpers/studio.js';

const { SS } = globalThis;
// Degrees of the scale, from 0: I is 0, IV is 3, V is 4. The ring puts chords a fifth apart side by side.
const ringPlace = d => SS.MOTIF_RING.indexOf(d % 7),
    // The chords in the order they come, each once until it changes.
    runs = list => list.filter((x, i) => i === 0 || x !== list[i - 1]);

test('the strongest motif is at home, a motif like it a fifth away, and an unlike one farther', () => {
    const homes = SS.motifHomes(['GAGGVGKS', 'GAGGVGKT', 'WWPPHH']);
    assert.equal(homes[0], 0);
    assert.equal(Math.abs(ringPlace(homes[1]) - ringPlace(homes[0])), 1, 'a letter apart: neighbors');
    assert.ok(Math.abs(ringPlace(homes[2]) - ringPlace(homes[0])) >= 2, 'unrelated: farther');
    // Words inside one another are alike too.
    assert.ok(SS.motifLike('ACGT', 'TACGTA') && SS.motifLike('acgt', 'ACGA') && !SS.motifLike('ACGT', 'TTTT'))
});

test('every place of a motif plays the same progression, which closes on its home chord', () => {
    const motifs = [{ text: 'ACGTAC', places: [{ row: 0, columns: [2, 3, 4, 5, 6, 7] }, { row: 1, columns: [20, 21, 23, 24, 25, 26] }] }],
        map = SS.motifChordMap(motifs, [4]),
        first = [2, 3, 4, 5, 6, 7].map(i => map.get(i).degree),
        second = Array.from({ length: 7 }, (_, k) => map.get(20 + k).degree);
    // Four chords or more: home, the fourth above it, the fifth above it, home.
    assert.deepEqual(runs(first), [4, 0, 1, 4]);
    assert.equal(first.at(-1), 4);
    assert.deepEqual(runs(second), runs(first), 'the same progression, spread over a longer place');
    assert.equal(map.has(8), false);
    // A short motif: the fifth above, then home.
    assert.deepEqual([...SS.motifChordMap([{ text: 'GG', places: [{ row: 0, columns: [0, 1] }] }], [0]).values()].map(x => x.degree), [4, 0]);
    // Where two motifs overlap, the stronger one, listed first, keeps its chords.
    const both = SS.motifChordMap([motifs[0], { text: 'TTT', places: [{ row: 0, columns: [6, 7, 8] }] }], [0, 3]);
    assert.equal(both.get(7).motif, 0);
    assert.equal(both.get(8).motif, 1)
});

test('in the Studio the motifs found choose the chords where they lie, and the journey plays elsewhere', async () => {
    const { run, $ } = openStudio({ url: '?view=music' });
    run("$('type').value = 'DNA'; load('>a\\nGGATCCAAAATTTTGGGGCCCCAGATCTGGATCCAAAAGCGCGCATATATGGATCCAAAA\\n>b\\nGGATCCAAAATTTTGGGGCCCCAGATCTGGATCCAAAAGCGCGCATATATGGATCCAAAA', 'Two'); $('mode').value = 'Arranged'; refresh(); 1");
    const before = run('plan.map(p => p.name)');
    $('findMotifChords').click();
    assert.ok(run('motifFound.length') > 0, 'some motif is found');
    assert.match($('motifChordList').textContent, /GGATCCAAAA|GGATCC/);
    $('motifChords').checked = true;
    $('motifChords').onchange();
    const names = run('plan.map(p => p.name)'),
        top = run('motifFound[0].places.map(p => [Math.min(...p.columns), Math.max(...p.columns)])').filter(([a]) => a >= run('A'));
    assert.ok(top.length >= 2);
    const heard = top.map(([a, b]) => names.slice(a - run('A'), b - run('A') + 1).join(' '));
    assert.equal(new Set(heard).size, 1, 'every place sounds alike: ' + heard.join(' | '));
    assert.notDeepEqual(names, before);
    // Switched off, the chord journey is back.
    $('motifChords').checked = false;
    $('motifChords').onchange();
    assert.deepEqual(run('plan.map(p => p.name)'), before)
});

test('a repeat is one motif, not one for every letter it can be shifted by', () => {
    const { run, $ } = openStudio({ url: '?view=music' });
    run("$('type').value = 'DNA'; load('>a\\nACGTTGCAAGCTTGACATTTTACGTTGCAAGCTTGACAGGGGACGTTGCAAGCTTGACA', 'Repeat'); 1");
    $('findMotifChords').click();
    const found = run('motifFound.map(m => m.places.map(p => Math.min(...p.columns)).join())');
    assert.equal(new Set(found).size, found.length, found.join(' | '))
});

test('the motifs make a network of three layers: rows hold motifs, motifs play chords', async () => {
    await import('../js/core/motifnet.js');
    const net = SS.motifNetwork([{ name: 'HBB_HUMAN P68871', url: 'u' }, { name: 'Mouse' }, { name: 'C' }, { name: 'Empty' }], [
        { text: 'GGATCC', kind: 'Comes back', p: 1e-4, places: [{ row: 0, columns: [1, 2] }, { row: 0, columns: [9, 10] }, { row: 1, columns: [1, 2] }], chords: ['C', 'F', 'G', 'C'] },
        { text: 'C', kind: 'Known motif', places: [{ row: 2, columns: [4] }], chords: ['Am'] }
    ]);
    const layer = Object.fromEntries(net.nodes.map(n => [n.name, n.layer]));
    assert.deepEqual(net.nodes.filter(n => n.layer === 'Sequences').map(n => n.name), ['HBB_HUMAN P68871', 'Mouse', 'C'], 'a row with no motif is left out');
    assert.deepEqual(net.nodes.filter(n => n.layer === 'Chords').map(n => n.name), ['C (2)', 'F', 'G', 'Am'], 'a chord named like a row gets a name of its own');
    assert.equal(layer['Motif 1 · GGATCC'], 'Motifs');
    const edge = (s, t) => net.edges.find(e => e.source === s && e.target === t);
    assert.equal(edge('HBB_HUMAN P68871', 'Motif 1 · GGATCC').weight, 2, 'held twice');
    assert.equal(edge('Motif 1 · GGATCC', 'F').channel, 'plays');
    assert.equal(edge('F', 'G').channel, 'leads to');
    assert.equal(edge('G', 'C (2)').channel, 'leads to');
    const arena = SS.toArena3D(net);
    assert.deepEqual(Object.keys(arena).sort(), ['directed', 'edges', 'layout', 'nodes']);
    assert.ok(arena.edges.every(e => e.source_layer && e.target_layer && e.channel));
    assert.equal(arena.edges.find(e => e.target === 'F').source_layer, 'Motifs');
    assert.equal(arena.nodes.find(n => n.name === 'HBB_HUMAN P68871').url, 'u');
    assert.ok(arena.nodes.every(n => n.size >= 0.2 && n.size <= 5 && /^#[0-9a-f]{6}$/.test(n.color)));
    const norma = SS.toNorma(net, 'Test');
    assert.deepEqual(norma.groups.map(g => [g.name, g.members.length]), [['Sequences', 3], ['Motifs', 2], ['Chords', 4]]);
    assert.ok(norma.edges.every(e => e.type) && norma.nodes.every(n => n.id))
});

test('the Studio sends the motif network to Arena3D, and hands it to NORMA in the browser', async () => {
    const studio = openStudio({ url: '?view=music' }),
        { run, $, give, fire } = studio;
    run("$('type').value = 'DNA'; load('>a\\nGGATCCAAAATTTTGGGGCCCCAGATCTGGATCCAAAAGCGCGCATATATGGATCCAAAA\\n>b\\nGGATCCAAAATTTTGGGGCCCCAGATCTGGATCCAAAAGCGCGCATATATGGATCCAAAA', 'Two'); 1");
    assert.equal($('motifNet').hidden, true, 'nothing to send before motifs are found');
    $('findMotifChords').click();
    assert.equal($('motifNet').hidden, false);
    const tabs = [], sent = [];
    give('open', (url, target, features) => { const tab = { url, features, location: {}, closed: false, close() { this.closed = true }, postMessage: (m, origin) => sent.push([m, origin]) }; tabs.push(tab); return tab });
    give('removeEventListener', () => {});
    give('fetch', async (url, options) => {
        sent.push([url, JSON.parse(options.body)]);
        return { ok: true, status: 200, json: async () => ({ url: 'https://www.arena3d.org/?session=abc', nodes: 9, edges: 12, layers: 3 }) }
    });
    await $('toArena3D').onclick.call($('toArena3D'));
    const [url, body] = sent[0];
    assert.equal(url, 'https://www.arena3d.org/api/open');
    assert.deepEqual([...new Set(body.edges.flatMap(e => [e.source_layer, e.target_layer]))].sort(), ['Chords', 'Motifs', 'Sequences']);
    assert.equal(tabs[0].location.href, 'https://www.arena3d.org/?session=abc');
    assert.match($('motifNetNote').textContent, /Opened in Arena3D: 9 nodes/);
    // A failure says so, and closes the empty tab.
    give('fetch', async () => ({ ok: false, status: 503, json: async () => ({ detail: 'busy' }) }));
    await $('toArena3D').onclick.call($('toArena3D'));
    assert.equal(tabs[1].closed, true);
    assert.match($('motifNetNote').textContent, /Arena3D answered 503: busy/);
    // A link elsewhere is not followed.
    give('fetch', async () => ({ ok: true, status: 200, json: async () => ({ url: 'https://example.org/' }) }));
    await $('toArena3D').onclick.call($('toArena3D'));
    assert.equal(tabs[2].location.href, undefined);
    // NORMA: the network goes only to the tab that was opened, once it says it is ready.
    sent.length = 0;
    $('toNorma').onclick();
    const norma = tabs[3];
    assert.equal(norma.url, 'https://normaviz.org/norma.html');
    fire('message', { source: {}, origin: 'https://normaviz.org', data: { type: 'norma:ready' } });
    fire('message', { source: norma, origin: 'https://evil.example', data: { type: 'norma:ready' } });
    assert.equal(sent.length, 0);
    fire('message', { source: norma, origin: 'https://normaviz.org', data: { type: 'norma:ready' } });
    assert.equal(sent.length, 1);
    const [message, origin] = sent[0];
    assert.equal(origin, 'https://normaviz.org');
    assert.equal(message.type, 'norma:load');
    assert.deepEqual([...message.payload.groups.map(g => g.name)], ['Sequences', 'Motifs', 'Chords']);
    fire('message', { source: norma, origin: 'https://normaviz.org', data: { type: 'norma:loaded', ok: true } });
    assert.match($('motifNetNote').textContent, /Opened in NORMA/)
});
