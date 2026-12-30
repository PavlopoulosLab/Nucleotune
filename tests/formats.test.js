import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/formats.js';
import { openStudio, read } from './helpers/studio.js';

const { toFasta } = globalThis.SS;

test('FASTA and plain lines pass through untouched', () => {
    for (const text of ['>a\nACGT\n>b\nAC-T', 'ACGT\nACGA', 'CLUSTALKR\nCLUSTALKK', ''])
        assert.deepEqual(toFasta(text), { text, format: null })
});

test('Clustal blocks are joined by name, without counts or conservation marks', () => {
    const text = 'CLUSTAL W (1.83) multiple sequence alignment\r\n\r\n\r\nseq1   ACGT-A 5\r\nseq2   ACGTTA 6\r\n       ****.*\r\n\r\nseq1   GG 7\r\nseq2   G- 7\r\n       * \r\n';
    assert.deepEqual(toFasta(text), { text: '>seq1\nACGT-AGG\n>seq2\nACGTTAG-', format: 'Clustal' })
});

test('headers written by other aligners in Clustal layout are recognized', () => {
    for (const head of ['CLUSTALW', 'CLUSTAL 2.1 multiple sequence alignment', 'CLUSTAL O(1.2.4) multiple sequence alignment', 'MUSCLE (3.8) multiple sequence alignment', 'CLUSTAL format alignment by MAFFT (v7.505)'])
        assert.equal(toFasta(head + '\n\na  AC\nb  AG\n').format, 'Clustal', head)
});

test('Stockholm rows are read, annotation is skipped, and wrapped blocks are joined', () => {
    const text = '# STOCKHOLM 1.0\n#=GF ID Test\n\nA/1-4   AC.G\n#=GR A/1-4 SS HH.H\nB/1-4   ACTG\n#=GC SS_cons ....\n\nA/1-4   TT\nB/1-4   T-\n//\n';
    assert.deepEqual(toFasta(text), { text: '>A/1-4\nAC.GTT\n>B/1-4\nACTGT-', format: 'Stockholm' })
});

test('only the first alignment of a Stockholm collection is read, and that is reported', () => {
    const one = '# STOCKHOLM 1.0\nA AC\nB AG\n//\n';
    assert.deepEqual(toFasta(one + one.replaceAll('A ', 'C ')), { text: '>A\nAC\n>B\nAG', format: 'Stockholm', note: 'The file holds several alignments. Only the first was read.' })
});

test('a file that would shift columns is refused, never padded', () => {
    const clustal = 'CLUSTAL\n\n';
    assert.throws(() => toFasta(clustal + 'a AC\nb AG\n\na TT\n'), /b has 2 columns and a has 4/);
    assert.throws(() => toFasta(clustal + 'a AC\na AG\n'), /name a appears twice/);
    assert.throws(() => toFasta(clustal + 'a\n'), /line 3/i);
    assert.throws(() => toFasta(clustal), /no sequences/)
});

test('the sample Clustal and Stockholm files play exactly like the FASTA one', () => {
    const { run, $ } = openStudio(),
        load = name => {
            run(`load(${JSON.stringify(read('samples/alpha-globins.' + name))}, 'x')`);
            return run('rows.map(r => r.seq)')
        },
        fasta = load('fasta');
    assert.equal(fasta.length, 3);
    assert.deepEqual(load('aln'), fasta);
    assert.equal($('msg').textContent, 'Loaded 3 rows from Clustal format.');
    assert.deepEqual(load('sto'), fasta);
    assert.equal($('msg').textContent, 'Loaded 3 rows from Stockholm format.');
    assert.deepEqual(run('rows.map(r => r.name)'), read('samples/alpha-globins.fasta').match(/(?<=>)\S+/g))
});

test('pasted data is not given the alphabet of the example before it', () => {
    const { run, $ } = openStudio({ agreed: true }),
        paste = text => {
            $('input').value = text;
            $('input').oninput();
            $('load').click();
            return run('kind')
        };
    assert.equal(run('kind'), 'DNA');
    assert.equal(paste('>a\nMVLSPADK'), 'Protein');
    assert.equal(paste('>a\nACGU'), 'RNA');
    $('type').value = 'Protein';
    $('type').onchange();
    assert.equal(paste('>a\nACGT'), 'Protein', 'an alphabet the visitor chose is kept');
    run('demo(0)');
    assert.equal(paste('>a\nACGT'), 'Protein', 'also after opening an example')
});

