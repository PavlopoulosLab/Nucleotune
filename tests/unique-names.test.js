// The scripts of a page share one scope, so a second function of the same name silently takes the place of the first,
// and a constant of that name stops the script.
import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers/studio.js';

test('no two scripts of a page have a function, or anything else, of the same name', () => {
    for (const page of ['studio.html', 'explore.html', 'index.html', 'help.html', 'about.html']) {
        const seen = {}, twice = [];
        for (const [, file] of read(page).matchAll(/<script src="(js\/[^"?]+)/g)) {
            const text = read(file);
            // A script inside a function or a block keeps its names to itself.
            if (/^(?:'use strict';|\/\/[^\n]*|\s)*[({;]/.test(text)) continue;
            for (const [, name] of text.matchAll(/^(?:async )?(?:function|const|let|class) (\w+)/gm)) Object.hasOwn(seen, name) ? twice.push(name + ': ' + seen[name] + ', ' + file) : seen[name] = file
        }
        assert.deepEqual(twice, [], page)
    }
});
