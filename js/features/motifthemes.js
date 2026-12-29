'use strict';
// Motif melodies: a list of motifs is searched in the alignment, each gets a short melody, and the melody plays wherever
// the motif occurs. How well the other rows keep the motif is heard and listed. js/core/motifthemes.js does the search.
const THEME_PLACES = 30, // places listed under a motif
    THEME_HITS = 2000,
    THEME_STEP = .2, // seconds a letter lasts when a motif is heard alone
    THEME_ROWS = ['The reference', 'Every sequence'];
$('p45').innerHTML = card('', '<p>Each motif gets a short melody of its own, one note for each letter, and plays it wherever it occurs in the alignment. The more of the other rows keep a letter, the louder its note. The search and the score of a place follow <a href="https://doi.org/10.1093/bioinformatics/btaf125" target="_blank" rel="noopener">MAFin (Patsakis et al. 2025)</a>.</p>' +
    '<label for="themeText">Motifs, one on each line</label><textarea id="themeText" rows="3" spellcheck="false" placeholder="NGS or N-{P}-[ST] or a matrix"></textarea>' +
    '<p class="hint">Letters, a pattern in PROSITE style, or matrices in JASPAR, MEME, TRANSFAC or HMMER3 format.</p>' +
    '<div class="fields"><label for="themeWhere"><span>Search in</span><select id="themeWhere">' + opts(THEME_ROWS) + '</select></label><label for="themeSound"><span>Instrument</span><select id="themeSound">' + instrumentOptions(instruments.filter(x => x !== 'Drums'), 'Music box') + '</select></label></div>' +
    '<div class="row compact"><button id="themeFind" class="primary">Find motifs</button><button id="themeTake">Use those of the chords</button><label class="check" id="themeBothLabel"><input type="checkbox" id="themeBoth"> Both strands</label></div>' +
    '<label class="check"><input type="checkbox" id="themePlay"> Motifs play their melodies in the music</label>' +
    '<p id="themeNote" class="hint" role="status"></p><div id="themeList"></div><div id="themeRows"></div><div class="row compact" id="themeSave" hidden><button id="themeCsv">Save places (CSV)</button></div>');

let themeAsked = '', // the list that was searched, which a session keeps
    themes = { key: '', cols: null, motifs: [], hits: [], at: new Map, own: [], note: '' },
    themeRead = { key: '', motifs: [] }, // the list as read, kept with the scores of its matrices
    themeOpen = -1; // the place whose rows are listed

const themeKey = () => [themeAsked, val('themeWhere'), $('themeBoth').checked, val('ref')].join('\n');
// The motifs in the sequences that are open, searched again when those or the choices have changed.
function themesNow() {
    const key = themeKey();
    if (themes.key === key && themes.cols === cols) return themes;
    themes = { key, cols, motifs: [], hits: [], at: new Map, own: [], note: '' };
    themeOpen = -1;
    if (!themeAsked.trim()) return themes;
    if (madeUp()) return themes.note = NO_SEQUENCES, themes;
    try {
        const read = kind + '\n' + themeAsked;
        if (themeRead.key !== read) themeRead = { key: read, motifs: SS.readMotifList(themeAsked, kind) };
        const { motifs } = themeRead,
            hits = SS.motifHits(rows, motifs, kind, { from: val('themeWhere') === THEME_ROWS[0] ? num('ref') : null, both: $('themeBoth').checked });
        if (hits.length > THEME_HITS) throw Error('These motifs occur in ' + hits.length.toLocaleString('en') + ' places. Write longer ones, for up to ' + THEME_HITS.toLocaleString('en') + '.');
        for (const h of hits) h.fate = SS.motifFate(rows, h.row, h.columns, kind);
        Object.assign(themes, { motifs, hits });
        // The first motif of a column plays there. A place found in several rows is one place in the music.
        for (const h of hits) h.columns.forEach((i, k) => {
            if (!themes.at.has(i)) themes.at.set(i, { h, k });
            const mine = themes.own[h.row] ??= new Map;
            if (!mine.has(i)) mine.set(i, { h, k })
        });
        const where = new Set(hits.map(h => h.row)).size,
            found = new Set(hits.map(h => h.motif)).size;
        themes.note = hits.length ? found + (found === 1 ? ' motif in ' : ' motifs in ') + hits.length + (hits.length === 1 ? ' place' : ' places') + (where > 1 ? ' of ' + where + ' sequences' : '') + (found < motifs.length ? '. Not found: ' + motifs.filter((_, k) => !hits.some(h => h.motif === k)).map(m => m.name).join(', ') : '') + '.' : 'None of these motifs occurs ' + (val('themeWhere') === THEME_ROWS[0] ? 'in the reference.' : 'in these sequences.')
    } catch (e) {
        themes.note = e.message
    }
    return themes
}

