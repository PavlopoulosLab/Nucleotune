'use strict';
// Chords from motifs, in Key and harmony: the motif finder looks through the range, and every motif gets a progression
// of its own that plays wherever it occurs. Elsewhere the chord journey goes on. Only Arranged plays chords.
const MOTIF_MOST = 8, // motifs that get chords; more would leave little of the journey
    MOTIF_WIDTH = 6; // columns of a conserved block
let motifFound = [], // the motifs found, strongest first: { name, text, places, p, kind }
    motifFor = null, // the rows and range they were found in
    motifMap = null; // column -> { degree, motif }

$('p0').insertAdjacentHTML('beforeend', card('Chords from motifs', '<p>Each motif found gets a short chord progression of its own, the same wherever it occurs. Motifs alike sit a fifth apart, unrelated ones farther. The chord journey plays everywhere else.</p>' +
    '<div class="row compact"><button id="findMotifChords">Find motifs</button><label class="check"><input type="checkbox" id="motifChords"> Motifs choose the chords</label></div>' +
    '<p id="motifChordNote" class="hint" role="status"></p><div id="motifChordList"></div>'));

// The name of a chord on a degree of the present key, as the chord journey names its chords.
function motifChordName(d) {
    const di = chordSteps(val('scale')),
        key = names.indexOf(val('key')),
        at = x => key + di[x % 7] + 12 * Math.floor(x / 7),
        root = at(d) % 12;
    return names[root] + (at(d + 2) - at(d) === 3 ? 'm' : '')
}

// The degrees whose chord is diminished in the present scale: its fifth is six half steps above it.
function motifAvoid() {
    const di = chordSteps(val('scale')),
        at = x => di[x % 7] + 12 * Math.floor(x / 7);
    return [0, 1, 2, 3, 4, 5, 6].filter(d => at(d + 4) - at(d) === 6)
}

// Known motifs, words that come back and conserved blocks, the strongest of all of them first.
function findMotifChords() {
    let k = 1;
    const random = () => rnd(k++ * 7919),
        known = SS.knownMotifs(rows, kind, A, B).map(m => ({ ...m, kind: 'Known motif' })),
        words = SS.repeatedWords(rows, A, B, 10).map(m => ({ ...m, kind: 'Comes back' })),
        blocks = rows.length >= 3 ? SS.conservedBlocks(rows, kind, A, B, MOTIF_WIDTH, random, 199).map(m => ({ ...m, kind: 'Conserved block' })) : [];
    // A word shifted by a letter along a longer repeat is the same finding: a motif is kept when most of its places are new.
    const spans = m => m.places.map(p => [p.row, Math.min(...p.columns), Math.max(...p.columns)]),
        meets = ([r, a, b], [s, c, d]) => r === s && a <= d && c <= b;
    motifFound = [];
    for (const m of [...known, ...words, ...blocks].sort((a, b) => a.p - b.p)) {
        if (motifFound.length >= MOTIF_MOST) break;
        const mine = spans(m),
            old = mine.filter(x => motifFound.some(k => spans(k).some(y => meets(x, y)))).length;
        if (old * 2 < mine.length) motifFound.push(m)
    }
    motifFor = [rows, A, B];
    motifMap = SS.motifChordMap(motifFound, SS.motifHomes(motifFound.map(m => m.text), motifAvoid()), motifAvoid());
    showMotifChords()
}

function showMotifChords() {
    if (!motifFound.length) {
        $('motifChordList').innerHTML = '';
        $('motifChordNote').textContent = motifFor ? 'No motif stands out in this range: the chord journey plays throughout.' : '';
        return
    }
    const avoid = motifAvoid(),
        homes = SS.motifHomes(motifFound.map(m => m.text), avoid);
    $('motifChordNote').textContent = motifFound.length + ' motifs, strongest first.' + (val('mode') === 'Arranged' ? '' : ' Chords play in the Arranged listening mode.');
    $('motifChordList').innerHTML = '<ol class="motifChords">' +
        motifFound.map((m, k) => {
            const first = m.places.map(p => [Math.min(...p.columns), Math.max(...p.columns)]).sort((a, b) => a[0] - b[0])[0],
                chords = SS.motifCadence(homes[k], first[1] - first[0] + 1, avoid).map(motifChordName).join(' → ');
            return '<li><button ' + act('listen', first[0], first[1]) + ' aria-label="Hear ' + esc(m.text.slice(0, 24)) + ', columns ' + (first[0] + 1) + ' to ' + (first[1] + 1) + '">▶︎</button>' +
                '<span class="mono">' + esc(m.text.slice(0, 24)) + '</span><span class="hint">' + esc(m.kind) + ', ' + m.places.length + ' places</span><span class="chords">' + esc(chords) + '</span></li>'
        }).join('') + '</ol>'
}

// What makePlan asks for each column: the degree a motif gives it, or nothing, and then the journey decides.
// The chord of each column a motif covers, or nothing when the motifs do not choose the chords.
function motifChords() {
    if (!$('motifChords').checked || val('mode') !== 'Arranged') return null;
    // Other sequences or another range: the motifs are looked for again.
    if (!motifFor || motifFor[0] !== rows || motifFor[1] !== A || motifFor[2] !== B) findMotifChords();
    return motifMap
}
const motifChordAt = i => motifChords()?.get(i)?.degree;

$('findMotifChords').onclick = () => {
    findMotifChords();
    if ($('motifChords').checked) refresh()
};
$('motifChords').onchange = () => {
    if ($('motifChords').checked && !motifFor) findMotifChords();
    refresh()
};
