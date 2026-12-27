'use strict';
// Plots for the statistician: rows as points in three dimensions, every two rows along the alignment as a surface,
// three rows window by window, and the landscape of conserved letters. Drag to turn, scroll to zoom.
const PLOTS = ['Rows by principal components', 'Rows by distance', 'Every two rows along the alignment', 'Three rows, window by window', 'Three rows in a triangle', 'Conservation landscape'],
    PLOT_WINDOWS = ['10', '20', '40'];
$('plots').innerHTML = '<div class="row compact"><label>Plot <select id="plotKind">' + opts(PLOTS) + '</select></label>' +
    '<span id="plotRows" class="row compact"><label>A <select id="plotA"></select></label><label>B <select id="plotB"></select></label><label>C <select id="plotC"></select></label></span>' +
    '<label id="plotWindowBox">Window <select id="plotWindow">' + opts(PLOT_WINDOWS) + '</select></label>' +
    '<span class="push row compact"><button id="plotReset">Reset view</button><button id="plotPng">Save picture</button><button id="plotCsv">Data CSV</button></span></div>' +
    '<div class="plotFrame"><canvas id="plotCanvas" tabindex="0" role="img"></canvas></div><p id="plotNote" class="hint"></p><p id="plotNow" class="hint" role="status"></p>';
$('plotWindow').value = '20';

const plotsShown = () => document.body.dataset.show === 'plots';
let plotTurn = { yaw: -.6, pitch: .45, zoom: 1 },
    plotMade = null,
    plotSpots = [];
// The rows and columns of the selected range.
const rangeSeqs = () => rows.map(r => r.seq.slice(A, B + 1));

function fillPlotRows() {
    for (const [id, k] of [['plotA', 0], ['plotB', 1], ['plotC', 2]]) {
        const keep = $(id).value;
        $(id).replaceChildren(...rows.map((r, j) => new Option(j + 1 + ' · ' + r.name, j)));
        $(id).value = keep !== '' && +keep < rows.length ? keep : String(Math.min(k, rows.length - 1))
    }
}

