import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/alignment.js';
import '../js/core/formats.js';
import '../js/core/figures.js';
import '../js/core/stats.js';
import '../js/core/viewer.js';

const SS = globalThis.SS,
    read = SS.readAlignment('>a\nACGT\n>b\nACGA\n>c\nACG-\n>d\nACTC\n', 'DNA'),
    draw = more => SS.logoFigure({ cols: read.columns, kind: 'DNA', rows: 4, from: 0, to: 3, ...more }),
    tall = (fig, i) => fig.items.filter(x => x.column === i && !x.part).reduce((s, x) => s + x.h, 0);

test('a letter fills its box, whatever its shape', () => {
    for (const glyph of 'AIWQ') {
        const { a, d, x, y } = SS.glyphPlace({ glyph, x: 10, y: 20, w: 30, h: 50 });
        assert.ok(a > 0 && d > 0 && x > 0 && y <= 70 && y > 60, glyph)
    }
});

test('columns are as tall as their information, and a full one fills the line', () => {
    const fig = draw();
    assert.ok(Math.abs(tall(fig, 0) - 74 * .98) < .1);
    assert.ok(tall(fig, 2) < tall(fig, 0) && tall(fig, 3) < tall(fig, 2));
    assert.ok(fig.items.some(x => x.part === 'gaps' && x.column === 3))
});

test('shares fill every column that has no gaps', () => {
    const fig = draw({ heights: SS.LOGO_HEIGHTS[2] });
    assert.ok(Math.abs(tall(fig, 2) - tall(fig, 0)) < .1);
    assert.ok(Math.abs(tall(fig, 3) / tall(fig, 0) - .75) < .01)
});

test('the most common letter is on top, and the letters go into SVG and PDF', () => {
    const fig = draw(),
        [g, t] = ['G', 'T'].map(l => fig.items.find(x => x.column === 2 && x.glyph === l));
    assert.ok(g.y < t.y);
    assert.match(SS.toSvg(fig), /matrix\([^)]+\)">G<\/text>/);
    assert.match(Buffer.from(SS.toPdf(fig)).toString('latin1'), /<47> Tj ET/)
});

test('a long logo is cut into lines, and one that is too long says so', () => {
    const cols = Array.from({ length: 2000 }, () => read.columns[0]);
    assert.ok(SS.logoFigure({ cols, kind: 'DNA', rows: 4, from: 0, to: 99 }).height > 300);
    assert.throws(() => SS.logoFigure({ cols, kind: 'DNA', rows: 4, from: 0, to: 1999 }), /too long/)
});
