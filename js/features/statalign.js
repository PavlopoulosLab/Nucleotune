'use strict';
// Under the plot, the rows it is about: two or three chosen rows, or all of them. Columns where they differ are marked.
// It folds away, for more room for the plot, and is found as it was left.
const ALIGN_SHUT = 'ss-plot-align-shut';
$('plots').querySelector('.plotFrame').after(Object.assign(document.createElement('details'), {
    id: 'plotAlign',
    className: 'fold',
    innerHTML: '<summary>Alignment of these rows</summary><div class="row compact"><p id="plotAlignNote" class="hint"></p><label class="check"><input type="checkbox" id="plotAlignDiff"> Only differences</label></div><div class="plotAlignBox"><div id="plotAlignNames" aria-hidden="true"></div>' +
        '<div class="plotAlignScroll"><canvas id="plotAlignCanvas" role="img"></canvas></div></div>'
}));
// The same choice as Letters in the Bioscientist view: a dot where a letter equals the first row's.
$('plotAlignDiff').checked = $('letters').value === 'Only differences';
$('plotAlignDiff').onchange = () => {
    $('letters').value = $('plotAlignDiff').checked ? 'Only differences' : 'All letters';
    $('letters').dispatchEvent(new Event('change'));
    drawPlotAlign()
};
$('letters').addEventListener('change', () => $('plotAlignDiff').checked = $('letters').value === 'Only differences');
$('plotAlign').open = storage('localStorage', s => s.getItem(ALIGN_SHUT)) !== '1';
$('plotAlign').ontoggle = () => {
    storage('localStorage', s => $('plotAlign').open ? s.removeItem(ALIGN_SHUT) : s.setItem(ALIGN_SHUT, '1'));
    drawPlots()
};
const ALIGN_CELL = 11, ALIGN_ROW = 18, ALIGN_ROWS = 40, ALIGN_COLS = 2500;

// The rows a plot is about: those picked for it, or all of them.
function plotAlignRows() {
    const name = val('plotKind');
    if (name.startsWith('Three rows')) return [num('plotA'), num('plotB'), num('plotC')];
    if (name === 'Every two rows along the alignment') return [num('plotA'), num('plotB')];
    return rows.map((_, j) => j)
}

function drawPlotAlign() {
    if (!plotsShown() || !rows.length || !$('plotAlign').open) return;
    const all = [...new Set(plotAlignRows())].filter(j => j < rows.length),
        picked = all.slice(0, ALIGN_ROWS),
        from = A, to = Math.min(B, A + ALIGN_COLS - 1),
        n = to - from + 1,
        h = picked.length * ALIGN_ROW + 6,
        c = $('plotAlignCanvas'),
        d = Math.min(globalThis.devicePixelRatio || 1, 2),
        w = n * ALIGN_CELL;
    c.style.width = w + 'px';
    c.style.height = h + 'px';
    c.width = w * d;
    c.height = h * d;
    const g = c.getContext('2d');
    g.scale(d, d);
    rect(g, P.bg, 0, 0, w, h);
    g.font = '12px Menlo, Consolas, monospace';
    g.textAlign = 'center';
    let differ = 0;
    const dots = $('plotAlignDiff').checked;
    for (let k = 0; k < n; k++) {
        const i = from + k,
            letters = picked.map(j => rows[j].seq[i] ?? '-'),
            same = letters.every(x => x === letters[0]);
        if (!same) {
            differ++;
            g.globalAlpha = .22;
            rect(g, P.amber ?? amber, k * ALIGN_CELL, 0, ALIGN_CELL, h);
            g.globalAlpha = 1
        }
        letters.forEach((x, r) => {
            const dot = dots && r > 0 && x === letters[0] && x !== '-';
            g.fillStyle = same || dot ? P.label : P.text;
            g.fillText(dot ? '·' : x, k * ALIGN_CELL + ALIGN_CELL / 2, r * ALIGN_ROW + 15)
        })
    }
    // What is heard now: the column under the play mark, and the rows that sound, so the ear can follow the letters.
    const sounding = new Set(heardRows()),
        at = pos - from;
    if (at >= 0 && at < n) {
        g.globalAlpha = .28;
        rect(g, P.cursor ?? P.text, at * ALIGN_CELL, 0, ALIGN_CELL, h);
        g.globalAlpha = 1;
        rect(g, P.cursor ?? P.text, at * ALIGN_CELL, 0, 1.5, h);
        // The column being heard stays in sight.
        const box = c.parentElement, x = at * ALIGN_CELL;
        if (playing && (x < box.scrollLeft + 40 || x > box.scrollLeft + box.clientWidth - 60)) box.scrollLeft = Math.max(0, x - box.clientWidth / 3)
    }
    g.textAlign = 'left';
    $('plotAlignNames').replaceChildren(...picked.map(j => Object.assign(document.createElement('div'), {
        textContent: (sounding.has(j) ? '♪ ' : '') + (j + 1) + ' · ' + rows[j].name,
        className: sounding.has(j) ? 'sounding' : 'silent'
    })));
    const shown = 'columns ' + (from + 1) + ' to ' + (to + 1);
    $('plotAlignNote').textContent = (picked.length < all.length ? `The first ${picked.length} of ${all.length} rows` : picked.length === rows.length ? 'All rows' : 'Rows ' + picked.map(j => j + 1).join(', ')) +
        `, ${shown}${to < B ? ' (the range is longer)' : ''}. ${differ} of ${n} columns differ, marked in color${dots ? '; a dot is the same letter as in the first row' : ''}.`;
    c.setAttribute('aria-label', $('plotAlignNote').textContent)
}

const drawPlotsBeforeAlign = drawPlots;
drawPlots = function() {
    drawPlotsBeforeAlign();
    drawPlotAlign()
};