// What a plot shows, built from the data: points or a surface in a box, each axis with a name and its ends.
function makePlot(name) {
    const seqs = rangeSeqs(),
        width = num('plotWindow'),
        n = seqs.length;
    if (n < 2) return { empty: 'Plots compare rows, so they need two rows or more.' };
    if (name === 'Rows by principal components' || name === 'Rows by distance') {
        if (n < 3) return { empty: 'Three rows or more are needed to place rows in space.' };
        const out = name === 'Rows by principal components' ? SS.pca(seqs, 3) :
            SS.mds(SS.identities(seqs).map(r => r.map(x => x === null ? 1 : 1 - x)), 3);
        const pc = k => (name.includes('principal') ? 'Component ' : 'Axis ') + (k + 1) + ' (' + pct(out.explained[k]) + ')';
        return {
            points: out.coords.map((c, j) => ({ at: c, color: rowColor(j), label: rows[j].name, row: j })),
            axes: [pc(0), pc(1), pc(2)],
            note: (name.includes('principal') ? 'Each point is a row, placed by the principal components of its letters, every column written as one switch per letter.' :
                'Each point is a row, placed so that distances in space come as near as they can to the share of letters two rows do not share (classical scaling, Torgerson 1952).') +
                ' The three axes hold ' + pct(out.explained.reduce((a, b) => a + b, 0)) + ' of all the variation.' + (n > 8 ? ' Point at a dot for its name.' : '') + ' Click a point to hear that row.',
            csv: [['row', 'name', 'x', 'y', 'z'], out.coords.map((c, j) => [j + 1, rows[j].name, ...c.map(x => x.toFixed(5))])]
        }
    }
    if (name === 'Every two rows along the alignment') {
        const w = SS.windowDistances(seqs, width, Math.max(1, width / 2), kind),
            a = num('plotA'), b = num('plotB');
        if (!w.starts.length) return { empty: 'The selected range is shorter than one window.' };
        const pick = w.pairs.findIndex(([i, j]) => i === Math.min(a, b) && j === Math.max(a, b));
        return {
            grid: w.pairs.map((_, p) => w.starts.map((_, k) => w.d[k][p])),
            across: w.starts.map(s => A + s),
            mark: pick,
            axes: ['Column', 'Pair of rows', 'Share that differs'],
            ends: [[A + 1, B + 1], [1, w.pairs.length], [0, 1]],
            fixedZ: [0, 1],
            note: 'Each line across is one pair of rows, and its height is the share of differing letters in windows of ' + width + ' columns. Ridges are stretches where rows part; valleys are kept stretches. The pair of A and B is drawn in the accent color. Click to go to that column.',
            pointName: (p, k) => rows[w.pairs[p][0]].name + ' and ' + rows[w.pairs[p][1]].name + ', columns ' + (A + w.starts[k] + 1) + ' to ' + (A + w.starts[k] + width) + ': ' + (w.d[k][p] === null ? 'too few letters' : pct(w.d[k][p]) + ' differ'),
            csv: [['window_start', ...w.pairs.map(([i, j]) => rows[i].name + ' / ' + rows[j].name)], w.starts.map((s, k) => [A + s + 1, ...w.d[k].map(x => x === null ? '' : x.toFixed(4))])]
        }
    }
    if (name.startsWith('Three rows')) {
        if (n < 3) return { empty: 'Three rows are needed. Load an alignment of three rows or more.' };
        const pickRows = ['plotA', 'plotB', 'plotC'].map(num);
        if (new Set(pickRows).size < 3) return { empty: 'Choose three different rows as A, B and C.' };
        const trio = pickRows.map(j => seqs[j]),
            wins = SS.threeWindows(trio, width, kind).filter(x => x.share),
            [na, nb, nc] = pickRows.map(j => rows[j].name);
        if (!wins.length) return { empty: 'No window has enough letters in all three rows.' };
        const csvOut = [['window_start', 'A_B', 'A_C', 'B_C', 'A_stands_out', 'B_stands_out', 'C_stands_out'], wins.map(x => [A + x.start + 1, x.ab, x.ac, x.bc, ...x.share].map(v => typeof v === 'number' && v % 1 ? v.toFixed(4) : v))],
            windowName = x => 'Columns ' + (A + x.start + 1) + ' to ' + (A + x.start + width) + ': A to B ' + pct(x.ab) + ', A to C ' + pct(x.ac) + ', B to C ' + pct(x.bc);
        if (name === 'Three rows in a triangle') return {
            triangle: wins.map(x => ({ share: x.share, start: A + x.start, label: windowName(x) })),
            corners: [na + ' stands out', nb + ' stands out', nc + ' stands out'],
            note: 'Each point is a window of ' + width + ' columns. It lies near the corner of the row that differs most from the other two there, and in the middle where all three are equally far apart. Color goes from the start of the range (light) to its end (dark). Click a point to go there.',
            csv: csvOut
        };
        return {
            points: wins.map(x => ({ at: [x.ab, x.ac, x.bc], start: A + x.start, label: windowName(x) })),
            axes: ['A to B', 'A to C', 'B to C'],
            fixed: [0, 1],
            diagonal: true,
            note: 'Each point is a window of ' + width + ' columns, placed by the three distances between ' + na + ' (A), ' + nb + ' (B) and ' + nc + ' (C). On the gray diagonal all three are equally far apart; a point that leaves it shows one row standing out. Color goes from the start of the range (light) to its end (dark).',
            csv: csvOut
        }
    }
    // The landscape of conserved letters.
    const land = SS.landscape(seqs, kind, { most: 160 });
    return {
        grid: land.depth,
        across: land.depth[0].map((_, x) => A + x * land.bin),
        axes: ['Column', 'Row', 'Depth'],
        ends: [[A + 1, B + 1], [1, n], [land.deepest.toFixed(1), 0]],
        landscape: true,
        note: 'The alignment as a plane. Every letter that agrees with the most common letter of its column is a mass, as heavy as the share of rows that agree, and the depth is the gravitational potential of those masses. Conserved stretches sink into wells. It is a picture of conservation, not a physical energy.' + (land.bin > 1 ? ' Every ' + land.bin + ' columns are summed into one.' : '') + ' Click to go to that column.',
        pointName: (r, x) => rows[r].name + ', column ' + (A + x * land.bin + 1) + ': depth ' + land.depth[r][x].toFixed(2),
        csv: [['row', 'name', ...land.depth[0].map((_, x) => 'col_' + (A + x * land.bin + 1))], land.depth.map((d, r) => [r + 1, rows[r].name, ...d.map(v => v.toFixed(4))])]
    }
}

/* drawing */

