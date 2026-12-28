'use strict';
// Draws the superposed structures and walks along them with the music.
const STYLES = ['Ribbon', 'Tube', 'Putty', 'Balls and sticks', 'Atoms', 'Surface', 'Surface with ribbon'],
    SHAPE_COLORS = ['Rows', ...SHAPE_KINDS.slice(1), 'Conservation', 'As in the alignment', 'Helices and strands', 'Along the chain'];
$('shapeStage').innerHTML = '<div class="row compact"><label>Draw as <select id="shapeStyle">' + opts(STYLES) + '</select></label><label>Color <select id="shapeColor">' + opts(SHAPE_COLORS) + '</select></label><label>Show <select id="shapeWhich"></select></label><label>Camera <select id="shapeCamera">' + opts(['Turn with the music', 'Walk along the chain', 'Stay still']) + '</select></label><label id="shapeCutLabel">Cut into it <input type="range" id="shapeCut" min="0" max="100" value="0"></label><span class="row compact push"><button id="shapePng">Save picture</button><button id="shapeMore" aria-expanded="false" aria-controls="shapeAdd">Add structures</button></span></div><div class="scope"><canvas id="shape3d" tabindex="0" role="img" aria-label="The structures in three dimensions. Arrow keys turn them, with Shift they move them, plus and minus zoom. The text below describes the current column."></canvas><div id="shapeKey"></div><div id="shapeTips"><p class="hint" id="shapeHow"><span class="mouse-only">Drag to turn, scroll to zoom, Shift + drag to move, also while it plays. Click a residue to go there.</span><span class="touch-only">Drag to turn, pinch to zoom, also while it plays. Tap a residue to go there.</span></p><p class="hint" id="shapeUnder"></p></div><div class="row compact" id="shapeZoom"><button id="shapeOut" aria-label="Zoom out">−</button><button id="shapeIn" aria-label="Zoom in">+</button><button id="shapeReset">Reset view</button></div></div><p id="shapeNow"></p>';
if (matchMedia('(prefers-reduced-motion: reduce)').matches) $('shapeCamera').value = 'Stay still';

const FRONT = [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    TRAIL = 7;
let turned = FRONT,
    zoomed = 1,
    slid = [0, 0],
    // Where the camera looks. Null until the first picture.
    aim = null,
    scene = null,
    spots = [],
    shapeFrame = 0,
    lastFrame = 0,
    // After a drag the camera waits before it follows again.
    waitUntil = 0;

const rgb = c => {
        const h = c.replace('#', ''),
            full = h.length < 6 ? Array.from(h, x => x + x).join('') : h;
        return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) || 0)
    },
    blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t),
    css = a => 'rgb(' + a.map(Math.round).join(' ') + ')';
const rowColor = j => [teal, amber, purple, pink, P.c][j % 5];

// Both ends of the color scale: blue for buried or near, amber for exposed or far. The hue changes as well as the
// lightness, because parts farther away are drawn fainter.
const shapeRamp = () => (P.cursor === '#ffffff' ? ['#4a6fae', '#ffc85c'] : ['#8fb0dc', '#b34700']).map(rgb);

// The parts that change only with the structures, the reference or the size of the job.
function shapeScene() {
    const data = shapeData();
    if (scene?.data === data) return scene;
    const all = data.moved.flatMap(m => m ? m.filter(Boolean) : []),
        middle = [0, 1, 2].map(k => all.reduce((s, p) => s + p[k], 0) / all.length),
        steps = all.length > 4000 ? 1 : all.length > 1500 ? 3 : 6;
    aim = null;
    return scene = { data, middle, radius: Math.max(8, ...all.map(p => Math.hypot(...p.map((v, k) => v - middle[k])))), chains: data.moved.map((m, j) => m && { j, ca: m, pieces: SS.chainPath(m, steps), move: moveMatrix(data.moves[j]) }).filter(Boolean) }
}
// A turn and shift as the sixteen numbers that WebGL takes, column by column.
function moveMatrix(move) {
    const o = move([0, 0, 0]),
        along = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(p => move(p).map((v, k) => v - o[k]));
    return Float32Array.from([...along[0], 0, ...along[1], 0, ...along[2], 0, ...o, 1])
}

/* solid shapes */
let painter,
    dyes = {};
