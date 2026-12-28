// A note of its own for the gap, and a length and an octave for every letter.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/validate.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS,
    // Row 1 has a gap of three inside, row 2 one letter missing at each end.
    TEXT = '>one\nAC---GTA\n>two\n-CTTTGT-',
    open = (extra = '') => {
        const page = openStudio();
        page.run(`$('type').value = 'DNA'; load(${JSON.stringify(TEXT)}); setView('science'); $('mode').value = 'Direct'; $('human').value = 0; $('swing').value = 0; $('breath').value = 0; ${extra}; refresh(); 1`);
        return page
    },
    // [column, length in columns, pitch] of the notes of a row.
    notes = (page, row) => page.run(`plan.flatMap(x => x.a).filter(e => e.src === 'Row ${row}').map(e => [e.i, +(e.l / timing().dt / (num('sustain') / 100)).toFixed(3), e.p])`),
    set = values => Object.entries(values).map(([k, v]) => `$('${k}').value = ${JSON.stringify(v)}`).join(';');

test('a gap is silent until it is given a note', () => {
    const page = open();
    assert.equal(page.$('gapNote').value, 'Silent');
    assert.deepEqual(notes(page, 1).map(x => x[0]), [0, 1, 5, 6, 7])
});

test('each column of a gap can play a note, or the whole gap one long note', () => {
    const page = open(set({ gapNote: 'C3', gapLong: '×½' }));
    assert.deepEqual(notes(page, 1).filter(x => x[0] > 1 && x[0] < 5), [[2, .5, 48], [3, .5, 48], [4, .5, 48]]);
    page.run(`${set({ gapLong: 'The whole gap' })}; refresh(); 1`);
    const held = notes(page, 1).filter(x => x[0] > 1 && x[0] < 5);
    assert.equal(held.length, 1);
    assert.equal(held[0][0], 2);
    assert.ok(page.run("(e => Math.abs(e.l - 3 * timing().dt) < 1e-9)(plan[2].a.find(e => e.src === 'Row 1'))"));
    // A range that starts inside the gap starts the note there, and one that ends inside it ends it there.
    page.run("$('from').value = 4; $('to').value = 4; range(); 1");
    assert.ok(page.run("(e => e && Math.abs(e.l - timing().dt) < 1e-9)(plan[0].a.find(e => e.src === 'Row 1'))"))
});

test('what is missing before the first and after the last letter stays silent unless asked for', () => {
    const page = open(set({ gapNote: 'C3' }));
    assert.deepEqual(notes(page, 2).map(x => x[0]), [1, 2, 3, 4, 5, 6]);
    page.run(`${set({ gapEnds: 'Like other gaps' })}; refresh(); 1`);
    assert.deepEqual(notes(page, 2).map(x => x[0]), [0, 1, 2, 3, 4, 5, 6, 7])
});

test('the gap can have an instrument and a loudness of its own', () => {
    const page = open(set({ gapNote: 'C3', gapSound: 'Flute', gapLoud: 50 })),
        at = i => page.run(`plan[${i}].a.find(e => e.src === 'Row 1')`);
    assert.equal(at(2).sound, 'Flute');
    assert.notEqual(at(1).sound, 'Flute');
    assert.ok(Math.abs(at(2).v / at(1).v - .5) < 1e-9);
    page.run("rows[0].octave = 1; refresh(); 1");
    assert.equal(at(2).p, 60, 'the octave of the row counts for the gap as well')
});

test('Differences plays a gap only where the reference has a letter, and Arranged holds a whole gap', () => {
    const page = open(set({ gapNote: 'C3', gapEnds: 'Like other gaps', mode: 'Differences' }));
    assert.deepEqual(notes(page, 1), [], 'the reference never differs from itself');
    assert.ok(notes(page, 2).some(x => x[0] === 0) && notes(page, 2).some(x => x[0] === 7));
    page.run(`${set({ mode: 'Arranged', gapLong: 'The whole gap', form: 'Rows only' })}; refresh(); 1`);
    assert.equal(notes(page, 1).filter(x => x[0] > 1 && x[0] < 5).length, 1)
});

test('each letter has a length of its own', () => {
    const page = open(),
        { $, run } = page,
        choice = $('map').querySelectorAll('select').find(s => s.dataset.long === 'A');
    assert.ok(choice);
    page.give('LONGER', choice);
    choice.value = '2';
    page.run('document.dispatchEvent({ type: "change", target: LONGER }); 1');
    assert.deepEqual(notes(page, 1).map(x => x[1]), [2, 1, 1, 1, 2]);
    assert.equal(run('lengths.A'), 2);
    // A length of 1 is the usual one and is not kept.
    choice.value = '1';
    page.run('document.dispatchEvent({ type: "change", target: LONGER }); 1');
    assert.equal(run('Object.keys(lengths).length'), 0);
    run("lengths = { A: 2 }; load('>x\\nACGT'); 1");
    assert.equal(run('Object.keys(lengths).length'), 0, 'other sequences start afresh')
});

