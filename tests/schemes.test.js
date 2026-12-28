// The search for note mappings that score high in the sound forecast.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/mapsearch.js';
import '../js/core/forecast.js';
import '../js/core/properties.js';
import '../js/core/fitschemes.js';
import '../js/core/circle.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS,
    last = it => { let x, n = 0; for (;;) { const { value, done } = it.next(); if (done) return { ...value, steps: n }; x = value; n++ } },
    sorted = m => Object.values(m).sort((a, b) => a - b),
    // Ends the search as a visitor can, with the button, once the first palettes have been tuned.
    search = async page => {
        page.give('setTimeout', setTimeout);
        page.$('findNotes').click();
        for (let i = 0; i < 9000 && page.run('!!searching'); i++) {
            await new Promise(r => setTimeout(r, 1));
            if (page.run('searching?.trials > 150 && !searching.enough')) page.$('findNotes').click()
        }
    },
    score = page => +/>(\d+)</.exec(page.$('forecast').innerHTML)[1];

test('swapping notes finds the best order, and no letter loses its own note', () => {
    // The best order here is a known one: every letter as close as possible to its target.
    const target = { A: 72, B: 60, C: 67, D: 64, E: 62 },
        start = { A: 60, B: 62, C: 64, D: 67, E: 72 },
        end = last(SS.tuneMap(start, m => -Object.keys(m).reduce((s, x) => s + Math.abs(m[x] - target[x]), 0)));
    assert.deepEqual(end.map, target);
    assert.ok(end.score === 0);
    assert.deepEqual(start, { A: 60, B: 62, C: 64, D: 67, E: 72 }, 'the start is left alone');
    assert.ok(end.steps > 5)
});

test('the search is steered even where the score has no room to fall', () => {
    const wide = n => SS.forecast([48, 48 + n, 48, 48 + n, 48].map((p, i) => ({ at: i, l: 1, p, v: 1, part: 'a' })));
    assert.equal(wide(24).levels.melody, 0);
    assert.equal(wide(10).levels.melody, 0);
    assert.ok(wide(10).slope > wide(24).slope)
});

test('letters set to rest stay silent, and mappings that cannot be scored are passed over', () => {
    const end = last(SS.tuneMap({ A: 60, B: -1, C: 64 }, m => m.A === 64 ? null : 1));
    assert.deepEqual(end.map, { A: 60, B: -1, C: 64 })
});

for (const url of ['?lib=0&view=science&mode=Direct', '?lib=0&view=music', '?lib=0&view=music&mode=Direct'])
    test('the search raises the forecast and recommends several schemes: ' + url, async () => {
        const page = openStudio({ url }), { run, $ } = page, before = score(page);
        await search(page);
        const list = run('schemes.list.map(s => [s.scale, s.order, s.f.score, s.map])');
        assert.ok(score(page) >= before, before + ' then ' + score(page));
        assert.ok(list.length >= 4, list.length + ' schemes');
        assert.equal(new Set(list.map(s => JSON.stringify(s[3]))).size, list.length, 'all different');
        assert.equal(score(page), Math.max(before, ...list.map(s => s[2])), 'the best one is in use');
        assert.deepEqual(list.map(s => s[2]), list.map(s => s[2]).sort((a, b) => b - a), 'best first');
        for (const s of list) assert.equal(new Set(Object.values(s[3])).size, Object.keys(s[3]).length, 'each letter has a note of its own');
        assert.match($('schemes').textContent, new RegExp('from ' + before + ' to|already'));
    });

test('one scheme follows a property of the letters without any swap', async () => {
    const page = openStudio({ url: '?lib=0&view=science&mode=Direct' });
    await search(page);
    const plain = page.run("schemes.list.filter(s => !s.moved && s.order !== 'Alphabetical').length");
    assert.ok(plain >= 1);
    assert.match(page.$('schemes').textContent, /water affinity|residue size/i)
});

test('the schemes are real alternatives, not modes of one scale', async () => {
    const page = openStudio({ url: '?lib=0&view=science&mode=Direct' });
    await search(page);
    const tuned = page.run('schemes.list.filter(s => !s.about).map(s => family(s.scale))');
    assert.ok(tuned.length >= 4);
    assert.equal(new Set(tuned).size, tuned.length);
    assert.equal(page.run("family('Dorian') === family('Minor')"), true);
    assert.equal(page.run("family('Major') === family('Minor')"), false, 'major and minor chords differ');
    assert.equal(page.run("family('Major') === family('Major pentatonic')"), false)
});

