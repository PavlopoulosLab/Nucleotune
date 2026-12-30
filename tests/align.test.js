// Aligning sequences in the browser: a guide tree, profiles, and a second round.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
for (const f of ['alignment', 'circle', 'fitschemes', 'properties', 'stats', 'align']) await import('../js/core/' + f + '.js');
const { SS } = globalThis;
const align = (list, kind = 'Protein') => {
    const work = SS.alignSequences(list, kind);
    for (;;) { const { done, value } = work.next(); if (done) return value }
};

test('an alignment keeps every letter in order, and all rows have one length', () => {
    const list = ['MKTAYIAKQRQISFVKSHFSRQ', 'MKTAYIAKQRISFVKSHFSRQ', 'MKTAYIAKQRQISFVKSHF', 'TAYIAKWWQRQISFVKSHFSRQ'],
        rows = align(list);
    assert.deepEqual(rows.map(r => r.replace(/-/g, '')), list);
    assert.equal(new Set(rows.map(r => r.length)).size, 1);
    assert.ok(rows[0].length <= 25, rows.join('\n'));
    assert.equal(rows[2].replace(/^-+|-+$/g, '').replace(/-/g, '').length, 19)
});

test('one deletion becomes one gap, in proteins and in DNA', () => {
    const [a, b] = align(['HEAGAWGHEEPLKRVIDSTTKW', 'HEAGAWGHKRVIDSTTKW']);
    assert.equal(b.match(/-+/g).length, 1);
    assert.equal(b.match(/-+/g)[0].length, 4);
    const [c, d] = align(['ACGTTGCAAGCTAGCTTACG', 'ACGTTGCGCTAGCTTACG'], 'DNA');
    assert.equal(c.length, 20);
    assert.equal(d.match(/-+/g).length, 1)
});

test('the curated alignment of the globins comes back in nearly every column', () => {
    const { run } = openStudio({ url: '?lib=0' }), rows = run('rows.map(r => r.seq)').slice(0, 8),
        made = align(rows.map(r => r.replace(/[^A-Z]/g, ''))),
        // Which letters stand together, for every two rows.
        pairs = list => {
            const out = new Set, n = list.map(() => 0);
            for (let i = 0; i < list[0].length; i++) {
                const here = list.map((r, j) => /[A-Z]/.test(r[i]) ? n[j]++ : -1);
                here.forEach((a, j) => here.forEach((b, k) => j < k && a >= 0 && b >= 0 && out.add([j, k, a, b].join())))
            }
            return out
        },
        truth = pairs(rows), mine = pairs(made);
    assert.ok([...truth].filter(x => mine.has(x)).length / truth.size > .93)
});

test('the page aligns what is typed or loaded, and says what it did', async () => {
    const page = openStudio({ url: '?lib=0' }), { run, $ } = page;
    page.give('setTimeout', setTimeout);
    $('alignText').value = '>one\nMKTAYIAKQRQISFVKSHFSRQ\n>two\nMKTAYIAKISFVKSHFSRQ\n>three\nMKTAYIAKQRQISFVKSHFRQ';
    // What is open is replaced only after a yes.
    const align = async answer => {
            const done = page.wait('alignNow()');
            for (let i = 0; i < 200 && !run("$('changeBox').open === true"); i++) await new Promise(r => setTimeout(r, 5));
            $('changeActions').children[answer].click();
            await done
        },
        before = run('label');
    await align(1);
    assert.equal(run('label'), before);
    assert.match($('alignNote').textContent, /not loaded/);
    await align(0);
    assert.deepEqual(run('rows.map(r => r.name)'), ['one', 'two', 'three']);
    assert.equal(run('rows[1].seq'), 'MKTAYIAK---ISFVKSHFSRQ');
    assert.match($('alignNote').textContent, /3 sequences/);
    $('alignText').value = '>one\nMKT';
    await page.wait('alignNow()');
    assert.match($('alignNote').textContent, /two sequences/i);
    $('alignLoaded').click();
    assert.match($('alignText').value, /^>one\nMKTAYIAKQRQISFVKSHFSRQ\n>two\nMKTAYIAKISF/)
});

test('relatives of a protein come from UniProt by its cluster', async () => {
    const page = openStudio({ url: '?lib=0' }), { run, $ } = page, asked = [];
    page.give('fetch', async url => (asked.push(String(url)), { ok: true, status: 200, headers: { get: () => null }, text: async () => String(url).includes('/uniref/') ? 'UniRef50_P68871\n' : '>sp|P68871|HBB_HUMAN x\nMVHL\n>sp|P02070|HBB_BOVIN y\nMLTA\n' }));
    $('relativesOf').value = 'p68871';
    await page.wait('findRelatives()');
    assert.equal(asked.length, 2);
    assert.match(asked[0], /^https:\/\/rest\.uniprot\.org\/uniref\/search\?/);
    assert.match(asked[1], /uniref_cluster_50/);
    assert.match($('alignText').value, /HBB_BOVIN/);
    $('relativesOf').value = 'not one';
    await page.wait('findRelatives()');
    assert.equal(asked.length, 2);
    assert.match($('alignNote').textContent, /accession/i)
});

test('selenocysteine is scored as cysteine and pyrrolysine as lysine, as HMMER does', () => {
    // The two rows share nothing but a run of U, or of U against C, or of O against K.
    for (const [x, y] of ['UU', 'UC', 'CU', 'OO', 'OK', 'KO']) {
        const [a, b] = align(['GGGG' + x.repeat(6) + 'PPPPPP', 'DDDDDDD' + y.repeat(6) + 'WWW']);
        assert.equal(a.indexOf(x), b.indexOf(y), a + ' ' + b + ' ' + x + y)
    }
    const like = (rows, from, to) => rows.map(r => r.replaceAll(from, to)),
        rare = ['MKTAYUAKQRUISFVKSUFSRQ', 'MKTAYUAKUISFVKSUFSRQ', 'KTAYCAKQRUISFVKSUF'];
    assert.deepEqual(like(align(rare), 'U', 'C'), align(like(rare, 'U', 'C')));
    // An X still says nothing, and the letters themselves stay.
    assert.deepEqual(align(rare).map(r => r.replace(/-/g, '')), rare)
});