const solids = new WeakMap;
// Made when it is first needed, and again if the browser took it away. Null where solid shapes cannot be drawn.
function solidOnes() {
    if (painter === undefined || painter?.lost()) painter = solidPainter();
    return painter
}
// The shapes of a structure are made once and kept as long as the structure is.
function solidOf(shape, style, thickness) {
    if (!solids.has(shape)) solids.set(shape, {});
    const made = solids.get(shape),
        atoms = () => made.atoms ??= SS.unpackAtoms(shape.atoms, shape.ca),
        fold = () => made.fold ??= SS.foldOf(shape.ca);
    if (style === 'Putty') {
        const key = thickness.join();
        if (made.puttyKey !== key) {
            made.puttyKey = key;
            made.putty = SS.ribbonMesh(shape.ca, null, thickness)
        }
        return made.putty
    }
    return made[style] ??= {
        fold: () => fold(),
        Ribbon: () => SS.ribbonMesh(shape.ca, fold()),
        Tube: () => SS.ribbonMesh(shape.ca),
        'Balls and sticks': () => SS.ballMesh(atoms(), .24, true),
        Atoms: () => SS.ballMesh(atoms(), 1, false),
        Surface: () => SS.surfaceMesh(atoms()),
        spots: () => SS.surfaceSpots(solidOf(shape, 'Surface'), shape.ca)
    }[style]()
}
const onSurface = () => val('shapeStyle').startsWith('Surface') && !!solidOnes(),
    // Surfaces hide each other, so only one is drawn: the row that was chosen, else the reference, else the first.
    leadRow = () => {
        const asked = val('shapeWhich');
        return asked !== '' && asked !== 'all' && shapes[+asked] ? +asked : shapes[num('ref')] ? num('ref') : shapes.findIndex(Boolean)
    },
    drawnChains = () => {
        const { chains } = shapeScene(),
            asked = val('shapeWhich');
        return onSurface() || asked !== 'all' && shapes[+asked] ? chains.filter(c => c.j === leadRow()) : chains
    };
function fillWhich() {
    const had = val('shapeWhich');
    $('shapeWhich').innerHTML = '<option value="all">All structures</option>' + shapes.map((s, j) => s ? '<option value="' + j + '">' + (j + 1) + ' ' + esc(rows[j].name.slice(0, 40)) + '</option>' : '').join('');
    $('shapeWhich').value = shapes[+had] && had !== '' ? had : 'all'
}

// How far each column spreads over the superposed structures. With one structure, its B-factor or its low pLDDT.
const spreads = () => shapes.filter(Boolean).length > 1 && !!shapes[num('ref')];
function puttyOf(j) {
    const { distance, letters } = shapeData(),
        out = Array(shapes[j].ca.length).fill(.35);
    letters[j].forEach((k, i) => {
        if (k < 0) return;
        const share = spreads() ? Math.max(0, ...distance.map(d => d[i] ?? 0)) / num('shapeFar') : shapeValue(shapes[j].plddt ? 'Low pLDDT' : 'B-factor', j, i) ?? 0;
        out[k] = Math.round((.3 + 1.9 * clamp(share, 0, 1)) * 50) / 50
    });
    return out
}

// The color of every residue of a row, in the order of its letters.
const FOLD_COLORS = () => ({ H: pink, E: amber, C: P.gaptext });
function residueColors(j) {
    const what = val('shapeColor'),
        key = [what, j, P.bg, P.cursor, teal, val('ref'), val('shapeFit'), val('shapeFar'), look('palette'), look('shade'), ownColorKey()].join();
    if (dyes.cols !== cols || dyes.shapes !== shapes) dyes = { cols, shapes };
    if (dyes[key]) return dyes[key];
    const n = shapes[j].ca.length,
        nothing = rgb(P.gaptext),
        [low, high] = shapeRamp(),
        out = Array(n).fill(what === 'Rows' ? rgb(rowColor(j)) : nothing),
        paint = f => shapeData().letters[j].forEach((k, i) => {
            const c = k < 0 ? null : f(i, k);
            if (c) out[k] = c
        }),
        ramp = share => share === null ? null : blend(low, high, share);
    if (what === 'Along the chain') paint((_, k) => ramp(n > 1 ? k / (n - 1) : 0));
    else if (what === 'Helices and strands') {
        const fold = solidOf(shapes[j], 'fold'),
            of = Object.fromEntries(Object.entries(FOLD_COLORS()).map(([k, c]) => [k, rgb(c)]));
        paint((_, k) => of[fold[k]])
    } else if (what === 'As in the alignment') paint(i => {
        const c = colorOf(rows[j].seq[i], i, false, j);
        return c && rgb(c)
    });
    else if (what === 'Conservation') paint(i => profile ? cols[i].n ? ramp(SS.agreeing(cols[i], 1, kind)) : null : rows.length > 1 && SS.hasKnown(cols[i], kind) ? ramp(SS.conservation(cols[i], rows.length).score / 11) : null);
    else if (what !== 'Rows') paint(i => ramp(shapeShare(what, shapeValue(what, j, i))));
    return dyes[key] = out
}

