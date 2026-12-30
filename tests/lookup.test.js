// The databases to look records up in, and what each one is asked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const names = run => run("Array.from($('db').options).map(o => o.value)");

test('only databases that answer a browser are offered', () => {
    const { run } = openStudio();
    // RNAcentral sends no permission for other sites to read its records, so a lookup there could only fail.
    assert.deepEqual(names(run), ['UniProt · protein', 'ENA · nucleotide', 'NCBI · DNA', 'NCBI · RNA', 'AlphaFold DB · protein and model', 'miRBase · microRNA', 'Pfam · protein family', 'Pfam · profile', 'PDB · structure'])
});

test('each database suggests an identifier of its own', () => {
    const { run, $ } = openStudio(),
        hints = names(run).map(name => { run(`($('db').value = '${name}', $('db').onchange(), 1)`); return $('accession').placeholder });
    assert.deepEqual(hints, ['P69905', 'X56734', 'NC_012920.1', 'NM_000518.5', 'P69905', 'hsa-miR-21-5p', 'PF00034', 'PF00018', '1A3N'])
});

for (const [name, id, host, kind, letters] of [
    ['UniProt · protein', 'P69905', 'rest.uniprot.org', 'Protein', 'MVLSPADKTN'],
    ['ENA · nucleotide', 'X56734', 'www.ebi.ac.uk', 'DNA', 'ACGTTGCA'],
    ['NCBI · DNA', 'NC_012920.1', 'eutils.ncbi.nlm.nih.gov', 'DNA', 'ACGTTGCA'],
    ['NCBI · RNA', 'NM_000518.5', 'eutils.ncbi.nlm.nih.gov', 'RNA', 'ACGUUGCA']
]) test(name + ' is asked for the record and loads it as ' + kind, async () => {
    const { run, give } = openStudio(), asked = [];
    give('fetch', async url => {
        asked.push(url);
        let sent = false;
        const value = new TextEncoder().encode('>' + id + '\n' + letters.replaceAll('U', 'T'));
        return { ok: true, body: { getReader: () => ({ read: async () => sent ? { done: true } : (sent = true, { value, done: false }), cancel() {} }) } }
    });
    run(`($('db').value = '${name}', $('accession').value = '${id}', void $('fetchBtn').click(), 1)`);
    for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 1));
    // The record is shown first, and imported when you say so.
    assert.equal(run("$('pickBox').open"), true);
    assert.match(run("$('pickTable').textContent"), new RegExp(id.replace('.', '\\.')));
    run("($('pickActions').querySelectorAll('button')[1].click(), 1)");
    for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 1));
    assert.equal(new URL(asked[0]).hostname, host);
    assert.ok(asked[0].includes(id));
    assert.deepEqual(run('[kind, rows[0].seq, label]'), [kind, letters, name + ' · ' + id])
});

test('orthologs from Ensembl come in a window to choose from, and several are imported on the human columns', async () => {
    const { run, give } = openStudio(), asked = [],
        pair = (species, id, human, other, perc) => ({ source: { id: 'ENSG1', protein_id: 'ENSP1', align_seq: human }, target: { species, id, protein_id: id + 'P', align_seq: other, perc_id: perc } });
    give('fetch', async url => (asked.push(url), { ok: true, json: async () => ({ data: [{ homologies: [
        pair('danio_rerio', 'Z1', 'MV-LSP', 'MVKLTP', 40), pair('mus_musculus', 'M1', 'MVLSP', 'MVLTP', 90), pair('mus_musculus', 'M2', 'MVLSP', 'MILTA', 50)] }] }) }));
    run("($('symbol').value = 'HBB', void $('homolog').click(), 1)");
    for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 1));
    // One request for every species, with nothing but the gene name.
    assert.equal(asked.length, 1);
    assert.ok(asked[0].includes('/HBB?') && asked[0].includes('target_species=mus_musculus') && asked[0].includes('target_species=danio_rerio'));
    assert.equal(run("$('pickBox').open"), true);
    // The best match of each species is ticked at first, mouse before fish.
    assert.deepEqual(run("Array.from($('pickTable').querySelectorAll('input'), b => b.checked)"), [true, false, true]);
    run("($('pickActions').querySelectorAll('button')[1].click(), 1)");
    for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 1));
    assert.deepEqual(run('rows.map(r => r.seq)'), ['MVLSP', 'MVLTP', 'MVLTP']);
    assert.match(run('label'), /HBB orthologs/)
});

const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 1)) },
    record = (text, status = 200) => ({ ok: status === 200, status, body: { getReader: () => { let sent = false; return { read: async () => sent ? { done: true } : (sent = true, { value: new TextEncoder().encode(text), done: false }), cancel() {} } } } });

test('a record keeps the name of the database it came from, and Enter asks for it', async () => {
    const { run, give, $ } = openStudio();
    let answer;
    give('fetch', () => new Promise(done => answer = done));
    run("($('accession').value = 'P69905', $('accession').onkeydown({ key: 'Enter' }), 1)");
    run("($('db').value = 'NCBI · DNA', 1)");
    answer(record('>P69905\nMVLSPADKTN'));
    await settle();
    assert.match($('pickIntro').textContent, /^UniProt · protein sent/);
    run("($('pickActions').querySelectorAll('button')[1].click(), 1)");
    await settle();
    assert.equal(run('label'), 'UniProt · protein · P69905')
});

