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

test('every example is under one kind, and the DNA and RNA lists hold their alignments, first', () => {
    const { run } = openStudio(),
        listed = id => run("$('" + id + "').querySelectorAll('button').map(b => +b.dataset.do.split(' ')[1]).map(i => { pick(i); return [shelf[i][0], shelf[i][1], rows.length] })"),
        [families, protein, dna, rna] = ['alignments', 'singleProtein', 'singleDNA', 'singleRNA'].map(listed);
    // The shelf of examples with structures repeats some of these, and each says what it brings.
    assert.ok(run("$('shelf3d').querySelectorAll('.has3d').length") >= 15);
    assert.ok(families.length >= 15 && families.every(x => x[1] === 'Protein' && x[2] > 1));
    assert.ok(protein.length >= 5 && protein.every(x => x[1] === 'Protein' && x[2] === 1));
    for (const [type, list] of [['DNA', dna], ['RNA', rna]]) {
        assert.ok(list.every(x => x[1] === type), type);
        assert.ok(list.slice(0, 8).every(x => x[2] > 4), type + ' opens with alignments of more than four rows');
        const alone = list.map(x => x[2] === 1);
        assert.deepEqual(alone, [...alone].sort((a, b) => a - b), type + ' single sequences last')
    }
    const names = [families, protein, dna, rna].flat().map(x => x[0]);
    assert.equal(new Set(names).size, names.length, 'none is listed twice');
    // Matrices and profiles have a shelf of their own.
    assert.equal(names.length + run("$('shelfMatrices').querySelectorAll('button').length"), run('shelf.length - shelfRetired.size'))
});

