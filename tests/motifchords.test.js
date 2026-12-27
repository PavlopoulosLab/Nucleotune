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