// Turns a point of the unit box to the screen: x and y lie flat, z points up.
function project([x, y, z], cx, cy, s) {
    const { yaw, pitch } = plotTurn,
        x1 = x * Math.cos(yaw) - y * Math.sin(yaw),
        y1 = x * Math.sin(yaw) + y * Math.cos(yaw),
        depth = y1 * Math.cos(pitch) + z * Math.sin(pitch),
        up = -y1 * Math.sin(pitch) + z * Math.cos(pitch);
    return [cx + s * x1, cy - s * up, depth]
}
const plotSpread = (list, fixed) => {
    const lo = fixed ? fixed[0] : Math.min(...list), hi = fixed ? fixed[1] : Math.max(...list);
    return { lo, hi, at: v => hi > lo ? (v - lo) / (hi - lo) * 2 - 1 : 0 }
};
const short = v => typeof v === 'string' ? v : Math.abs(v) >= 100 || Number.isInteger(v) ? String(Math.round(v)) : v.toFixed(2);

function drawBox(g, cx, cy, s, made, ranges) {
    const P3 = p => project(p, cx, cy, s),
        corners = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => [x, y, z])));
    g.strokeStyle = P.grid;
    g.lineWidth = 1;
    for (const a of corners)
        for (const b of corners)
            if (a < b && a.filter((v, k) => v !== b[k]).length === 1) {
                const [p, q] = [P3(a), P3(b)];
                g.beginPath();
                g.moveTo(p[0], p[1]);
                g.lineTo(q[0], q[1]);
                g.stroke()
            }
    // Each axis on the edge that starts at the near low corner, with its name in the middle and its ends.
    made.axes.forEach((name, k) => {
        const from = [-1, -1, -1], to = [-1, -1, -1];
        to[k] = 1;
        const [p, q] = [P3(from), P3(to)],
            off = k === 2 ? [-10, 0] : [0, 16];
        g.textAlign = k === 2 ? 'right' : 'center';
        text(g, name, (p[0] + q[0]) / 2 + off[0], (p[1] + q[1]) / 2 + off[1], P.text);
        const [lo, hi] = made.ends?.[k] ?? [ranges[k].lo, ranges[k].hi];
        // The three low ends meet in one corner, so only the upright axis writes its low end there.
        if (k === 2) text(g, short(lo), p[0] + off[0] * .6, p[1] + off[1] * .8, P.label);
        text(g, short(hi), q[0] + off[0] * .6, q[1] + off[1] * .8, P.label)
    });
    g.textAlign = 'left'
}

function drawPlots() {
    if (!plotsShown() || !cols.length) return;
    fillPlotRows();
    const plotName = val('plotKind');
    $('plotRows').hidden = !(plotName.startsWith('Three rows') || plotName === 'Every two rows along the alignment');
    $('plotC').closest('label').hidden = !plotName.startsWith('Three rows');
    $('plotWindowBox').hidden = !(plotName.startsWith('Three rows') || plotName === 'Every two rows along the alignment');
    const h = Math.max(260, $('plotCanvas').parentElement.clientHeight || 420),
        [g, w] = surface('plotCanvas', h);
    rect(g, P.bg, 0, 0, w, h);
    plotSpots = [];
    plotMade = makePlot(plotName);
    $('plotNote').textContent = plotMade.empty ?? plotMade.note;
    $('plotPng').disabled = $('plotCsv').disabled = !!plotMade.empty;
    $('plotCanvas').setAttribute('aria-label', plotName + '. ' + (plotMade.empty ?? plotMade.note));
    if (plotMade.empty) return text(g, plotMade.empty, 16, 30, P.label);
    if (plotMade.triangle) return drawTriangle(g, w, h, plotMade);
    const cx = w / 2, cy = h / 2 + 10,
        s = Math.min(w, h) * .3 * plotTurn.zoom;
    if (plotMade.points) {
        const P3 = plotMade.points.map(p => p.at),
            ranges = [0, 1, 2].map(k => plotSpread(P3.map(p => p[k]), plotMade.fixed));
        drawBox(g, cx, cy, s, plotMade, ranges);
        if (plotMade.diagonal) {
            const [p, q] = [[-1, -1, -1], [1, 1, 1]].map(v => project(v, cx, cy, s));
            g.strokeStyle = P.label;
            g.setLineDash([4, 4]);
            g.beginPath();
            g.moveTo(p[0], p[1]);
            g.lineTo(q[0], q[1]);
            g.stroke();
            g.setLineDash([])
        }
        const [low, high] = shapeRamp(),
            here = plotMade.points.findIndex(p => p.start !== undefined && pos >= p.start && pos < p.start + num('plotWindow'));
        const drawn = plotMade.points.map((p, k) => ({ p, k, xy: project(p.at.map((v, d) => ranges[d].at(v)), cx, cy, s) })).sort((a, b) => b.xy[2] - a.xy[2]);
        for (const { p, k, xy } of drawn) {
            const color = p.color ?? css(blend(low, high, k / Math.max(1, plotMade.points.length - 1))),
                big = k === here;
            g.beginPath();
            g.arc(xy[0], xy[1], big ? 9 : 6, 0, 2 * Math.PI);
            g.fillStyle = color;
            g.fill();
            g.lineWidth = 2;
            g.strokeStyle = big ? P.cursor : P.bg;
            g.stroke();
            if (p.color && plotMade.points.length <= 8) text(g, p.label, xy[0] + 10, xy[1] + 4, P.text);
            plotSpots.push({ x: xy[0], y: xy[1], label: p.label, row: p.row, start: p.start })
        }
        return
    }
    drawSurface(g, cx, cy, s, plotMade)
}

