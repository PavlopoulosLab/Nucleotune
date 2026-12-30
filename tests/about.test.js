// The About page: what the last update brought, how to cite and where the code is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio, read } from './helpers/studio.js';

test('About stands beside Help on every page', () => {
    for (const page of ['index.html', 'explore.html', 'help.html', 'about.html']) assert.match(read(page), /href="help\.html[^"]*"[^>]*>Help<\/a><a href="about\.html"/, page);
    assert.match(read('studio.html'), /id="helpLaunch"[^\n]*\n\s*<a id="aboutLink" href="about\.html">About<\/a>/)
});

test('About says when the app was last updated, that the article is still to come, and where the code is', () => {
    const page = read('about.html'),
        { $, run } = openStudio({ file: 'about.html' });
    assert.equal($('updated').textContent, run('SS.dayWords(SS.BUILD.date)'));
    assert.doesNotMatch(page + $('updated').textContent, /version|build [0-9a-f]/i);
    assert.match(page, /<h2>How to cite<\/h2>\s*<p>[^<]*will be published soon/);
    assert.match(page, /<h2>Availability<\/h2>[\s\S]*https:\/\/github\.com\/PavlopoulosLab\/Nucleotune/);
    assert.match(page, /MIT License/);
    // Nothing that is not out yet is given as a citation.
    assert.doesNotMatch(page, /zenodo|biorxiv|BMC|doi\.org\/10\.5281/i)
});
