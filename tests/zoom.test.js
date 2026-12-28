// The size of the letters and boxes of an alignment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

test('letters, boxes and rows grow and shrink together, and the usual size is as before', () => {
    const { run } = openStudio({ url: '?lib=0' });
    assert.deepEqual(run('letterSizes(22)'), { small: false, font: 13, step: 25, name: 13 });
    const all = run('ZOOMS.map(letterSizes)');
    for (let k = 1; k < all.length; k++) assert.ok(all[k].step >= all[k - 1].step && all[k].font >= all[k - 1].font, 'size ' + k);
    assert.ok(all.at(-1).font >= 26 && all.at(-1).step >= 50);
    assert.ok(all.some(x => !x.small && x.font < 11), 'smaller letters than usual')
});

test('plus and minus step through the sizes, and stop at the ends', () => {
    const page = openStudio({ url: '?lib=0&view=science' }), { run, $ } = page;
    assert.equal(run("val('zoom')"), '22');
    run("(ACTIONS.zoom('in'), 1)");
    assert.equal(run("val('zoom')"), '26');
    assert.equal($('zoomNow').textContent, '118%');
    run("(ACTIONS.zoom('out'), ACTIONS.zoom('out'), 1)");
    assert.equal(run("val('zoom')"), '18');
    run("(ZOOMS.forEach(() => ACTIONS.zoom('out')), 1)");
    assert.equal(run("val('zoom')"), '3');
    assert.equal($('zoomOut').disabled, true);
    run("(ZOOMS.forEach(() => ACTIONS.zoom('in')), 1)");
    assert.equal(run("val('zoom')"), '52');
    assert.equal($('zoomIn').disabled, true);
    run("(ACTIONS.zoom('usual'), 1)");
    assert.equal(run("val('zoom')"), '22')
});

test('the wrapped alignment and the rows under a plot follow the same size', () => {
    const { run } = openStudio({ url: '?lib=0&view=science' });
    run("($('zoom').value = '40', $('layoutAs').value = 'Wrapped', document.body.dataset.show = 'rows', draw(), 1)");
    assert.equal(run('wrapped.z'), 40);
    run("($('zoom').value = '10', draw(), 1)");
    assert.equal(run('wrapped.z'), 10);
    assert.ok(run("alignSizes().cell") < 11);
    run("($('zoom').value = '22', 1)");
    assert.deepEqual(run('alignSizes()'), { cell: 11, row: 18, font: 12 })
});