// The column being played and how far the music is towards the next one.
function walker() {
    if (!playing || !chain || !plan[pos - A]) return [pos, 0];
    return [pos, clamp((ctx.currentTime - start - plan[pos - A].t) / timing().dt, 0, 1)]
}
// The place on the chain of row j. Over a gap the walker waits at the last residue.
function letterAt(j, [i, t]) {
    const at = shapeData().letters[j];
    let k = at[i],
        back = i;
    while (k < 0 && back > 0) k = at[--back];
    return Math.max(0, k) + (at[i] >= 0 && at[i + 1] >= 0 && i < B ? t : 0)
}

// The point of the skin closest to a place, in the frame of the file.
function nearestSkin({ position, owner }, p) {
    let best = 0,
        least = Infinity;
    for (let i = 0; i < owner.length; i++) {
        const d = (position[3 * i] - p[0]) ** 2 + (position[3 * i + 1] - p[1]) ** 2 + (position[3 * i + 2] - p[2]) ** 2;
        if (d < least) {
            least = d;
            best = i
        }
    }
    return [0, 1, 2].map(k => position[3 * best + k])
}
// Where the walker of row j stands on the surface, and which way is out: { p, n, buried }.
function surfacePlace(j, at) {
    const spots = solidOf(shapes[j], 'spots');
    // Atoms very far apart make a grid too coarse for any skin.
    if (!spots.some(Boolean)) return { p: null, n: null, buried: false };
    const k = Math.min(spots.length - 1, Math.floor(at)),
        here = spots[k] ?? spots.find(Boolean),
        next = spots[k + 1] ?? here,
        t = at - k,
        between = (a, b) => a.map((v, i) => v + (b[i] - v) * t),
        move = shapeData().moves[j],
        out = between(here.n, next.n),
        p = t ? nearestSkin(solidOf(shapes[j], 'Surface'), between(here.p, next.p)) : here.p,
        long = Math.hypot(...out) || 1,
        zero = move([0, 0, 0]);
    return { p: move(p.map((v, i) => v + out[i] / long)), n: move(out.map(v => v / long)).map((v, i) => v - zero[i]), buried: (t < .5 ? here : next).buried }
}

// How a point in space comes to its place in the picture.
function shapeLens(w, h) {
    const { middle, radius } = shapeScene(),
        riding = val('shapeCamera') === 'Walk along the chain',
        center = aim ?? middle,
        scale = .46 * Math.min(w, h) / radius * zoomed * (riding ? 2.6 : 1);
    return { center, scale, radius, view: p => {
        const d = [p[0] - center[0], p[1] - center[1], p[2] - center[2]],
            [x, y, z] = turned.map(r => r[0] * d[0] + r[1] * d[1] + r[2] * d[2]),
            f = 1 / Math.max(.25, 1 - z / (4.5 * radius));
        return { x: w / 2 + x * f * scale + slid[0], y: h / 2 - y * f * scale + slid[1], z, f }
    } }
}

