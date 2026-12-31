'use strict';
// Your own annotation tracks, from GFF3 and GTF files: drawn over the letters, listed, and heard.
$('p12').insertAdjacentHTML('beforeend', card('Your own tracks', '<p>Open a GFF3 or GTF file with features of your sequences, such as exons, domains or primers. They are drawn over the letters.</p><div class="row compact"><label class="file">Open a GFF file<input class="vh" type="file" id="ownOpen" accept=".gff,.gff3,.gtf"></label></div><p id="ownMsg" role="status"></p>' +
    '<div id="ownHas" hidden><div class="row compact"><label>Show <select id="ownOf"></select></label><button id="ownClear">Remove the tracks</button></div><div id="ownList" class="scroll"></div></div>' +
    '<details class="fold"><summary>How features find their row</summary><p>The first column of the file must be the name of a row, or a part of it: P68871 fits sp|P68871|HBB_HUMAN. Positions count the letters of the row from 1, without the gaps. If a row name ends in a range, such as HBB_HUMAN/7-112, they count from the start of the full record. With one row and one name in the file, any name fits.</p><p>The file is read on this computer and is not sent anywhere. Its tracks are kept in saved sessions. Up to 5,000 features and 5 MB.</p></details>'));

const OWN_LANES = 8,
    OWN_LISTED = 300;
let ownMemo = null;

const clip = s => s.length > 60 ? s.slice(0, 59) + '…' : s;
const isGff = name => /\.(gff3?|gtf)$/i.test(name),
    ownRow = () => {
        const chosen = num('ownOf');
        return tracks.some(t => t.row === chosen) ? chosen : tracks[0]?.row ?? -1
    };
// The tracks of the row that is shown: the column of each letter, and one lane for each type.
function ownShown() {
    const r = ownRow();
    if (r < 0) return null;
    if (ownMemo?.of !== tracks || ownMemo.r !== r || ownMemo.rows !== rows) {
        const at = SS.letterNumbers(rows[r].seq).flatMap((k, i) => k === null || k < 0 ? [] : [i]),
            list = tracks.filter(t => t.row === r).map(t => ({ ...t, a: at[t.from], b: at[t.to] })),
            types = [...new Set(list.map(t => t.type))],
            lanes = types.length > OWN_LANES ? [...types.slice(0, OWN_LANES - 1), 'Other'] : types;
        for (const t of list) t.lane = lanes.includes(t.type) ? lanes.indexOf(t.type) : lanes.length - 1;
        ownMemo = { of: tracks, rows, r, list, lanes }
    }
    return ownMemo
}
// The first and last column of a feature.
const ownColumns = t => {
    const at = SS.letterNumbers(rows[t.row].seq);
    return [at.indexOf(t.from), at.indexOf(t.to)]
};
const ownName = t => t.type + (t.text ? ', ' + t.text : '') + ({ '+': ' (forward)', '-': ' (reverse)' }[t.strand] ?? '');

// `together` is for a file that came with its sequences.
async function openGff(file, more = '', together = false) {
    const asked = rows,
        say = s => {
            $('ownMsg').textContent = s;
            tell(s)
        };
    if (tooLarge(file, 'ownOpen')) return;
    try {
        const text = await file.text();
        if (rows !== asked) return;
        const { features, skipped } = SS.readGff(text),
            { tracks: placed, other, missing, outside, unfit } = SS.placeGff(features, rows),
            strangers = missing.slice(0, 3).join(', ') + (missing.length > 3 ? ' and ' + (missing.length - 3) + ' more' : ''),
            odd = unfit.length ? 'The range in the name of ' + clip(rows[unfit[0]].name) + (unfit.length > 1 ? ' and ' + (unfit.length - 1) + ' more' : '') + ' does not fit its letters, so nothing was placed there.' : '',
            count = new Set(placed.map(t => t.row)).size;
        if (!placed.length && strangers) {
            $('ownMsg').textContent = 'No feature fits a row here. The file names ' + strangers + '.';
            return refused('The tracks in ' + file.name.slice(0, 60) + ' do', (odd ? odd + ' ' : '') + 'The file is about ' + strangers + ', and no row has such a name.')
        }
        if (!placed.length) return say(odd || 'No feature fits a row here' + (strangers ? '. The file names ' + strangers : ', because all lie outside the letters') + '.');
        if (!together && await adding('the tracks in ' + file.name.slice(0, 60), (other ? 'The file calls its sequence ' + other + '. They go to ' + rowNames([0]) + ', the only row.' : 'They go to ' + rowNames(placed.map(t => t.row)) + ', by the name.') + (tracks.length ? ' The tracks that are there now are replaced.' : ''), () => true) === false) return void ($('ownMsg').textContent = 'No tracks added.');
        tracks = placed;
        const notes = [
            placed.length + (placed.length === 1 ? ' feature' : ' features') + ' on ' + count + (count === 1 ? ' row' : ' rows') + '.',
            odd,
            missing.length && 'Not in this alignment: ' + strangers + '.',
            outside && outside + (outside === 1 ? ' feature lies' : ' features lie') + ' outside the letters.',
            skipped && skipped + (skipped === 1 ? ' line' : ' lines') + ' could not be read.',
            more
        ].filter(Boolean).join(' ');
        refresh();
        say(notes)
    } catch (e) {
        $('ownMsg').textContent = e.message + '.';
        failedFile(file.name, e.message)
    }
}
$('ownOpen').onchange = function() {
    const file = this.files[0];
    this.value = '';
    if (file) return fileFor('ownOpen', file).then(read => read && openGff(read.file)).catch(unread)
};
$('ownClear').onclick = () => {
    tracks = [];
    refresh();
    $('ownMsg').textContent = 'The tracks were removed. Undo brings them back.'
};
$('ownOf').onchange = () => refresh();

