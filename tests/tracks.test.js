// Tracks of your own, from GFF3 and GTF files.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/alignment.js';
import '../js/core/gff.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS,
    line = (...x) => x.join('\t'),
    GFF = ['##gff-version 3', '# a comment',
        line('geneA', 'me', 'exon', 2, 4, '.', '+', '.', 'ID=e1;Name=First%3B exon'),
        line('geneA', 'me', 'exon', 6, 7, '.', '-', '.', 'ID=e2'),
        line('geneB', 'me', 'promoter', 1, 2, '0.9', '.', '.', 'Note=near the start'),
        line('other', 'me', 'exon', 1, 2, '.', '+', '.', 'ID=x'), 'not a line', '##FASTA', '>geneA', line('a', 'b', 'c', 1, 2, '.', '+', '.', '')].join('\n'),
    ROWS = [{ name: 'geneA some words', seq: 'AC-GTACG' }, { name: 'geneB', seq: 'ACTGTACG' }];

test('GFF3 and GTF lines are read, and what follows the features is left alone', () => {
    const { features, skipped } = SS.readGff(GFF);
    assert.deepEqual(features.map(f => [f.id, f.type, f.from, f.to, f.strand, f.text]), [
        ['geneA', 'exon', 2, 4, '+', 'First; exon'], ['geneA', 'exon', 6, 7, '-', 'e2'],
        ['geneB', 'promoter', 1, 2, '', 'near the start'], ['other', 'exon', 1, 2, '+', 'x']]);
    assert.equal(skipped, 1);
    const gtf = SS.readGff(line('chr1', 'h', 'CDS', 5, 9, '.', '+', '0', 'gene_id "G1"; gene_name "TP53";')).features[0];
    assert.equal(gtf.text, 'TP53');
    assert.throws(() => SS.readGff('just words'), /no features/i);
    assert.throws(() => SS.readGff(Array(5001).fill(line('a', 'b', 'c', 1, 2, '.', '+', '.', '')).join('\n')), /5,000/);
    // Bad escapes and ends in the wrong order do not stop the rest.
    const odd = SS.readGff([line('a', 'b', 'c', 1, 2, '.', '+', '.', 'Name=50%'), line('a', 'b', 'c', 9, 2, '.', '+', '.', '')].join('\n'));
    assert.deepEqual([odd.features.map(f => f.text), odd.skipped], [['50%'], 1])
});

test('features find their row by name, and count letters without the gaps', () => {
    const { tracks, missing, outside } = SS.placeGff(SS.readGff(GFF).features, ROWS);
    assert.deepEqual(tracks.map(t => [t.row, t.type, t.from, t.to]), [[0, 'exon', 1, 3], [0, 'exon', 5, 6], [1, 'promoter', 0, 1]]);
    assert.deepEqual([missing, outside], [['other'], 0]);
    const place = (id, name, seq, from, to) => SS.placeGff([{ id, type: 't', from, to, strand: '', text: '' }], [{ name, seq }, { name: 'zz', seq: 'A' }]);
    // A UniProt name is made of parts, and the version of a record may be missing.
    assert.equal(place('P68871', 'sp|P68871|HBB_HUMAN Hemoglobin', 'MVHL', 1, 2).tracks.length, 1);
    assert.equal(place('NM_000518', 'NM_000518.5 HBB', 'ACGT', 1, 2).tracks.length, 1);
    assert.equal(place('P6887', 'sp|P68871|HBB_HUMAN', 'MVHL', 1, 2).tracks.length, 0);
    // A row that holds a part of its record says so in its name, as in Pfam.
    assert.deepEqual(place('P1', 'P1/11-14', 'MVHL', 12, 13).tracks.map(t => [t.from, t.to]), [[1, 2]]);
    // What reaches past an end is cut there, and what lies outside is counted.
    assert.deepEqual(place('q', 'q', 'MVHL', 3, 9).tracks.map(t => [t.from, t.to]), [[2, 3]]);
    assert.equal(place('q', 'q', 'MVHL', 7, 9).outside, 1);
    // One sequence and one name in the file: they belong together whatever they are called.
    assert.equal(SS.placeGff([{ id: 'chr1', type: 't', from: 1, to: 2, strand: '', text: '' }], [{ name: 'mine', seq: 'ACGT' }]).tracks.length, 1)
});