function paintShapes(g, w, h, dots = Math.min(devicePixelRatio, 2)) {
    const { center, scale, radius, view } = shapeLens(w, h),
        chains = drawnChains(),
        back = rgb(P.bg),
        here = walker(),
        style = val('shapeStyle'),
        solid = solidOnes(),
        skin = onSurface(),
        markers = [];
    rect(g, P.bg, 0, 0, w, h);
    spots = [];
    for (const { j, ca } of chains) {
        const at = letterAt(j, here);
        if (!skin) ca.forEach((p, k) => {
            if (p) spots.push({ ...view(p), j, k })
        });
        const place = skin ? surfacePlace(j, at) : { p: SS.alongChain(ca, at) };
        if (place.p) markers.push({ ...view(place.p), ...place, j, own: rgb(rowColor(j)), at })
    }
    if (solid) {
        const parts = chains.flatMap(({ j, move }) => {
            const one = (style, alpha) => ({ mesh: solidOf(shapes[j], style, style === 'Putty' ? puttyOf(j) : null), colors: residueColors(j), move, at: letterAt(j, here), bright: rgb(P.cursor), alpha });
            return style === 'Surface with ribbon' ? [one('Ribbon', 1), one('Surface', .38)] : [one(style, 1)]
        });
        g.drawImage(solid.paint(parts, { w, h, dots, turned, center, scale, slide: slid, radius, back, trail: TRAIL, cut: radius * (1.6 - 2.4 * num('shapeCut') / 100) }), 0, 0, w, h)
    } else paintFlat(g, chains, view, scale, back, here);
    const heard = plan[pos - A]?.a ?? [];
    // Sorted apart, because the camera takes the first row where the reference has no structure.
    for (const m of [...markers].sort((a, b) => a.z - b.z)) {
        const sounds = playing && heard.some(e => e.src === 'Row ' + (m.j + 1)),
            r = clamp(scale * (chains.length > 8 ? .5 : .8), 9, 20) * (sounds ? 1 + .35 * (1 - here[1]) : 1),
            letter = gap(rows[m.j].seq[pos]) ? '' : rows[m.j].seq[pos],
            // On a surface the marker can be round the back.
            behind = !!m.n && turned[2].reduce((s, v, k) => s + v * m.n[k], 0) < -.1;
        g.globalAlpha = behind ? .35 : 1;
        g.beginPath();
        g.arc(m.x, m.y, r, 0, 2 * Math.PI);
        // A ring and not a disc stands above a residue that is buried.
        g.fillStyle = m.buried ? P.bg : css(m.own);
        g.fill();
        g.strokeStyle = m.buried ? css(m.own) : P.cursor;
        g.lineWidth = m.buried ? 4 : 2.5;
        g.stroke();
        g.font = 'bold 12px Arial, Helvetica, sans-serif';
        g.textAlign = 'center';
        text(g, letter, m.x, m.y + 4, m.buried ? P.cursor : '#04182f');
        g.textAlign = 'start';
        g.globalAlpha = 1
    }
    return markers
}

// The chain as strokes, for browsers that cannot draw solid shapes.
function paintFlat(g, chains, view, scale, back, here) {
    const { radius } = shapeScene(),
        parts = [];
    for (const { j, ca, pieces } of chains) {
        const at = letterAt(j, here),
            colors = residueColors(j);
        for (const piece of pieces) {
            let a = view(piece[0].p);
            for (let n = 1; n < piece.length; n++) {
                const b = view(piece[n].p),
                    walked = at - piece[n].at;
                if (b.z < 3 * radius) parts.push({ a, b, z: (a.z + b.z) / 2, color: colors[Math.min(ca.length - 1, Math.round((piece[n].at + piece[n - 1].at) / 2))], near: walked >= 0 && walked < TRAIL ? 1 - walked / TRAIL : 0 });
                a = b
            }
        }
    }
    const thick = clamp(scale * (chains.length > 8 ? .45 : .7), 1.6, 26);
    g.lineCap = 'round';
    // The dark rim separates a strand from the ones well behind it. It is drawn as if it lay a little deeper, so that
    // superposed strands do not cut into each other.
    for (const s of [...parts, ...parts.map(p => ({ ...p, rim: true, z: p.z - 4 }))].sort((a, b) => a.z - b.z)) {
        const width = thick * s.a.f * (1 + .55 * s.near),
            fog = clamp(.36 - .36 * s.z / radius, 0, .62);
        g.strokeStyle = s.rim ? P.bg : css(blend(s.color, back, fog * (1 - s.near)));
        g.lineWidth = s.rim ? width + 4 : width;
        g.beginPath();
        g.moveTo(s.a.x, s.a.y);
        g.lineTo(s.b.x, s.b.y);
        g.stroke()
    }
}