function showOwn() {
    $('ownHas').hidden = !tracks.length;
    if (!tracks.length) return;
    const having = [...new Set(tracks.map(t => t.row))].sort((a, b) => a - b),
        now = ownRow();
    $('ownOf').replaceChildren(...having.map(j => new Option(j + 1 + ' ' + rows[j].name, j)));
    $('ownOf').value = String(now);
    const { list } = ownShown();
    $('ownList').innerHTML = table(['Type', 'Name', 'Letters', 'Column', ''], list.slice(0, OWN_LISTED).map(t => [esc(t.type), esc(t.text), t.from + 1 + (t.to > t.from ? ' to ' + (t.to + 1) : ''), jumpLink(t.a), '<button ' + act('listen', t.a, t.b) + ' aria-label="Hear ' + esc(ownName(t)) + '">Hear</button>'])) +
        (list.length > OWN_LISTED ? '<p>First ' + OWN_LISTED + ' of ' + list.length + '.</p>' : '')
}

const drawKnownBeforeOwn = drawKnown;
drawKnown = function() {
    drawKnownBeforeOwn();
    const data = bioView() ? ownShown() : null;
    $('ownLanes').hidden = $('ownNow').hidden = !data;
    if (!data) return;
    const { r, list, lanes } = data,
        colors = [teal, amber, purple, pink],
        [g] = surface('ownLanes', lanes.length * LANE + 4);
    rect(g, P.column, left + (pos - first) * cell, 0, cell, lanes.length * LANE + 4);
    lanes.forEach((name, k) => text(g, name.length * 7 > left - 6 ? name.slice(0, Math.max(3, Math.floor(left / 7) - 2)) + '…' : name, 0, k * LANE + 12, P.label));
    for (const t of list) {
        if (t.b < first || t.a >= viewEnd) continue;
        const from = Math.max(first, t.a),
            x = left + (from - first) * cell,
            // A little room at the end keeps neighbors apart.
            w = Math.max(2, (Math.min(viewEnd - 1, t.b) + 1 - from) * cell - (cell > 3 ? 1 : 0)),
            y = t.lane * LANE + 1;
        rect(g, colors[t.lane % colors.length], x, y, w, 12);
        if (t.text && w > t.text.length * 7 + 8) text(g, t.text, x + 4, y + 11, SS.inkOn(colors[t.lane % colors.length]))
    }
    const here = list.filter(t => t.a <= pos && pos <= t.b && !gap(rows[r].seq[pos]));
    $('ownNow').textContent = here.length ? rows[r].name.slice(0, 40) + ': ' + here.slice(0, 6).map(ownName).join('; ') + '.' : 'Your tracks have nothing at this column.'
};

const loadBeforeOwn = load;
load = function(src, title) {
    const kept = tracks;
    tracks = [];
    try {
        loadBeforeOwn(src, title)
    } catch (e) {
        tracks = kept;
        throw e
    }
    $('ownMsg').textContent = '';
    showOwn()
};
const refreshBeforeOwn = refresh;
refresh = function() {
    refreshBeforeOwn();
    showOwn()
};