test('the first example brings an alignment of more than five rows, structures and variants', () => {
    const { run } = openStudio();
    for (const id of ['shelf3d', 'alignments']) {
        const first = run("+$('" + id + "').querySelector('button').dataset.do.split(' ')[1]");
        assert.equal(run('shelf[' + first + '][0]'), 'Beta globin with disease variants', id);
        run('ACTIONS.pick(' + first + ')');
        assert.ok(run('rows.length') > 5);
        assert.ok(run('laterStructures().length') >= 1);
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

const GAPPY = ['Digestive enzymes', 'Ribonucleases', 'SAM riboswitches'];

test('every listed alignment is well conserved and has few gaps', () => {
    const { run } = openStudio(),
        listed = run("shelf.flatMap((x, i) => families[x[2]] && !shelfRetired.has(x[0]) ? [i] : [])");
    let large = 0;
    for (const i of listed) {
        const name = run('shelf[' + i + '][0]'),
            m = measure(run, i);
        assert.equal(m.empty, 0, name);
        // Three are there to show gaps, so they may have more, but still few.
        const gappy = GAPPY.includes(name);
        assert.ok(m.gaps <= (gappy ? .1 : .04), name + ' has ' + m.gaps + ' gaps');
        assert.ok(!gappy || m.gaps >= .04, name + ' shows some gaps');
        assert.ok(m.conserved >= (gappy ? .3 : .35), name + ' is conserved in ' + m.conserved);
        large += m.rows > 10
    }
    assert.ok(large >= 12, large + ' alignments of more than ten rows');
    for (const name of GAPPY) assert.ok(listed.some(i => run('shelf[' + i + '][0]') === name), name + ' is listed')
});

test('among examples with structures, alignments of many species are listed before those of two or three', () => {
    const { run } = openStudio(),
        many = run("$('alignments').querySelectorAll('button').map(b => shelf[+b.dataset.do.split(' ')[1]]).filter(x => shelfStructures[x[2]]).map(x => shelfRows(x) > 5)");
    assert.ok(many.includes(true) && many.includes(false));
    assert.deepEqual(many, [...many].sort((a, b) => b - a))
});

test('there are families of DNA and RNA, microRNAs among them, and few single ones', () => {
    const { run } = openStudio(),
        rows = run("shelf.filter(x => !shelfRetired.has(x[0])).map(x => [x[0], x[1], shelfRows(x)])"),
        of = (type, some) => rows.filter(x => x[1] === type && some(x[2])).length;
    assert.ok(of('RNA', n => n > 4) >= 11, 'RNA families');
    assert.ok(of('DNA', n => n > 4) >= 8, 'DNA families');
    assert.ok(of('RNA', n => n === 1) <= 2, 'single RNA');
    assert.ok(rows.filter(x => /^(let-7|miR-)/.test(x[0]) && x[2] > 4).length >= 7, 'microRNA families');
});

test('the details of every example say how many rows it loads, also when a name holds a change such as c.35G>A', () => {
    const { run } = openStudio();
    for (const i of run('shelf.flatMap((x, i) => families[x[2]] ? [i] : [])')) {
        const said = +/Aligned, (\d+) rows/.exec(run('shelfFacts(shelf[' + i + ']).join()'))[1];
        run('ACTIONS.pick(' + i + ')');
        assert.equal(said, run('rows.length'), run('shelf[' + i + '][0]'))
    }
});

test('the KRAS example holds the G12D mutation, one base away from the human gene', () => {
    const { run } = openStudio();
    run("ACTIONS.pick(shelf.findIndex(x => x[0] === 'KRAS genes and a cancer mutation'))");
    const [human, mutant] = run('rows.map(r => r.seq)'),
        changed = [...human].flatMap((c, i) => c === mutant[i] ? [] : [c + (i + 1) + mutant[i]]);
    assert.deepEqual(changed, ['G35A']);
    assert.equal(human.slice(33, 36), 'GGT');
    assert.equal(mutant.slice(33, 36), 'GAT');
    assert.ok(run('rows.length') >= 8)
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

test('identity and gaps of an alignment: the mean over all pairs, and the share of cells without a letter', () => {
    const { run } = openStudio(),
        of = (seqs, kind = 'Protein') => run(`SS.alignmentFigures(${JSON.stringify(seqs)}, '${kind}')`);
    // Pairs: 3 of 4, 2 of 3, 2 of 3. One of twelve cells is a gap.
    const x = of(['ACDE', 'ACDF', 'AC-G']);
    assert.ok(Math.abs(x.identity - (3 / 4 + 2 / 3 + 2 / 3) / 3) < 1e-12);
    assert.equal(x.gaps, 1 / 12);
    // Uncertain letters are not compared, and they are no gaps.
    assert.deepEqual(of(['ACN', 'ACG'], 'DNA'), { identity: 1, gaps: 0 });
    assert.deepEqual(of(['A-', '-A']), { identity: null, gaps: .5 });
    assert.equal(of(['ACDE']).identity, null)
});

test('every aligned example in the Import menu says its identity and its gaps', () => {
    const { run, $ } = openStudio(),
        plain = html => html.replace(/<[^>]+>/g, ' ');
    let seen = 0;
    for (const [i, name] of run('shelf.map((x, i) => [i, x[0]])')) {
        const says = plain(run(`shelfFacts(shelf[${i}]).join(' ')`));
        if (!/Aligned/.test(says)) {
            assert.doesNotMatch(says, /identity|gaps/, name);
            continue
        }
        seen++;
        run(`(pick(${i}), 1)`);
        const x = run('SS.alignmentFigures(rows.map(r => r.seq), kind)'),
            gaps = +(x.gaps * 100).toFixed(1);
        assert.ok(says.includes(Math.round(x.identity * 100) + '% identity'), name + ': ' + says);
        assert.ok(says.includes(gaps ? gaps + '% gaps' : x.gaps ? 'Under 0.1% gaps' : 'No gaps'), name + ': ' + says)
    }
    assert.ok(seen > 40);
    // The test patterns are in a menu.
    const lines = $('example').querySelectorAll('option').map(o => o.textContent);
    assert.equal(lines.length, 14);
    for (const line of lines) assert.match(line, /\d+% identity, (No|no|[\d.]+%) gaps/)
});
