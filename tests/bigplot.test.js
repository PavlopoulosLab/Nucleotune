// Small plots of the panel in a large window, and as files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import '../js/core/figures.js';
import '../js/core/viewer.js';
import '../js/core/plotfigure.js';
const { SS } = globalThis;

test('what is drawn on a canvas becomes a drawing that stays sharp', () => {
    const { g, items } = SS.plotRecorder('#ffffff');
    g.fillStyle = '#009688';
    g.fillRect(10, 20, 5, -8);
    g.globalAlpha = .5;
    g.fillStyle = 'rgb(0, 0, 0)';
    g.fillRect(0, 0, 4, 4);
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(0, 0, 0, .5)';
    g.fillText('0.1', 3, 9);
    g.strokeStyle = 'hsl(0 100% 50%)';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(5, 5);
    g.stroke();
    assert.deepEqual(items[0], { x: 10, y: 12, w: 5, h: 8, fill: '#009688' });
    assert.equal(items[1].fill, '#808080');
    assert.deepEqual([items[2].text, items[2].fill, items[2].size], ['0.1', '#808080', 13]);
    assert.deepEqual([items[3].points, items[3].stroke], [[[0, 0], [5, 5]], '#ff0000'])
});

test('a plot gets a title and a note, and becomes SVG and PDF', () => {
    const fig = SS.plotFigure({ title: 'Sequence periodicity', note: 'Cycles per residue.', items: [{ x: 0, y: 0, w: 330, h: 90, fill: '#009688' }], width: 330, height: 90 });
    assert.ok(Math.abs(fig.width - 180 / 25.4 * 96) < .01);
    assert.ok(fig.height > 180 && fig.height < 260);
    assert.match(SS.toSvg(fig), /Sequence periodicity.*Cycles per residue/s);
    assert.ok(SS.toPdf(fig).length > 400)
});

test('paths of a drawing in the page are read, with their moves', () => {
    assert.deepEqual(SS.pathPoints('M1 2H5V8M0 0h3v4l1 1Z'), [[[1, 2], [5, 2], [5, 8]], [[0, 0], [3, 0], [3, 4], [4, 5], [0, 0]]])
});

test('every small plot of the panel can be enlarged and saved', async () => {
    const page = openStudio({ url: '?lib=0&view=stats' }), { run, $ } = page;
    for (const id of ['fft', 'profile', 'roll', 'selfMap', 'rhythmMap', 'wordMap', 'knownAll', 'spectrum', 'wave', 'gram']) assert.ok(run(`'${id}' in BIG_PLOTS`), id);
    run("(ACTIONS.bigPlot('fft'), 1)");
    assert.equal($('bigPlot').open, true);
    assert.equal($('bigPlotTitle').textContent, 'Sequence periodicity');
    assert.match($('bigPlotView').innerHTML, /<svg[^]*path fill/);
    assert.match($('bigPlotView').innerHTML, /residues/);
    $('bigPlotFormat').value = 'SVG';
    await $('bigPlotSave').onclick();
    assert.match(page.downloads.at(-1).text, /^<svg[^]*Sequence periodicity/);
    // The plot in the panel is as it was.
    assert.equal(run('plotPaper'), null)
});
