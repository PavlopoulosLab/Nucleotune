'use strict';
// The motif network in the app: a picture to point at, drag, zoom, listen to and save. Nothing leaves the browser.
// It is a view of Music and of Biology, and a large window that opens from Chords from motifs and from Export.
document.body.insertAdjacentHTML('beforeend', '<dialog id="netBox" aria-labelledby="netTitle"><h2 id="netTitle">Motif network</h2><div id="netBody">' +
    '<div class="row compact netTools"><label>Layout <select id="netLayout">' + opts(['Columns', 'Free']) + '</select></label>' +
    '<label class="check"><input type="checkbox" id="netStanding"> Only motifs that stand out</label>' +
    '<span class="netZoom" role="group" aria-label="Zoom"><button id="netOut" aria-label="Zoom out">−</button><button id="netIn" aria-label="Zoom in">+</button><button id="netFit">Show all</button></span></div>' +
    '<svg id="netView" role="group" aria-label="Network of sequences, molecular motifs, musical motifs and chords"></svg>' +
    '<p class="hint">A filled motif stands out: it is found at least ten times as often as the letters of the rows alone would give it, or it is a conserved block. This is no test. Thicker links stand for more places. Point at anything to follow its links, click to keep them, drag to move it, and scroll or pinch to zoom.</p>' +
    '<div id="netAbout" role="status"></div>' +
    '<div class="row compact netHearing"><button id="netHear" disabled>▶︎ Hear it</button><button id="netStop">■ Stop</button></div>' +
    '<div class="row compact netSaving"><label>Save as <select id="netFormat"><optgroup label="Picture">' + opts(['SVG', 'PDF', 'PNG', 'JPG', 'TIFF']) + '</optgroup><optgroup label="Network">' + opts(['GraphML', 'Links (CSV)', 'Nodes (CSV)', 'JSON for Arena3D', 'JSON for NORMA']) + '</optgroup></select></label>' +
    '<label>Resolution <select id="netDpi"><option value="300">300 dpi</option><option value="600">600 dpi</option></select></label>' +
    '<button id="netSave" class="primary">Save</button><button id="netClose">Close</button></div><p id="netSaid" class="hint" role="status"></p></div></dialog>');
$('netStage').innerHTML = '<p id="netNone" role="status" hidden></p>';

let netMotifs = [], // the motifs with their chords, as they were when the network was drawn
    netMade = '', // the sequences, motifs and chords it was drawn from
    netFitted = null, // how the picture was fitted, until it is zoomed or moved
    netShown = null, // the graph on the screen
    netFrame = { x: 0, y: 0, w: 1, h: 1 }, // the part of it that is seen
    netChosen = null, // the node whose links are kept lit
    netPull = null; // what is being dragged

const netNode = id => netShown.nodes.find(n => n.id === id),
    netSpace = () => {
        const { width, height } = $('netView').getBoundingClientRect();
        return [width || 800, height || 500]
    },
    netAt = e => {
        const box = $('netView').getBoundingClientRect(),
            k = netFrame.w / (box.width || 800);
        return [netFrame.x + (e.clientX - box.left) * k, netFrame.y + (e.clientY - box.top) * k]
    };

const netInView = () => document.body.dataset.show === 'network',
    netFrom = () => JSON.stringify([rows.map(r => r.name), netMotifs.map(m => [m.text, m.kind, m.order, m.chords, m.places.map(p => p.row).join()])]);

// The motifs of the present range with their chords. Says whether there are any.
function takeMotifs() {
    if (!cols.length) return false;
    if (motifsStale()) findMotifChords(motifRange());
    const avoid = motifAvoid(),
        homes = SS.motifHomes(motifFound.map(m => m.text), avoid);
    netMotifs = motifFound.map((m, k) => {
        const [from, to] = motifFirst(m),
            degrees = SS.motifCadence(homes[k], to - from + 1, avoid);
        return { ...m, degrees, chords: degrees.map(motifChordName) }
    });
    return netMotifs.length > 0
}

// A network of the motifs just taken, with nothing chosen.
function newNet() {
    netMade = netFrom();
    netChosen = null;
    $('netStanding').disabled = !netMotifs.some(SS.standsOut);
    if ($('netStanding').disabled) $('netStanding').checked = false;
    $('netSaid').textContent = '';
    layNet()
}