// The residue under a place in the picture: { j, k }, or undefined.
function residueAt(x, y) {
    if (!shapesShown()) return;
    const { view, radius } = shapeLens($('shape3d').clientWidth || 800, shapeHeight()),
        // What lies in front of this is cut away, where solid shapes are drawn.
        cut = solidOnes() ? radius * (1.6 - 2.4 * num('shapeCut') / 100) : Infinity;
    if (!onSurface()) {
        const away = s => Math.hypot(s.x - x, s.y - y);
        return spots.filter(s => away(s) < 16 && s.z <= cut).sort((a, b) => b.z - a.z)[0]
    }
    const j = leadRow(),
        { position, owner } = solidOf(shapes[j], 'Surface'),
        m = shapeScene().chains.find(c => c.j === j).move;
    let hit;
    for (let i = 0; i < owner.length; i++) {
        const [a, b, c] = [position[3 * i], position[3 * i + 1], position[3 * i + 2]],
            v = view([0, 1, 2].map(r => m[r] * a + m[4 + r] * b + m[8 + r] * c + m[12 + r]));
        if (Math.abs(v.x - x) < 9 && Math.abs(v.y - y) < 9 && v.z <= cut && !(hit?.z >= v.z)) hit = { z: v.z, j, k: owner[i] }
    }
    return hit
}

// What the two ends of the color scale mean.
const SHAPE_ENDS = { Conservation: () => ['Changes', 'The same in every row'], 'Along the chain': () => ['First residue', 'Last residue'], Exposure: () => ['Buried', 'Exposed'], 'Distance from reference': () => ['0 Å', num('shapeFar') + ' Å or more'], 'B-factor': () => ['0 Å²', MOBILE + ' Å² or more'], 'Low pLDDT': () => ['pLDDT 100', 'pLDDT 0'] };

function shapeKey() {
    const what = val('shapeColor'),
        [least, most] = SHAPE_ENDS[what]?.() ?? [],
        name = j => '<span><i style="background:' + rowColor(j) + '"></i>' + esc(rows[j].name) + '</span>';
    if (!shapes.some(Boolean)) return;
    const drawn = drawnChains().map(c => c.j),
        swatch = (label, color) => '<span><i style="background:' + color + '"></i>' + esc(label) + '</span>',
        fold = FOLD_COLORS();
    $('shapeKey').innerHTML = drawn.map(name).join('') + (what === 'Helices and strands' ? swatch('Helix', fold.H) + swatch('Strand', fold.E) + swatch('Other', fold.C) : what === 'As in the alignment' ? SS.PALETTES[look('palette')].legend(kind).map(([label, color]) => swatch(label, color)).join('') : '') + (!least ? '' : '<span class="ramp" style="' + ['low', 'high'].map((k, i) => '--shape-' + k + ':' + css(shapeRamp()[i])).join(';') + '">' + least + '<b></b>' + most + '</span>') + (SHAPE_KINDS.indexOf(what) > 2 && without(what).length ? '<span>Gray: unknown</span>' : '');
    const style = val('shapeStyle');
    $('shapeCutLabel').hidden = !solidOnes();
    $('shapeUnder').textContent = !solidOnes() ? 'This browser cannot draw solid shapes, so you see the plain chain.' :
        what === 'Conservation' && rows.length < 2 && !profile ? 'Conservation needs two rows or more.' :
        style === 'Putty' ? (spreads() ? 'Thicker where the structures lie farther apart.' : shapes.find(Boolean).plddt ? 'Thicker where pLDDT is lower.' : 'Thicker where the B-factor is higher.') :
        !onSurface() ? '' : (shapes.filter(Boolean).length > 1 ? 'One surface at a time. Choose the row under Show. ' : '') + 'A ring in place of a disc means that the residue is buried below.' + (shapes[leadRow()].atoms ? '' : ' This project was saved without atoms, so the surface is rough. Add the file again for the full one.')
}

const shapesShown = () => document.body.dataset.show === 'structure' && shapes.some(Boolean);

const shapeHeight = () => Math.max(120, $('shape3d').parentElement.clientHeight || 320);

function drawShapes() {
    if (!shapesShown()) return [];
    const h = shapeHeight(),
        [g, w] = surface('shape3d', h);
    return paintShapes(g, w, h)
}

