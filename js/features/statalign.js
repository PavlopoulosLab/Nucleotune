'use strict';
// Under the plot, the rows it is about: two or three chosen rows, or all of them. Columns where they differ are marked.
// The line between them is dragged up or down to share the room, and is found as it was left. Dragged to the bottom, the
// rows are put away.
const ALIGN_H = 'ss-plot-align-h';
$('plots').querySelector('.plotFrame').after(Object.assign(document.createElement('div'), {
    id: 'plotAlign',
    innerHTML: '<div class="row compact"><b>Alignment of these rows</b><p id="plotAlignNote" class="hint"></p><label class="check"><input type="checkbox" id="plotAlignDiff"> Only differences</label></div><div class="plotAlignBox"><div id="plotAlignNames" aria-hidden="true"></div>' +
        '<div class="plotAlignScroll"><canvas id="plotAlignCanvas" role="img"></canvas></div></div>'
}));
$('plots').querySelector('.plotFrame').after(Object.assign(document.createElement('div'), { id: 'plotAlignGrip', className: 'viewGrip splitGrip', tabIndex: 0 }));
// The same choice as Letters in the Bioscientist view: a dot where a letter equals the first row's.
$('plotAlignDiff').checked = $('letters').value === 'Only differences';
$('plotAlignDiff').onchange = () => {
    $('letters').value = $('plotAlignDiff').checked ? 'Only differences' : 'All letters';
    $('letters').dispatchEvent(new Event('change'));
    drawPlotAlign()
};
$('letters').addEventListener('change', () => $('plotAlignDiff').checked = $('letters').value === 'Only differences');
// null is the height of the rows themselves, up to 260 pixels. 0 puts them away.
let alignH = null;
const alignShut = () => alignH === 0;
function plotAlignHeight(px, keep = true) {
    // The plot keeps at least 220 pixels, and the alignment never pushes it out of sight.
    const plots = $('plots'), frame = plots.querySelector('.plotFrame').getBoundingClientRect?.().height || 0,
        now = alignShut() ? -40 : $('plotAlign').querySelector('.plotAlignBox').getBoundingClientRect?.().height || 0,
        most = plots.clientHeight ? now + frame - 220 + plots.clientHeight - plots.scrollHeight : innerHeight * .5;
    alignH = px === null ? null : Math.round(Math.max(0, Math.min(Math.max(most, 120), px)));
    if (alignH !== null && alignH < 40) alignH = 0;
    const box = $('plotAlign').querySelector('.plotAlignBox'), grip = $('plotAlignGrip');
    box.classList.toggle('sized', alignH !== null);
    box.style.setProperty('--align-h', (alignH ?? 0) + 'px');
    $('plotAlign').classList.toggle('shut', alignShut());
    grip.setAttribute('aria-valuenow', String(alignH ?? Math.round(box.getBoundingClientRect?.().height || 0)));
    if (keep) storage('localStorage', s => alignH === null ? s.removeItem(ALIGN_H) : s.setItem(ALIGN_H, String(alignH)));
    drawPlots()
}
{
    const grip = $('plotAlignGrip'), box = () => $('plotAlign').querySelector('.plotAlignBox');
    grip.dataset.tip = 'plotAlignGrip';
    grip.setAttribute('role', 'separator');
    grip.setAttribute('aria-orientation', 'horizontal');
    grip.setAttribute('aria-label', 'Room for the plot and for the alignment under it');
    grip.onpointerdown = e => {
        const y0 = e.clientY, h0 = alignShut() ? 0 : box().getBoundingClientRect().height;
        grip.setPointerCapture?.(e.pointerId);
        grip.classList.add('dragging');
        // Up gives the alignment more room, down gives it to the plot.
        grip.onpointermove = m => plotAlignHeight(h0 + y0 - m.clientY);
        grip.onpointerup = grip.onpointercancel = () => {
            grip.onpointermove = grip.onpointerup = grip.onpointercancel = null;
            grip.classList.remove('dragging')
        }
    };
    grip.onkeydown = e => {
        const now = alignShut() ? 0 : box().getBoundingClientRect().height,
            to = { ArrowUp: now + 40, ArrowDown: now - 40, Home: null, End: 0 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        plotAlignHeight(to)
    };
    grip.ondblclick = () => plotAlignHeight(null);
    const kept = storage('localStorage', s => s.getItem(ALIGN_H));
    plotAlignHeight(kept === null || kept === undefined || kept === '' ? null : +kept, false)
}
const ALIGN_CELL = 11, ALIGN_ROW = 18, ALIGN_ROWS = 40, ALIGN_COLS = 2500;

// The rows a plot is about: those picked for it, or all of them.
function plotAlignRows() {
    const name = val('plotKind');
    if (name.startsWith('Three rows')) return [num('plotA'), num('plotB'), num('plotC')];
    if (name === 'Every two rows along the alignment') return [num('plotA'), num('plotB')];
    return rows.map((_, j) => j)
}

function drawPlotAlign() {
    if (!plotsShown() || !rows.length || alignShut()) return;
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