// The network is in the large window while that is open, and in the view otherwise.
function placeNetBody() {
    const home = netInView() && !$('netBox').open ? $('netStage') : $('netBox');
    if ($('netBody').parentElement !== home) home.append($('netBody'));
    if (home === $('netBox')) $('netBody').hidden = false
}

function openNet() {
    if (!takeMotifs()) return void (motifNetSay.textContent = madeUp() ? NO_SEQUENCES : 'No motif stands out in this range, so there is no network to show.');
    $('netStanding').checked = false;
    $('netBox').showModal();
    placeNetBody();
    newNet()
}
$('netBox').onclose = () => {
    placeNetBody();
    showNetView()
};

// Draws the view when it is in front. While nothing changed, everything stays where it was moved.
function showNetView() {
    if (!netInView() || $('netBox').open) return;
    const any = takeMotifs();
    $('netBody').hidden = !any;
    $('netNone').hidden = any;
    if (!any) {
        netMade = '';
        $('netNone').textContent = madeUp() ? NO_SEQUENCES : cols.length ? 'No motif stands out in this range, so there is no network to show. Try a wider range or other sequences.' : 'Open sequences in the Data tab to see their network.';
        return
    }
    netMade === netFrom() ? fitAgain() : newNet()
}
const stageBeforeNet = showStage;
showStage = function(what) {
    stageBeforeNet(what);
    placeNetBody();
    showNetView()
};
// Motifs are looked for again only once the range has come to rest.
const refreshBeforeNet = refresh;
let netWait = 0;
refresh = function() {
    refreshBeforeNet();
    clearTimeout(netWait);
    if (!netInView()) return;
    if (motifsStale()) netWait = setTimeout(showNetView, 200);
    else showNetView()
};

// A new graph, laid out again. What was chosen stays chosen if it is still there.
function layNet() {
    netShown = SS.netGraph(rows.map(r => ({ name: r.name, url: SS.sourceLinks(r.name).find(x => x.url)?.url })), netMotifs, { standing: $('netStanding').checked });
    (val('netLayout') === 'Free' ? SS.netFree : SS.netColumns)(netShown);
    if (netChosen && !netNode(netChosen)) netChosen = null;
    fitNet(true);
    drawNet();
    tellNet()
}

function netLabel(n) {
    if (n.type === 'row') return 'Sequence ' + n.text;
    if (n.type === 'motif') return 'Molecular motif ' + n.text + (n.common ? '' : ', stands out');
    return (n.type === 'tune' ? 'Musical motif ' : 'Chord ') + n.text
}

function drawNet() {
    const label = (n, text, x, more = '') => '<text x="' + x + '" y="4.5"' + more + '>' + esc(text) + '</text>',
        box = (x, y, w, h, more) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="7"' + more + '></rect>',
        body = n => {
            const x = -n.w / 2,
                y = -n.h / 2;
            if (n.type === 'row') return box(x, y, n.w, n.h, ' class="hit"') + '<circle cx="' + (n.w / 2 - 7) + '" cy="0" r="6"></circle>' + label(n, SS.shorten(n.text, 13, n.w - 22), n.w / 2 - 18, ' text-anchor="end"');
            if (n.type === 'motif') return box(x, y, n.w, n.h, '') + label(n, SS.shorten(n.text, 13.6, n.w - 16), 0);
            if (n.type === 'tune') return SS.netChips(n).map(c => box(c.x - n.x + 1, y, c.w - 2, n.h, ' fill="' + SS.chordColor(c.name) + '"') + label(n, c.name, c.x - n.x + c.w / 2)).join('');
            return '<circle cx="0" cy="0" r="' + n.w / 2 + '" fill="' + SS.chordColor(n.text) + '"></circle>' + label(n, n.text, 0)
        };
    $('netView').innerHTML = netShown.heads.map(h => '<text class="netHead" x="' + h.x + '" y="' + h.y + '">' + SS.NET_COLUMNS[h.type] + '</text>').join('') +
        netShown.links.map((l, i) => '<path class="netLink ' + l.kind + '" data-link="' + i + '" stroke-width="' + SS.netThick(l.weight).toFixed(2) + '"></path>').join('') +
        netShown.nodes.map(n => '<g class="netNode ' + n.type + (n.common ? ' common' : '') + '" data-net="' + n.id + '" role="button" tabindex="0" aria-pressed="false" aria-label="' + esc(netLabel(n)) + '"><title>' + esc(netLabel(n)) + '</title>' + body(n) + '</g>').join('');
    placeNet();
    lightNet()
}

