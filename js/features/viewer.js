'use strict';
// The alignment viewer: palettes, sequence logo, row order, motif search and the cell under the pointer.
// It changes what is shown, never what plays. The rows under the alignment and the overview of all of it are in summary.js.
let colors = [],
    colorsFor = null,
    order = [],
    orderFor = null,
    motifHits = [],
    motifCells = [],
    motifAsked = '',
    paletteKind = null,
    treeRoom = 0;
// How wide a column can be, in pixels. Letters, boxes, rows and names follow it, and 22 is the usual size.
const ZOOMS = Array.from($('zoom').options, o => +o.value),
    ZOOM_USUAL = 22;
function letterSizes(z) {
    // Under 10 pixels a column has a color and no letter.
    if (z < 10) return { small: true, font: 9, step: 12, name: 10 };
    const font = Math.max(9, Math.round(z * 13 / ZOOM_USUAL));
    return { small: false, font, step: Math.max(font + 4, Math.round(z * 25 / ZOOM_USUAL)), name: clamp(font, 10, 18) }
}
const rowAt = y => Math.floor(y / letterSizes(cell).step);
const LOGO = 58,
    FADED = .25; // what is left of the color of a letter outside the range, not in a match, or in a silent row

// What the palette says about a letter in a column. On the screen the Letters palette follows the theme.
function paletteColor(letter, i, printed) {
    const name = look('palette');
    return name === 'Letters' && !printed ? gap(letter) ? null : themed(letter) : SS.PALETTES[name].color(letter, cols[i], rows.length, kind)
}

// The same as it is shown: faded or left out where the shading says so. Kept, because drawing asks for thousands at a time.
// `j` is its row, which matters only where the visitor's own values color a row.
function colorOf(letter, i, printed = false, j = 0) {
    const paper = printed ? '#ffffff' : P.bg,
        own = ownPaint(j, i, paper);
    if (own !== undefined) return own;
    const shade = look('shade'),
        // The two dark themes share their paper but not their colors.
        key = [look('palette'), kind, shade, paper, teal].join();
    if (colorsFor?.cols !== cols || colorsFor.key !== key) {
        colors = [];
        colorsFor = { cols, key }
    }
    const seen = colors[i] ??= {};
    if (!(letter in seen)) {
        const color = paletteColor(letter, i, printed),
            strength = color ? SS.shadeOf(shade, letter, cols[i], rows.length, kind) : 0;
        seen[letter] = !strength ? null : strength === 1 ? color : SS.mix(color, strength, paper)
    }
    return seen[letter]
}

function viewOrder() {
    const key = look('rowOrder') + val('ref');
    if (orderFor?.rows !== rows || orderFor.key !== key) {
        order = treeShown() ? SS.treeLeaves(rowTree()) : SS.orderRows(rows, look('rowOrder'), num('ref'), kind);
        orderFor = { rows, key }
    }
    return order
}

// Screen colors of the Letters palette follow the theme. Other palettes are the same in both themes.
// On light paper lines and notes are darker than this, but tiles stay pale for the letters on them, as in the saved figures.
const themed = a => P.cursor === '#ffffff' && { A: teal, C: P.c, T: amber, U: amber, G: purple }[a] || SS.letterColor(a);

// A color as it is, or moved toward the strongest ink of the theme until it stands out this much from what is behind it.
const legibleSeen = new Map;
function legible(color, behind, least) {
    const key = [color, behind, least, P.cursor].join();
    if (!legibleSeen.has(key)) {
        const light = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0),
            contrast = x => (Math.max(light(x), light(behind)) + .05) / (Math.min(light(x), light(behind)) + .05);
        let made = color;
        for (let k = 1; k <= 20 && contrast(made) < least; k++) made = SS.mix(P.cursor, k / 20, color);
        legibleSeen.set(key, made)
    }
    return legibleSeen.get(key)
}
// The faintest ink that can still be read. Letters need more than drawings do.
const READ = 4.5,
    SEE = 3;

function drawLogo(g, i, x, z, base) {
    const scale = (LOGO - 4) / SS.logoTop(kind);
    let y = base;
    // Smallest at the bottom, so the most common letter is on top.
    for (const { letter, bits } of SS.logo(cols[i], kind, rows.length, $('logoFix').checked).reverse()) {
        const h = bits * scale,
            color = legible(paletteColor(letter, i) ?? P.text, P.bg, SEE);
        if (h < .5) continue;
        if (z < 12 || h < 4) rect(g, color, x, y - h, Math.max(1, z - 1), h);
        else {
            g.save();
            g.font = 'bold 20px Arial, Helvetica, sans-serif';
            g.translate(x + 1, y);
            g.scale((z - 2) / g.measureText(letter).width, h / 14.4);
            text(g, letter, 0, 0, color);
            g.restore()
        }
        y -= h
    }
}

