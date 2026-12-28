import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const FASTA = ['GA', 'GA', 'GA', 'GA', 'GA', 'GA', 'GA', 'GA', 'AA', 'A-'].map((s, i) => '>' + i + '\\n' + s).join('\\n'),
    open = (more = '1') => {
        const page = openStudio();
        page.run(`$('type').value = 'Protein'; load('${FASTA}'); putSound({ ...PLAIN, mode: 'Sequence logo' }); refresh(); ${more}; refresh(); 1`);
        return page
    },
    notes = page => page.run("events().filter(e => e.src === 'Sequence logo').map(e => ({ i: e.i, p: e.p, v: e.v, at: e.at, l: e.l, rough: e.rough ?? null }))");

test('in the logo mode every letter of a column sounds, as loud as it is common', () => {
    const page = open(),
        list = notes(page),
        first = list.filter(e => e.i === 0);
    assert.equal(first.length, 2);
    assert.deepEqual(first.map(e => e.p), page.run('[map.G, map.A]'));
    assert.ok(Math.abs(first[0].v / first[1].v - 4) < 1e-9);
    // One gap in ten makes the second column a tenth quieter than a full one, which no gap would.
    const [second] = list.filter(e => e.i === 1);
    assert.ok(Math.abs(second.v / page.run('rows[0].level / 100') - .9) < 1e-9)
});

test('the letters come one after another, or only the most common ones', () => {
    const arp = notes(open("$('logoPlay').value = 'Arpeggio'")).filter(e => e.i === 0);
    assert.ok(arp[1].at > arp[0].at && arp[0].l < notes(open())[0].l);
    const page = openStudio();
    page.run("$('type').value = 'Protein'; load('>a\\nA\\n>b\\nA\\n>c\\nG\\n>d\\nL\\n>e\\nW\\n>f\\nW\\n>g\\nW'); putSound({ ...PLAIN, mode: 'Sequence logo' }); $('logoPlay').value = 'Two most common letters'; refresh(); 1");
    assert.deepEqual(notes(page).map(e => e.p), page.run('[map.W, map.A]'))
});

test('a mixed column sounds rough only when asked', () => {
    assert.ok(notes(open()).every(e => e.rough === null));
    const list = notes(open("$('logoClear').checked = true"));
    assert.ok(list.find(e => e.i === 0).rough > 0);
    assert.equal(list.find(e => e.i === 1).rough, null, 'a column with one letter stays clear')
});

test('its settings show in this mode only, and go along with a link and a session', () => {
    const page = open("$('logoPlay').value = 'Arpeggio'; $('logoClear').checked = true"), { $, run } = page;
    assert.equal($('logoSound').hidden, false);
    assert.equal(run('projectState().settings.logoPlay'), 'Arpeggio');
    assert.ok(run("['logoPlay', 'logoClear', 'logoFew'].every(id => SHARED.includes(id))"));
    run("$('mode').value = 'Direct'; $('mode').onchange(); 1");
    assert.equal($('logoSound').hidden, true)
});

test('the used parameters, the note map and the explanation know the mode', () => {
    const page = open(), { run } = page;
    assert.equal(run("usedParameters().Notes['Letters of the logo']"), 'Chord');
    assert.equal(run('mappingShare().exact === mappingShare().heard && mappingShare().heard > 0'), true);
    assert.match(run('soundWords()[0]'), /^Sequence logo: /);
    assert.deepEqual(run("[...new Set(events().filter(e => e.src === 'Sequence logo').map(scorePart))].length"), 1)
});

test('Biology has a Logo view that draws every column and says what is in one', () => {
    const { $, run } = open("setView('science')");
    assert.deepEqual(run('VIEW_STAGES.science'), ['rows', 'structure', 'logo', 'maps', 'network']);
    $('showLogo').click();
    assert.deepEqual([run('document.body.dataset.show'), $('logoStage').hidden, $('aligncard').hidden], ['logo', false, false]);
    assert.match(run('logoWords(0)'), /^Column 1: G 80.0%, A 20.0%\. .* of 4\.32 bits\./);
    assert.match(run('logoWords(1)'), /10.0% gaps/)
});