// Puts the nodes and links where the graph has them, without drawing them again.
function placeNet() {
    const of = new Map(netShown.nodes.map(n => [n.id, n]));
    for (const g of $('netView').querySelectorAll('[data-net]')) {
        const n = of.get(g.dataset.net);
        g.setAttribute('transform', 'translate(' + n.x.toFixed(1) + ' ' + n.y.toFixed(1) + ')')
    }
    for (const p of $('netView').querySelectorAll('[data-link]')) {
        const l = netShown.links[+p.dataset.link],
            [a, b, c, d] = SS.netCurve(netShown, of.get(l.a), of.get(l.b)).map(q => q.map(v => v.toFixed(1)).join(' '));
        p.setAttribute('d', 'M' + a + ' C' + b + ' ' + c + ' ' + d)
    }
}

// Lights the ways through a node; everything else turns pale. Without one, all is shown alike.
function lightNet(id = netChosen) {
    const on = id ? SS.netWays(netShown, id) : null;
    $('netView').classList.toggle('some', !!on);
    for (const g of $('netView').querySelectorAll('[data-net]')) {
        g.classList.toggle('lit', !!on?.has(g.dataset.net));
        g.setAttribute('aria-pressed', String(g.dataset.net === netChosen))
    }
    for (const p of $('netView').querySelectorAll('[data-link]')) {
        const l = netShown.links[+p.dataset.link];
        p.classList.toggle('lit', !!on && on.has(l.a) && on.has(l.b))
    }
}

function netPick(id) {
    netChosen = id === netChosen ? null : id;
    lightNet();
    tellNet()
}

const netPlaces = n => n + (n === 1 ? ' place' : ' places'),
    netCount = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');

function tellNet() {
    const n = netChosen && netNode(netChosen),
        of = type => netShown.nodes.filter(x => x.type === type).length;
    $('netHear').disabled = !n || n.type === 'row';
    if (!n) {
        $('netAbout').innerHTML = '<p>' + [netCount(of('row'), 'sequence'), netCount(of('motif'), 'motif'), netCount(of('chord'), 'chord')].join(', ') + ' and ' + netCount(netShown.links.length, 'link') + '. Click one to read about it and hear it.</p>';
        return
    }
    const near = netShown.links.filter(l => l.a === n.id || l.b === n.id).map(l => [netNode(l.a === n.id ? l.b : l.a), l.weight]),
        m = netMotifs[n.motif],
        often = m && m.expected != null ? ' The letters of the rows alone would give ' + SS.fewDigits(m.expected) + '.' : '',
        text = {
            row: () => 'Row ' + (n.row + 1) + '. It holds ' + netCount(near.length, 'motif') + ' in ' + netPlaces(near.reduce((s, x) => s + x[1], 0)) + '.',
            motif: () => m.kind + ' at ' + netPlaces(m.places.length) + ' in ' + netCount(new Set(m.places.map(p => p.row)).size, 'sequence') + '.' + often + ' It plays ' + m.chords.join(' → ') + '.',
            tune: () => 'The chords that ' + m.text + ' plays wherever it occurs in the Arranged listening mode.',
            chord: () => 'Notes ' + netChord(n.degree).map(p => names[p % 12]).join(', ') + '. ' + netCount(near.length, 'musical motif') + (near.length === 1 ? ' uses' : ' use') + ' it.'
        }[n.type]();
    $('netAbout').innerHTML = '<p><b>' + esc(netLabel(n).replace(', stands out', '')) + '</b>. ' + esc(text) + (n.url ? ' <a href="' + esc(n.url) + '" target="_blank" rel="noopener">Open its record</a>' : '') + '</p>'
}

