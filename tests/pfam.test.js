// Pfam families looked up at InterPro: the seed alignment is read, shown member by member, and imported aligned.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import '../js/core/pfam.js';
import '../js/core/sources.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS,
    SEED = `# STOCKHOLM 1.0
#=GF ID   Cytochrom_C
#=GF AC   PF00034.28
#=GF DE   Cytochrome c
#=GS CYC_HORSE/2-104 AC P00004.2
#=GS C552_PSEAE/24-103 AC P00099.1
#=GS CY_THIN/1-60 AC Q12345.1
CYC_HORSE/2-104      GDVEK..GKKIF-
C552_PSEAE/24-103    -..EDpaGKA.FA
CY_THIN/1-60         GD..K..GK----
#=GC seq_cons        GD.EK..GKKIF.

CYC_HORSE/2-104      VQKCA
C552_PSEAE/24-103    AKCAA
CY_THIN/1-60         --K-A
//
`;

test('a seed alignment gives the family, and each member with its accession, residues and letters joined across blocks', () => {
    const f = SS.readPfamSeed(SEED);
    assert.deepEqual([f.id, f.name, f.members.length], ['PF00034', 'Cytochrome c', 3]);
    assert.deepEqual(f.members[0], { name: 'CYC_HORSE', acc: 'P00004', from: 2, to: 104, seq: 'GDVEK..GKKIF-VQKCA' })
});

test('the chosen members become aligned FASTA in capitals, without columns that every chosen row leaves empty', () => {
    const f = SS.readPfamSeed(SEED),
        both = SS.pfamFasta([f.members[0], f.members[2]]).split('\n');
    assert.deepEqual(both, ['>CYC_HORSE P00004 residues 2-104', 'GDVEKGKKIFVQKCA', '>CY_THIN Q12345 residues 1-60', 'GD--KGK-----K-A']);
    // With the second member, its letters outside the model come back as columns of their own.
    assert.equal(SS.pfamFasta(f.members).split('\n')[3], '---EDPAGKA-FAAKCAA')
});

test('what InterPro sends packed with gzip is unpacked, and plain text is read as it is', async () => {
    assert.equal(await SS.unpackText(gzipSync(SEED)), SEED);
    assert.equal(await SS.unpackText(new TextEncoder().encode('plain')), 'plain')
});

test('Pfam codes link to InterPro', () => {
    assert.deepEqual(SS.sourceLinks('Cytochrome c · PF00034').filter(x => x.url).map(x => x.url), ['https://www.ebi.ac.uk/interpro/entry/pfam/PF00034/'])
});

const settle = async () => { for (let i = 0; i < 30; i++) await new Promise(r => setTimeout(r, 1)) };
const answer = (status, text) => async url => ({ status, ok: status < 300, url, arrayBuffer: async () => new TextEncoder().encode(text).buffer });

test('From Databases asks InterPro for the family, shows its members, and imports those ticked as an aligned protein family', async () => {
    const { run, give } = openStudio(),
        asked = [];
    give('fetch', async url => (asked.push(url), answer(200, SEED)(url)));
    run("($('db').value = 'Pfam · protein family', $('db').onchange(), 1)");
    assert.equal(run("$('accession').placeholder"), 'PF00034');
    run("($('accession').value = 'pf00034', void $('fetchBtn').click(), 1)");
    await settle();
    assert.equal(new URL(asked[0]).hostname, 'www.ebi.ac.uk');
    assert.match(asked[0], /entry\/pfam\/PF00034\/\?annotation=alignment:seed$/);
    assert.equal(run("$('pickBox').open"), true);
    assert.match(run("$('pickTitle').textContent"), /PF00034, Cytochrome c/);
    assert.match(run("$('pickTable').textContent"), /CYC_HORSE.*P00004.*2-104/);
    // Leave out the second member, then import.
    run("($('pickTable').querySelectorAll('input')[1].checked = false, $('pickTable').onchange(), $('pickActions').querySelectorAll('button')[1].click(), 1)");
    await settle();
    assert.deepEqual(run('[kind, rows.length, rows.map(r => r.name), rows[0].seq, label]'),
        ['Protein', 2, ['CYC_HORSE P00004 residues 2-104', 'CY_THIN Q12345 residues 1-60'], 'GDVEKGKKIFVQKCA', 'Cytochrome c · PF00034']);
    assert.match(run("$('remote').textContent"), /Loaded 2 of 3 members of PF00034/);
    assert.match(run("$('dataLabel').innerHTML"), /interpro\/entry\/pfam\/PF00034/)
});

