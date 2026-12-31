// A wrong file, or a right file in a wrong format, brings a warning that names it, and what is open stays as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { RIGHT, WRONG, FASTA, PDB, VCF, GFF, VALUES, asFile } from './helpers/files.js';

const settle = () => new Promise(r => setTimeout(r, 4)),
    MINE = "$('type').value = 'Auto'; load('>a\\nMKTAYIAKQRQISFVKSHFSRQ\\n>b\\nMKTAYIAKQRQISFVKTHFSRQ', 'Mine'); 1",
    work = page => page.run("JSON.stringify([label, raw, variantText, tracks, ownTracks, shapes, $('variants').value, $('alignText').value])"),
    BOXES = { fasta: '', vcf: 'variants', alignFile: 'sequences', ownOpen: 'gff', ownFile: 'values', shapeFiles: 'structure', tuneFile: 'music', restore: 'session', loadTop: 'session', exportLoad: 'session' };
function open() {
    const page = openStudio();
    page.run(MINE);
    page.run('globalThis.told = []; const tellBefore = tell; tell = s => { told.push(s); tellBefore(s) }; 1');
    return page
}
async function choose(page, box, file) {
    page.run('told.length = 0');
    page.$(box).onchange.call({ files: [file], value: 'x' });
    await settle();
    const shown = page.$('changeBox').open ? page.$('changeTitle').textContent + ' ' + page.$('changeSays').textContent : '';
    return { shown, told: page.run('told.join(" ")') }
}
const answer = async (page, k) => {
    page.$('changeActions').children[k].onclick();
    await settle()
};

for (const [box, group] of Object.entries(BOXES)) test('the box ' + box + ' warns about every wrong file and changes nothing', async () => {
    const page = open(),
        before = work(page);
    for (const [name, [data]] of Object.entries(WRONG)) {
        const { shown, told } = await choose(page, box, asFile(name, data));
        assert.ok(shown.includes(name), box + ' ' + name + ': ' + shown);
        assert.ok(told.includes(name), box + ' ' + name + ' told: ' + told);
        assert.equal(work(page), before, box + ' ' + name);
        await answer(page, 0);
        assert.equal(work(page), before, box + ' ' + name)
    }
    if (group) for (const [name, [data, kind]] of Object.entries(RIGHT)) {
        const is = { fasta: 'sequences', clustal: 'sequences', stockholm: 'sequences', rows: 'sequences', midi: 'music', musicxml: 'music', mxl: 'music' }[kind] ?? kind;
        if (is === group || is === 'matrix' && box === 'ownFile') continue;
        const { shown } = await choose(page, box, asFile(name, data));
        assert.ok(shown.includes(name), box + ' ' + name + ': ' + shown);
        assert.equal(work(page), before, box + ' ' + name);
        await answer(page, 1)
    }
});

test('the warning says what the file is, what the box takes and what to do', async () => {
    const page = open(),
        { shown } = await choose(page, 'restore', asFile('paper.pdf', WRONG['paper.pdf'][0]));
    assert.match(shown, /paper\.pdf cannot be used here/);
    assert.match(shown, /It is a PDF document/);
    assert.match(shown, /session file/);
    assert.match(shown, /Nothing was changed/)
});

test('a file for another box can be opened where it belongs', async () => {
    const page = open();
    await choose(page, 'vcf', asFile('f.gff3', GFF));
    assert.equal(page.$('changeActions').children[0].textContent, 'Open as tracks');
    await answer(page, 0);
    assert.match(page.$('changeTitle').textContent, /^Add the tracks in f\.gff3/);
    await answer(page, 0);
    assert.equal(page.run('tracks.length'), 1)
});

test('content that is not what the name says is opened only after a warning', async () => {
    for (const [name, text, as, after] of [['x.pdb', FASTA, 'sequences', /Replace your data with x\.pdb/], ['x.json', FASTA, 'sequences', /Replace/], ['x.fasta', PDB, 'a structure', /Add x/], ['x.gff3', VCF, 'variants', /Add the variants/], ['x.csv', PDB, 'a structure', /Add x/]]) {
        const page = open(),
            before = work(page),
            { shown } = await choose(page, 'fasta', asFile(name, text));
        assert.match(shown, /does not hold what its name says/, name);
        assert.equal(page.$('changeActions').children[0].textContent, 'Open as ' + as);
        await answer(page, 1);
        assert.equal(work(page), before);
        await choose(page, 'fasta', asFile(name, text));
        await answer(page, 0);
        assert.match(page.$('changeTitle').textContent, after, name)
    }
});

