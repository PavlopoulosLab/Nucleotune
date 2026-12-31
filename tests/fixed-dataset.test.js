// Found in the review of 30 December 2026: data that were read as something else, mixed up or lost.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const later = async (n = 40) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 1)) },
    asks = page => page.run("$('changeBox').open === true"),
    press = async (page, n) => { page.$('changeActions').children[n].click(); await later() },
    P = 'MKTAYIAKQRQISFVKSHFSRQ',
    own = (text, options = {}) => {
        const page = openStudio(options);
        page.run(`($('type').value = 'Auto', load(${JSON.stringify(text)}, 'Mine'), 1)`);
        return page
    },
    pdb = (letters, b = () => 10) => {
        const three = { G: 'GLY', A: 'ALA', V: 'VAL', L: 'LEU', I: 'ILE', P: 'PRO', F: 'PHE', W: 'TRP', M: 'MET', S: 'SER', T: 'THR', N: 'ASN', Q: 'GLN', Y: 'TYR', D: 'ASP', E: 'GLU', K: 'LYS', R: 'ARG', H: 'HIS', C: 'CYS' };
        let n = 0;
        return [...letters].flatMap((l, i) => ['N', 'CA', 'C'].map((a, k) => 'ATOM  ' + String(++n).padStart(5) + '  ' + a.padEnd(3) + ' ' + three[l] + ' A' + String(i + 1).padStart(4) + '    ' + (i * 3.8 + k).toFixed(3).padStart(8) + '   0.000   0.000  1.00' + b(i).toFixed(2).padStart(6) + '           ' + a[0])).join('\n') + '\nEND\n'
    };

test('sequences to align are read by their letters, not by the alphabet of the example that is open', async () => {
    for (const [url, text, kind] of [['', `>one\n${P}\n>two\nMKTAYIAKISFVKSHFSRQ`, 'Protein'], ['?lib=0', '>one\nACGTACGTAC\n>two\nACGTCGTAC', 'DNA']]) {
        const page = openStudio({ url, agreed: true });
        page.give('setTimeout', setTimeout);
        page.$('alignText').value = text;
        await page.wait('alignNow()');
        assert.deepEqual(page.run("[kind, val('type')]"), [kind, kind]);
        if (kind === 'Protein') assert.equal(page.run('rows[1].seq'), 'MKTAYIAK---ISFVKSHFSRQ')
    }
});

test('structures of an example that come late do not take the place of one that the visitor added', async () => {
    const page = own('>a\n' + P), files = JSON.stringify([{ name: 'late.pdb', text: pdb(P) }]);
    page.give('setTimeout', setTimeout);
    page.run(`(addStructures([{ name: 'mine.pdb', text: ${JSON.stringify(pdb(P))} }]), 1)`);
    page.run(`(offerFiles(${files}, true), 1)`);
    await later();
    assert.equal(asks(page), true);
    assert.match(page.$('changeSays').textContent, /replaced/);
    await press(page, 1);
    assert.equal(page.run('shapes[0].name'), 'mine.pdb')
});

test('structures of an example still come after a refresh, and only once', () => {
    const page = openStudio();
    page.run('(ACTIONS.pick(shelf.findIndex(x => shelfStructures[x[2]])), 1)');
    const second = openStudio({ navigation: 'reload', sessionStorage: (page.run('(saveWork(), 1)'), page.sessionStorage) });
    second.run("(globalThis.asked = [], getStructures = async codes => { asked.push(codes) }, setView('science'), setView('music'), setView('science'), 1)");
    assert.equal(second.run('asked.length'), 1);
    assert.equal(page.run("SS.decodeSettings(SS.encodeSettings(collectState())).s.later === undefined"), true, 'a link does not fetch')
});

test('a structure whose B column holds negative scores comes back with a session', () => {
    const page = own('>a\n' + P);
    page.run(`(addStructures([{ name: 'charge.pdb', text: ${JSON.stringify(pdb(P, i => i % 2 ? -1.5 : 1.5))} }]), 1)`);
    assert.equal(page.run('shapes[0].trust[1]'), -1.5);
    const saved = page.run('sessionText()'), second = openStudio();
    second.run(`(openSession(${JSON.stringify(saved)}), 1)`);
    assert.equal(second.run('shapes[0].trust[1]'), -1.5)
});