// The pitch of a step of the scale, an octave above the rows.
function themePitch(d) {
    const di = chordSteps(val('scale')),
        key = names.indexOf(val('key'));
    return 72 + (key > 6 ? key - 12 : key) + di[d % 7] + 12 * Math.floor(d / 7)
}
// The notes of a place, letter by letter. On the other strand the melody runs backwards, as the motif does.
function themeNotes(h) {
    const figure = SS.motifFigure(h.motif, h.columns.length);
    return (h.strand === '-' ? figure.reverse() : figure).map(themePitch)
}
const themesPlay = () => $('themePlay').checked && !!themeAsked;
// What makePlan asks for once: the note of each column, or null when the melodies are off.
function motifNotes() {
    if (!themesPlay()) return null;
    const { at } = themesNow(),
        name = val('themeSound'),
        tunes = new Map;
    return i => {
        const here = at.get(i);
        if (!here) return null;
        if (!tunes.has(here.h)) tunes.set(here.h, themeNotes(here.h));
        return { p: tunes.get(here.h)[here.k], v: .15 + .5 * here.h.fate.kept[here.k], sound: name }
    }
}
// A place on its own: with loudness by all rows, or as one row has it, silent where the row has another letter.
function themeTune(at, row) {
    const h = themesNow().hits[at],
        own = j => rows[j].seq,
        same = i => SS.isKnown(own(h.row)[i], kind) && SS.asDna(own(h.row)[i], kind) === SS.asDna(own(row)[i], kind);
    return themeNotes(h).map((p, k) => ({ at: k * THEME_STEP, sound: val('themeSound'), p, l: THEME_STEP * .9, v: row < 0 ? .25 + .65 * h.fate.kept[k] : .8, pan: 0, i: h.columns[k] }))
        .filter(e => row < 0 || row === h.row || same(e.i)).map(({ i, ...e }) => e)
}
const hearTheme = (at, row) => {
    const list = themeTune(at, row);
    list.length ? playAside(list).catch(e => tell(e.message)) : tell('This row keeps none of the letters, so nothing sounds.')
};
ACTIONS.themeHear = at => hearTheme(at, -1);
ACTIONS.themeRow = (at, row) => hearTheme(at, row);
ACTIONS.themePlace = at => {
    themeOpen = themeOpen === at ? -1 : at;
    showThemes();
    seek(clamp(themes.hits[at].columns[0], A, B))
};

const themeLetters = h => h.columns.map(i => rows[h.row].seq[i]).join(''),
    themeSpan = h => h.columns[0] + 1 + ' to ' + (h.columns.at(-1) + 1),
    keptSaid = x => x === null ? 'NA' : pct(x);
let themeHtml = '';
function showThemes() {
    const { motifs, hits, note } = themesNow();
    $('themeNote').textContent = note;
    $('themeBothLabel').hidden = kind === 'Protein';
    $('themeSave').hidden = !hits.length;
    const list = motifs.map((m, k) => {
        const mine = hits.map((h, at) => [h, at]).filter(([h]) => h.motif === k);
        if (!mine.length) return '';
        const means = mine.map(([h]) => h.fate.mean).filter(x => x !== null),
            [h, first] = mine[0];
        return '<section class="theme"><div class="row compact"><button ' + act('themeHear', first) + ' aria-label="Hear the melody of ' + esc(m.name) + '">▶︎</button><b class="mono">' + esc(m.name) + '</b><span class="hint">' + themeNotes({ ...h, strand: '+' }).slice(0, 8).map(pitch).join(' ') + (h.columns.length > 8 ? ' …' : '') + '</span></div><p class="hint">' +
            mine.length + (mine.length === 1 ? ' place' : ' places') + (means.length ? ', kept by the other rows to ' + pct(means.reduce((a, b) => a + b, 0) / means.length) : '') + '</p>' +
            table(['Columns', 'Sequence', 'Match', 'Kept', 'Hear'], mine.slice(0, THEME_PLACES).map(([h, at]) => ['<button ' + act('themePlace', at) + ' aria-expanded="' + (themeOpen === at) + '" aria-label="Rows at columns ' + themeSpan(h) + '">' + themeSpan(h) + '</button>', esc(rows[h.row].name.slice(0, 30)) + (h.strand === '-' ? ', other strand' : ''), '<span class="mono">' + esc(themeLetters(h).slice(0, 24)) + '</span>', keptSaid(h.fate.mean), '<button ' + act('themeHear', at) + ' aria-label="Hear columns ' + themeSpan(h) + '">▶︎</button>'])) +
            (mine.length > THEME_PLACES ? '<p class="hint">The first ' + THEME_PLACES + ' are listed. The file has all of them.</p>' : '') + '</section>'
    }).join('');
    const open = hits[themeOpen],
        below = open ? '<h4>Rows at columns ' + themeSpan(open) + '</h4><p class="hint">1 is a letter kept, 0 a letter changed or lost, and - a letter where ' + esc(rows[open.row].name.slice(0, 30)) + ' has a gap. A row plays the melody without the letters it changed.</p>' +
            table(['Row', 'Letters kept', 'Share', 'Hear'], open.fate.rows.slice(0, 100).map(x => [esc(rows[x.row].name.slice(0, 30)), '<span class="mono">' + x.vector + '</span>', pct(x.share), '<button ' + act('themeRow', themeOpen, x.row) + ' aria-label="Hear ' + esc(rows[x.row].name.slice(0, 30)) + '">▶︎</button>'])) + (open.fate.rows.length > 100 ? '<p class="hint">The first 100 rows are listed.</p>' : '') : '';
    // Written only when it changed, or every refresh would take the focus from the button just pressed.
    if (themeHtml === list + below) return;
    themeHtml = list + below;
    $('themeList').innerHTML = list;
    $('themeRows').innerHTML = below
}

