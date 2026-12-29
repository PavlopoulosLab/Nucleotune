'use strict';
// The Maps tab: rows, letters and structures against each other, in squares.
const MAP_KINDS = ['Similarity of rows', 'Rows as points', 'Dot plot', 'Contact map', 'Distance difference'],
    MOST_PAIRS = 4e6; // pairs of letters in one map
$('maps').innerHTML = '<div class="row compact"><label>Map <select id="mapKind">' + opts(MAP_KINDS) + '</select></label><label>Across <select id="mapOne"></select></label><label>Down <select id="mapTwo"></select></label><label>Window <select id="mapWindow"><option>1</option><option>5</option><option selected>11</option><option>21</option></select></label><button id="mapPng" class="push">Save picture</button></div><div class="scope"><canvas id="mapCanvas" role="img"></canvas></div><p id="mapNow" role="status"></p><p class="hint" id="mapNote"></p>';
let mapBox = null, // where the square lies in the picture, and how many cells it has each way
    mapMade = null;

const mapsShown = () => document.body.dataset.show === 'maps',
    seqLength = j => rows[j].seq.replace(/[-.*]/g, '').length;

function fillMapRows() {
    const kind = val('mapKind'),
        withShapes = kind === 'Contact map' || kind === 'Distance difference',
        list = rows.flatMap((r, j) => withShapes && !shapes[j] ? [] : [j]);
    for (const [id, nth] of [['mapOne', 0], ['mapTwo', 1]]) {
        const had = val(id);
        $(id).innerHTML = list.map(j => '<option value="' + j + '">' + (j + 1) + ' ' + esc(rows[j].name.slice(0, 40)) + '</option>').join('');
        $(id).value = had !== '' && list.includes(+had) ? had : list[Math.min(nth, list.length - 1)] ?? ''
    }
    $('mapOne').parentElement.hidden = [MAP_KINDS[0], MAP_KINDS[1]].includes(kind) || !list.length;
    $('mapTwo').parentElement.hidden = !['Dot plot', 'Distance difference'].includes(kind) || !list.length;
    $('mapWindow').parentElement.hidden = kind !== 'Dot plot';
    return list
}

// How many pixels a side of the map has on this screen, in steps so that small changes of the window do not paint it anew.
const mapPixels = () => clamp(Math.ceil(($('mapCanvas').parentElement.clientHeight || 400) * devicePixelRatio / 100) * 100, 300, 1500);

