// One dataset at a time: before new data comes in, a window says whether it replaces what is open or is added to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const later = async () => { for (let i = 0; i < 30; i++) await new Promise(r => setTimeout(r)) },
    asks = page => page.run("$('changeBox').open === true"),
    press = async (page, n) => { page.run(`(Array.from($('changeActions').children)[${n}].click(), 1)`); await later() },
    A = '>one\nACDEFGHIKLMNPQRSTVWYACDEFGHIKL\n>two\nACDEFGHIKLMNPQRSTVWYACDEFGHIKV',
    own = () => { const page = openStudio(); page.run(`($('type').value = 'Auto', load(${JSON.stringify(A)}, 'My proteins'), 1)`); return page };

test('the first data come in without a question, and later ones only after it', async () => {
    const page = openStudio();
    page.$('input').value = A;
    page.$('load').click();
    assert.equal(asks(page), false);
    assert.equal(page.run('rows.length'), 2);
    page.$('input').value = '>new\nMKTAYIAKQR';
    page.$('load').click();
    await later();
    assert.equal(asks(page), true);
    assert.match(page.$('changeSays').textContent, /Local alignment.*2 rows/s);
    assert.match(page.$('changeTitle').textContent, /^Replace/);
    await press(page, 1);
    assert.equal(page.run('rows.length'), 2, 'kept');
    page.$('load').click();
    await later();
    await press(page, 0);
    assert.equal(page.run('rows[0].name'), 'new')
});

test('an example replaces another example at once, but asks before it replaces your own data', async () => {
    const page = openStudio({ url: '?lib=0' });
    page.run('(ACTIONS.pick(1), 1)');
    assert.equal(asks(page), false);
    assert.equal(page.run('source.i'), 1);
    const mine = own();
    mine.run('(ACTIONS.pick(1), 1)');
    await later();
    assert.equal(asks(mine), true);
    await press(mine, 1);
    assert.equal(mine.run('label'), 'My proteins');
    mine.run('(ACTIONS.pick(1), 1)');
    await later();
    await press(mine, 0);
    assert.equal(mine.run('source.i'), 1)
});

test('Import says what is open now', () => {
    const page = own();
    page.run('(refresh(), 1)');
    assert.match(page.$('openNow').textContent, /My proteins.*2 rows/)
});

// A structure as addStructures gets it, with one chain of these letters.
const pretend = "SS.readStructure = text => [{ id: 'A', seq: text }]; SS.fitChain = (c, seq) => seq === c.seq || seq === rows[0].seq && c.seq === 'FITS' ? { chain: 'A', identity: 1, name: '' } : null; showShapes = () => {}; resetShapeView = () => {}; refresh = () => {}; fetched = []; getStructure = async code => ({ name: code + '.cif', text: code === '1FIT' ? 'FITS' : 'STRANGERSTRANGERSTRANGER' }); 1";

test('a structure that fits is added only after the window named its rows', async () => {
    const page = own();
    page.run(pretend);
    page.run("(getStructures(['1FIT']), 1)");
    await later();
    assert.equal(asks(page), true);
    assert.match(page.$('changeTitle').textContent, /^Add/);
    assert.match(page.$('changeSays').textContent, /1FIT.*one/s);
    await press(page, 1);
    assert.equal(page.run('shapes.filter(Boolean).length'), 0);
    page.run("(getStructures(['1FIT']), 1)");
    await later();
    await press(page, 0);
    assert.deepEqual(page.run('shapes.map(s => s?.name ?? null)'), ['1FIT.cif', null])
});

test('a structure of another protein is refused, and can only be opened in place of what is open', async () => {
    const page = own();
    page.run(pretend);
    page.run("(getStructures(['9XYZ']), 1)");
    await later();
    assert.match(page.$('changeTitle').textContent, /does not belong/);
    await press(page, 1);
    assert.equal(page.run('shapes.filter(Boolean).length'), 0);
    assert.equal(page.run('label'), 'My proteins');
    page.run("(getStructures(['9XYZ']), 1)");
    await later();
    await press(page, 0);
    assert.equal(page.run('rows.length'), 1);
    assert.equal(page.run('rows[0].seq'), 'STRANGERSTRANGERSTRANGER')
});

test('annotations of another protein are refused in the window too', async () => {
    const page = own();
    page.run("SS.readUniprot = e => e; SS.fitKnown = (read, t, seq) => read.accession === 'P11111' && seq === rows[0].seq ? { ...read, variants: [] } : null; showKnown = () => {}; refresh = () => {}; getKnown = async code => ({ entry: { accession: code, seq: 'A' }, effects: null }); 1");
    page.$('knownIds').value = 'P22222';
    page.$('knownGet').click();
    await later();
    assert.match(page.$('changeTitle').textContent, /not belong/);
    await press(page, 0);
    assert.equal(page.run('known.filter(Boolean).length'), 0);
    page.$('knownIds').value = 'P11111';
    page.$('knownGet').click();
    await later();
    assert.match(page.$('changeTitle').textContent, /^Add/);
    await press(page, 0);
    assert.equal(page.run('known.filter(Boolean).length'), 1)
});

test('variants of which most do not fit the reference are not mapped without a word', async () => {
    const page = openStudio();
    page.run("($('type').value = 'DNA', load('>ref\\nACGTACGTACGT\\n>b\\nACGTACGTACGA', 'Mine'), 1)");
    page.$('variants').value = 'POS,REF,ALT\n1,A,T\n2,A,T\n3,A,T\n4,A,C';
    page.$('apply').click();
    await later();
    assert.equal(asks(page), true);
    assert.match(page.$('changeSays').textContent, /3 of 4/);
    await press(page, 0);
    assert.equal(page.run('hits.length'), 0);
    page.$('variants').value = 'POS,REF,ALT\n1,A,T\n2,C,T';
    page.$('apply').click();
    await later();
    assert.equal(asks(page), false);
    assert.equal(page.run('hits.length'), 2)
});