test('a record that is too long is refused before it is offered, and only a failed request blames the network', async () => {
    const { run, give, $ } = openStudio(),
        ask = async fetch => {
            give('fetch', fetch);
            run("($('db').value = 'ENA · nucleotide', $('accession').value = 'X1234', void $('fetchBtn').click(), 1)");
            await settle();
            assert.equal(run("!!$('pickBox').open"), false);
            return $('remote').textContent
        };
    assert.equal(await ask(async () => record('>x\n' + 'ACGTA'.repeat(5000))), 'Choose a record of up to 20,000 letters. Open source');
    assert.equal(await ask(async () => record('', 404)), 'HTTP 404. Open source');
    assert.match(await ask(async () => { throw TypeError('Failed to fetch') }), /^Failed to fetch\. Browser or network restrictions.*Upload data\.$/)
});

test('only a PDB code is looked up in the Protein Data Bank', async () => {
    const { run, give, $ } = openStudio(), asked = [];
    give('fetch', async url => (asked.push(url), record('', 404)));
    run("($('db').value = 'PDB · structure', $('accession').value = 'HELLO', void $('fetchBtn').click(), 1)");
    await settle();
    assert.deepEqual([asked, run('view'), $('notice').textContent], [[], 'data', 'Enter a PDB code, such as 1A3N.'])
});

test('two answers at once are shown one after the other, and more than the most cannot be taken', async () => {
    const { run, $ } = openStudio();
    run("(globalThis.done = [], ['one', 'two'].forEach(title => pickFrom({ title, columns: ['a'], items: [[1], [2], [3]], checked: [0, 1, 2], most: 2, actions: [{ label: 'Import', value: title }] }).then(x => done.push(x && [x.action, x.picked]))), 1)");
    await settle();
    assert.equal($('pickTitle').textContent, 'one');
    const button = () => $('pickActions').querySelector('button');
    assert.equal(button().disabled, true);
    assert.match($('pickCount').textContent, /Choose 2 or fewer/);
    run("($('pickTable').querySelectorAll('input')[0].checked = false, $('pickTable').onchange(), 1)");
    assert.equal(button().disabled, false);
    button().click();
    await settle();
    assert.equal($('pickTitle').textContent, 'two');
    run("($('pickBox').close(), 1)");
    await settle();
    assert.deepEqual(run('done'), [['one', [1, 2]], null])
});

test('a record chosen in a window that had to wait is imported', async () => {
    const { run, give, $ } = openStudio();
    give('fetch', async () => record('>P69905\nMVLSPADKTN'));
    run("(pickFrom({ title: 'first', columns: ['a'], items: [[1]], checked: [0], actions: [{ label: 'Import', value: 'load' }] }).then(() => load('>other\\nACGT', 'other')), 1)");
    run("($('accession').value = 'P69905', void $('fetchBtn').click(), 1)");
    await settle();
    $('pickActions').querySelector('button').click();
    await settle();
    assert.equal($('pickTitle').textContent, 'Import P69905?');
    $('pickActions').querySelectorAll('button')[1].click();
    await settle();
    assert.equal(run('label'), 'UniProt · protein · P69905')
});

test('structures of an example are not fetched for other sequences', () => {
    const { run } = openStudio({ agreed: true });
    run("(globalThis.asked = [], getStructures = codes => (asked.push(codes), Promise.resolve()), 1)");
    const i = run('shelf.findIndex(x => shelfStructures[x[2]])');
    run(`(ACTIONS.pick(${i}), load('>mine\\nACGTACGT', 'mine'), setView('science'), 1)`);
    assert.deepEqual(run('asked'), []);
    run(`(setView('music'), ACTIONS.pick(${i}), setView('science'), 1)`);
    assert.equal(run('asked.length'), 1)
});

test('a sequence pasted where a name belongs is not sent anywhere', async () => {
    const { run, give, $ } = openStudio(),
        asked = [];
    give('fetch', async url => (asked.push(url), { ok: false, status: 404 }));
    for (const name of names(run).filter(x => !x.startsWith('miRBase')))
        for (const seq of ['MVLSPADKTNVKAAWG', 'acgtacgtacgt']) {
            run(`($('db').value = '${name}', $('accession').value = '${seq}', void $('fetchBtn').click(), 1)`);
            await new Promise(r => setTimeout(r, 1));
            assert.match($('notice').textContent, /looks like a sequence, so nothing was sent/, name)
        }
    run("($('symbol').value = 'MVLSPADKTNVKAAWG', void $('homolog').click(), 1)");
    await new Promise(r => setTimeout(r, 1));
    assert.deepEqual(asked, []);
    // Names with digits, or as short as a gene symbol, still go.
    for (const id of ['HBB_HUMAN', 'P69905-1']) run(`($('db').value = 'UniProt · protein', $('fetchBtn').disabled = false, $('accession').value = '${id}', void $('fetchBtn').click(), 1)`);
    run("($('symbol').value = 'CATSPERG', void $('homolog').click(), 1)");
    await new Promise(r => setTimeout(r, 1));
    assert.equal(asked.length, 3)
});
