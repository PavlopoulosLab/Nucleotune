// Choosing which rows of an alignment are heard, and examples of a single sequence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const open = () => openStudio({ url: '?lib=0&view=science&mode=Direct' }),
    heard = "[...new Set(events().map(e => e.src))].sort()";

test('every row has a box, and clearing one takes that row out of the sound', () => {
    const { run, $ } = open();
    assert.equal(run("$('hearList').querySelectorAll('input').length"), 3);
    assert.deepEqual(run(heard), ['Row 1', 'Row 2', 'Row 3']);
    run("{ const b = $('hearList').querySelectorAll('input')[1]; b.checked = false; b.onchange() } 1");
    assert.deepEqual(run(heard), ['Row 1', 'Row 3']);
    assert.match($('hearNow').textContent, /2 of 3/)
});

test('all, none, invert and one alone', () => {
    const { run, $ } = open();
    $('hearNone').click();
    assert.deepEqual(run(heard), []);
    assert.match($('hearNow').textContent, /0 of 3/);
    $('hearAll').click();
    assert.deepEqual(run(heard), ['Row 1', 'Row 2', 'Row 3']);
    run('(chooseRows([1]), 1)');
    $('hearInvert').click();
    assert.deepEqual(run(heard), ['Row 1', 'Row 3'])
});

test('the boxes follow the mixer, and choosing rows ends a solo', () => {
    const { run } = open();
    const ticked = "$('hearList').querySelectorAll('input').map(b => b.checked)";
    run('(rows[2].solo = true, mixer(), refresh(), 1)');
    assert.deepEqual(run(ticked), [false, false, true]);
    run("{ const b = $('hearList').querySelectorAll('input')[0]; b.checked = true; b.onchange() } 1");
    assert.deepEqual(run(heard), ['Row 1', 'Row 3']);
    assert.equal(run('rows.some(r => r.solo)'), false)
});

test('the choice is undone with undo and kept in a session', () => {
    const { run } = open();
    run('(chooseRows([0, 2]), remember(), 1)');
    const saved = run('sessionText()');
    run("(undo(), 1)");
    assert.deepEqual(run(heard), ['Row 1', 'Row 2', 'Row 3']);
    run('(openSession(' + JSON.stringify(saved) + '), 1)');
    assert.deepEqual(run(heard), ['Row 1', 'Row 3'])
});

test('one sequence alone needs no boxes', () => {
    const { run, $ } = openStudio({ url: '?lib=7' });
    assert.equal(run('rows.length'), 1);
    assert.equal($('rowsBox').hidden, true)
});

test('the library lists single sequences apart from alignments', () => {
    const { run } = openStudio(),
        listed = id => run("$('" + id + "').querySelectorAll('button').map(b => +b.dataset.do.split(' ')[1]).map(i => { pick(i); return rows.length })");
    const singles = ['singleProtein', 'singleDNA', 'singleRNA'].flatMap(listed),
        groups = listed('alignments');
    // The shelf of examples with structures repeats some of both, and each says what it brings.
    assert.ok(run("$('shelf3d').querySelectorAll('.has3d').length") >= 15);
    assert.ok(singles.length >= 12 && singles.every(n => n === 1));
    assert.ok(groups.length >= 15 && groups.every(n => n > 1));
    assert.equal(singles.length + groups.length, run('shelf.length - shelfRetired.size'))
});

test('the first example brings an alignment of more than five rows, structures and variants', () => {
    const { run } = openStudio();
    for (const id of ['shelf3d', 'alignments']) {
        const first = run("+$('" + id + "').querySelector('button').dataset.do.split(' ')[1]");
        assert.equal(run('shelf[' + first + '][0]'), 'Beta globin with disease variants', id);
        run('ACTIONS.pick(' + first + ')');
        assert.ok(run('rows.length') > 5);
        assert.ok(run('laterStructures.length') >= 1);
        assert.ok(run('hits.length') > 150, 'variants mapped: ' + run("$('report').textContent"));
        assert.ok(run("hits.some(h => h.p === 7 && h.r === 'E' && h.a === 'V')"), 'the sickle cell change')
    }
});

test('a retired example still opens from an old link but is not listed', () => {
    const i = openStudio().run("shelf.findIndex(x => x[0] === 'Leptin')"),
        { run } = openStudio({ url: '?lib=' + i });
    assert.match(run('label'), /^Leptin/);
    assert.equal(run("Array.from(document.querySelectorAll('#library button')).filter(b => b.textContent.startsWith('Leptin')).length"), 0)
});

// The rows of an example, its share of gaps and the share of columns where one letter fills at least 80% of the rows.
const measure = (run, i) => {
    run('pick(' + i + ')');
    const seqs = run('rows.map(r => r.seq)'),
        columns = [...seqs[0]].map((_, c) => seqs.map(s => s[c])),
        top = column => Math.max(...[...new Set(column)].filter(x => x !== '-').map(x => column.filter(y => y === x).length));
    return { rows: seqs.length, gaps: columns.flat().filter(x => x === '-').length / columns.flat().length, conserved: columns.filter(c => top(c) >= seqs.length * .8).length / columns.length, empty: columns.filter(c => c.every(x => x === '-')).length }
};

test('every listed alignment is well conserved and has few gaps', () => {
    const { run } = openStudio(),
        listed = run("$('alignments').querySelectorAll('button').map(b => +b.dataset.do.split(' ')[1])");
    let large = 0;
    for (const i of listed) {
        const name = run('shelf[' + i + '][0]'),
            m = measure(run, i);
        assert.equal(m.empty, 0, name);
        assert.ok(m.gaps <= .04, name + ' has ' + m.gaps + ' gaps');
        assert.ok(m.conserved >= .35, name + ' is conserved in ' + m.conserved);
        large += m.rows > 10
    }
    assert.ok(large >= 12, large + ' alignments of more than ten rows')
});

test('among examples with structures, alignments of many species are listed before those of two or three', () => {
    const { run } = openStudio(),
        many = run("$('alignments').querySelectorAll('button').map(b => families[shelf[+b.dataset.do.split(' ')[1]][2]].split('>').length - 1 > 5)");
    assert.equal(many.indexOf(false), 11)
});

test('the Pfam families of older links still come aligned, with structures, and link to InterPro', () => {
    const { run } = openStudio();
    for (const pf of ['PF00042', 'PF00034', 'PF00240', 'PF00125', 'PF00595']) {
        const i = run("shelf.findIndex(x => x[2] === '" + pf + "')");
        run('ACTIONS.pick(' + i + ')');
        assert.ok(run('rows.length') >= 20 && run('rows.length') <= 50, pf);
        assert.ok(run('shelfStructures[' + JSON.stringify(pf) + '].length') >= 1);
        assert.match(run("$('dataLabel').innerHTML"), new RegExp('interpro/entry/pfam/' + pf))
    }
});

test('on every shelf the examples that come with a 3D structure are listed first', () => {
    const { run } = openStudio();
    for (const id of ['alignments', 'singleProtein']) {
        const has = run("Array.from($('" + id + "').querySelectorAll('button'), b => b.querySelectorAll('.has3d').length > 0)");
        assert.ok(has.includes(true), id);
        assert.deepEqual(has, [...has].sort((a, b) => b - a), id)
    }
});
