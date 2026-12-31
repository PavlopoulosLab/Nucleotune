'use strict';
// Chords from motifs, in Key and harmony: the motif finder looks through the range, and every motif gets a progression
// of its own that plays wherever it occurs. Elsewhere the chord journey goes on. Only Arranged plays chords.
const MOTIF_MOST = 8, // motifs that get chords; more would leave little of the journey
    MOTIF_WIDTH = 6; // columns of a conserved block
let motifFound = [], // the motifs found, strongest first: { name, text, places, count, expected, order, kind }
    motifFor = null, // the rows and range they were found in
    motifMap = null, // column -> { degree, motif }
    motifScale = null, // the scale its degrees were chosen in
    motifHtml = ''; // the list as it stands on the page

$('p0').insertAdjacentHTML('beforeend', card('Chords from motifs', '<p>Each motif found gets a short chord progression of its own, the same wherever it occurs. Motifs alike sit a fifth apart, unrelated ones as far apart as the chords of the key allow. The chord journey plays everywhere else.</p>' +
    '<div class="row compact"><button id="findMotifChords">Find motifs</button><label class="check"><input type="checkbox" id="motifChords"> Motifs choose the chords</label></div>' +
    '<p id="motifChordNote" class="hint" role="status"></p><div id="motifChordList"></div>' +
    '<div id="motifNet" hidden><p class="hint">See the rows, the motifs and the chords as a network: each row links to the motifs it holds, each motif to the chords it plays. Look at it here, or send it to another tool. Arena3D receives the network on its server and keeps it for an hour. This sends the names of the rows that hold a motif, links to their records and the letters of the motifs. NORMA receives it in this browser.</p>' +
    '<div class="row compact"><button id="showNet" class="primary">Show the network</button><button id="toArena3D" class="toolBtn" aria-label="Open the motif network in Arena3D"><img class="only-light" src="assets/tools/arena3d-logo.png" alt=""><img class="only-dark" src="assets/tools/arena3d-logo-dark.png" alt=""></button>' +
    '<button id="toNorma" class="toolBtn" aria-label="Open the motif network in NORMA"><img src="assets/tools/norma.svg" alt="">NORMA</button></div>' +
    '<p id="motifNetNote" class="hint" role="status"></p></div>'));

// The name of a chord on a degree of the present key, as the chord journey names its chords.
function motifChordName(d) {
    const di = chordSteps(val('scale')),
        key = names.indexOf(val('key')),
        at = x => key + di[x % 7] + 12 * Math.floor(x / 7),
        root = at(d) % 12;
    return names[root] + chordKind(at(d + 2) - at(d), at(d + 4) - at(d))
}

// The degrees whose chord is diminished in the present scale: its fifth is six half steps above it.
function motifAvoid() {
    const di = chordSteps(val('scale')),
        at = x => di[x % 7] + 12 * Math.floor(x / 7);
    return [0, 1, 2, 3, 4, 5, 6].filter(d => at(d + 4) - at(d) === 6)
}

// The chords of the motifs in the present scale.
function mapMotifs() {
    motifScale = val('scale');
    motifMap = SS.motifChordMap(motifFound, SS.motifHomes(motifFound.map(m => m.text), motifAvoid()), motifAvoid())
}
// A part of the range that was searched keeps its motifs, so that hearing one of them does not undo its chords.
const motifsStale = () => !motifFor || motifFor[0] !== rows || A < motifFor[1] || B > motifFor[2],
    // The searched range is kept with the sounds, so that Undo, a refresh and a session file bring the same motifs back.
    motifRange = () => sounds.motifRange?.[0] <= A && sounds.motifRange[1] >= B ? sounds.motifRange : [A, B];