// The three notes of the chord on a degree of the present key, around middle C.
function netChord(d) {
    const di = chordSteps(val('scale')),
        at = x => 48 + names.indexOf(val('key')) + di[x % 7] + 12 * Math.floor(x / 7);
    return [at(d), at(d + 2), at(d + 4)]
}
$('netHear').onclick = () => {
    const n = netNode(netChosen);
    if (n.type === 'motif') return listenAt(...motifFirst(netMotifs[n.motif]));
    const list = n.type === 'tune' ? n.degrees : [n.degree];
    playAside(list.flatMap((d, i) => netChord(d).map(p => ({ at: i * .8, sound: 'Piano', p, l: i === list.length - 1 ? 1.6 : .75, v: .6, pan: 0 })))).catch(e => $('netSaid').textContent = e.message)
};
$('netStop').onclick = () => stop();

// The frame has the shape of the picture on the page. `first` keeps the letters large enough to read, if not all fits.
function fitNet(first) {
    // Nothing to fit while no motif is drawn.
    if (!(netShown?.width > 0)) return;
    const [w, h] = netSpace(),
        all = Math.max(netShown.width / w, netShown.height / h),
        k = first === true && !netShown.free ? Math.min(all, 1.2) : all;
    netFrame = { x: Math.min(0, (netShown.width - w * k) / 2), y: Math.min(0, (netShown.height - h * k) / 2), w: w * k, h: h * k };
    netFitted = first === true ? 'first' : 'all';
    frameNet()
}
// Another size of the box: a picture that was fitted is fitted again, and one that was zoomed keeps its zoom.
function fitAgain() {
    if (netFitted) return fitNet(netFitted === 'first');
    const [w, h] = netSpace();
    if (!(w > 0)) return;
    netFrame.h = netFrame.w * h / w;
    frameNet()
}
const frameNet = () => $('netView').setAttribute('viewBox', [netFrame.x, netFrame.y, netFrame.w, netFrame.h].map(v => v.toFixed(1)).join(' '));

// Zooms by a factor around a point of the picture, or its middle.
function zoomNet(by, [x, y] = [netFrame.x + netFrame.w / 2, netFrame.y + netFrame.h / 2]) {
    const [w] = netSpace(),
        k = clamp(netFrame.w * by, w / 6, Math.max(netShown.width, netShown.height * w / netSpace()[1]) * 2) / netFrame.w;
    netFrame = { x: x - (x - netFrame.x) * k, y: y - (y - netFrame.y) * k, w: netFrame.w * k, h: netFrame.h * k };
    netFitted = null;
    frameNet()
}

// A node is dragged, or the whole picture where there is none. A press that hardly moves is a click.
const svgNet = $('netView'),
    netEnd = () => {
        if (netPull?.moved) svgNet.classList.remove('dragging');
        netPull = null;
        // The click that ends a drag has come by then.
        setTimeout(() => netMoved = false)
    };