// Moves the camera a little. Returns whether it still has somewhere to go.
function follow(markers, seconds) {
    const camera = val('shapeCamera'),
        { middle, radius } = shapeScene(),
        lead = markers.find(m => m.j === num('ref')) ?? markers[0],
        ease = 1 - Math.exp(-seconds * 2.2),
        goal = camera === 'Walk along the chain' && lead ? lead.p : middle,
        from = aim ?? middle,
        step = goal.map((v, k) => v - from[k]),
        far = Math.hypot(...step);
    aim = from.map((v, k) => v + step[k] * Math.min(1, ease * 1.6));
    let busy = far > .05;
    if (camera !== 'Stay still' && lead && performance.now() > waitUntil) {
        // On a surface the side that faces out counts too, or a groove would stay out of sight.
        const from = lead.p.map((v, k) => v - middle[k]),
            out = lead.n ? from.map((v, k) => v / (Math.hypot(...from) || 1) + lead.n[k] * .8) : from,
            d = lead.n ? radius : Math.hypot(...out),
            before = turned;
        // Close to the middle every side is the front, so the view turns less there.
        turned = SS.turnTowards(turned, out, ease * Math.min(1, d / (.35 * radius)));
        busy ||= before.some((r, i) => r.some((v, k) => Math.abs(v - turned[i][k]) > .0005))
    }
    return busy || performance.now() <= waitUntil && camera !== 'Stay still' && playing
}

function animateShapes() {
    cancelAnimationFrame(shapeFrame);
    if (!shapesShown()) return;
    lastFrame = performance.now();
    const step = now => {
        const markers = drawShapes(),
            busy = markers.length && follow(markers, clamp((performance.now() - lastFrame) / 1000, 0, .1));
        lastFrame = performance.now();
        if (shapesShown() && (busy || playing)) shapeFrame = requestAnimationFrame(step)
    };
    step()
}

const drawBeforeShapes = draw;
draw = function() {
    drawBeforeShapes();
    if (!shapesShown()) return;
    showColumn();
    if (!playing) animateShapes()
};
const playBeforeShapes = play;
play = async function() {
    await playBeforeShapes();
    animateShapes()
};
const tabBeforeShapes = tab;
tab = function(i, scroll) {
    tabBeforeShapes(i, scroll);
    if (i === 10 && cols.length) showShapes()
};
const stageBeforeShapes = showStage;
showStage = function(what) {
    stageBeforeShapes(what);
    if (!shapesShown()) return;
    shapeKey();
    animateShapes()
};
const refreshBefore3d = refresh;
refresh = function() {
    refreshBefore3d();
    fillWhich();
    shapeKey();
    animateShapes()
};