// What is needed to draw the chosen map: { n, m, color(row, column), across, down, say, note }, or { note } alone.
// `across` and `down` give the alignment column of a cell. Kept until something it depends on changes.
function makeMap() {
    const what = val('mapKind'),
        list = fillMapRows(),
        [a, b] = [+val('mapOne'), +val('mapTwo')],
        key = [what, a, b, val('mapWindow'), P.bg, P.cursor, teal, [...firstGroup].join('.'), groupsReady(), val('ref'), val('shapeFar'), look('rowOrder'), mapPixels()].join();
    if (mapMade?.cols === cols && mapMade.shapes === shapes && mapMade.key === key) return mapMade;
    const [low, high] = shapeRamp(),
        paper = rgb(P.bg),
        ink = rgb(P.cursor),
        out = {};
    if (madeUp() && MAP_KINDS.indexOf(what) < 3) out.note = NO_SEQUENCES;
    else if (what === MAP_KINDS[0]) {
        const order = viewOrder().slice(0, 200),
            values = SS.identities(order.map(j => rows[j].seq), kind),
            shown = values.flat().filter(v => v !== null),
            least = Math.min(...shown);
        Object.assign(out, {
            n: order.length, m: order.length, order, values, least,
            color: (i, j) => values[i][j] === null ? rgb(P.gap) : blend(low, high, least < 1 ? (values[i][j] - least) / (1 - least) : 1),
            say: (i, j) => rows[order[i]].name + ' and ' + rows[order[j]].name + ': ' + (values[i][j] === null ? 'no column in common' : pct(values[i][j]) + ' of the letters are the same') + '.',
            ends: [pct(least), '100%'],
            note: 'How many letters every two rows have in common.' + (rows.length > 200 ? ' The first 200 rows are shown.' : '') + ' Click a square to compare those two rows and hear them one in each ear.'
        })
    } else if (what === 'Rows as points') {
        const D = SS.rowDistances(rows.map(r => r.seq), kind),
            // Without one group chosen from several rows, all points look alike.
            grouped = groupsReady();
        if (rows.length < 3) out.note = 'This map needs three rows or more.';
        else Object.assign(out, SS.rowPoints(D), { grouped, D });
        if (out.points) out.note = 'Each point is a row. The nearer two points, the more letters they share. A plane cannot keep every distance: this one holds about ' + Math.round(100 * out.share) + '% of them.' + (grouped ? ' Filled points are the first group chosen under Tests, in the Analysis tab.' : '') + ' Click a point to hear that row.'
    } else if (what === 'Dot plot') {
        if (seqLength(a) * seqLength(b) > MOST_PAIRS) out.note = 'These sequences are too long for a dot plot, ' + seqLength(a) + ' by ' + seqLength(b) + ' letters. Up to 2000 by 2000 fit.';
        else {
            const { n, m, values, columnsA, columnsB } = SS.dotPlot(rows[b].seq, rows[a].seq, num('mapWindow'));
            Object.assign(out, {
                n, m, down: columnsA, across: columnsB,
                // Below a third of the window, agreement is mostly chance.
                color: (i, j) => blend(paper, ink, clamp((values[i * m + j] - .3) / .5, 0, 1)),
                say: (i, j) => rows[a].seq[columnsB[j]] + (j + 1) + ' of ' + rows[a].name + ' and ' + rows[b].seq[columnsA[i]] + (i + 1) + ' of ' + rows[b].name + ': ' + Math.round(values[i * m + j] * num('mapWindow')) + ' of ' + val('mapWindow') + ' letters around them are the same.',
                note: 'A line along the diagonal is a stretch that both share. A step in it is an insertion or a deletion, and lines beside it are repeats. Click to go there.'
            })
        }
    } else if (!list.length) out.note = 'This map needs a structure. Add one under Structure.';
    else if ((what === 'Contact map' ? [a] : [a, b]).some(j => shapes[j].ca.length ** 2 > MOST_PAIRS)) out.note = 'This structure is too large for a map. Up to 2000 residues fit.';
    else if (what === 'Contact map') {
        const { ca } = shapes[a],
            n = ca.length,
            values = SS.contactMap(ca),
            { letters } = shapeData(),
            columns = letters[a].flatMap((k, i) => k < 0 ? [] : [i]);
        Object.assign(out, {
            n, m: n, down: columns, across: columns,
            // 8 angstroms between alpha carbons is the usual limit of a contact.
            color: (i, j) => {
                const d = values[i * n + j];
                return Number.isNaN(d) ? rgb(P.gap) : d <= 8 ? high : blend(low, paper, clamp((d - 8) / 22, 0, 1))
            },
            say: (i, j) => i === j ? 'Residue ' + rows[a].seq[columns[i]] + (i + 1) + ' of ' + rows[a].name + '.' : [i, j].map(k => rows[a].seq[columns[k]] + (k + 1)).join(' and ') + ': ' + (Number.isNaN(values[i * n + j]) ? 'not in the structure' : angstroms(values[i * n + j]) + ' apart') + '.',
            ends: ['30 Å', '8 Å or less, a contact'],
            note: 'How close residues of ' + rows[a].name + ' lie in space. Helices are thick lines on the diagonal, and pairs of strands are lines beside or across it. Click to go there.'
        })
    } else {
        if (list.length < 2 || a === b) out.note = 'This map needs the structures of two different rows. ' + (list.length < 2 ? 'Add another one under Structure.' : 'Choose another row.');
        else {
            const { letters } = shapeData(),
                { columns, values } = SS.distanceDifference(shapes[a].ca, shapes[b].ca, letters[a], letters[b]),
                n = columns.length,
                most = num('shapeFar');
            Object.assign(out, {
                n, m: n, down: columns, across: columns,
                color: (i, j) => {
                    const d = values[i * n + j];
                    return blend(paper, d < 0 ? low : high, Math.min(1, Math.abs(d) / most))
                },
                say: (i, j) => i === j ? 'Column ' + (columns[i] + 1) + '.' : 'Columns ' + (columns[i] + 1) + ' and ' + (columns[j] + 1) + ': ' + angstroms(Math.abs(values[i * n + j])) + (values[i * n + j] < 0 ? ' closer' : ' farther apart') + ' in ' + rows[b].name + ' than in ' + rows[a].name + '.',
                ends: [most + ' Å closer', most + ' Å farther apart'],
                note: 'What moved between ' + rows[a].name + ' and ' + rows[b].name + ', without superposing them. Empty squares keep their shape. Colored bands are parts that move against the rest. Click to go there.'
            })
        }
    }
    // Rows without letters, or structures without a column in common, leave no cells.
    if (out.color && !(out.n && out.m)) {
        delete out.color;
        delete out.say;
        out.note = what === 'Dot plot' ? 'One of these rows has no letters.' : 'These two structures share no column.'
    }
    // The cells are painted once, one pixel each, and stretched to the size of the picture.
    if (out.color) {
        const { n, m } = out,
            tile = document.createElement('canvas'),
            most = mapPixels(),
            // More cells than pixels: each pixel takes the strongest of its cells, so that no line is lost.
            by = Math.max(1, Math.ceil(Math.max(n, m) / most));
        tile.width = Math.ceil(m / by);
        tile.height = Math.ceil(n / by);
        const g = tile.getContext('2d'),
            image = g.createImageData(tile.width, tile.height),
            apart = c => Math.abs(c[0] - paper[0]) + Math.abs(c[1] - paper[1]) + Math.abs(c[2] - paper[2]);
        for (let y = 0; y < tile.height; y++)
            for (let x = 0; x < tile.width; x++) {
                let best = null;
                for (let i = y * by; i < Math.min(n, (y + 1) * by); i++)
                    for (let j = x * by; j < Math.min(m, (x + 1) * by); j++) {
                        const c = out.color(i, j);
                        if (!best || apart(c) > apart(best)) best = c
                    }
                const at = 4 * (y * tile.width + x);
                for (let k = 0; k < 3; k++) image.data[at + k] = best[k];
                image.data[at + 3] = 255
            }
        g.putImageData(image, 0, 0);
        out.tile = tile
    }
    return mapMade = { ...out, cols, shapes, key }
}