test('proteins get a balanced scheme: smoother than a property order, closer to biology than the best score', async () => {
    const page = openStudio({ url: '?lib=0&view=science&mode=Direct' }), { run } = page;
    run("($('from').value = 1, $('to').value = 30, range(), 1)");
    page.give('setTimeout', setTimeout);
    page.$('findNotes').click();
    for (let i = 0; i < 9000 && run('!!searching'); i++) {
        await new Promise(r => setTimeout(r, 1));
        if (run('searching?.balanced && !searching.enough')) page.$('findNotes').click()
    }
    const [best, both, plain] = run("[schemes.list[0], schemes.list.find(s => s.about === 'balance'), schemes.list.find(s => s.about === 'order')].map(s => [s.f.slope, s.fit])");
    assert.ok(both[1] > best[1] + .2, 'fit ' + both[1] + ' against ' + best[1]);
    assert.ok(both[0] > plain[0], 'sound ' + both[0] + ' against ' + plain[0])
});

test('Arranged moves notes to its chords, so nothing is said there about similar amino acids', async () => {
    const page = openStudio({ url: '?lib=0&view=music' });
    await search(page);
    assert.doesNotMatch(page.$('schemes').textContent, /similar/i);
    assert.equal(page.run("schemes.list.some(s => s.about === 'balance')"), false)
});

test('another scheme can be used, and the earlier notes come back exactly', async () => {
    const page = openStudio({ url: '?lib=0&view=science&mode=Direct' }), { run } = page;
    run('(map.A = 61, refresh(), 1)');
    const before = run('[map, val("scale"), val("mapBy"), events()]');
    await search(page);
    run('(play = async () => { globalThis.heard = pos }, 1)');
    run('(ACTIONS.scheme(2), 1)');
    assert.deepEqual(run('map'), run('schemes.list[2].map'));
    assert.equal(run("val('scale')"), run('schemes.list[2].scale'));
    assert.equal(run('heard'), run('A'));
    run("(ACTIONS.scheme('before'), 1)");
    assert.deepEqual(run('[map, val("scale"), val("mapBy"), events()]'), before)
});

test('a change during the search ends it and nothing is overwritten', async () => {
    const page = openStudio({ url: '?lib=0&view=science&mode=Direct' }), { run, $ } = page;
    page.give('setTimeout', setTimeout);
    $('findNotes').click();
    assert.equal(run('!!searching'), true);
    await new Promise(r => setTimeout(r, 2));
    run("($('scale').value = 'Whole tone', remap(), refresh(), 1)");
    const now = run('[map, val("scale"), events()]');
    await new Promise(r => setTimeout(r, 60));
    assert.equal(run('!!searching'), false);
    assert.deepEqual(run('[map, val("scale"), events()]'), now)
});

test('the search is off where the notes do not come from the letters', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science&mode=Entropy' });
    assert.equal($('findNotes').disabled, true);
    run("($('mode').value = 'Direct', refresh(), 1)");
    assert.equal($('findNotes').disabled, false)
});

test('the list says when it is out of date, and goes with its sequence', async () => {
    const page = openStudio({ url: '?lib=0&view=science&mode=Direct' }), { run, $ } = page;
    await search(page);
    assert.doesNotMatch($('schemes').textContent, /search again/i);
    run("(chooseRows([0, 1]), 1)");
    assert.match($('schemes').textContent, /search again/i);
    run('(pick(1), 1)');
    assert.equal($('schemes').innerHTML, '')
});

test('DNA works too', async () => {
    const page = openStudio({ url: '?view=music&mode=Direct' }), { run } = page;
    run("($('type').value = 'DNA', load('>a\\nACGTTGCAACGGTTCATGCA\\n>b\\nACGATGCAACGCTTCATGGA'), preset(13), 1)");
    const before = score(page);
    await search(page);
    assert.ok(score(page) >= before);
    assert.ok(run('schemes.list.length') >= 3)
});

// The circle of fifths: C G D A E B F# C# G# D# A# F.
test('steps on the circle of fifths go the short way round, whatever the octave', () => {
    assert.deepEqual([0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5].map(p => SS.fifthsApart(60, 60 + p)), [0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1]);
    assert.equal(SS.fifthsApart(48, 79), 1);
    assert.equal(SS.fifthsApart(79, 48), 1)
});

test('chord moves are counted around the loop, and a chord that stays is no move', () => {
    assert.equal(SS.closeMoves([0, 5, 0, 7]), 1, 'C F C G and back to C');
    assert.equal(SS.closeMoves([0, 7, 9, 5]), .5, 'C G Am F');
    assert.equal(SS.closeMoves([0, 5, 7, 0]), 2 / 3, 'the last C and the first are one chord');
    assert.equal(SS.closeMoves([0, 0, 0]), null)
});