/* turning by hand */
const zoomBy = f => {
    zoomed = clamp(zoomed * f, .4, 6);
    animateShapes()
};
const turnBy = (across, down) => {
    turned = SS.turn(turned, across, down);
    waitUntil = performance.now() + 4000;
    if (!playing) drawShapes()
};
const moveBy = (x, y) => {
    slid = [slid[0] + x, slid[1] + y];
    if (!playing) drawShapes()
};
let grip = null;
// The fingers or the mouse on the picture. Two fingers zoom and move it, one turns it.
const touching = new Map;
const spread = () => {
    const [a, b] = [...touching.values()];
    return { far: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
};
$('shapeMore').onclick = () => $('shapeAdd').open = !$('shapeAdd').open;
$('shapeAdd').addEventListener('toggle', () => {
    $('shapeMore').setAttribute('aria-expanded', String($('shapeAdd').open));
    animateShapes()
});
$('shape3d').onpointerdown = e => {
    // Who has found out how it turns needs no reminder.
    $('shapeHow').hidden = true;
    touching.set(e.pointerId, { x: e.clientX, y: e.clientY });
    grip = { x: e.clientX, y: e.clientY, moved: touching.size > 1 ? 99 : 0, slide: e.shiftKey || e.button > 0, pinch: touching.size === 2 ? spread() : null };
    e.target.setPointerCapture(e.pointerId)
};
$('shape3d').onpointermove = e => {
    if (grip && buttonUp(e)) $('shape3d').onpointercancel(e);
    if (!grip) {
        const box = $('shape3d').getBoundingClientRect(),
            hit = e.pointerType === 'mouse' && residueAt(e.clientX - box.left, e.clientY - box.top);
        $('shape3d').style.cursor = hit ? 'pointer' : '';
        return nameResidue(hit)
    }
    if (!touching.has(e.pointerId)) return;
    touching.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (grip.pinch) {
        if (touching.size < 2) return;
        const now = spread();
        zoomBy(now.far / Math.max(1, grip.pinch.far));
        moveBy(now.x - grip.pinch.x, now.y - grip.pinch.y);
        return grip.pinch = now
    }
    const dx = e.clientX - grip.x,
        dy = e.clientY - grip.y;
    grip = { ...grip, x: e.clientX, y: e.clientY, moved: grip.moved + Math.abs(dx) + Math.abs(dy) };
    if (grip.moved > 4) grip.slide ? moveBy(dx, dy) : turnBy(dx * .01, dy * .01)
};
$('shape3d').onpointerup = e => {
    touching.delete(e.pointerId);
    if (grip && grip.moved <= 4 && !e.button) {
        const box = $('shape3d').getBoundingClientRect(),
            hit = residueAt(e.clientX - box.left, e.clientY - box.top);
        if (hit) seek(shapeData().letters[hit.j].indexOf(hit.k))
    }
    // A finger that stays after a pinch does not jerk the view.
    if (!touching.size) grip = null
};
$('shape3d').onpointercancel = e => {
    touching.delete(e.pointerId);
    if (!touching.size) grip = null
};
$('shape3d').onpointerleave = () => nameResidue(null);
$('shape3d').oncontextmenu = e => e.preventDefault();
$('shape3d').addEventListener('wheel', e => {
    e.preventDefault();
    zoomBy(Math.exp(-clamp(e.deltaY, -60, 60) * (e.ctrlKey ? .012 : .004)))
}, { passive: false });
// Names the residue under the mouse. Without one the line says what the current column holds.
function nameResidue(hit) {
    if (!hit) return showColumn();
    const i = shapeData().letters[hit.j].indexOf(hit.k);
    $('shapeNow').textContent = 'Pointer: ' + rows[hit.j].name + ' ' + rows[hit.j].seq[i] + ', letter ' + (hit.k + 1) + ', column ' + (i + 1) + (shapes[hit.j].exposure[hit.k] === null ? '' : ', ' + exposed(shapes[hit.j].exposure[hit.k])) + '.'
}
$('shape3d').onkeydown = e => {
    // With Cmd or Ctrl they belong to the browser.
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const by = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.15], ArrowDown: [0, .15] }[e.key];
    if (by) e.shiftKey ? moveBy(by[0] * 160, by[1] * 160) : turnBy(...by);
    else if (e.key === '+' || e.key === '=') zoomBy(1.25);
    else if (e.key === '-') zoomBy(.8);
    else return;
    e.preventDefault();
    // Elsewhere the arrows move along the sequence.
    e.stopPropagation()
};
$('shapeIn').onclick = () => zoomBy(1.25);
$('shapeOut').onclick = () => zoomBy(.8);
function resetShapeView() {
    turned = FRONT;
    zoomed = 1;
    slid = [0, 0];
    $('shapeCut').value = 0;
    aim = null;
    waitUntil = 0;
    animateShapes()
}
$('shapeReset').onclick = resetShapeView;
$('shapeCut').addEventListener('input', () => playing || drawShapes());
for (const id of ['shapeStyle', 'shapeWhich', 'palette', 'shade', 'shapeColor', 'shapeCamera']) $(id).addEventListener('change', () => {
    shapeKey();
    waitUntil = 0;
    animateShapes()
});
$('shapePng').onclick = () => {
    const canvas = document.createElement('canvas'),
        scale = 3,
        w = $('shape3d').clientWidth || 800,
        h = shapeHeight();
    canvas.width = w * scale;
    canvas.height = h * scale;
    const g = canvas.getContext('2d');
    g.scale(scale, scale);
    paintShapes(g, w, h, scale);
    canvas.toBlob(blob => blob ? download('structure.png', blob, 'image/png') : tell('This browser could not make the picture.'), 'image/png')
};
window.addEventListener('resize', animateShapes);
document.addEventListener('themechange', () => {
    shapeKey();
    animateShapes()
});