function paintMap(g, w, h) {
    const map = makeMap();
    rect(g, P.bg, 0, 0, w, h);
    mapBox = null;
    pointSpots = [];
    if (map.points) paintPoints(g, w, h, map);
    if (!map.tile) return map;
    const { n, m } = map,
        rowsMap = !!map.order,
        room = rowsMap ? Math.min(190, w * .28) : 52,
        top = 26,
        // Cells are square, so that a diagonal is one.
        size = Math.min((w - room - 16) / m, (h - top - 34) / n, 110),
        W = size * m,
        H = size * n,
        x = room + Math.max(0, (w - room - 16 - W) / 2),
        y = top;
    mapBox = { x, y, w: W, h: H, n, m };
    g.imageSmoothingEnabled = false;
    g.drawImage(map.tile, x, y, W, H);
    g.strokeStyle = P.grid;
    g.strokeRect(x - .5, y - .5, W + 1, H + 1);
    if (rowsMap) {
        const step = H / n;
        map.order.forEach((j, i) => {
            if (step >= 12) text(g, (j + 1) + ' ' + rows[j].name.slice(0, Math.floor((room - 12) / 7) - 2), x - room + 4, y + step * (i + .5) + 4, P.label);
            if (step >= 17) text(g, j + 1, x + W / m * (i + .5) - 4, y - 8, P.label);
            if (W / m >= 40) map.order.forEach((_, k) => {
                const v = map.values[i][k];
                g.textAlign = 'center';
                if (v !== null) text(g, Math.round(v * 100) + '%', x + W / m * (k + .5), y + step * (i + .5) + 4, SS.inkOn('#' + map.color(i, k).map(c => Math.round(c).toString(16).padStart(2, '0')).join('')));
                g.textAlign = 'start'
            })
        })
    } else {
        const every = [10, 20, 50, 100, 200, 500, 1000].find(e => e * W / m > 46) ?? 2000;
        for (let k = every; k <= m; k += every) text(g, k, x + (k - .5) * W / m - 8, y - 8);
        for (let k = every; k <= n; k += every) text(g, k, x - 42, y + (k - .5) * H / n + 4);
        // Where the music is, on both sides.
        g.fillStyle = P.cursor;
        g.globalAlpha = .8;
        const [j, i] = [map.across, map.down].map(list => list.indexOf(pos));
        if (j >= 0) g.fillRect(x + (j + .5) * W / m - 1, y, 2, H);
        if (i >= 0) g.fillRect(x, y + (i + .5) * H / n - 1, W, 2);
        g.globalAlpha = 1
    }
    if (map.ends) {
        const [low, high] = shapeRamp(),
            wide = 90,
            // On a phone the key is wider than the map.
            from = Math.max(4, Math.min(x, w - 24 - wide - g.measureText(map.ends.join('')).width));
        text(g, map.ends[0], from, y + H + 22, P.label);
        const at = from + g.measureText(map.ends[0]).width + 8,
            middle = val('mapKind') === 'Similarity of rows' ? null : rgb(P.bg),
            contact = val('mapKind') === 'Contact map';
        // A contact has a color of its own; from there on the color fades to the background.
        for (let k = 0; k < wide; k++) rect(g, css(contact ? k >= wide * .85 ? high : blend(middle, low, k / (wide * .85)) : !middle ? blend(low, high, k / wide) : k < wide / 2 ? blend(low, middle, 2 * k / wide) : blend(middle, high, 2 * k / wide - 1)), at + k, y + H + 13, 1, 9);
        text(g, map.ends[1], at + wide + 8, y + H + 22, P.label)
    }
    return map
}