test('the harmonic fit rewards similar amino acids for being neighbors on the circle, not in pitch', () => {
    const letters = [...'ARNDCQEGHILKMFPSTWYV'],
        pitch = Object.fromEntries(letters.map((x, i) => [x, 48 + i])),
        lifted = { ...pitch, A: pitch.A + 24, W: pitch.W + 12 },
        fit = m => SS.proteinFit(m, { shuffles: 0, circle: true }).fit;
    assert.equal(fit(pitch), fit(lifted), 'octaves do not count');
    assert.notEqual(SS.proteinFit(pitch, { shuffles: 0 }).fit, SS.proteinFit(lifted, { shuffles: 0 }).fit);
    // I, L, V and M together, D, E, N and Q together, far apart on the circle.
    const near = { I: 60, V: 67, L: 72, M: 62, D: 66, E: 61, N: 78, Q: 68 },
        mixed = { I: 60, V: 66, L: 67, M: 61, D: 62, E: 68, N: 69, Q: 63 };
    assert.ok(fit(near) > .7 && fit(mixed) < .2, fit(near) + ' and ' + fit(mixed))
});

test('proteins get a scheme where similar amino acids are close in harmony', async () => {
    const page = openStudio({ url: '?lib=0&view=science&mode=Direct' }), { run } = page;
    run("($('from').value = 1, $('to').value = 30, range(), 1)");
    await search(page);
    const list = run("schemes.list.map(s => [s.about ?? '', s.circle, s.f.score, new Set(Object.values(s.map)).size, Object.keys(s.map).length])"),
        circle = list.find(s => s[0] === 'circle');
    assert.ok(circle, 'it is in the list');
    assert.ok(circle[1] > .4, 'harmonic fit ' + circle[1]);
    for (const s of list) if (s !== circle) assert.ok(circle[1] > s[1] + .2, s.join());
    assert.equal(circle[3], circle[4], 'each letter has a note of its own');
    assert.match(page.$('schemes').textContent, /circle of fifths/i)
});

test('in Arranged the schemes bring chords that move, and Go back returns the old ones', async () => {
    const page = openStudio({ url: '?lib=0&view=music' }), { run, $ } = page,
        before = run("[val('prog'), val('scale'), map]");
    await search(page);
    const progs = run('schemes.list.map(s => s.prog)');
    assert.ok(progs.every(p => p && p !== 'Drone'), progs.join());
    assert.ok(new Set(progs).size >= 3, 'different chords to choose from: ' + progs.join());
    assert.doesNotMatch($('schemes').textContent, /search again/i, 'the chords it brought are no outside change');
    // What the table promises is what then plays.
    run('(play = async () => {}, ACTIONS.scheme(1), 1)');
    assert.equal(run("val('prog')"), progs[1]);
    assert.equal(run('SS.forecast(forecastNotes()).score'), run('schemes.list[1].f.score'));
    assert.ok($('schemes').textContent.includes(run("journeyChords(val('scale'), val('prog')).map(c => c.name)[0]")));
    run("(ACTIONS.scheme('before'), 1)");
    assert.deepEqual(run("[val('prog'), val('scale'), map]"), before);
    run("($('density').value = 40, refresh(), 1)");
    assert.match($('schemes').textContent, /search again/i)
});

test('a drone that was chosen stays, and outside Arranged the chords are left alone', async () => {
    const drone = openStudio({ url: '?lib=0&view=music' });
    drone.run("($('prog').value = 'Drone', refresh(), 1)");
    await search(drone);
    assert.equal(drone.run("schemes.list.every(s => s.prog === 'Drone')"), true);
    const direct = openStudio({ url: '?lib=0&view=music&mode=Direct' }), chords = direct.run("val('prog')");
    await search(direct);
    assert.equal(direct.run("val('prog')"), chords)
});

test('when nothing sounds, the search says so instead of praising the notes', async () => {
    const page = openStudio({ url: '?lib=0' });
    // With only drums there is sound, but no notes.
    for (const quiet of ['r.mute = true', "(r.mute = false, r.sound = 'Drums')"]) {
        page.run(`$('mode').value = 'Direct'; rows.forEach(r => ${quiet}); refresh(); 1`);
        await search(page);
        assert.match(page.$('schemes').textContent, /No letter sounds as a note with these settings/);
        assert.doesNotMatch(page.$('schemes').textContent, /score as high/)
    }
});