// A surface over a grid: one line across for each row of the grid, with quads painted from far to near.
function drawSurface(g, cx, cy, s, made) {
    const grid = made.grid,
        m = grid.length,
        n = grid[0].length,
        values = grid.flat().filter(v => v !== null),
        zr = plotSpread(values, made.fixedZ),
        ranges = [{ lo: made.ends[0][0], hi: made.ends[0][1] }, { lo: 1, hi: m }, zr],
        X = k => n > 1 ? k / (n - 1) * 2 - 1 : 0,
        Y = r => m > 1 ? r / (m - 1) * 2 - 1 : 0,
        [low, high] = shapeRamp();
    drawBox(g, cx, cy, s, made, ranges);
    const quads = [];
    for (let r = 0; r < m - (m > 1); r++)
        for (let k = 0; k < n - 1; k++) {
            const r2 = m > 1 ? r + 1 : r,
                vs = [grid[r][k], grid[r][k + 1], grid[r2][k + 1], grid[r2][k]];
            if (vs.some(v => v === null)) continue;
            const pts = [[k, r], [k + 1, r], [k + 1, r2], [k, r2]].map(([a, b], q) => project([X(a), Y(b), zr.at(vs[q])], cx, cy, s));
            quads.push({ pts, depth: pts.reduce((t, p) => t + p[2], 0) / 4, v: vs.reduce((a, b) => a + b, 0) / 4, r })
        }
    quads.sort((a, b) => b.depth - a.depth);
    for (const q of quads) {
        const t = zr.hi > zr.lo ? (q.v - zr.lo) / (zr.hi - zr.lo) : .5;
        // In the landscape the deep wells are dark; elsewhere high values are.
        g.fillStyle = q.r === made.mark || q.r + 1 === made.mark && m === 1 ? teal : css(blend(low, high, made.landscape ? 1 - t : t));
        g.strokeStyle = P.bg;
        g.lineWidth = .4;
        g.beginPath();
        q.pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
        g.closePath();
        g.fill();
        g.stroke()
    }
    // Where the music is.
    const k = made.across.findIndex((c, i) => pos >= c && (i === made.across.length - 1 || pos < made.across[i + 1]));
    if (k >= 0) {
        g.strokeStyle = P.cursor;
        g.lineWidth = 2;
        g.beginPath();
        for (let r = 0; r < m; r++) {
            const v = grid[r][k],
                [x, y] = project([X(k), Y(r), zr.at(v ?? zr.lo)], cx, cy, s);
            r ? g.lineTo(x, y) : g.moveTo(x, y)
        }
        g.stroke()
    }
    for (let r = 0; r < m; r++)
        for (let k2 = 0; k2 < n; k2 += Math.max(1, Math.floor(n / 60))) {
            if (grid[r][k2] === null) continue;
            const [x, y] = project([X(k2), Y(r), zr.at(grid[r][k2])], cx, cy, s);
            plotSpots.push({ x, y, label: made.pointName(r, k2), column: made.across[k2] })
        }
}