test('remarks above the first record and bare carriage returns are read', () => {
    const rows = text => openStudio().run(`SS.readAlignment(${JSON.stringify(text)}).rows.map(r => [r.name, r.seq])`),
        two = [['a', 'ACGTACGT'], ['b', 'ACGAACGT']];
    assert.deepEqual(rows(';made by x\n\n>a\nACGT\nACGT\n>b\nACGA\nACGT'), two);
    assert.deepEqual(rows('>a\rACGTACGT\r>b\rACGA\rACGT\r'), two);
    assert.deepEqual(rows('CLUSTAL W\r\ra ACGTACGT\rb ACGAACGT\r'), two)
});

test('T and U are one base where DNA and RNA are mixed, and that is said', () => {
    const page = openStudio(),
        read = (text, type) => page.run(`(({ kind, note, rows, columns }) => [kind, note, rows.map(r => r.seq), columns.every(c => c.conserved)])(SS.readAlignment(${JSON.stringify(text)}, '${type}'))`),
        text = '>dna\nACGTTTACGT\n>rna\nACGUUUACGU';
    assert.deepEqual(read(text, 'Auto'), ['RNA', 'T was read as U.', ['ACGUUUACGU', 'ACGUUUACGU'], true]);
    assert.deepEqual(read(text, 'DNA'), ['DNA', 'U was read as T.', ['ACGTTTACGT', 'ACGTTTACGT'], true]);
    // In a protein U is selenocysteine.
    assert.deepEqual(read('>a\nMTU\n>b\nMTT', 'Protein')[2], ['MTU', 'MTT'])
});

test('variant tables with remarks, quotes, spaces and lists of alleles are read', () => {
    const { run } = openStudio(),
        place = (text, seq = 'AC-GT', first = 10, kind = 'DNA') => run(`(() => {
            const { columns } = SS.readAlignment('>r\\n${seq}', '${kind}');
            SS.numberColumns(columns, '${seq}', ${first});
            const { found, issues } = SS.placeVariants(columns, '${kind}', ${JSON.stringify(text)});
            return [found.map(v => v.p + v.r + v.a).join(' '), issues]
        })()`);
    for (const text of [
        '# from my lab\nCHROM,POS,REF,ALT\nchr1,11,C,A', '# pos of my lab\nCHROM,POS,REF,ALT\nchr1,11,C,A',
        '##fileformat=VCFv4\n# note\n#CHROM\tPOS\tID\tREF\tALT\nchr1\t11\t.\tC\tA', '"POS"\t"REF"\t"ALT"\n"11"\t"C"\t"A"',
        'chr 1,11,C,A', 'sample 1 a,11,C,A', 'chr1,11,,C,A', '\t11\tC\tA', '11 , C , A', 'POS,REF,ALT\r11,C,A', '11 C A'
    ]) assert.deepEqual(place(text), ['11CA', {}], text);
    for (const text of ['CHROM,POS,REF,ALT\n"chr1","11","C","A,T"', 'chr1,11,C,"A,T"', 'chr1,11,C,"A, T"', 'chr1 11 . C A,T', '#CHROM POS ID REF ALT\nchr1 11 . C A,T'])
        assert.deepEqual(place(text), ['11CA 11CT', {}], text);
    assert.deepEqual(place('2,T,A', 'MUK', 1, 'Protein'), ['', { 'REF mismatch': 1 }], 'selenocysteine is not threonine');
    // Selenocysteine and pyrrolysine are amino acids. X, B, Z and J stand for several.
    assert.deepEqual(place('2,U,C\n1,M,U\n3,O,K\n1,M,O', 'MUO', 1, 'Protein'), ['2UC 1MU 3OK 1MO', {}]);
    assert.deepEqual(place('1,M,X\n1,M,B\n1,M,*\n2,U,U', 'MU', 1, 'Protein'), ['', { 'not one amino acid': 4 }]);
    assert.deepEqual(place('3,T,A', 'ACU', 1, 'RNA'), ['3TA', {}])
});

test('reports count one thing as one, end without a loose dot, and leave empty cells empty', () => {
    const { run, $ } = openStudio();
    run("($('type').value = 'Protein', load('>a\\nMUKLA', 'x'), 1)");
    assert.equal($('msg').textContent, 'Loaded 1 row.');
    run("($('variants').value = '1,M,A', variants(), 1)");
    assert.equal($('report').textContent, '1 mapped alternate allele');
    run("($('variants').value = '1,M,A\\n3,K,A\\n2,T,A', variants(), 1)");
    assert.equal($('report').textContent, '2 mapped alternate alleles · REF mismatch (1)');
    assert.equal(run("table(['a', 'b', 'c'], [[undefined, null, 0]])").match(/<td>.*<\/td>/)[0], '<td></td><td></td><td>0</td>')
});
