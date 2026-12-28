// The scripts of a page share one scope, so a second function of the same name silently takes the place of the first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './helpers/studio.js';

test('no two scripts of a page have a function of the same name', () => {
    for (const page of ['studio.html', 'explore.html', 'index.html', 'help.html']) {
        const seen = {}, twice = [];
        for (const [, file] of read(page).matchAll(/<script src="(js\/[^"]+)"/g)) {
            const text = read(file);
            // A script inside a function or a block keeps its names to itself.
            if (/^(?:'use strict';|\/\/[^\n]*|\s)*[({;]/.test(text)) continue;
            for (const [, name] of text.matchAll(/^(?:async )?function (\w+)/gm)) name in seen ? twice.push(name + ': ' + seen[name] + ', ' + file) : seen[name] = file
        }
        assert.deepEqual(twice, [], page)
    }
});