test('a name that says nothing is no reason for a warning', async () => {
    for (const [text, title] of [[FASTA, /^Replace your data/], [PDB, /^Add x/], [VCF, /^Add the variants/], [GFF, /^Add the tracks/], [VALUES, /^Add the values/]]) {
        const page = open();
        await choose(page, 'fasta', asFile('x.txt', text));
        assert.match(page.$('changeTitle').textContent, title)
    }
});

test('a table of values is not taken for variants', async () => {
    const page = open();
    await choose(page, 'fasta', asFile('val.csv', VALUES));
    await answer(page, 0);
    assert.equal(page.run('ownTracks.length'), 1);
    assert.equal(page.run('variantText'), '')
});

test('a right file with a mistake in it says where the mistake is', async () => {
    const page = open(),
        before = work(page),
        said = async (box, name, text) => (await choose(page, box, asFile(name, text))).shown;
    assert.match(await said('fasta', 'x.fasta', '>a\nMKTA\n>b\nMK7A\n'), /x\.fasta could not be opened.*Line 4 has "7"/s);
    await answer(page, 0);
    assert.match(await said('ownOpen', 'x.gff3', 'a me domain 2 9 . + . ID=d\n'), /x\.gff3 .*nine columns with tabs/s);
    await answer(page, 0);
    assert.match(await said('shapeFiles', 'x.pdb', 'HEADER    X\nEND\n'), /x\.pdb.*No protein coordinates/s);
    await answer(page, 0);
    assert.match(await said('tuneFile', 'x.mid', Buffer.from('4d546864000000', 'hex')), /x\.mid could not be opened/);
    await answer(page, 0);
    assert.match(await said('restore', 'x.json', '{"version":1,"rows":[1],"raw":">a\\nA","settings":{}}'), /^Replace/);
    await answer(page, 0);
    assert.match(page.$('changeTitle').textContent, /x\.json could not be opened/);
    assert.equal(work(page), before)
});

test('one wrong file among several stops all of them', async () => {
    const page = open(),
        before = work(page),
        files = [asFile('seq.fasta', FASTA), asFile('paper.pdf', WRONG['paper.pdf'][0])];
    page.$('fasta').onchange.call({ files, value: 'x' });
    await settle();
    assert.match(page.$('changeTitle').textContent, /paper\.pdf cannot be used here/);
    assert.equal(work(page), before)
});

test('an aligned file gives its sequences to be aligned anew', async () => {
    const page = open();
    await choose(page, 'alignFile', asFile('aln.sto', RIGHT['aln.sto'][0]));
    assert.equal(page.run('alignInput().length'), 2);
    assert.match(page.$('alignNote').textContent, /^Read 2 sequences\./)
});

test('the Explorer names a wrong file and keeps its alignment', async () => {
    const page = openStudio({ file: 'explore.html' }),
        title = page.$('title').textContent;
    for (const [name, [data]] of Object.entries({ ...WRONG, 's.pdb': RIGHT['s.pdb'], 'v.vcf': RIGHT['v.vcf'] })) {
        page.$('file').files = [asFile(name, data)];
        await page.$('file').onchange();
        assert.equal(page.$('title').textContent, title, name);
        assert.match(page.$('say').textContent, /^Not opened\. /, name);
        assert.ok(page.$('say').textContent.includes(name), name)
    }
    assert.match(page.$('say').textContent, /v\.vcf is a list of variants/)
});

test('Import keeps to the size that each kind of file may have', async () => {
    const page = openStudio();
    for (const [name, start, unit, times, most, end = ''] of [
        ['big.json', '{"app":"Nucleotune","settings":{},"rows":[],"raw":"', 'A', 2.1e7, '20 MB', '"}'],
        ['big.gff3', '##gff-version 3\n', 'a\tb\tdomain\t1\t3\t.\t+\t.\tID=x\n', 2e5, '5 MB'],
        ['big.fasta', '>x\n', 'ACGT', 1.5e6, '5 MB']
    ]) {
        page.run('globalThis.bigFile = { name: ' + JSON.stringify(name) + ', size: ' + (start.length + unit.length * times) + ', text: async () => ' + JSON.stringify(start) + ' + ' + JSON.stringify(unit) + '.repeat(' + times + ') + ' + JSON.stringify(end) + ' }; 1');
        const before = page.run('raw + tracks.length + label');
        await page.wait('openFile(bigFile)');
        assert.match(page.$('changeBox').textContent, new RegExp(name.replace('.', '\\.') + ' is too large.*' + most, 's'), name);
        assert.equal(page.run('raw + tracks.length + label'), before);
        await answer(page, 0)
    }
});