// Draws the rows around the cursor, and on the overview (o, w wide) a box around the part that is shown.
function drawGrid(o, w) {
    fillPalettes();
    const z = cell = num('zoom'),
        { small, font, step, name: nameFont } = letterSizes(z),
        tall = small ? step - 2 : step - Math.max(2, Math.round(step * .16)),
        letterY = Math.round(tall / 2 + font * .35),
        logo = look('logo'),
        names = viewOrder(),
        reference = num('ref'),
        different = look('letters') === 'Only differences',
        science = bioView(),
        plain = look('palette') === 'Letters' && look('shade') === 'Everywhere',
        [head, width] = surface('gridHead', 24 + (logo ? LOGO + 4 : 0)),
        audible = rows.map(isHeard),
        [g] = surface('grid', 1 + rows.length * step),
        base = 24 + LOGO;
    treeRoom = treeRoomFor(width);
    left = Math.min(Math.round(158 * Math.max(1, nameFont / 13)), width * .3) + treeRoom;
    drawTree(g, treeRoom, step);
    const count = Math.max(1, Math.floor((width - left) / z));
    first = clamp(pos - Math.floor(count * .33), 0, Math.max(0, L - count));
    const end = viewEnd = Math.min(L, first + count),
        gapEvery = [5, 10, 50, 100].find(n => n * z > 40) ?? 100;
    o.strokeStyle = P.cursor;
    o.lineWidth = 1;
    o.strokeRect(w * first / L + .5, .5, Math.max(3, w * (end - first) / L - 1), 52);
    $('logoFixLabel').hidden = !logo;
    // One letter alone tells nothing, so nothing is left of it after the correction.
    if (logo) text(head, rows.length < 2 && !profile && $('logoFix').checked ? 'Logo needs 2 rows' : 'Logo, ' + SS.logoTop(kind).toFixed(1) + ' bits', 0, base - 4, P.label);
    g.font = nameFont + 'px Arial, Helvetica, sans-serif';
    names.forEach((j, line) => {
        const color = j === reference ? teal : P.label;
        text(g, shorten(g, (j === reference ? '◆ ' : '') + rows[j].name, left - treeRoom - 6), treeRoom, 1 + step * line + Math.round(tall / 2 + nameFont * .35), legible(audible[j] ? color : SS.mix(color, .45, P.bg), P.bg, READ))
    });
    g.font = font + 'px Arial, Helvetica, sans-serif';
    g.textAlign = 'center';
    for (let i = first; i < end; i++) {
        const c = cols[i],
            x = left + (i - first) * z,
            // What lies under the letters: the column of the cursor is tinted.
            paper = i === pos ? SS.mix(P.column, (parseInt(P.column.slice(7), 16) || 0) / 255, P.bg) : P.bg;
        if (i === pos) {
            rect(head, P.column, x, 0, z, 90);
            rect(g, P.column, x, 0, z, step * rows.length)
        }
        if (i === pos || (i + 1) % gapEvery === 0 && Math.abs(i - pos) * z > 34) text(head, i + 1, x, 14, i === pos ? P.cursor : undefined);
        if (science && c.low) rect(head, amber, x, 18, z, 3);
        if (science && c.v.length) small ? rect(head, pink, x, 17, Math.max(2, z - 1), 6) : text(head, '◆', x + 2, 23, pink);
        if (logo) drawLogo(head, i, x, z, base);
        names.forEach((j, line) => {
            const r = rows[j],
                a = r.seq[i],
                y = 1 + step * line,
                same = different && j !== reference && a === c.ref && !gap(a),
                dim = i < A || i > B || science && motifHits.length && !motifCells[j]?.has(i) || !audible[j],
                full = same ? null : gap(a) ? P.gap : colorOf(a, i, false, j),
                color = dim && full ? SS.mix(full, FADED, paper) : full,
                // On a faded tile the letter is only as strong as reading it takes.
                ink = dim ? legible(color ?? paper, color ?? paper, READ) : same || !color ? P.label : gap(a) ? P.gaptext : plain && !ownChosen('Color') ? P.celltext : SS.inkOn(color);
            if (color) rect(g, color, small ? x : x + 1, y, small ? z : z - 2, tall);
            if (science) drawRepeat(g, j, i, x, y + tall, z, Math.max(2, step - tall - 1));
            if (!small) text(g, same ? '·' : a, x + z / 2, y + letterY, ink);
            if (science && !small && !same && !gap(a) && !gap(c.ref) && a !== c.ref) rect(g, dim ? ink : plain && !ownChosen('Color') || !color ? P.mark : SS.inkOn(color), x + 2, y + tall - 3, z - 4, tall > 14 ? 2 : 1);
            if (science && c.v.some(v => SS.asDna(v.a, kind) === SS.asDna(a, kind))) rect(g, dim ? SS.mix(pink, FADED, paper) : pink, x + (small ? 0 : 1), y, small ? z : z - 2, 4)
        })
    }
    g.textAlign = 'start';
    drawThemes(g, first, end, left, z, 0, step * rows.length);
    showZoom();
    drawKnown();
    drawSummary(end);
    const here = cols[pos],
        name = rows[reference].name.slice(0, 40);
    $('place').textContent = 'Column ' + (pos + 1) + ' of ' + L + ', ' + Math.round((pos + 1) / L * 100) + '% of the way.' + (science ? ' ' + name + ': ' + (here.ref === '*' ? 'stop.' : here.coord === null ? 'gap.' : here.ref + ', position ' + here.coord + '.') : '') + (science && repeatMark(reference, pos) ? ' In ' + repeatWords(reference, pos) + '.' : '')
}