// The rows as points, one scale both ways, so that distances can be compared. A name goes where no other name or point is.
let pointSpots = [];
function paintPoints(g, w, h, map) {
    const side = i => map.points.map(p => p[i]),
        [x0, x1, y0, y1] = [Math.min(...side(0)), Math.max(...side(0)), Math.min(...side(1)), Math.max(...side(1))],
        room = Math.min(130, w * .2),
        scale = Math.min((w - 2 * room) / (x1 - x0 || 1e-9), (h - 90) / (y1 - y0 || 1e-9)),
        ends = scale > 1e6 ? 0 : scale,
        taken = [];
    pointSpots = map.points.map(([x, y], j) => ({ j, x: w / 2 + (x - (x0 + x1) / 2) * ends, y: (h - 34) / 2 - (y - (y0 + y1) / 2) * ends }));
    for (const s of pointSpots) taken.push([s.x - 6, s.y - 6, 12, 12]);
    // A bar as long as a tenth, or a hundredth, of the letters.
    const unit = [.2, .1, .05, .02, .01, .005].find(u => u * ends < w / 4) ?? .005;
    if (ends) {
        rect(g, P.label, 12, h - 16, unit * ends, 2);
        text(g, 100 * unit + '% of the letters differ', 12, h - 22, P.label)
    }
    for (const { j, x, y } of pointSpots) {
        g.beginPath();
        g.arc(x, y, 5.5, 0, 2 * Math.PI);
        g.fillStyle = !map.grouped || firstGroup.has(j) ? teal : P.bg;
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = teal;
        g.stroke();
        g.lineWidth = 1
    }
    for (const { j, x, y } of pointSpots) {
        const name = rows[j].name.slice(0, 18),
            wide = g.measureText(name).width,
            free = ([a, b, c, d]) => a > 2 && a + c < w - 2 && b > 2 && b + d < h - 40 && !taken.some(([p, q, r, s]) => a < p + r && p < a + c && b < q + s && q < b + d),
            box = [[x + 10, y - 7], [x - 10 - wide, y - 7], [x - wide / 2, y - 22], [x - wide / 2, y + 9], [x + 8, y - 20], [x + 8, y + 7], [x - 8 - wide, y - 20], [x - 8 - wide, y + 7]].map(([a, b]) => [a, b, wide, 14]).find(free);
        if (!box) continue;
        taken.push(box);
        text(g, name, box[0], box[1] + 11, P.label)
    }
}
// The nearest point within reach of a finger, or null.
function rowPointAt(e) {
    const box = $('mapCanvas').getBoundingClientRect(),
        far = s => Math.hypot(e.clientX - box.left - s.x, e.clientY - box.top - s.y),
        near = pointSpots.reduce((a, b) => !a || far(b) < far(a) ? b : a, null);
    return near && far(near) < 22 ? near.j : null
}
const POINT_LETTERS = 40;
function sayPoint(j) {
    const D = mapMade.D[j],
        others = D.map((d, k) => ({ d, k })).filter(o => o.k !== j).sort((a, b) => a.d - b.d),
        same = pointSpots.filter(s => s.j !== j && Math.hypot(s.x - pointSpots[j].x, s.y - pointSpots[j].y) < 3).map(s => s.j);
    return rows[j].name + ': closest to ' + rows[others[0].k].name + ', ' + pct(1 - others[0].d) + ' the same letters.' + (same.length ? ' On the same spot: ' + shortNames(same) + '.' : '')
}
function hearPoint(j) {
    const letters = [...rows[j].seq.slice(A, B + 1)].filter(x => !gap(x)).slice(0, POINT_LETTERS),
        sound = rows[j].sound === 'Drums' ? 'Piano' : rows[j].sound;
    playAside(letters.flatMap((x, k) => map[x] >= 0 ? [{ sound, p: map[x], l: LETTER_SECONDS * 1.4, v: 1, pan: 0, at: k * LETTER_SECONDS }] : [])).catch(e => tell(e.message));
    $(plotsShown() ? 'plotNow' : 'mapNow').textContent = 'You hear the first ' + letters.length + ' letters of ' + rows[j].name + ' in the range.'
}

