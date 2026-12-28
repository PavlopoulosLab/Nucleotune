'use strict';
// Chords written by hand and the arpeggio, in Key and harmony, and the form of a song in a section of its own.
const SONG_LOUD = { Soft: .6, 'As set': 1, Strong: 1.25 },
    chordText = 'maxlength="400" autocomplete="off" spellcheck="false"';
$('p0').querySelector('.card').insertAdjacentHTML('afterend',
    card('Your own chords', '<p>Write one chord for each bar, such as Am F C G7. Add :2 for two bars or :1/2 for half a bar. The list repeats.</p><label class="line">Chords<input id="ownChords" type="text" ' + chordText + ' placeholder="Am F C G7:2"></label>' +
        '<div class="row compact" id="chordKeys" role="group" aria-label="Chords of the key"></div><div class="row compact">' + button('chordsFrom', 'Start from the chord journey') + button('chordsBack', 'Remove the last') + '</div><p id="chordsNote" class="hint" role="status"></p>') +
    card('Arpeggio', '<p>The chords one note after another instead of all at once. Arranged mode only.</p>' + fields(field('arp', 'Pattern', ['Off', ...SS.ARP_PATTERNS]), field('arpRate', 'One step lasts', Object.keys(ARP_RATES).map(x => x)), field('arpOct', 'Octaves', [1, 3], 1), field('arpLong', 'Length of a step · %', [20, 200], 90),
        '<label>Your own steps<input id="arpOwn" type="text" maxlength="64" placeholder="1 3 2 3"></label>') + '<label class="check"><input type="checkbox" id="arpUnder"> Keep the struck chords too</label><p class="hint">For your own steps, 1 is the lowest note of the chord, numbers past its last note go on an octave higher, and - is a rest.</p>'));
$('p34').innerHTML = card('', '<p>A song has sections that differ in who plays, how loud, and in their chords. The rows are read once from left to right, so a chorus shares its chords and players, while its tune follows the sequence. Arranged mode only.</p>' +
    '<label class="check"><input type="checkbox" id="songOn"> Play in sections</label><label class="line">Sections and their bars<input id="songText" type="text" maxlength="400" autocomplete="off" spellcheck="false"></label>' +
    '<div class="row compact" role="group" aria-label="Add a section">' + SS.SONG_PARTS.map(k => '<button ' + act('addPart', k) + '>+ ' + k + '</button>').join('') + '</div>' +
    '<div class="row compact">' + button('songSuggest', 'Suggest from the conservation') + button('songFit', 'Fit to the piece') + '</div><p id="songNote" class="hint" role="status"></p><div id="songStrip"></div>') +
    card('What each section does', SS.SONG_PARTS.map((k, i) => '<fieldset><legend>' + k + '</legend>' + fields(field('songWho' + i, 'Who plays', Object.keys(SONG_PLAYERS)), field('songLoud' + i, 'Loudness', Object.keys(SONG_LOUD)), '<label>Chords of its own<input id="songChords' + i + '" type="text" ' + chordText + ' placeholder="As everywhere"></label>') + '</fieldset>').join(''));
const songRest = () => {
    for (const [id, value] of Object.entries(SONG_REST)) putControl($(id), value)
};
songRest();

/* chords */
// The home note the written chords stand in, to move them along when it changes.
let chordKey = val('key'),
    lastJourney = $('prog').options[0].value;
function moveOwnChords(to) {
    const by = names.indexOf(to) - names.indexOf(chordKey);
    for (const id of ['ownChords', ...SS.SONG_PARTS.map((_, i) => 'songChords' + i)]) $(id).value = SS.moveChords(val(id), by);
    // The key belongs to all versions.
    versions = { ...versions, list: versions.list.map(v => ({ ...v, settings: { ...v.settings, ownChords: SS.moveChords(String(v.settings.ownChords ?? ''), by) } })) };
    chordKey = to
}
$('key').onchange = () => moveOwnChords(val('key'));
// A style chosen by hand may bring another home note.
function chooseStyle(i) {
    moveOwnChords(presetValues(i).key ?? val('key'));
    preset(i)
}
function writeChords(text) {
    $('ownChords').value = text.slice(0, 400);
    $('prog').value = OWN_CHORDS;
    refresh()
}
ACTIONS.addChord = name => writeChords((val('ownChords').trim() + ' ' + name).trim());
$('chordsFrom').onclick = () => writeChords(journeyChords(val('scale'), lastJourney).map(c => c.name).join(' '));
$('chordsBack').onclick = () => writeChords(val('ownChords').replace(/[\s|,]*[^\s|,]+[\s|,]*$/, ''));
$('ownChords').onchange = () => {
    if (val('ownChords').trim()) $('prog').value = OWN_CHORDS
};
// What the field holds, and what in it is no chord.
function chordsSay(text) {
    const { chords, unread } = SS.readChords(text),
        bars = chords.reduce((sum, c) => sum + c.bars, 0);
    return (chords.length ? +bars.toFixed(2) + (bars === 1 ? ' bar' : ' bars') + ', then from the beginning.' : text.trim() ? 'No chord could be read, so the home chord plays.' : 'No chords yet, so the home chord plays.') +
        (unread.length ? ' Not read: ' + unread.slice(0, 5).join(', ') + '. Chords look like C, Am, F#dim, G7, Dm7, Cmaj7 or Dsus4.' : '')
}