// Known motifs, words that come back and conserved blocks, the strongest of all of them first.
function findMotifChords([from, to] = [A, B]) {
    if (madeUp()) {
        motifFound = [];
        motifFor = [rows, from, to];
        mapMotifs();
        return showMotifChords()
    }
    let k = 1;
    const random = () => rnd(k++ * 7919),
        known = SS.knownMotifs(rows, kind, from, to).map(m => ({ ...m, kind: 'Known motif' })),
        words = SS.repeatedWords(rows, from, to, 10, kind).map(m => ({ ...m, kind: 'Comes back' })),
        blocks = rows.length >= 3 ? SS.conservedBlocks(rows, kind, from, to, MOTIF_WIDTH, random, 199).map(m => ({ ...m, kind: 'Conserved block' })) : [];
    // A word shifted by a letter along a longer repeat is the same finding: a motif is kept when most of its places are new.
    const spans = m => m.places.map(p => [p.row, Math.min(...p.columns), Math.max(...p.columns)]),
        meets = ([r, a, b], [s, c, d]) => r === s && a <= d && c <= b;
    motifFound = [];
    for (const m of [...known, ...words, ...blocks].sort((a, b) => a.order - b.order)) {
        if (motifFound.length >= MOTIF_MOST) break;
        const mine = spans(m),
            old = mine.filter(x => motifFound.some(k => spans(k).some(y => meets(x, y)))).length;
        if (old * 2 < mine.length) motifFound.push(m)
    }
    motifFor = [rows, from, to];
    mapMotifs();
    showMotifChords()
}

function showMotifChords() {
    $('motifNet').hidden = !motifFound.length;
    if (!motifFound.length) {
        $('motifChordList').innerHTML = motifHtml = '';
        $('motifChordNote').textContent = motifFor && madeUp() ? NO_SEQUENCES : motifFor ? 'No motif stands out in this range: the chord journey plays throughout.' : '';
        return
    }
    const avoid = motifAvoid(),
        homes = SS.motifHomes(motifFound.map(m => m.text), avoid);
    $('motifChordNote').textContent = motifFound.length + (motifFound.length === 1 ? ' motif' : ' motifs, the most surprising first') + (motifFor[1] < A || motifFor[2] > B ? ', found in columns ' + (motifFor[1] + 1) + ' to ' + (motifFor[2] + 1) : '') + '.' + (val('mode') === 'Arranged' ? '' : ' Chords play in the Arranged listening mode.');
    const html = '<ol class="motifChords">' +
        motifFound.map((m, k) => {
            const first = motifFirst(m),
                chords = motifProgression(m, homes[k], avoid).join(' → ');
            return '<li><button ' + act('listen', first[0], first[1]) + ' aria-label="Hear ' + esc(m.text.slice(0, 24)) + ', columns ' + (first[0] + 1) + ' to ' + (first[1] + 1) + '">▶︎</button>' +
                '<span class="mono">' + esc(m.text.slice(0, 24)) + '</span><span class="hint">' + esc(m.kind) + ', ' + m.places.length + (m.places.length === 1 ? ' place' : ' places') + '</span><span class="chords">' + esc(chords) + '</span></li>'
        }).join('') + '</ol>';
    // Written only when it changed, or every refresh would take the focus from the button just pressed.
    if (html !== motifHtml) $('motifChordList').innerHTML = motifHtml = html
}

// The first place of a motif, as [from, to] columns, and the chords it plays there.
const motifFirst = m => m.places.map(p => [Math.min(...p.columns), Math.max(...p.columns)]).sort((a, b) => a[0] - b[0])[0],
    motifProgression = (m, home, avoid) => {
        const [from, to] = motifFirst(m);
        return SS.motifCadence(home, to - from + 1, avoid).map(motifChordName)
    };

// The motifs found as a network of rows, motifs and chords. A row's name links to its record where it names one.
function motifNetwork() {
    if (motifsStale()) findMotifChords(motifRange());
    const avoid = motifAvoid(),
        homes = SS.motifHomes(motifFound.map(m => m.text), avoid);
    return SS.motifNetwork(rows.map(r => ({ name: r.name, url: SS.sourceLinks(r.name).find(x => x.url)?.url })),
        motifFound.map((m, k) => ({ ...m, chords: motifProgression(m, homes[k], avoid) })))
}

// What happens to the network is said where it was sent from: here, or under Export.
const motifNetSay = { set textContent(text) { for (const id of ['motifNetNote', 'exportNetNote']) if ($(id)) $(id).textContent = text } };

const ARENA3D = 'https://www.arena3d.org/',
    NORMA = 'https://normaviz.org';

