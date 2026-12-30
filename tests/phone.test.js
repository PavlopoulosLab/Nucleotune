// The Studio on a phone: one short header, one part in sight at a time, and a play bar that opens when it is needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const phone = url => openStudio({ url, has: { innerWidth: 375, innerHeight: 700, matchMedia: q => ({ matches: /max-width: 860px/.test(q), addEventListener() {} }) } }),
    inMenu = page => ['exportTop', 'compare', 'explainSound', 'helpLaunch', 'sessionMenu'].map(id => page.run(`!!$('${id}').closest('#menu')`)),
    parts = page => page.run("[!document.body.classList.contains('noPicture'), !document.body.classList.contains('folded')]"),
    tap = (page, v) => page.run(`(document.querySelector('[data-view-button=${v}]').click(), 1)`);

test('on a phone the tools of the header wait in one menu, and on a computer they stand in it', () => {
    assert.ok(inMenu(phone()).every(Boolean));
    assert.ok(inMenu(openStudio()).every(x => !x))
});

test('a phone shows the picture or the tools, never two halves', () => {
    const page = phone();
    assert.deepEqual(parts(page), [false, true], 'Import first');
    for (const v of ['music', 'science', 'stats']) {
        tap(page, v);
        assert.deepEqual(parts(page), [true, false], v)
    }
    page.$('pictureFold').click();
    assert.deepEqual(parts(page), [false, true]);
    assert.equal(page.$('pictureFold').getAttribute('aria-expanded'), 'false');
    page.$('pictureFold').click();
    assert.deepEqual(parts(page), [true, false]);
    // Whatever opens a section brings the tools, and whatever opens a view brings the picture.
    page.run('(tab(4, true), 1)');
    assert.deepEqual(parts(page), [false, true]);
    page.run("(showStage('results'), 1)");
    assert.deepEqual(parts(page), [true, false]);
    tap(page, 'data');
    assert.deepEqual(parts(page), [false, true])
});

test('a tablet has room for both, and a computer keeps both', () => {
    const wide = openStudio();
    for (const v of ['music', 'data']) {
        tap(wide, v);
        assert.deepEqual(parts(wide), [true, true], v)
    }
});

test('a link to a section opens the tools of a phone', () => {
    assert.deepEqual(parts(phone('?lib=0&view=stats&tab=4')), [false, true]);
    assert.deepEqual(parts(phone('?lib=0')), [true, false])
});

test('the play bar shows Play, Stop and the place, and opens for the rest', () => {
    const page = phone('?lib=0'),
        more = () => page.run("document.body.classList.contains('barOpen')");
    assert.equal(more(), false);
    page.$('barMore').click();
    assert.equal(more(), true);
    assert.equal(page.$('barMore').getAttribute('aria-expanded'), 'true');
    page.$('barMore').click();
    assert.equal(more(), false)
});