const mapHeight = () => Math.max(120, $('mapCanvas').parentElement.clientHeight || 400);
function drawMaps() {
    if (!mapsShown() || !cols.length) return;
    const map = makeMap();
    $('mapCanvas').setAttribute('aria-label', val('mapKind') + '. ' + map.note);
    $('mapNote').textContent = map.note;
    // A phone hides the note, but not the reason why nothing is drawn.
    $('mapNote').classList.toggle('need', !map.tile && !map.points);
    $('mapPng').disabled = !map.tile && !map.points;
    sayMap();
    // The text is in place, so what is left is the room of the picture.
    const h = mapHeight(),
        [g, w] = surface('mapCanvas', h);
    paintMap(g, w, h)
}
const mapCell = e => {
    if (!mapBox) return null;
    const box = $('mapCanvas').getBoundingClientRect(),
        j = Math.floor((e.clientX - box.left - mapBox.x) / mapBox.w * mapBox.m),
        i = Math.floor((e.clientY - box.top - mapBox.y) / mapBox.h * mapBox.n);
    return i >= 0 && j >= 0 && i < mapBox.n && j < mapBox.m ? [i, j] : null
};
// The pair under the pointer. Without one, in words what is seen at the place that plays.
function sayMap(cell) {
    const map = mapMade;
    if (!map?.say) return $('mapNow').textContent = '';
    if (!cell && map.across) {
        const [i, j] = [map.down.indexOf(pos), map.across.indexOf(pos)];
        if (i >= 0 && j >= 0) cell = [i, j]
    }
    $('mapNow').textContent = cell ? map.say(...cell) : ''
}
$('mapCanvas').onpointermove = e => {
    if (e.pointerType !== 'mouse') return;
    if (!pointSpots.length) return sayMap(mapCell(e));
    const j = rowPointAt(e);
    $('mapNow').textContent = j === null ? '' : sayPoint(j)
};
$('mapCanvas').onpointerleave = () => sayMap();
$('mapCanvas').onclick = e => {
    if (pointSpots.length) {
        const j = rowPointAt(e);
        return j === null ? undefined : hearPoint(j)
    }
    const cell = mapCell(e);
    if (!cell) return;
    if (!mapMade.order) return seek(mapMade.across[cell[1]]);
    const [a, b] = cell.map(k => mapMade.order[k]);
    if (a === b) return tell('Choose a square off the diagonal, for two different rows.');
    // The two rows are heard one in each ear. Two or three rows, in the Analysis tab, keeps them.
    $('cmpA').value = a;
    $('cmpB').value = b;
    showComparison();
    hearPair('both')
};
for (const id of ['mapKind', 'mapOne', 'mapTwo', 'mapWindow']) $(id).onchange = () => drawMaps();
$('mapPng').onclick = () => {
    const canvas = document.createElement('canvas'),
        scale = 3,
        w = $('mapCanvas').clientWidth || 800,
        h = mapHeight();
    canvas.width = w * scale;
    canvas.height = h * scale;
    const g = canvas.getContext('2d');
    g.scale(scale, scale);
    g.font = '13px Arial, Helvetica, sans-serif';
    paintMap(g, w, h);
    canvas.toBlob(blob => blob ? download('map.png', blob, 'image/png') : tell('This browser could not make the picture.'), 'image/png')
};