test('the view plays the logo, which goes on in another view until it is stopped', () => {
    const { $, run } = open("setView('science')");
    $('showLogo').click();
    assert.equal(run("val('mode')"), 'Direct');
    $('logoWay').value = 'Arpeggio';
    $('logoWay').onchange();
    $('logoHear').onclick();
    assert.deepEqual(run("[val('mode'), val('logoPlay'), $('logoHear').getAttribute('aria-pressed')]"), ['Sequence logo', 'Arpeggio', 'true']);
    $('showRows').click();
    assert.equal(run("val('mode')"), 'Sequence logo');
    $('showLogo').click();
    $('logoHear').onclick();
    assert.equal(run("val('mode')"), 'Direct');
    // The musician keeps the mode that was chosen there.
    run("setView('music')");
    assert.equal(run("val('mode')"), 'Sequence logo')
});

test('the logo opens as a drawing, and its numbers save as a matrix', () => {
    const page = open("setView('science')"), { $, run } = page;
    $('showLogo').click();
    $('logoSave').onclick();
    assert.match($('bigPlotView').innerHTML, />G<\/text>/);
    $('logoTable').onclick();
    assert.match(page.downloads.at(-1).text, /^position,A,/);
    run("$('type').value = 'DNA'; load('>a\\nAC\\n>b\\nAG'); refresh(); 1");
    $('logoTable').onclick();
    assert.match(page.downloads.at(-1).text, /^>.*\nA +\[ +2 +0 \]\nC +\[ +0 +1 \]/)
});

test('a matrix opened as data says that it is no alignment', () => {
    const { $, run } = openStudio();
    run("load('>MA1\\nA [ 10 0 ]\\nC [ 0 5 ]\\nG [ 0 5 ]\\nT [ 0 0 ]', 'x'); refresh(); 1");
    assert.equal($('madeRows').hidden, false);
    assert.match($('madeRows').textContent, /is a matrix and not an alignment/);
    run("load('>a\\nACGT'); refresh(); 1");
    assert.equal($('madeRows').hidden, true)
});

test('the saved numbers of a protein logo hold every letter of the alignment', () => {
    const page = openStudio(), { $, run } = page,
        table = () => { $('logoTable').onclick(); return page.downloads.at(-1).text.trim().split('\n').map(l => l.split(',')) };
    run("$('type').value = 'Protein'; load('>a\\nMUXK\\n>b\\nMCOB\\n>c\\nM-OK', 'x'); refresh(); 1");
    const [head, ...body] = table();
    assert.equal(head.join(''), 'positionACDEFGHIKLMNPQRSTVWYBOUX');
    // Every letter is counted once, and only a gap is not.
    assert.deepEqual(body.map(l => l.slice(1).reduce((a, x) => a + +x, 0)), [3, 2, 3, 3]);
    assert.equal(body[1][head.indexOf('U')], '1');
    // Without them the table has the twenty letters as before.
    run("load('>a\\nMK\\n>b\\nMR', 'x'); refresh(); 1");
    assert.equal(table()[0].join(''), 'positionACDEFGHIKLMNPQRSTVWY')
});

test('the saved numbers of a protein logo open as a protein, also where only A, C, G, T or U occur', () => {
    const page = openStudio(), { $, run } = page;
    for (const rows of ['>a\nACGT\n>b\nACGA', '>a\nUUUU\n>b\nCCUU']) {
        run("$('type').value = 'Protein'; load(" + JSON.stringify(rows) + ", 'x'); refresh(); 1");
        $('logoTable').onclick();
        run("$('type').value = 'Auto'; load(" + JSON.stringify(page.downloads.at(-1).text) + ", 'x'); 1");
        assert.equal(run('kind'), 'Protein')
    }
    // A matrix of bases stays one, also with columns for uncertain bases or for both T and U.
    for (const table of ['A C G T R Y N\n1 0 0 3 0 0 0\n0 1 1 0 0 0 0', 'pos,A,C,G,T,U\n1,1,0,0,3,0\n2,0,1,1,0,0']) {
        run("$('type').value = 'Auto'; load(" + JSON.stringify(table) + ", 'x'); 1");
        assert.equal(run('kind'), 'DNA', table)
    }
    run("$('type').value = 'Auto'; load('>MA1\\nA [ 10 0 ]\\nC [ 0 5 ]\\nG [ 0 5 ]\\nT [ 0 0 ]', 'x'); 1");
    assert.equal(run('kind'), 'DNA')
});
