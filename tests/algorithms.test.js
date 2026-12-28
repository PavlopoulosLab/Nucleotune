// An algorithm that gives another result than before must have a higher version. See tools/algorithms.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { results, stored } from '../tools/algorithms.mjs';

const now = openStudio().run('SS.ALGORITHMS'),
    all = stored();

test('every algorithm has checks, and every check an algorithm', () => {
    assert.deepEqual(Object.keys(all).sort(), Object.keys(now).sort());
    for (const id in all) assert.ok(Object.keys(all[id].checks).length, id)
});

for (const id in all) test(now[id].name + ' gives the results of version ' + all[id].version, async () => {
    assert.equal(now[id].version, all[id].version, 'The version has changed. Run: npm run algorithms');
    assert.deepEqual(await results(all[id]), Object.fromEntries(Object.entries(all[id].checks).map(([name, c]) => [name, c.result])),
        now[id].name + ' gives another result. If that is meant, raise its version in js/core/build.js and run: npm run algorithms')
});