test('a row that names its own accession keeps its annotations when those of a relative are added', () => {
    const page = openStudio(), entry = accession => ({ ...page.run('TOUR_GLOBIN.entry'), primaryAccession: accession }),
        seq = entry('x').sequence.value;
    page.run(`($('type').value = 'Protein', load('>ONE P11111\\n${seq}\\n>TWO P22222\\n${seq}', 'x'), 1)`);
    page.run(`(addKnown([{ entry: ${JSON.stringify(entry('P11111'))} }, { entry: ${JSON.stringify(entry('P22222'))} }]), 1)`);
    assert.deepEqual(page.run('known.map(k => k.accession)'), ['P11111', 'P22222']);
    page.run(`(addKnown([{ entry: ${JSON.stringify(entry('P11111'))} }]), 1)`);
    assert.deepEqual(page.run('known.map(k => k.accession)'), ['P11111', 'P22222'])
});

test('loading the same text again asks when something was added to it', async () => {
    const page = own('>a\n' + P + '\n>b\n' + P);
    page.run("(ownTracks = [{ name: 'x', row: -1, values: rows[0].seq.split('').map(() => 1) }], refresh(), 1)");
    page.$('load').click();
    await later();
    assert.equal(asks(page), true);
    await press(page, 1);
    assert.equal(page.run('ownTracks.length'), 1)
});

test('a recording is the work of the visitor', async () => {
    const page = openStudio({ url: '?lib=0' });
    page.run("(take = [{ at: 1, length: 1, p: 60, v: 1, sound: 'Piano' }], refresh(), ACTIONS.pick(1), 1)");
    await later();
    assert.equal(asks(page), true);
    assert.match(page.$('changeSays').textContent, /your recording/)
});

test('lines about another contig do not hide that variants belong to another sequence', async () => {
    const page = own('>a\n' + 'ACGT'.repeat(10));
    const line = (c, i) => `${c}\t${i % 40 + 1}\t.\tA\tG`;
    page.$('contig').value = 'chr1';
    page.$('variants').value = '#CHROM\tPOS\tID\tREF\tALT\n' + Array.from({ length: 100 }, (_, i) => line(i < 40 ? 'chr1' : 'chr2', i)).join('\n');
    page.$('apply').click();
    await later();
    assert.equal(asks(page), true);
    assert.match(page.$('changeSays').textContent, /30 of 40/);
    await press(page, 0);
    page.$('contig').value = 'chr2';
    page.$('contig').onchange();
    await later();
    assert.equal(asks(page), true, 'also when the contig is typed afterwards')
});

test('a list from a database does not replace what was opened while it was shown', async () => {
    const page = openStudio();
    page.run("(globalThis.got = 0, pickFrom({ title: 't', effect: 'replace', columns: ['a'], items: [[1]], checked: [0], actions: [{ label: 'Import', value: 'load' }] }).then(x => got = x), 1)");
    await later();
    page.run("($('type').value = 'Auto', load('>new\\nACGT', 'Dropped'), 1)");
    page.$('pickActions').querySelector('button').click();
    await later();
    assert.equal(page.run('got'), null);
    assert.equal(page.run('label'), 'Dropped')
});

test('during a tour a database list names the work under the tour', async () => {
    const page = own('>a\n' + P);
    page.run("(startTour(1), pickFrom({ title: 't', effect: 'replace', columns: ['a'], items: [[1]], checked: [0], actions: [] }), 1)");
    await later();
    assert.match(page.$('pickEffect').textContent, /Mine, 1 row/)
});

test('the window about tracks says when the file has another name for the only row', async () => {
    const page = own('>BRCA1 exon\nACGTACGTACGT');
    page.give('gff', { name: 'x.gff', size: 9, text: async () => 'chrZ\tme\texon\t1\t4\t.\t+\t.\tID=e' });
    page.run('(openFile(gff), 1)');
    await later();
    assert.match(page.$('changeSays').textContent, /calls its sequence chrZ/);
    assert.doesNotMatch(page.$('changeSays').textContent, /by the name/)
});