test('two buttons move a letter by an octave and stop at the ends', () => {
    const page = open(),
        { $, run } = page,
        was = run('map.A'),
        press = name => {
            page.give('PRESSED', $('map').querySelectorAll('button').find(b => b.getAttribute('aria-label') === name));
            run('document.dispatchEvent({ type: "click", detail: 1, target: PRESSED }); 1')
        };
    press('A one octave higher');
    assert.equal(run('map.A'), was + 12);
    press('A one octave lower');
    press('A one octave lower');
    assert.equal(run('map.A'), was - 12);
    for (let i = 0; i < 20; i++) press('A one octave lower');
    assert.ok(run('map.A') >= 24);
    run("map.A = -1; renderMap(); 1");
    press('A one octave higher');
    assert.equal(run('map.A'), -1, 'a rest has no octave')
});

test('lengths and gap notes stay with sessions, undo and share links', () => {
    const page = open(set({ gapNote: 'E4', gapLong: '×2' })),
        { run, $ } = page;
    run('remember(); 1');
    run('lengths = { C: 0.5 }; refresh(); remember(); 1');
    const saved = run('sessionText()');
    $('undo').onclick();
    assert.equal(run('lengths.C'), undefined);
    assert.match($('redo').title, /Note map/);
    $('redo').onclick();
    assert.equal(run('lengths.C'), .5);
    page.give('SAVED', saved);
    run("load('>x\\nACGT'); $('gapNote').value = 'Silent'; openSession(SAVED); 1");
    assert.deepEqual([run('lengths.C'), $('gapNote').value, $('gapLong').value], [.5, 'E4', '×2']);
    const state = JSON.stringify(run('shrink(collectState())'));
    assert.match(state, /"long":\{"C":0\.5\}/);
    run(`pick(0); applyState(JSON.parse(${JSON.stringify(state)})); 1`);
    assert.deepEqual([$('gapNote').value, $('gapLong').value], ['E4', '×2'])
});

test('lengths from a file are checked', () => {
    assert.deepEqual(SS.safeLengths({ A: 2, C: .25 }), { A: 2, C: .25 });
    assert.deepEqual(SS.safeLengths({ A: 99, b: 2, __proto__: { C: 2 }, D: '2', E: 1, F: -1 }), {});
    for (const x of [null, 5, 'x', [2]]) assert.deepEqual(SS.safeLengths(x), {})
});

test('uncertain letters can share one note, instrument, loudness and length, or be silent', () => {
    const page = openStudio(),
        { run } = page,
        at = i => run(`plan[${i}].a.find(e => e.src === 'Row 1')`),
        change = values => run(`${set(values)}; refresh(); 1`);
    run(`$('type').value = 'Protein'; load('>a\\nMXKB\\n>b\\nMAKD'); setView('science'); $('human').value = 0; $('swing').value = 0; $('breath').value = 0; refresh(); 1`);
    assert.equal(at(1).p, run('map.X'), 'as in the note map to begin with');
    const usual = at(0);
    change({ unsureNote: 'C2', unsureSound: 'Flute', unsureLoud: 40, unsureLong: '×2' });
    assert.deepEqual([at(1).p, at(3).p, at(1).sound], [36, 36, 'Flute']);
    assert.ok(Math.abs(at(1).l / usual.l - 2) < 1e-9 && Math.abs(at(1).v / usual.v - .4) < 1e-9);
    assert.deepEqual(at(0), usual, 'the other letters stay as they are');
    change({ unsureNote: 'Silent' });
    assert.deepEqual([!!at(0), !!at(1), !!at(2), !!at(3)], [true, false, true, false]);
    // In DNA it is N and its like. The consensus follows the same rule.
    run(`$('type').value = 'DNA'; load('>a\\nANGR\\n>b\\nANGR'); 1`);
    assert.deepEqual([!!at(0), !!at(1), !!at(2), !!at(3)], [true, false, true, false]);
    change({ mode: 'Consensus' });
    assert.deepEqual(run('plan.map(x => x.a.length)'), [1, 0, 1, 0]);
    change({ unsureNote: 'C2' });
    assert.equal(run('plan[1].a[0].p'), 36)
});

test('a link that says nothing about gaps leaves them silent', () => {
    const page = open(set({ gapNote: 'C3', gapLong: '×2', unsureNote: 'Silent', unsureLoud: 30 }));
    page.run("applyState({ v: 3, style: styles[0][0], view: 'music', s: { t: 'lib', i: 0 }, c: {} }); 1");
    assert.deepEqual(['gapNote', 'gapLong', 'unsureNote', 'unsureLoud'].map(id => page.$(id).value), ['Silent', '×1', 'The note of each letter', '100']);
    const kept = open(set({ gapNote: 'C3' })),
        old = JSON.parse(kept.run('sessionText()'));
    for (const k of ['gapNote', 'gapLong', 'gapSound', 'gapLoud', 'gapEnds']) delete old.settings[k];
    delete old.lengths;
    kept.give('OLD', JSON.stringify(old));
    kept.run('openSession(OLD); 1');
    assert.equal(kept.$('gapNote').value, 'Silent')
});
