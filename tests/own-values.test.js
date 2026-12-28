// Values of one's own: read from a table, placed on the columns, and heard as pitch, loudness, length, instrument, place and roughness.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import '../js/core/alignment.js';
import '../js/core/annotations.js';
import '../js/core/owntracks.js';
const { SS } = globalThis;

test('a table of values is read with commas, semicolons or tabs, with or without a heading', () => {
    const a = SS.readValues('position,disorder,"my score"\n1,0.5,3\n2,NA,4\n4,-1e-1,\n');
    assert.deepEqual(a.tracks.map(t => t.name), ['disorder', 'my score']);
    assert.deepEqual(a.tracks[0].at, [[1, .5], [4, -.1]]);
    assert.deepEqual(a.tracks[1].at, [[1, 3], [2, 4]]);
    assert.deepEqual(SS.readValues('1;0,5\n2;1,5').tracks[0].at, [[1, .5], [2, 1.5]], 'a decimal comma where semicolons divide');
    assert.deepEqual(SS.readValues('0.1\n0.9\n0.4').tracks[0].at, [[1, .1], [2, .9], [3, .4]], 'one column counts from 1');
    assert.deepEqual(SS.readValues('score\n0.1\n0.9').tracks[0], { name: 'score', at: [[1, .1], [2, .9]] });
    assert.equal(SS.readValues('pos\tx\n1\t2\nfoo\tbar').skipped, 1);
    assert.throws(() => SS.readValues('a,b\nc,d'), /no numbers/i)
});

test('positions count alignment columns or the letters of a row, and what is outside is counted', () => {
    const track = { name: 'x', at: [[1, 5], [3, 7], [9, 1]] };
    assert.deepEqual(SS.placeValues(track, 5), { values: [5, null, 7, null, null], outside: 1 });
    assert.deepEqual(SS.placeValues(track, 6, '-A-CD-'), { values: [null, 5, null, null, 7, null], outside: 1 })
});

test('a sliding window gives the mean of the values around each column', () => {
    assert.deepEqual(SS.slide([1, 2, 3, null, 5], 3), [1.5, 2, 2.5, 4, 5]);
    assert.deepEqual(SS.slide([1, null], 1), [1, null])
});

const open = () => {
    const page = openStudio({ url: '?lib=0&view=science&mode=Direct' }), { run, $ } = page;
    page.set = (id, value) => ($(id).value = value, run("refresh(); 1"));
    page.note = i => run(`events().find(e => e.src === 'Row 1' && e.i === ${i})`);
    return page
};
const TABLE = 'position,up,half\n' + Array.from({ length: 60 }, (_, i) => i + 1 + ',' + (i + 1) + ',' + (i < 30 ? 0 : 1)).join('\n');

test('each value can be heard as pitch, loudness, length, instrument, place and roughness', () => {
    const page = open(), { run, $, set, note } = page;
    run(`addValues(${JSON.stringify(TABLE)}, 'my.csv'); 1`);
    assert.equal(run('ownTracks.length'), 2);
    const plain = [note(2), note(50)];
    set('ownPitch', '0');
    assert.ok(note(2).p < note(20).p && note(20).p < note(50).p);
    assert.ok(run(`scales[val('scale')].map(s => (s + names.indexOf(val('key'))) % 12).includes(${note(20).p % 12})`), 'on the notes of the palette');
    set('ownPitch', '');
    assert.equal(note(2).p, plain[0].p);
    set('ownLoud', '1');
    assert.ok(note(50).v > 1.5 * note(2).v);
    set('ownTurn', 'High values low');
    assert.ok(note(2).v > 1.5 * note(50).v);
    set('ownTurn', 'High values high');
    set('ownLong', '1');
    assert.ok(note(50).l > 2 * note(2).l);
    set('ownPan', '0');
    assert.ok(note(2).pan < -.8 && note(50).pan > .5);
    set('ownRough', '0');
    assert.ok((note(2).rough ?? 0) < .1 && note(50).rough > .7);
    set('ownVoice', '1');
    assert.notEqual(note(2).sound, note(50).sound);
    run("setView('music'); 1");
    assert.equal(run("val('mode')"), 'Arranged', 'the band of the musician goes its own way')
});

test('values belong to one row when they count its letters, and can color the letters', () => {
    const page = open(), { run, $, set, note } = page;
    $('ownFor').value = '1';
    run(`addValues(${JSON.stringify(TABLE)}, 'my.csv'); 1`);
    const before = note(20).p;
    set('ownPitch', '0');
    assert.equal(note(20).p, before);
    assert.equal(run('ownTracks[0].row'), 1);
    set('ownColor', '0');
    assert.notEqual(run("colorOf(rows[1].seq[10], 10, false, 1)"), run("colorOf(rows[1].seq[50], 50, false, 1)"));
    assert.equal(run("colorOf(rows[0].seq[10], 10, false, 0)"), run("colorOf(rows[0].seq[10], 10)"));
    const saved = run('sessionText()');
    run("load('>a\\nACDEFGH', 'x'); 1");
    assert.equal(run('ownTracks.length'), 0);
    run('openSession(' + JSON.stringify(saved) + '); 1');
    assert.deepEqual([run('ownTracks.length'), $('ownPitch').value], [2, '0']);
    const bad = JSON.parse(saved);
    bad.ownTracks = [{ name: 3, values: 'x' }, { name: 'ok', row: 99, values: [1, 'x', 2] }];
    run('openSession(' + JSON.stringify(JSON.stringify(bad)) + '); 1');
    assert.deepEqual(run('ownTracks.map(t => [t.name, t.row, t.values.slice(0, 3)])'), [['ok', -1, [1, null, 2]]]);
    run('ACTIONS.dropValues(0); 1');
    assert.equal(run('ownTracks.length'), 0)
});

test('the overview and Find regions use one span and one share', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science' }), count = () => run('conservedRuns().length'), listed = () => run("($('regionType').selectedIndex = 1, findRuns(), regionsList.length)");
    const usual = count();
    assert.equal(usual, listed());
    $('fraction').value = 60;
    $('minSpan').value = 3;
    $('fraction').onchange?.();
    run('refresh(); 1');
    assert.ok(count() > usual);
    assert.equal(count(), listed());
    assert.match($('glideList').innerHTML, /3 or more columns where at least 60%/)
});