test('the lists of a database say whether their choice replaces or adds', async () => {
    const page = own();
    page.run("(pickFrom({ title: 't', effect: 'replace', columns: ['a'], items: [[1]], checked: [0], actions: [{ label: 'Import', value: 'x' }] }), 1)");
    await later();
    assert.match(page.$('pickEffect').textContent, /Replaces.*My proteins/s);
    page.run("($('pickBox').close(), 1)");
    page.run("(pickFrom({ title: 't', effect: 'add', columns: ['a'], items: [[1]], checked: [0], actions: [{ label: 'Import', value: 'x' }] }), 1)");
    await later();
    assert.match(page.$('pickEffect').textContent, /Adds to.*My proteins/s)
});

test('nothing of the data before stays in any view: structures, annotations, variants, tracks, values, logo and tree', async () => {
    const page = own(),
        { run } = page;
    run("shapes = [{ name: 'x', exposure: [] }, null]; known = [{ variants: [] }, null]; tracks = [{ row: 0 }]; ownTracks = [{ name: 'v', row: 0, values: [1] }]; variantText = 'x'; source = { t: 'lib', i: 0, later: true }; 1");
    run("(load('>other\\nMKTAYIAKQR\\n>more\\nMKTAYIAKQK', 'Other'), 1)");
    assert.deepEqual(run("[shapes.filter(Boolean).length, known.filter(Boolean).length, tracks.length, ownTracks.length, variantText, hits.length, profile, laterStructures()]"), [0, 0, 0, 0, '', 0, null, null]);
    assert.deepEqual(run('viewOrder().length'), 2)
});

test('a profile or matrix, which the Logo view shows, replaces sequences only after the question', async () => {
    const page = own();
    page.$('input').value = '>MA0001 test\nA [ 1 2 3 4 ]\nC [ 4 3 2 1 ]\nG [ 1 1 1 1 ]\nT [ 1 1 1 1 ]';
    page.$('type').value = 'Auto';
    page.$('load').click();
    await later();
    assert.match(page.$('changeTitle').textContent, /profile/);
    await press(page, 1);
    assert.equal(page.run('profile'), null);
    page.$('load').click();
    await later();
    await press(page, 0);
    assert.equal(page.run('!!profile && L'), 4)
});

test('tracks and tables of values that belong elsewhere are refused', async () => {
    const page = own();
    await page.wait("openGff({ name: 'other.gff3', size: 9, text: async () => '##gff-version 3\\nchrZ\\tx\\tgene\\t1\\t9\\t.\\t+\\t.\\tID=a' }), Promise.resolve()");
    await later();
    assert.match(page.$('changeTitle').textContent, /other\.gff3 do not belong/);
    await press(page, 0);
    assert.equal(page.run('tracks.length'), 0);
    page.run("(addValues('position,score\\n1,2\\n900,3\\n901,4\\n902,5'), 1)");
    await later();
    assert.match(page.$('changeTitle').textContent, /values do not belong/);
    await press(page, 0);
    assert.equal(page.run('ownTracks.length'), 0)
});

test('a tour stands before the work it covers, not in place of it', async () => {
    const page = own();
    page.run('startTour(1), 1');
    page.run('ACTIONS.pick(3), 1');
    await later();
    assert.equal(asks(page), true);
    assert.match(page.$('changeSays').textContent, /My proteins, 2 rows/);
    const fresh = openStudio();
    fresh.run('(startTour(0), ACTIONS.pick(3), 1)');
    await later();
    assert.equal(asks(fresh), false)
});

test('lessons are examples, and what a visitor added to an example is their own', async () => {
    const page = openStudio({ url: '?lib=0' });
    page.run('(ACTIONS.lesson(0), ACTIONS.lesson(1), ACTIONS.pick(1), 1)');
    await later();
    assert.equal(asks(page), false);
    page.run("(addValues('position,x\\n1,2\\n2,3\\n3,5', 'mine.csv'), 1)");
    await later();
    await press(page, 0);
    assert.equal(page.run('ownTracks.length'), 1);
    page.run('(ACTIONS.pick(2), 1)');
    await later();
    assert.equal(asks(page), true)
});

test('Escape leaves variants of another sequence out, and what was typed stays to be corrected', async () => {
    const page = own();
    page.$('variants').value = '1,W,A\n2,W,A\n3,W,A\n4,E,A';
    page.$('apply').click();
    await later();
    assert.equal(asks(page), true);
    page.run("($('changeBox').close(), 1)");
    await later();
    assert.equal(page.run('cols.filter(c => c.v.length).length'), 0);
    assert.match(page.$('variants').value, /4,E,A/)
});

test('a structure beside a file without sequences is asked about for itself', async () => {
    const page = own();
    page.run("(globalThis.together = [], openStructures = (list, with_) => { together.push(with_) }, 1)");
    page.give('files', [['a.vcf', '#CHROM\tPOS\tID\tREF\tALT\nx\t1\t.\tA\tC'], ['m.pdb', 'ATOM      1  CA  MET A   1      11.104   6.134  -6.504  1.00  0.00           C\n']].map(([name, text]) => ({ name, size: 9, text: async () => text })));
    page.run('(openFile(files[1], files), 1)');
    await later();
    await press(page, 0);
    assert.deepEqual(page.run('together'), [false])
});