/* sections */
songBars = bars => {
    const { parts } = $('songOn').checked ? SS.readSong(val('songText')) : { parts: [] };
    if (!parts.length) return null;
    const kinds = SS.SONG_PARTS.map((_, i) => {
        const { chords } = SS.readChords(val('songChords' + i));
        return { who: val('songWho' + i), loud: SONG_LOUD[val('songLoud' + i)], chords: chords.length ? chords : null }
    });
    return SS.songBars(parts, bars).map(x => ({ ...x, ...kinds[SS.SONG_PARTS.indexOf(x.kind)] }))
};
const barsNow = () => Math.max(1, Math.ceil((B - A + 1) / timing().ticks));
function writeSong(parts) {
    $('songText').value = SS.writeSong(parts);
    $('songOn').checked = parts.length > 0;
    refresh()
}
const songNow = () => SS.readSong(val('songText')).parts;
ACTIONS.addPart = kind => writeSong([...songNow(), { kind, bars: 4 }]);
ACTIONS.dropPart = i => writeSong(songNow().filter((_, j) => j !== i));
ACTIONS.section = i => seek(i);
$('songFit').onclick = () => writeSong(SS.fitSong(songNow().length ? songNow() : SS.readSong(SONG_REST.songText).parts, barsNow()));
// How well the rows agree in each bar decides where the choruses are.
$('songSuggest').onclick = () => {
    const { ticks } = timing(),
        bars = barsNow();
    writeSong(SS.suggestSong(Array.from({ length: bars }, (_, b) => {
        const part = cols.slice(A + b * ticks, Math.min(B + 1, A + (b + 1) * ticks));
        return part.reduce((sum, c) => sum + SS.agreeing(c, rows.length, kind), 0) / part.length
    }), bars > 64 ? 8 : 4))
};
function showSong() {
    const { parts, unread } = SS.readSong(val('songText')),
        bars = barsNow(),
        { ticks } = timing(),
        all = parts.reduce((sum, p) => sum + p.bars, 0),
        starts = SS.songBars(parts, bars).filter((x, b) => x.from === b);
    $('songNote').textContent = !parts.length ? 'Write the sections, or add them with the buttons.' : 'The range has ' + bars + (bars === 1 ? ' bar' : ' bars') + ' and the sections ' + all + '.' + (all < bars ? ' The last section lasts to the end.' : all > bars ? ' What is past the end is not heard.' : '') + (unread.length ? ' Not read: ' + unread.slice(0, 5).join(', ') + '.' : '');
    $('songStrip').innerHTML = parts.map((p, i) => {
        const at = starts.find(x => x.part === i);
        return '<div class="songPart k' + SS.SONG_PARTS.indexOf(p.kind) + '" style="flex-grow:' + p.bars + '"><button ' + (at ? act('section', A + at.from * ticks) : act('section', B) + ' disabled') + ' aria-label="Go to section ' + (i + 1) + ', ' + p.kind + ', ' + p.bars + ' bars">' + p.kind + ' ' + p.bars + '</button><button ' + act('dropPart', i) + ' aria-label="Remove section ' + (i + 1) + ', ' + p.kind + '">×</button></div>'
    }).join('')
}

const refreshBeforeSong = refresh;
refresh = function() {
    refreshBeforeSong();
    chordKey = val('key');
    if (val('prog') !== OWN_CHORDS) lastJourney = val('prog');
    if (!rows.length) return;
    $('chordKeys').innerHTML = Array.from({ length: 7 }, (_, d) => motifChordName(d)).map(name => '<button ' + act('addChord', name) + '>' + name + '</button>').join('');
    $('chordsNote').textContent = chordsSay(val('ownChords'));
    showSong()
};