/* the whole alignment in lines, as on a printed page */
const WRAP_MOST = 40000; // letters drawn at once
let wrapped = null;
const wraps = () => bioView() && document.body.dataset.show === 'rows' && val('layoutAs') === 'Wrapped';
function drawWrapped() {
    const on = wraps();
    $('wrapBox').hidden = !on;
    $('gridBox').hidden = on;
    $('aligncard').classList.toggle('whole', on);
    if (!on) return wrapped = null;
    const z = Math.max(10, num('zoom')),
        { font, name: nameFont } = letterSizes(z),
        width = $('wrap').clientWidth || 800,
        names = viewOrder(),
        room = Math.min(Math.round(150 * Math.max(1, nameFont / 13)), width * .25),
        fits = Math.max(1, Math.floor((width - room - 44) / z)),
        per = fits >= 20 ? fits - fits % 10 : fits,
        step = Math.max(font + 3, Math.round(z * 19 / ZOOM_USUAL)),
        letterY = Math.round((step - 1) / 2 + font * .35),
        tall = names.length * step + 34,
        most = Math.max(1, Math.min(Math.floor(WRAP_MOST / per / names.length), Math.floor(12000 / tall))),
        count = Math.ceil(L / per),
        here = Math.floor(pos / per),
        // All of it if it fits, else the lines around the place that plays, which stay until it leaves them.
        firstLine = count <= most ? 0 : wrapped && wrapped.per === per && here >= wrapped.blocks[0] / per && here < wrapped.blocks[0] / per + most ? wrapped.blocks[0] / per : clamp(here - Math.floor(most / 3), 0, count - most),
        blocks = Array.from({ length: Math.min(count, most) }, (_, k) => (firstLine + k) * per),
        key = [width, z, firstLine, P.bg, look('palette'), look('shade'), ownColorKey(), look('letters'), A, B, val('ref'), names, rows.map(isHeard), repeatsShown(), themeKey()].join('|'),
        // Marked repeats need room under the letters.
        marked = repeatsShown() ? 3 : 0;
    if (wrapped?.key !== key || wrapped.cols !== cols) {
        const [g] = surface('wrap', blocks.length * tall);
        blocks.forEach((from, line) => {
            const y0 = line * tall;
            for (let i = from; i < Math.min(L, from + per); i++) {
                const x = room + (i - from) * z;
                if ((i + 1) % 10 === 0) text(g, i + 1, x + z / 2 - 4 * String(i + 1).length, y0 + 14);
                names.forEach((j, n) => {
                    const a = rows[j].seq[i],
                        y = y0 + 20 + n * step,
                        same = look('letters') === 'Only differences' && j !== num('ref') && a === cols[i].ref && !gap(a),
                        full = same ? null : gap(a) ? null : colorOf(a, i, false, j),
                        dim = i < A || i > B || !isHeard(rows[j]),
                        color = dim && full ? SS.mix(full, FADED, P.bg) : full;
                    if (color) rect(g, color, x, y, z, step - 1 - marked);
                    if (marked) drawRepeat(g, j, i, x, y + step - 1 - marked, z, marked);
                    g.textAlign = 'center';
                    g.font = font + 'px Arial, Helvetica, sans-serif';
                    text(g, same ? '·' : a, x + z / 2, y + letterY, dim ? legible(color ?? P.bg, color ?? P.bg, READ) : color ? SS.inkOn(color) : P.label);
                    g.textAlign = 'start'
                });
                g.font = '13px Arial, Helvetica, sans-serif'
            }
            drawThemes(g, from, Math.min(L, from + per), room, z, y0 + 18, names.length * step + 3);
            g.font = nameFont + 'px Arial, Helvetica, sans-serif';
            names.forEach((j, n) => {
                const last = Math.min(L, from + per);
                text(g, shorten(g, rows[j].name, room - 8), 0, y0 + 20 + letterY + n * step, j === num('ref') ? legible(teal, P.bg, READ) : P.label);
                text(g, rows[j].seq.slice(0, last).replace(/[-.*]/g, '').length, room + per * z + 6, y0 + 20 + letterY + n * step)
            });
            g.font = '13px Arial, Helvetica, sans-serif'
        });
        wrapped = { key, cols, per, z, left: room, tall, blocks }
    }
    const line = here - firstLine,
        mark = $('wrapNow');
    mark.style.left = room + (pos % per) * z + 'px';
    mark.style.top = line * tall + 18 + 'px';
    mark.style.width = z + 'px';
    mark.style.height = names.length * step + 3 + 'px';
    // The line that plays is kept in sight, without moving the page.
    if (mark.dataset.line !== String(here)) {
        const box = $('wrapBox'),
            top = line * tall;
        if (top < box.scrollTop || top + tall > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, top - 8)
    }
    mark.dataset.line = String(here);
    $('wrapNote').textContent = count > most ? 'Columns ' + (blocks[0] + 1) + ' to ' + Math.min(L, blocks.at(-1) + per) + ' of ' + L + '. The rest follows as the music moves on.' : ''
}
$('wrap').onclick = e => {
    const box = $('wrap').getBoundingClientRect(),
        x = Math.floor((e.clientX - box.left - wrapped.left) / wrapped.z),
        from = wrapped.blocks[Math.floor((e.clientY - box.top) / wrapped.tall)];
    if (x >= 0 && x < wrapped.per && from + x < L) seek(from + x)
};
$('layoutAs').addEventListener('change', () => draw());

