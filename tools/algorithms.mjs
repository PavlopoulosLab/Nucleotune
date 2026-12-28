// Runs the checks of tests/algorithms.json: fixed data through every algorithm of js/core/build.js, as a short sum of the
// result. When an algorithm gives another result on purpose, raise its version in js/core/build.js, then run
// npm run algorithms, which stores the new results of the algorithms whose version has risen, and of no others.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openStudio } from '../tests/helpers/studio.js';

const FILE = new URL('../tests/algorithms.json', import.meta.url);
export const stored = () => JSON.parse(readFileSync(FILE, 'utf8'));

// The sums of one algorithm, in a page of its own.
export async function results({ page = 'studio.html', checks }) {
    const { run, wait } = openStudio({ file: page, url: page === 'studio.html' ? '?lib=0&view=science' : '' }),
        out = {};
    for (const [name, { code }] of Object.entries(checks)) {
        const value = code.startsWith('(async') ? await wait(code) : run(code);
        out[name] = createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex').slice(0, 12)
    }
    return out
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const all = stored(),
        now = openStudio().run('SS.ALGORITHMS');
    for (const [id, one] of Object.entries(all)) {
        if (now[id].version <= one.version) continue;
        for (const [name, sum] of Object.entries(await results(one))) one.checks[name].result = sum;
        one.version = now[id].version;
        console.log(now[id].name + ': version ' + one.version)
    }
    writeFileSync(FILE, JSON.stringify(all, null, 1) + '\n')
}