/* frames on the alignment */
// The places as columns from and to, once each, for the columns between `from` and `end`.
function themeFrames(from, end) {
    if (!themeAsked) return [];
    const seen = new Map;
    for (const h of themesNow().hits) {
        const a = h.columns[0], b = h.columns.at(-1);
        if (b >= from && a < end) seen.set(a + ' ' + b + ' ' + h.motif, { a: Math.max(a, from), b: Math.min(b, end - 1), begins: a >= from, ends: b < end })
    }
    return [...seen.values()]
}
// Around all rows, open on the side where the motif goes on out of sight.
function drawThemes(g, from, end, left, z, top, high) {
    const color = legible(pink, P.bg, SEE);
    for (const { a, b, begins, ends } of themeFrames(from, end)) {
        const x = left + (a - from) * z,
            w = (b - a + 1) * z;
        rect(g, color, x, top, w, 2);
        rect(g, color, x, top + high - 2, w, 2);
        if (begins) rect(g, color, x, top, 2, high);
        if (ends) rect(g, color, x + w - 2, top, 2, high)
    }
}
// In Waves: a line under the wave of a sequence while one of its motifs sounds, with the name where it begins.
function themeBands(g, w, j, h) {
    if (!themeAsked || !themesNow().hits.length) return;
    waveLog.forEach((s, k) => {
        const here = themes.own[j]?.get(s.at);
        // The line means that the motif sounds, and of two in one column only the first does.
        if (!here || here.h.motif !== themes.at.get(s.at).h.motif) return;
        const x = waveX(s.t, w),
            next = waveLog[k + 1],
            color = legible(pink, P.bg, SEE);
        rect(g, color, x, h - 3, next ? waveX(next.t, w) - x : 2, 3);
        if (!here.k && waveLog[k - 1]?.at !== s.at) text(g, themes.motifs[here.h.motif].name, x + 3, h - 6, P.label)
    })
}
const themeAt = i => themeAsked ? themes.motifs[themesNow().at.get(i)?.h.motif]?.name ?? '' : '';

/* buttons */
const searchThemes = () => {
    themeAsked = val('themeText').trim();
    themes.key = '';
    themes.cols = null;
    refresh()
};
$('themeFind').onclick = searchThemes;
for (const id of ['themeWhere', 'themeBoth', 'themePlay', 'themeSound']) $(id).onchange = () => refresh();
$('themeTake').onclick = () => {
    if (motifsStale()) findMotifChords(motifRange());
    if (!motifFound.length) return void ($('themeNote').textContent = madeUp() ? NO_SEQUENCES : 'No motif stands out in this range.');
    $('themeText').value = motifFound.map(m => m.name !== m.text && m.kind === 'Known motif' ? m.name.replace(/[,;:]/g, '') + ': ' + m.text : m.text).join('\n');
    searchThemes()
};
$('themeCsv').onclick = () => {
    const letters = rows.map(() => null),
        letter = (j, i) => (letters[j] ??= SS.letterNumbers(rows[j].seq))[i] + 1;
    csv('motif-places', ['motif', 'type', 'sequence', 'strand', 'first_column', 'last_column', 'first_letter', 'last_letter', 'match', 'p', 'compared_with', 'similarity', 'conservation'], themesNow().hits.flatMap(h => {
        const m = themes.motifs[h.motif],
            one = [m.name, m.positions ? 'matrix' : /^[A-Za-z]+$/.test(m.text) ? 'letters' : 'pattern', rows[h.row].name, h.strand, h.columns[0] + 1, h.columns.at(-1) + 1, letter(h.row, h.columns[0]), letter(h.row, h.columns.at(-1)), themeLetters(h), h.p === undefined ? '' : h.p < 1e-300 ? '<1e-300' : h.p.toExponential(2)];
        return h.fate.rows.length ? h.fate.rows.map(x => [...one, rows[x.row].name, [...x.vector].join(' '), x.share.toFixed(4)]) : [[...one, '', '', '']]
    }))
};

KEPT.motifMelodies = {
    label: 'Motif melodies',
    get: () => themeAsked,
    set: x => {
        themeAsked = typeof x === 'string' ? x : '';
        $('themeText').value = themeAsked;
        showThemes()
    },
    // The same list is looked for in the next sequences, unless their letters mean something else.
    clear: () => 0
};
let themeKind = null;
const refreshBeforeThemes = refresh;
refresh = function() {
    if (themeKind !== null && themeKind !== kind && (themeKind === 'Protein') !== (kind === 'Protein')) $('themeText').value = themeAsked = '';
    themeKind = kind;
    refreshBeforeThemes();
    showThemes()
};