for (const [why, status, text, said] of [
    ['a busy InterPro', 429, '', /busy/],
    ['a throttled answer', 200, '{"detail": "Request was throttled. Please try again later."}', /busy/],
    ['a family that does not exist', 404, '', /no Pfam family PF99999/]
]) test(why + ' is said plainly, with a link to InterPro, and nothing is replaced', async () => {
    const { run, give } = openStudio({ url: '?lib=0' });
    give('fetch', answer(status, text));
    run(`($('db').value = 'Pfam · protein family', $('accession').value = '${status === 404 ? 'PF99999' : 'PF00034'}', void $('fetchBtn').click(), 1)`);
    await settle();
    assert.match(run("$('remote').textContent"), said);
    assert.match(run("$('remote').innerHTML"), /href="https:\/\/www\.ebi\.ac\.uk\/interpro\/entry\/pfam\//);
    assert.equal(run('rows.length'), 3);
    assert.equal(run("$('fetchBtn').disabled"), false)
});

test('only a Pfam code is sent', () => {
    const { run, give } = openStudio();
    let asked = 0;
    give('fetch', async () => (asked++, {}));
    run("($('db').value = 'Pfam · protein family', $('accession').value = 'P69905', void $('fetchBtn').click(), 1)");
    assert.equal(asked, 0)
});

test('a structure is chosen only if it holds most of the member\'s part, crystals and sharp ones first', () => {
    assert.equal(SS.pdbCover('A/B=2-105', 2, 104), 1);
    assert.equal(SS.pdbCover('A=1-30, B=60-80', 1, 100), .51);
    const known = SS.readPdbOf({ results: [{ primaryAccession: 'P00004', uniProtKBCrossReferences: [
        { database: 'PDB', id: '1AKK', properties: [{ key: 'Method', value: 'NMR' }, { key: 'Resolution', value: '-' }, { key: 'Chains', value: 'A=2-105' }] },
        { database: 'PDB', id: '1CRC', properties: [{ key: 'Method', value: 'X-ray' }, { key: 'Resolution', value: '2.08 A' }, { key: 'Chains', value: 'A/B=2-105' }] },
        { database: 'PDB', id: '1HRC', properties: [{ key: 'Method', value: 'X-ray' }, { key: 'Resolution', value: '1.90 A' }, { key: 'Chains', value: 'A=2-105' }] },
        { database: 'PDB', id: '9PEP', properties: [{ key: 'Method', value: 'X-ray' }, { key: 'Resolution', value: '1.10 A' }, { key: 'Chains', value: 'P=10-20' }] },
        { database: 'EMBL', id: 'X1' }] }] });
    assert.deepEqual(known.P00004.map(s => s.id), ['1AKK', '1CRC', '1HRC', '9PEP']);
    assert.equal(SS.bestPdb(known.P00004, 2, 104).id, '1HRC');
    assert.equal(SS.bestPdb(known.P00004, 200, 300), null);
    assert.equal(SS.bestPdb(undefined, 1, 10), null)
});

test('after a family is imported, members with a structure are offered, and those ticked are fetched for their rows', async () => {
    const { run, give } = openStudio(),
        asked = [];
    give('fetch', async url => {
        asked.push(url);
        if (url.includes('rest.uniprot.org')) return { ok: true, json: async () => ({ results: [
            { primaryAccession: 'P00004', uniProtKBCrossReferences: [{ database: 'PDB', id: '1HRC', properties: [{ key: 'Method', value: 'X-ray' }, { key: 'Resolution', value: '1.90 A' }, { key: 'Chains', value: 'A=2-105' }] }] },
            { primaryAccession: 'Q12345', uniProtKBCrossReferences: [{ database: 'PDB', id: '9ZZZ', properties: [{ key: 'Method', value: 'X-ray' }, { key: 'Chains', value: 'A=40-60' }] }] }] }) };
        return answer(200, SEED)(url)
    });
    run("(getStructures = codes => (globalThis.wanted = codes, Promise.resolve()), 1)");
    run("($('db').value = 'Pfam · protein family', $('accession').value = 'PF00034', void $('fetchBtn').click(), 1)");
    await settle();
    run("($('pickActions').querySelectorAll('button')[1].click(), 1)");
    await settle();
    // Only the accessions of the members are sent to UniProt.
    assert.match(decodeURIComponent(asked[1]), /accession:P00004 OR accession:P00099 OR accession:Q12345/);
    assert.equal(run("$('pickBox').open"), true);
    assert.equal(run("$('pickTitle').textContent"), 'Add structures?');
    // The second structure holds too little of its member, so only one is offered.
    assert.match(run("$('pickIntro').textContent"), /^1 of the 3 members/);
    assert.match(run("$('pickTable').textContent"), /CYC_HORSE.*1HRC.*X-ray, 1\.9 Å.*100%/);
    run("($('pickActions').querySelector('button').click(), 1)");
    await settle();
    assert.deepEqual(run('wanted'), ['1HRC']);
    assert.match(run("$('remote').textContent"), /Loaded 3 of 3 members of PF00034\. Fetching 1HRC/)
});

test('a long chain finds the row that is one of its domains', async () => {
    await import('../js/core/structure.js');
    const chain = 'MSTQ'.repeat(40) + 'GDVEKGKKIFVQKCAQCHTVEKGGKHKTGPNLHGLFGRKTGQAPGF' + 'WRYP'.repeat(60),
        domain = 'GDVEKGKKIFVQKCAQCHTVEKGGKHKTGPNLHGLFGRKTGQAPGF';
    const hit = SS.matchChain(chain, domain);
    assert.ok(hit && hit.identity === 1);
    assert.equal(hit.at.filter(j => j >= 0).length, domain.length);
    assert.equal(SS.matchChain(chain, 'LLLLKKKKEEEEDDDDAAAAWWWWYYYYHHHH'), null)
});

test('no more members can be ticked than the app can load', async () => {
    const { run, give, $ } = openStudio(),
        many = '# STOCKHOLM 1.0\n#=GF ID Big\n' + Array.from({ length: 80 }, (_, i) => 'M' + i + '/1-4 MKVL\n').join('') + '//\n';
    give('fetch', answer(200, many));
    run("($('db').value = 'Pfam · protein family', $('accession').value = 'PF00001', void $('fetchBtn').click(), 1)");
    await settle();
    assert.match($('pickIntro').textContent, /up to 64\./);
    const load = () => $('pickActions').querySelectorAll('button')[1];
    assert.equal(load().disabled, false);
    run("($('pickAll').onclick(), 1)");
    assert.equal(load().disabled, true);
    run("(Array.from($('pickTable').querySelectorAll('input')).slice(64).forEach(b => b.checked = false), $('pickTable').onchange(), 1)");
    load().click();
    await settle();
    assert.equal(run('rows.length'), 64)
});

test('a family plays at once, and structures are not offered for other sequences', async () => {
    const { run, give, $ } = openStudio();
    let known;
    give('fetch', url => url.includes('rest.uniprot.org') ? new Promise(done => known = done) : answer(200, SEED)(url));
    run("(globalThis.played = [], play = async () => { played.push(label) }, 1)");
    run("($('db').value = 'Pfam · protein family', $('accession').value = 'PF00034', void $('fetchBtn').click(), 1)");
    await settle();
    run("($('pickActions').querySelector('button').click(), 1)");
    await settle();
    assert.deepEqual(run('played'), ['Cytochrome c · PF00034']);
    run("(load('>mine\\nACGT', 'mine'), 1)");
    known({ ok: true, json: async () => ({ results: [] }) });
    await settle();
    assert.equal(run('played.length'), 1);
    assert.match($('remote').textContent, /The sequences changed, so no structures were added\.$/)
});

test('a packed answer is unpacked up to a limit', async () => {
    await assert.rejects(SS.unpackText(gzipSync('A'.repeat(5000)), 4000), /too large/);
    assert.equal((await SS.unpackText(gzipSync('A'.repeat(4000)), 4000)).length, 4000);
    await assert.rejects(SS.unpackText(new TextEncoder().encode('A'.repeat(5000)), 4000), /too large/)
});
