// What a file holds is read from its content, not from its name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/alignment.js';
import '../js/core/matrix.js';
import '../js/core/formats.js';
import '../js/core/filekind.js';
import { RIGHT, WRONG, FASTA, asFile } from './helpers/files.js';

const { SS } = globalThis;

test('every kind of file is recognized by what is in it', async () => {
    for (const [name, [data, kind]] of Object.entries({ ...RIGHT, ...WRONG })) {
        assert.equal((await SS.readFile(asFile(name, data))).kind, kind, name);
        // Under a name that says nothing, or something else, it is still the same.
        assert.equal((await SS.readFile(asFile('x.pdb', data))).kind, kind, name + ' as x.pdb')
    }
});

test('a file says what it is in words, and only what the app can use belongs to a group', async () => {
    for (const [name, [data]] of Object.entries(RIGHT)) assert.ok((await SS.readFile(asFile(name, data))).group, name);
    for (const [name, [data]] of Object.entries(WRONG)) {
        const read = await SS.readFile(asFile(name, data));
        assert.equal(read.group, '', name);
        assert.match(read.what, /^[a-zA-Z]/, name)
    }
    assert.match((await SS.readFile(asFile('a.gb', WRONG['gene.gb'][0]))).hint, /FASTA/)
});

test('text in UTF-16 is read as text', async () => {
    assert.equal((await SS.readFile(asFile(...Object.entries(RIGHT).find(([n]) => n === 'utf16.fasta').map((x, i) => i ? x[0] : x)))).text, FASTA)
});

test('what a name promises is known, and a plain name promises nothing', () => {
    assert.deepEqual(SS.nameGroups('A.PDB'), ['structure']);
    assert.deepEqual(SS.nameGroups('a.csv'), ['sequences', 'variants', 'values']);
    assert.deepEqual(SS.nameGroups('a.txt'), []);
    assert.deepEqual(SS.nameGroups('noending'), [])
});

test('a long file of any kind is recognized quickly', async () => {
    const long = { a: '('.repeat(2e6), b: ' '.repeat(2e6) + 'x', c: ('A '.repeat(50) + '\n').repeat(2e4), d: '1,'.repeat(1e6), e: '<'.repeat(2e6), f: '#'.repeat(2e6), g: '"'.repeat(2e6) };
    for (const [k, text] of Object.entries(long)) {
        const from = performance.now();
        await SS.readFile(asFile(k, text));
        assert.ok(performance.now() - from < 2000, k)
    }
});
