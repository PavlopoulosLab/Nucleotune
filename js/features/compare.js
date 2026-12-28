'use strict';
// Listen to two rows side by side.
// Compare two sequences is now the listening part of Two or three rows, at its end.
$('p30').insertAdjacentHTML('beforeend', card('Hear two rows', '<p>Pick two rows. Hear each alone, one in each ear, or only the letters of B that differ from A. Restore mix brings your mixer settings back.</p><div class="fields"><label>Sequence A<select id="cmpA"></select></label><label>Sequence B<select id="cmpB"></select></label></div><div class="row"><button data-hear="a">Hear A</button><button data-hear="b">Hear B</button><button data-hear="both">A left, B right</button><button data-hear="diff">Only the differences</button><button id="cmpRestore">Restore mix</button></div><div class="stats" id="cmpStats"></div><div id="cmpSites" class="row"></div>'));

// The mix from before the first Hear is kept in `sounds.beforePair`, so that Undo, a refresh and a session file keep it too.
// Rows of a kept mix as a file has them, or null when they do not fit the rows here.
const safeMix = list => Array.isArray(list) && list.length === rows.length && list.every(r => Number.isFinite(r?.pan) && Number.isFinite(r.level ?? 0)) ?
    list.map(({ mute, solo, pan, level }) => ({ mute: mute === true, solo: solo === true, pan: clamp(pan, -100, 100), ...level === undefined ? {} : { level: clamp(level, 0, 100) } })) : null;
function safePair(x) {
    const mix = safeMix(x?.rows);
    return mix && x.sound && typeof x.sound === 'object' && within(+x.ref, rows) ? { rows: mix, sound: only(['mode', ...Object.keys(PLAIN)], x.sound), ref: String(+x.ref) } : null
}
const showRestore = () => $('cmpRestore').disabled = !sounds.beforePair;

function showComparison() {
    if (madeUp()) {
        $('cmpSites').innerHTML = '';
        return void ($('cmpStats').innerHTML = '<p>' + NO_SEQUENCES + '</p>')
    }
    const a = rows[num('cmpA')],
        b = rows[num('cmpB')],
        r = SS.comparePair(a.seq, b.seq, kind);
    $('cmpStats').innerHTML = [
        ['Identity, whole alignment', r.identity === null ? 'NA' : pct(r.identity)],
        ['95% interval', r.compared ? SS.wilson(r.identical, r.compared).map(x => (100 * x).toFixed(0)).join(' to ') + '%' : 'NA'],
        ['Compared columns', r.compared],
        ['Differences', r.diff.length]
    ].map(([k, v]) => '<div class="stat"><strong>' + v + '</strong><small>' + k + '</small></div>').join('');
    $('cmpSites').innerHTML = r.diff.slice(0, 100).map(i => '<button ' + act('seek', i) + '>' + (i + 1) + ' ' + a.seq[i] + '→' + b.seq[i] + '</button>').join('') + (r.diff.length > 100 ? '<span class="hint">First 100 shown</span>' : '')
}

function fillComparison() {
    sounds.beforePair = null;
    showRestore();
    for (const id of ['cmpA', 'cmpB']) $(id).replaceChildren(...rows.map((r, j) => new Option(j + 1 + ' · ' + r.name, j)));
    $('cmpB').value = Math.min(1, rows.length - 1);
    showComparison()
}

// Sets the mixer and the sound for two rows, and plays nothing yet.
function setPair(kind) {
    const a = num('cmpA'),
        b = num('cmpB');
    sounds.beforePair ??= {
        rows: rows.map(({ mute, solo, pan, level }) => ({ mute, solo, pan, level })),
        sound: takeSound(Object.keys(PLAIN)),
        ref: val('ref')
    };
    silence();
    if (kind === 'diff') {
        $('ref').value = a;
        $('ref').onchange()
    }
    const heard = { a: [a], b: [b], both: [a, b], diff: [b] }[kind];
    rows.forEach((r, j) => {
        r.mute = !heard.includes(j);
        r.solo = false;
        // A row turned all the way down in the mixer comes back when it is asked for.
        if (!r.mute && !r.level) r.level = 50;
        r.pan = kind === 'both' && a !== b ? j === a ? -100 : j === b ? 100 : 0 : 0
    });
    putSound({ mode: kind === 'diff' ? 'Differences' : 'Direct', ...PLAIN });
    mixer()
}
function hearPair(kind) {
    setPair(kind);
    pos = A;
    refresh();
    play().catch(e => tell(e.message))
}

function restoreMix() {
    const before = sounds.beforePair;
    if (!before) return;
    silence();
    rows.forEach((r, j) => Object.assign(r, before.rows[j]));
    putSound(before.sound);
    $('ref').value = before.ref;
    sounds.beforePair = null;
    $('ref').onchange();
    mixer()
}

for (const id of ['cmpA', 'cmpB']) $(id).onchange = showComparison;
for (const b of $('cmpStats').closest('section').querySelectorAll('[data-hear]')) b.onclick = () => hearPair(b.dataset.hear);
$('cmpRestore').onclick = restoreMix;
const loadRows = load;
load = function(src, title) {
    const before = sounds.beforePair;
    loadRows(src, title);
    fillComparison();
    // The mixer is new with the sequences. The sound from before the comparison comes back with them.
    if (before) {
        putSound(before.sound);
        refresh()
    }
};
const openBeforeCompare = openProject;
openProject = function(x) {
    openBeforeCompare(x);
    sounds.beforePair = safePair(x.sounds?.beforePair);
    if (sounds.beforePair) {
        // Your own part rests during a comparison, and the Note editor does not offer it.
        if (take.length || Object.keys(locks).length) refresh();
        // Which two they were can be heard: A is in the left ear and B in the right.
        const [a, b] = [-100, 100].map(side => rows.findIndex(r => !r.mute && r.pan === side));
        if (a >= 0 && b >= 0) {
            $('cmpA').value = String(a);
            $('cmpB').value = String(b);
            showComparison()
        }
    }
    showRestore()
};
const refreshBeforeCompare = refresh;
refresh = function() {
    refreshBeforeCompare();
    showRestore()
};