// The triangle: corners for "A stands out", "B stands out" and "C stands out".
function drawTriangle(g, w, h, made) {
    const side = Math.min(w - 200, (h - 90) / .87),
        cx = w / 2,
        top = 30,
        corner = [[cx, top], [cx - side / 2, top + side * .87], [cx + side / 2, top + side * .87]],
        at = sh => [0, 1].map(d => sh.reduce((t, v, i) => t + v * corner[i][d], 0)),
        [low, high] = shapeRamp();
    g.strokeStyle = P.grid;
    g.lineWidth = 1;
    g.beginPath();
    corner.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.closePath();
    g.stroke();
    const middle = at([1 / 3, 1 / 3, 1 / 3]);
    g.fillStyle = P.label;
    g.fillRect(middle[0] - 3, middle[1] - .5, 6, 1);
    g.fillRect(middle[0] - .5, middle[1] - 3, 1, 6);
    g.textAlign = 'center';
    text(g, made.corners[0], corner[0][0], corner[0][1] - 10, P.text);
    g.textAlign = 'left';
    text(g, made.corners[1], Math.max(4, corner[1][0] - 40), corner[1][1] + 20, P.text);
    g.textAlign = 'right';
    text(g, made.corners[2], Math.min(w - 4, corner[2][0] + 40), corner[2][1] + 20, P.text);
    g.textAlign = 'left';
    const width = num('plotWindow');
    made.triangle.forEach((p, k) => {
        const [x, y] = at(p.share),
            here = pos >= p.start && pos < p.start + width;
        g.beginPath();
        g.arc(x, y, here ? 9 : 6, 0, 2 * Math.PI);
        g.fillStyle = css(blend(low, high, k / Math.max(1, made.triangle.length - 1)));
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = here ? P.cursor : P.bg;
        g.stroke();
        plotSpots.push({ x, y, label: p.label, start: p.start })
    })
}

/* moving and clicking */

const plotSpotAt = e => {
    const box = $('plotCanvas').getBoundingClientRect(),
        x = e.clientX - box.left,
        y = e.clientY - box.top;
    let best = null, d = 14;
    for (const s of plotSpots) {
        const dd = Math.hypot(s.x - x, s.y - y);
        if (dd < d) [best, d] = [s, dd]
    }
    return best
};
let dragFrom = null;
$('plotCanvas').onpointerdown = e => {
    dragFrom = { x: e.clientX, y: e.clientY, yaw: plotTurn.yaw, pitch: plotTurn.pitch, moved: false };
    $('plotCanvas').setPointerCapture?.(e.pointerId)
};
$('plotCanvas').onpointermove = e => {
    if (dragFrom && !plotMade?.triangle) {
        const dx = e.clientX - dragFrom.x, dy = e.clientY - dragFrom.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) dragFrom.moved = true;
        plotTurn.yaw = dragFrom.yaw + dx * .01;
        plotTurn.pitch = clamp(dragFrom.pitch + dy * .01, -1.5, 1.5);
        return drawPlots()
    }
    const s = plotSpotAt(e);
    $('plotNow').textContent = s ? s.label : ''
};
$('plotCanvas').onpointerup = e => {
    const moved = dragFrom?.moved;
    dragFrom = null;
    if (moved) return;
    const s = plotSpotAt(e);
    if (!s) return;
    if (s.row !== undefined) return hearPoint(s.row);
    seek(s.column ?? s.start)
};
$('plotCanvas').onwheel = e => {
    if (plotMade?.triangle) return;
    e.preventDefault();
    plotTurn.zoom = clamp(plotTurn.zoom * (e.deltaY > 0 ? .9 : 1.1), .4, 4);
    drawPlots()
};
$('plotCanvas').onkeydown = e => {
    const step = { ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[e.key];
    if (!step) return;
    e.preventDefault();
    plotTurn.yaw += step[0];
    plotTurn.pitch = clamp(plotTurn.pitch + step[1], -1.5, 1.5);
    drawPlots()
};
$('plotReset').onclick = () => {
    plotTurn = { yaw: -.6, pitch: .45, zoom: 1 };
    drawPlots()
};
$('plotPng').onclick = () => $('plotCanvas').toBlob(b => b && download('nucleotune-plot.png', b, 'image/png'));
$('plotCsv').onclick = () => plotMade?.csv && csv('plot-' + val('plotKind').toLowerCase().replace(/[^a-z]+/g, '-'), ...plotMade.csv);
for (const id of ['plotKind', 'plotA', 'plotB', 'plotC', 'plotWindow']) $(id).onchange = () => drawPlots();

// Opens a plot from a section of the panel.
function showPlot(name, picked) {
    $('plotKind').value = name;
    if (picked) fillPlotRows(), picked.forEach((j, k) => $(['plotA', 'plotB', 'plotC'][k]).value = String(j));
    showStage('plots');
    keepFrame()
}

const drawBeforePlots = draw;
draw = function() {
    drawBeforePlots();
    drawPlots()
};
const stageBeforePlots = showStage;
showStage = function(what) {
    stageBeforePlots(what);
    drawPlots()
};