function showKey() {
    const name = val('palette'),
        palette = SS.PALETTES[name];
    $('paletteKey').replaceChildren(...palette.legend(kind).map(([label, color]) => {
        const item = document.createElement('span'),
            box = document.createElement('i');
        box.style.background = color;
        item.append(box, label + ' ');
        return item
    }), [palette.note, val('shade') === 'Everywhere' ? '' : 'Colors shown: ' + val('shade').toLowerCase() + '.', ownChosen('Color') ? 'Your own values color the letters now, from ' + (val('ownTurn') === 'High values low' ? 'high (pale) to low' : 'low (pale) to high') + ' (strong): ' + ownChosen('Color').name + '.' : ''].filter(Boolean).join(' '))
}

// Each kind of sequence has its own palettes. A choice that suits both is kept.
function fillPalettes() {
    if (paletteKind === kind) return;
    paletteKind = kind;
    const names = SS.palettesFor(kind),
        chosen = val('palette');
    $('palette').innerHTML = opts(names);
    $('palette').value = names.includes(chosen) ? chosen : 'Letters';
    showKey()
}

function showMotif(hits) {
    motifHits = hits;
    motifCells = [];
    for (const c of cols) c.motif = false;
    for (const h of hits) {
        cols[h.from].motif = true;
        for (const i of h.columns)(motifCells[h.row] ??= new Set).add(i)
    }
}

// The first press goes to the next match from here, further presses to the ones after it.
$('find').onclick = () => {
    const asked = val('motif').trim(),
        repeat = asked === motifAsked && motifHits.length > 0;
    if (!repeat) {
        motifAsked = asked;
        $('motifInfo').textContent = '';
        try {
            showMotif(asked ? SS.findMotif(rows, asked, kind) : [])
        } catch (e) {
            showMotif([]);
            $('motifInfo').textContent = e.message;
            return draw()
        }
        if (!asked) return draw();
        const n = motifHits.length,
            where = new Set(motifHits.map(h => h.row)).size;
        $('motifInfo').textContent = n ? n + (n === 1 ? ' match' : ' matches') + ' in ' + where + (where === 1 ? ' sequence' : ' sequences') : 'No match'
    }
    const starts = [...new Set(motifHits.map(h => h.from))].filter(i => i >= A && i <= B).sort((a, b) => a - b);
    if (starts.length) seek(starts.find(i => repeat ? i > pos : i >= pos) ?? starts[0]);
    else draw()
};
$('motif').addEventListener('keydown', e => {
    if (e.key === 'Enter') $('find').click()
});
$('motif').addEventListener('input', () => {
    if (!val('motif').trim() && motifAsked) $('find').click()
});

for (const id of ['palette', 'shade', 'letters', 'rowOrder', 'logo', 'logoFix', 'summary', 'overviewAs']) $(id).addEventListener('change', () => {
    showKey();
    draw()
});

const loadBeforeViewer = load;
load = function(src, title) {
    loadBeforeViewer(src, title);
    showMotif([]);
    motifAsked = '';
    $('motifInfo').textContent = $('cellInfo').textContent = '';
    fillPalettes()
};
// Sessions, links and undo set the menus without a change event.
const refreshBeforeViewer = refresh;
refresh = function() {
    refreshBeforeViewer();
    showKey()
};