let netMoved = false;
// How far two fingers are apart, and their middle.
const netSpread = () => {
    const [a, b] = [netPull.now, netPull.second.now];
    return { far: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }
};
svgNet.onpointerdown = e => {
    if (e.button) return;
    if (netPull) {
        // A second finger: from now on the two zoom and move the picture, and leave the nodes where they are.
        if (e.pointerId === netPull.pointer || netPull.second) return;
        netPull.second = { pointer: e.pointerId, now: [e.clientX, e.clientY] };
        netPull.moved = netMoved = true;
        return
    }
    netMoved = false;
    const id = e.target.closest?.('[data-net]')?.dataset.net,
        n = id && netNode(id);
    netPull = { pointer: e.pointerId, node: n, from: [e.clientX, e.clientY], now: [e.clientX, e.clientY], at: netAt(e), start: n ? [n.x, n.y] : [netFrame.x, netFrame.y], moved: false }
};
// Heard on the whole page, so a drag goes on when the pointer leaves the picture.
window.addEventListener('pointermove', e => {
    const finger = netPull && [netPull, netPull.second].find(f => f?.pointer === e.pointerId);
    if (!finger) return;
    if (buttonUp(e)) return netEnd();
    const before = netPull.second && netSpread();
    finger.now = [e.clientX, e.clientY];
    if (before) {
        const after = netSpread(),
            k = netFrame.w / netSpace()[0];
        netFrame.x -= (after.x - before.x) * k;
        netFrame.y -= (after.y - before.y) * k;
        return zoomNet(before.far / Math.max(1, after.far), netAt({ clientX: after.x, clientY: after.y }))
    }
    if (!netPull.moved && Math.hypot(e.clientX - netPull.from[0], e.clientY - netPull.from[1]) < 4) return;
    if (!netPull.moved) {
        netPull.moved = netMoved = true;
        svgNet.classList.add('dragging')
    }
    const k = netFrame.w / netSpace()[0],
        dx = (e.clientX - netPull.from[0]) * k,
        dy = (e.clientY - netPull.from[1]) * k,
        [x, y] = netPull.start;
    if (netPull.node) {
        netPull.node.x = x + dx;
        netPull.node.y = y + dy;
        placeNet()
    } else {
        netFitted = null;
        netFrame.x = x - dx;
        netFrame.y = y - dy;
        frameNet()
    }
});
for (const end of ['pointerup', 'pointercancel']) window.addEventListener(end, e => { if (netPull && [netPull.pointer, netPull.second?.pointer].includes(e.pointerId)) netEnd() });
window.addEventListener('blur', netEnd);
svgNet.onclick = e => {
    if (netMoved) return;
    const id = e.target.closest?.('[data-net]')?.dataset.net;
    if (id) netPick(id);
    else if (netChosen) netPick(netChosen)
};
const netPoint = e => {
    if (netPull?.moved || netChosen) return;
    lightNet(e.target.closest?.('[data-net]')?.dataset.net ?? null)
};
svgNet.onpointerover = netPoint;
svgNet.onpointerleave = () => netPull?.moved || lightNet();
svgNet.addEventListener('focusin', netPoint);
svgNet.addEventListener('focusout', () => lightNet());
// Not passive, or the page would scroll or zoom along.
svgNet.addEventListener('wheel', e => {
    e.preventDefault();
    zoomNet(Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1), -60, 60) * (e.ctrlKey ? .01 : .003)), netAt(e))
}, { passive: false });
svgNet.onkeydown = e => {
    const n = netNode(e.target.closest?.('[data-net]')?.dataset.net),
        way = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (n && (e.key === 'Enter' || e.key === ' ')) netPick(n.id);
    else if (n && way) {
        n.x += way[0];
        n.y += way[1];
        placeNet()
    } else return;
    e.preventDefault();
    e.stopPropagation()
};

$('netIn').onclick = () => zoomNet(1 / 1.3);
$('netOut').onclick = () => zoomNet(1.3);
$('netFit').onclick = () => fitNet();
$('netLayout').onchange = $('netStanding').onchange = () => layNet();
window.addEventListener('resize', () => {
    if (netShown && ($('netBox').open || netInView() && !$('netBody').hidden)) fitAgain()
});

// What is saved is what is seen: this layout with the nodes where they were moved, these motifs and the links that are lit.
const NET_FILES = {
    'GraphML': () => ['motif-network.graphml', SS.netGraphML(netShown), 'application/xml'],
    'Links (CSV)': () => ['motif-network-links.csv', SS.csv(SS.netLinkTable(netShown)), 'text/csv'],
    'Nodes (CSV)': () => ['motif-network-nodes.csv', SS.csv(SS.netNodeTable(netShown)), 'text/csv'],
    'JSON for Arena3D': () => ['motif-network-arena3d.json', JSON.stringify(SS.toArena3D(netSent()), null, 1), 'application/json'],
    'JSON for NORMA': () => ['motif-network-norma.json', JSON.stringify(SS.toNorma(netSent(), (label || 'Alignment') + ' · motifs and chords'), null, 1), 'application/json']
};
const netSent = () => SS.motifNetwork(rows.map(r => ({ name: r.name, url: SS.sourceLinks(r.name).find(x => x.url)?.url })), netMotifs.filter((m, k) => netNode('m' + k)));
const netImage = () => { $('netDpi').disabled = !(val('netFormat') in IMAGE_TYPES) };
$('netFormat').onchange = netImage;
netImage();
$('netSave').onclick = async () => {
    const format = val('netFormat'),
        file = NET_FILES[format]?.();
    if (file) {
        download(...file);
        $('netSaid').textContent = 'Saved ' + file[0] + '.'
    } else {
        await saveFigure($('netSave'), 'motif-network', format, num('netDpi'), () => SS.netFigure(netShown, netChosen ? SS.netWays(netShown, netChosen) : null));
        // The app's own message lies behind the open box.
        $('netSaid').textContent = $('notice').textContent
    }
};
$('netClose').onclick = () => $('netBox').close();
$('showNet').onclick = $('exportNet').onclick = openNet;