// Arena3D lays the network out on its server and answers with a link to it. The tab opens at the click,
// before the answer, since a browser blocks a tab opened later.
$('toArena3D').onclick = async function () {
    const net = motifNetwork(),
        note = motifNetSay;
    if (!net.edges.length) return void (note.textContent = 'No motif stands out in this range, so there is no network to send.');
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    this.disabled = true;
    note.textContent = 'Sending ' + net.nodes.length + ' nodes to Arena3D…';
    try {
        const answer = await fetch(ARENA3D + 'api/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(SS.toArena3D(net)), signal: AbortSignal.timeout(60000) }),
            got = await answer.json().catch(() => ({}));
        if (!answer.ok) throw Error('Arena3D answered ' + answer.status + (typeof got.detail === 'string' ? ': ' + got.detail : '.'));
        if (!/^https:\/\/(www\.)?arena3d\.org\//.test(got.url ?? '')) throw Error('Arena3D sent no link to the network.');
        tab ? tab.location.href = got.url : window.open(got.url, '_blank', 'noopener');
        note.textContent = 'Opened in Arena3D: ' + got.nodes + ' nodes and ' + got.edges + ' links on ' + got.layers + ' layers. The link works for one hour.'
    } catch (e) {
        tab?.close();
        note.textContent = (e.name === 'TimeoutError' ? 'Arena3D did not answer within a minute.' : e.message.startsWith('Arena3D') ? e.message : 'Arena3D could not be reached.') + ' Try again later.'
    } finally {
        this.disabled = false
    }
};

// NORMA opens in a new tab, says when it is ready, and is handed the network there: nothing goes to a server.
$('toNorma').onclick = () => {
    const net = motifNetwork(),
        note = motifNetSay;
    if (!net.edges.length) return void (note.textContent = 'No motif stands out in this range, so there is no network to send.');
    const win = window.open(NORMA + '/norma.html', '_blank');
    if (!win) return void (note.textContent = 'The browser kept NORMA from opening. Allow pop-ups for this page and try again.');
    note.textContent = 'Opening NORMA…';
    let sent = false;
    const done = () => (removeEventListener('message', listen), clearTimeout(wait)),
        listen = e => {
            if (e.source !== win || e.origin !== NORMA) return;
            if (e.data?.type === 'norma:ready' && !sent) {
                sent = true;
                win.postMessage({ type: 'norma:load', requestId: 1, payload: SS.toNorma(net, (label || 'Alignment') + ' · motifs and chords') }, NORMA)
            } else if (e.data?.type === 'norma:loaded') {
                done();
                note.textContent = e.data.ok ? 'Opened in NORMA: ' + net.nodes.length + ' nodes in three groups, rows, motifs and chords.' : 'NORMA did not take the network: ' + e.data.error
            }
        },
        wait = setTimeout(() => (done(), note.textContent = 'NORMA did not answer within two minutes.'), 120000);
    addEventListener('message', listen)
};

// What makePlan asks for each column: the degree a motif gives it, or nothing, and then the journey decides.
// The chord of each column a motif covers, or nothing when the motifs do not choose the chords.
function motifChords() {
    if (!$('motifChords').checked || val('mode') !== 'Arranged') return null;
    // Other sequences or a wider range: the motifs are looked for again.
    if (motifsStale()) findMotifChords(motifRange());
    else if (motifScale !== val('scale')) mapMotifs();
    sounds.motifRange = motifFor.slice(1);
    return motifMap
}
const motifChordAt = i => motifChords()?.get(i)?.degree;

$('findMotifChords').onclick = () => {
    findMotifChords();
    if ($('motifChords').checked) refresh()
};
$('motifChords').onchange = () => {
    if ($('motifChords').checked && motifsStale()) findMotifChords(motifRange());
    refresh()
};

// The list follows the key and the scale, and goes with the sequences or the range it was found in.
const refreshBeforeMotifs = refresh;
refresh = function() {
    refreshBeforeMotifs();
    if (!motifFor) return;
    if (motifsStale()) {
        motifFor = motifMap = null;
        motifFound = []
    }
    showMotifChords()
};
const loadBeforeMotifs = load;
load = function(src, title) {
    sounds.motifRange = null;
    loadBeforeMotifs(src, title)
};
const openBeforeMotifs = openProject;
openProject = function(x) {
    openBeforeMotifs(x);
    const [from, to] = Array.isArray(x.sounds?.motifRange) ? x.sounds.motifRange : [];
    if (!within(from, cols) || !within(to, cols) || from > A || to < B) return;
    sounds.motifRange = [from, to];
    if (from === A && to === B) return;
    motifFor = null;
    refresh()
};