$('grid').addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || !rows.length) return;
    const box = $('grid').getBoundingClientRect(),
        i = first + Math.floor((e.clientX - box.left - left) / cell),
        j = viewOrder()[rowAt(e.clientY - box.top)],
        r = rows[j];
    if (!r || e.clientX - box.left < left || i >= L) return $('cellInfo').textContent = '';
    const at = Array.from(r.seq.slice(0, i + 1)).filter(x => !gap(x)).length;
    $('cellInfo').textContent = 'Pointer: ' + r.name + ', column ' + (i + 1) + ', ' + (r.seq[i] === '*' ? 'stop' : gap(r.seq[i]) ? 'gap' : r.seq[i] + ', letter ' + at) + (repeatMark(j, i) ? ', ' + repeatWords(j, i) : '') + (themeAt(i) ? ', motif ' + themeAt(i) : '')
});
/* larger and smaller letters, for every view of an alignment */
let zoomSaid = null;
function showZoom() {
    const z = num('zoom');
    if (z === zoomSaid) return;
    zoomSaid = z;
    for (const b of document.querySelectorAll('.zoomPair button')) {
        const way = b.dataset.do.slice(5);
        if (way === 'usual') {
            b.textContent = Math.round(z / ZOOM_USUAL * 100) + '%';
            b.setAttribute('aria-label', 'Size of the letters: ' + b.textContent + '. Press for the usual size')
        } else b.disabled = way === 'out' ? z <= ZOOMS[0] : z >= ZOOMS.at(-1)
    }
}
function drawZoomed() {
    const wide = $('grid').clientWidth;
    draw();
    // Taller rows can bring a scroll bar, which leaves less width than the letters were drawn for.
    if ($('grid').clientWidth !== wide) draw();
    drawPlotAlign()
}
$('zoom').onchange = drawZoomed;
ACTIONS.zoom = way => {
    const z = num('zoom'),
        to = way === 'usual' ? ZOOM_USUAL : way === 'in' ? ZOOMS.find(x => x > z) : ZOOMS.findLast(x => x < z);
    if (to === undefined || to === z) return;
    $('zoom').value = to;
    drawZoomed()
};
// Two fingers apart on a trackpad, or the wheel with Ctrl, as on a map.
let pinched = 0;
for (const id of ['gridBox', 'wrapBox', 'plotAlign']) $(id)?.addEventListener('wheel', e => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    pinched += e.deltaY;
    if (Math.abs(pinched) < 24) return;
    ACTIONS.zoom(pinched < 0 ? 'in' : 'out');
    pinched = 0
}, { passive: false });
$('grid').addEventListener('pointerleave', () => $('cellInfo').textContent = '');

// The view in sight on the whole window: the panel goes, and the view grows to the bar with Play, which stays.
// The height it had comes back with Back to normal, and the one kept with its handle is not changed.
let beforeBig = null;
function fitBig() {
    const { box } = beforeBig;
    box.classList.remove('sized');
    box.style.removeProperty('--sized-h');
    const bottom = Math.min(globalThis.innerHeight || 900, $('bar').getBoundingClientRect().top || Infinity),
        room = bottom - box.getBoundingClientRect().top - 30;
    if (room <= box.getBoundingClientRect().height) return;
    box.classList.add('sized');
    box.style.setProperty('--sized-h', Math.round(room) + 'px')
}
// Only the window itself counts: a handle that is dragged sends the same event.
window.addEventListener('resize', e => {
    if (!e.isTrusted || !beforeBig) return;
    fitBig();
    draw()
});
// Every view in the middle has the button, beside its name.
const GROW_ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 3h5v5M17 3l-6 6M8 17H3v-5M3 17l6-6"/></svg>';
function nameEnlarge(on) {
    $('enlarge').setAttribute('aria-pressed', String(on));
    $('enlarge').setAttribute('aria-label', on ? 'Back to normal' : 'Enlarge');
    $('enlarge').innerHTML = GROW_ICON + '<span>' + (on ? 'Back to normal' : 'Enlarge') + '</span>'
}
nameEnlarge(false);
function enlarge(on) {
    if (on === document.body.classList.contains('bigView')) return;
    document.body.classList.toggle('bigView', on);
    if (beforeBig) {
        const { box, show, sized, h } = beforeBig;
        box.classList.toggle('sized', sized);
        h ? box.style.setProperty('--sized-h', h) : box.style.removeProperty('--sized-h');
        beforeBig = null;
        gripRange(show)
    }
    const show = document.body.dataset.show,
        box = on && $(GRIPS[show] ?? '');
    if (box) {
        beforeBig = { box, show, sized: box.classList.contains('sized'), h: box.style.getPropertyValue('--sized-h') };
        fitBig()
    }
    nameEnlarge(on);
    draw();
    drawScore();
    resizeSheet(sheetSize);
    // Pictures drawn to the size of their box, such as the structure and the plots, follow it.
    globalThis.dispatchEvent?.(new Event('resize'))
}
$('enlarge').onclick = () => enlarge(!document.body.classList.contains('bigView'));
window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.body.classList.contains('bigView') && !document.querySelector('dialog[open]')) enlarge(false)
});
