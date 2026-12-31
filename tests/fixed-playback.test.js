// Found in the review of 30 December 2026: recordings, chords and comparisons that went wrong on the way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)) },
    music = () => openStudio({ url: '?view=music&lib=0', agreed: true });

test('a recorded track alone at level 0 is silent and breaks nothing', () => {
    const { run } = music();
    run("(take = [{ at: 2, length: 1, p: 60, v: .8, sound: 'Piano' }], refresh(), setTrack(0, 'solo', true), setTrack(0, 'level', 0), 1)");
    assert.equal(run('events().length'), 0);
    run("($('tempo').value = '90', $('tempo').onchange(), 1)");
    const saved = run('sessionText()'), other = openStudio({ agreed: true });
    other.run(`(openSession(${JSON.stringify(saved)}), 1)`);
    assert.equal(other.run('take.length'), 1);
    assert.equal(run("SS.forecast([{ at: 0, l: 1, p: 60, v: 0, part: 'x' }])"), null)
});

test('a box of an imported tune leaves the recorded tracks alone', () => {
    const { run } = music();
    const before = run('JSON.stringify(takeTracks)');
    run("(document.dispatchEvent({ type: 'change', target: { dataset: { track: '0' }, type: 'checkbox', checked: false } }), 1)");
    assert.equal(run('JSON.stringify(takeTracks)'), before)
});

test('comparing groups goes on when something else changes', async () => {
    const page = openStudio({ url: '?view=stats&lib=0', agreed: true }), { run } = page;
    run("(load('>a\\nMKTAYIAKQR\\n>b\\nMKTAYLAKQR\\n>c\\nMKSWYIAEQR\\n>d\\nMKSWYLAEQR', 'x'), tab(4), 1)");
    assert.equal(run('groupsReady()'), true);
    run("(inPieces = async (n, each, say, on) => { say(.5); $('tempo').value = '101'; $('tempo').onchange(); if (!on()) return false; for (let k = 0; k < n; k++) each(k); return on() }, 1)");
    await page.wait('compareGroups()');
    assert.equal(run('!!split'), true);
    assert.doesNotMatch(run("$('splitNote').textContent"), /changed/)
});

test('a held key has the columns that passed, also when the tempo changes under it', async () => {
    const lengths = [];
    for (const change of [false, true]) {
        const page = music(), made = [], { run } = page;
        page.give('AudioContext', class extends FakeAudio { constructor(...a) { super(...a); this.state = 'running'; made.push(this) } });
        page.give('setInterval', f => (page.tick = f, 1));
        run("(light = () => {}, $('human').value = '0', $('swing').value = '0', $('tempo').value = '60', $('tempo').onchange(), $('takeRecord').onclick(), 1)");
        await settle();
        const start = run('start'), dt = run('timing().dt'),
            to = end => { for (let t = made[0].currentTime; t <= end; t += .02) { made[0].currentTime = t; page.tick() } };
        to(start + dt * 4);
        run('(holdKey(60), 1)');
        await settle();
        to(start + dt * 8);
        if (change) { run("($('tempo').value = '240', $('tempo').onchange(), 1)"); await settle() }
        run('(letKey(60), stop(), 1)');
        await settle();
        lengths.push(run('take[0]?.length'))
    }
    assert.ok(Math.abs(lengths[0] - lengths[1]) < .3, lengths.join(' '))
});

test('a chord is named as it sounds, and its name reads back to the same notes', () => {
    const { run } = music();
    for (const scale of run('Object.keys(scales)')) {
        run(`($('scale').value = ${JSON.stringify(scale)}, $('key').value = 'C', 1)`);
        const wrong = run(`(() => { const di = chordSteps(val('scale')), at = x => di[x % 7] + 12 * Math.floor(x / 7);
            return di.flatMap((_, y) => { const name = names[at(y) % 12] + chordKind(at(y + 2) - at(y), at(y + 4) - at(y)), read = SS.readChords(name).chords[0]?.steps;
                return read && read[1] === at(y + 2) - at(y) && read[2] === at(y + 4) - at(y) ? [] : [name] }) })()`);
        assert.deepEqual(wrong, [], scale)
    }
});

test('the palette in use has the score of the notes in use', () => {
    const { run } = music();
    run("($('mode').value = 'Direct', $('mode').onchange(), Object.keys(map).forEach((k, i) => map[k] = 60 + i % 12), refresh(), globalThis.rowsSeen = [], globalThis.f0 = SS.forecast, SS.forecast = x => { const f = f0(x); rowsSeen.push(f.score); return f }, 1)");
    const now = run('f0(forecastNotes()).score'), at = run("$('scale').selectedIndex");
    run('(comparePalettes(), 1)');
    assert.equal(run('rowsSeen')[at], now)
});

test('settings that change the notes are not listed as unused', () => {
    const { run } = music(),
        idle = () => run('unusedParameters().map(p => p.id)');
    run("($('mode').value = 'Entropy', $('mode').onchange(), $('refTone').selectedIndex = 1, $('key').value = 'D', refresh(), 1)");
    const notes = () => run("events().filter(e => e.src === 'Reference').map(e => e.p).join()"), before = notes();
    assert.ok(!idle().includes('key'));
    run("($('key').value = 'F', refresh(), 1)");
    assert.notEqual(notes(), before);
    run("($('refTone').selectedIndex = 0, refresh(), 1)");
    assert.ok(idle().includes('key'))
});

test('the first bar of Build & resolve opens with the first two rows that are heard', () => {
    const { run } = music();
    run("(preset(11), $('mode').value = 'Arranged', $('form').value = 'Build & resolve', $('random').value = '0', refresh(), 1)");
    const first = () => run("Math.min(...events().filter(e => /^Row/.test(e.src)).map(e => e.i))");
    run('(chooseRows([2]), 1)');
    assert.ok(first() < run('timing().ticks'), String(first()))
});
