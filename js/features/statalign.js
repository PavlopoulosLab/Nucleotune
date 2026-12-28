'use strict';
// Under the plot, the rows it is about: two or three chosen rows, or all of them. Columns where they differ are marked.
// The line between them is dragged up or down to share the room, and is found as it was left. Dragged to the bottom, the
// rows are put away.
const ALIGN_H = 'ss-plot-align-h';
$('plots').querySelector('.plotFrame').after(Object.assign(document.createElement('div'), {
    id: 'plotAlign',
    innerHTML: '<div class="row compact"><b>Alignment of these rows</b><p id="plotAlignNote" class="hint"></p><label class="check"><input type="checkbox" id="plotAlignDiff"> Only differences</label><span class="pair zoomPair push" role="group" aria-label="Size of the letters"><button data-do="zoom out" aria-label="Smaller letters">−</button><button data-do="zoom usual">100%</button><button data-do="zoom in" aria-label="Larger letters">+</button></span></div><div class="plotAlignBox"><div id="plotAlignNames" aria-hidden="true"></div>' +
        '<div class="plotAlignScroll"><canvas id="plotAlignCanvas" role="img"></canvas><div id="plotAlignNow" hidden></div></div></div>'
}));
$('plots').querySelector('.plotFrame').after(Object.assign(document.createElement('div'), { id: 'plotAlignGrip', className: 'viewGrip splitGrip', tabIndex: 0 }));
// The same choice as Letters in the Biology view: a dot where a letter equals the first row's.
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
    const tall = alignH ?? Math.round(box.getBoundingClientRect?.().height || 0);
    grip.setAttribute('aria-valuemin', '0');
    grip.setAttribute('aria-valuemax', String(Math.round(Math.max(most, 120, tall))));
    grip.setAttribute('aria-valuenow', String(tall));
    if (keep) storage('localStorage', s => alignH === null ? s.removeItem(ALIGN_H) : s.setItem(ALIGN_H, String(alignH)));
    drawPlots()
}
{
    const grip = $('plotAlignGrip'), box = () => $('plotAlign').querySelector('.plotAlignBox');
    grip.dataset.tip = 'plotAlignGrip';
    grip.setAttribute('role', 'separator');
    grip.setAttribute('aria-orientation', 'horizontal');
    grip.setAttribute('aria-label', 'Room for the plot and for the alignment under it');
    onPull(grip, e => {
        const y0 = e.clientY, h0 = alignShut() ? 0 : box().getBoundingClientRect().height;
        // Up gives the alignment more room, down gives it to the plot.
        return { move: m => plotAlignHeight(h0 + y0 - m.clientY) }
    });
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
const ALIGN_ROWS = 40, ALIGN_COLS = 2500,
    // Half the width of a column in the alignment view, with the letters and rows to match.
    alignSizes = () => {
        const cell = clamp(Math.round(num('zoom') / 2), 6, 26),
            font = Math.max(8, Math.round(cell * 12 / 11));
        return { cell, row: Math.max(font + 4, Math.round(cell * 18 / 11)), font }
    };

// The rows a plot is about: those picked for it, or all of them.
function plotAlignRows() {
    const name = val('plotKind');
    if (name.startsWith('Three rows')) return [num('plotA'), num('plotB'), num('plotC')];
    if (name === 'Every two rows along the alignment') return [num('plotA'), num('plotB')];
    return rows.map((_, j) => j)
}

// The letters, with the columns that differ marked. Returns how many differ.
function drawAlignLetters(picked, from, n, w, h, dots) {
    const c = $('plotAlignCanvas'),
        { cell, row, font } = alignSizes(),
        // Firefox draws up to 32,767 pixels a side, and Safari on a phone 16.7 million in all.
        d = Math.min(globalThis.devicePixelRatio || 1, 2, 32000 / w, Math.sqrt(16e6 / (w * h)));
    c.style.width = w + 'px';
    c.style.height = h + 'px';
    c.width = Math.floor(w * d);
    c.height = Math.floor(h * d);
    const g = c.getContext('2d');
    g.scale(d, d);
    rect(g, P.bg, 0, 0, w, h);
    g.font = font + 'px Menlo, Consolas, monospace';
    g.textAlign = 'center';
    let differ = 0;
    for (let k = 0; k < n; k++) {
        const i = from + k,
            letters = picked.map(j => rows[j].seq[i] ?? '-'),
            same = letters.every(x => x === letters[0]);
        if (!same) {
            differ++;
            g.globalAlpha = .22;
            rect(g, P.amber ?? amber, k * cell, 0, cell, h);
            g.globalAlpha = 1
        }
        letters.forEach((x, r) => {
            const dot = dots && r > 0 && x === letters[0] && x !== '-';
            g.fillStyle = same || dot ? P.label : P.text;
            g.fillText(dot ? '·' : x, k * cell + cell / 2, r * row + Math.round(row / 2 + font * .5))
        })
    }
    return differ
}

let alignDrawn = null; // what the canvas shows, so that a step of the music moves the mark and draws no letters
function drawPlotAlign() {
    if (!plotsShown() || !rows.length || alignShut()) return;
    const { cell, row } = alignSizes(),
        all = [...new Set(plotAlignRows())].filter(j => j < rows.length),
        picked = all.slice(0, ALIGN_ROWS),
        from = A, to = Math.min(B, A + ALIGN_COLS - 1),
        n = to - from + 1,
        h = picked.length * row + 6,
        c = $('plotAlignCanvas'),
        w = n * cell,
        dots = $('plotAlignDiff').checked,
        key = [cell, picked, from, to, dots, P.bg, P.text, P.label, P.amber ?? amber, globalThis.devicePixelRatio].join('|');
    if (alignDrawn?.cols !== cols || alignDrawn.key !== key) alignDrawn = { cols, key, differ: drawAlignLetters(picked, from, n, w, h, dots) };
    const { differ } = alignDrawn;
    // What is heard now: the column under the play mark, and the rows that sound, so the ear can follow the letters.
    const sounding = new Set(heardRows()),
        at = pos - from,
        mark = $('plotAlignNow');
    mark.hidden = !(at >= 0 && at < n);
    if (!mark.hidden) {
        const box = c.parentElement, x = at * cell;
        mark.style.left = x + 'px';
        mark.style.width = cell + 'px';
        mark.style.height = h + 'px';
        // The column being heard stays in sight.
        if (playing && (x < box.scrollLeft + 40 || x > box.scrollLeft + box.clientWidth - 60)) box.scrollLeft = Math.max(0, x - box.clientWidth / 3)
    }
    $('plotAlign').style.setProperty('--align-row', row + 'px');
    $('plotAlign').style.setProperty('--align-font', clamp(row - 5, 9, 18) + 'px');
    showZoom();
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
    drawPlotAlign();
    // The text and the rows below may have left the plot more or less room than it was drawn for.
    const box = $('plotCanvas').parentElement.clientHeight;
    if (plotsShown() && box && box !== $('plotCanvas').clientHeight) drawPlotsBeforeAlign()
};