test('an accession anywhere in the name finds the row, as the examples of the app are named', () => {
    const rows = [{ name: 'HBA_HUMAN P69905', seq: 'MVLSPADK' }, { name: 'KRAS_mouse (NM_021284.6)', seq: 'MTEYKLVV' }, { name: 'plain words', seq: 'MTEYKLVV' }],
        placed = ids => SS.placeGff(ids.map(id => ({ id, type: 'x', from: 1, to: 2, strand: '', text: '' })), rows);
    assert.deepEqual(placed(['P69905', 'NM_021284']).tracks.map(t => t.row), [0, 1]);
    // An ordinary word is not a name.
    assert.deepEqual(placed(['words']).missing, ['words'])
});

test('tracks from a session are checked before use', () => {
    const good = { row: 0, type: 'exon', from: 0, to: 2, strand: '+', text: '<b>x' };
    assert.deepEqual(SS.safeTracks([good], [4]), [good]);
    for (const bad of [{ row: 1 }, { row: -1 }, { from: 3 }, { to: 4 }, { from: .5 }, { type: 5 }, { text: 'x'.repeat(300) }, { strand: '<' }]) assert.deepEqual(SS.safeTracks([{ ...good, ...bad }], [4]), [], JSON.stringify(bad));
    assert.deepEqual(SS.safeTracks('x', [4]), []);
    assert.deepEqual(SS.safeTracks(Array(5001).fill(good), [4]).length, 5000)
});

const open = () => {
        const page = openStudio({ url: '?lib=0&view=science', agreed: true });
        page.run("($('type').value = 'DNA', load('>geneA some words\\nAC-GTACG\\n>geneB\\nACTGTACG'), 1)");
        return page
    },
    file = (name, text, size = text.length) => ({ name, size, text: async () => text }),
    drop = async (page, f) => {
        page.give('F', f);
        page.run('(openFile(F).then(() => 1), 1)');
        for (let i = 0; i < 10; i++) await new Promise(r => setTimeout(r))
    };

test('a GFF file opens as tracks, with a table, and the place under the marker is named', async () => {
    const page = open(), { run, $ } = page;
    assert.equal($('ownHas').hidden, true);
    await drop(page, file('My genes.GFF3', GFF.replace('First%3B', '<img src=x>')));
    assert.equal(run('tracks.length'), 3);
    assert.equal($('ownHas').hidden, false);
    assert.match($('ownMsg').textContent, /3 features on 2 rows\. Not in this alignment: other\. 1 line could not be read\./);
    assert.match($('ownList').innerHTML, /&lt;img/);
    // Letter 4 of the first row is column 5, because of the gap.
    run('(seek(4), draw(), 1)');
    assert.match($('ownNow').textContent, /geneA.*exon, <img src=x> exon/);
    run('(seek(5), draw(), 1)');
    assert.doesNotMatch($('ownNow').textContent, /exon/);
    // A press plays the columns of the feature.
    const press = $('ownList').querySelectorAll('button').find(b => b.textContent === 'Hear');
    assert.ok(press);
    assert.equal(page.run("ownColumns(tracks[0]).join()"), '1,4')
});

test('tracks stay with the work: undo, sessions and other sequences', async () => {
    const page = open(), { run, $ } = page;
    run('(remember(), 1)');
    await drop(page, file('a.gff', GFF));
    run('(remember(), 1)');
    const saved = run('sessionText()');
    $('undo').onclick();
    assert.equal(run('tracks.length'), 0);
    assert.match($('redo').title, /Annotations/);
    $('redo').onclick();
    assert.equal(run('tracks.length'), 3);
    $('ownClear').onclick();
    assert.equal(run('tracks.length'), 0);
    assert.equal($('ownHas').hidden, true);
    page.give('SAVED', saved);
    run('(openSession(SAVED), 1)');
    assert.equal(run('tracks.length'), 3);
    // Other sequences have tracks of their own.
    run("(load('>x\\nACGTACGT'), 1)");
    assert.equal(run('tracks.length'), 0)
});

test('a file that fits nothing here says so and changes nothing', async () => {
    const page = open(), { run, $ } = page;
    await drop(page, file('a.gff', GFF));
    await drop(page, file('b.gff', line('nobody', 'b', 'c', 1, 2, '.', '+', '.', '')));
    assert.equal(run('tracks.length'), 3);
    assert.match($('ownMsg').textContent, /No feature fits a row here.*nobody/);
    await drop(page, file('c.gtf', 'nothing'));
    assert.match($('ownMsg').textContent, /no features/i);
    await drop(page, file('d.gff', '', 6e6));
    assert.match($('ownMsg').textContent + $('notice').textContent, /under 5 MB/)
});