/* helices, strands and exposure above the letters */
function drawFoldTrack() {
    const j = shapes[num('ref')] ? num('ref') : shapes.findIndex(Boolean),
        on = bioView() && j >= 0 && $('foldOn').checked;
    $('foldLabel').hidden = !shapes.some(Boolean);
    $('foldTrack').hidden = !on;
    if (!on) return;
    const fold = solidOf(shapes[j], 'fold'),
        letters = shapeData().letters[j],
        colors = FOLD_COLORS(),
        [low, high] = shapeRamp(),
        [g] = surface('foldTrack', 32),
        x = i => left + (i - first) * cell,
        kindAt = i => letters[i] < 0 || i >= L || i < 0 ? null : fold[letters[i]];
    rect(g, P.column, x(pos), 0, cell, 32);
    text(g, 'Fold, exposure', treeRoom, 14, P.label);
    for (let i = first; i < viewEnd; i++) {
        const k = letters[i];
        if (k < 0) continue;
        if (!shapes[j].ca[k]) continue;
        const what = fold[k],
            a = x(i),
            e = shapes[j].exposure[k];
        if (what === 'C') rect(g, colors.C, a, 9, cell, 2);
        else if (what === 'E') {
            g.fillStyle = colors.E;
            // The arrowhead is on the last residue, wherever the next column is a gap.
            if (fold[k + 1] === 'E') g.fillRect(a, 6, cell + .5, 8);
            else {
                g.beginPath();
                g.moveTo(a, 1);
                g.lineTo(a + cell, 10);
                g.lineTo(a, 19);
                g.fill()
            }
        } else {
            g.strokeStyle = colors.H;
            g.lineWidth = 3;
            g.beginPath();
            // One turn of a helix is 3.6 residues.
            for (let s = 0; s <= 8; s++) g.lineTo(a + cell * s / 8, 10 + 7 * Math.sin((k + s / 8) * 2 * Math.PI / 3.6));
            g.stroke()
        }
        if (e !== null) rect(g, css(blend(low, high, e)), a, 23, cell + .5, 6)
    }
    const here = kindAt(pos);
    $('foldTrack').setAttribute('aria-label', 'Fold of ' + rows[j].name + ' and how exposed it is. The current column is in ' + ({ H: 'a helix', E: 'a strand', C: 'neither a helix nor a strand' }[here] ?? 'a gap') + '.')
}
$('foldOn').addEventListener('change', () => draw());
$('foldTrack').onclick = columnClick('gridTrack');

const drawBeforeMaps = draw;
draw = function() {
    drawBeforeMaps();
    drawFoldTrack();
    drawWrapped();
    drawMaps()
};
const stageBeforeMaps = showStage;
showStage = function(what) {
    stageBeforeMaps(what);
    drawMaps()
};
