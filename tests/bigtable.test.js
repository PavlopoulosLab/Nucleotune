// Tables of the panel in a large window, and as files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import '../js/core/figures.js';
import '../js/core/plotfigure.js';
const { SS } = globalThis;

test('a table for a file has the words of its cells, and no columns of buttons or drawings', () => {
    const { run } = openStudio({ url: '?lib=0' });
    run(`($('peaks').innerHTML = table(['Letter', 'Share', 'Bar', 'Column', 'Hear'], [['A', '4.0%', '<div class="meter"></div>', jumpLink(4), '<button data-do="listen 0 3">First</button>'], ['C &amp; D', '1.0%', '<div class="meter"></div>', jumpLink(7), '<button data-do="listen 0 9">First</button>']]), 1)`);
    assert.deepEqual(run("tableData($('peaks').querySelector('table'))"), { header: ['Letter', 'Share', 'Column'], rows: [['A', '4.0%', '5'], ['C & D', '1.0%', '8']] })
});

test('a long table goes over several pages, each with its header', () => {
    const pages = SS.tablePages({ title: 'Letters', note: 'A note.', header: ['Letter', 'Count'], rows: Array.from({ length: 120 }, (_, i) => ['x' + i, String(i)]) });
    assert.ok(pages.length > 1);
    const texts = pages.map(p => p.items.filter(i => i.text).map(i => i.text));
    assert.ok(texts.every(t => t.includes('Letter') && t.includes('Count')));
    assert.equal(texts.flat().filter(t => /^x\d+$/.test(t)).length, 120);
    assert.ok(pages.every(p => p.items.every(i => i.y === undefined || i.y <= p.height)))
});

test('a table opens in a large window and is saved from there', async () => {
    const page = openStudio({ url: '?lib=0&view=stats' }), { run, $ } = page;
    run("(tab(33), addTableButtons(), 1)");
    const made = run("$('panes').querySelectorAll('.tableBig').length");
    assert.ok(made > 0);
    run('(addTableButtons(), 1)');
    assert.equal(run("$('panes').querySelectorAll('.tableBig').length"), made, 'one button for each');
    run("($('freq').querySelector('.tableBig').click(), 1)");
    assert.equal($('bigTable').open, true);
    assert.ok($('bigTableTitle').textContent.length > 3);
    assert.match($('bigTableView').innerHTML, /<th[^]*Letter/);
    for (const [format, looks] of [['CSV', /^"Letter","Count"/], ['TSV', /^Letter\tCount/], ['HTML', /<table>[^]*Letter/]]) {
        $('bigTableFormat').value = format;
        await $('bigTableSave').onclick();
        assert.match(page.downloads.at(-1).text, looks, format)
    }
    $('bigTableFormat').value = 'PDF';
    await $('bigTableSave').onclick();
    assert.equal(page.downloads.at(-1).type, 'application/pdf')
});
