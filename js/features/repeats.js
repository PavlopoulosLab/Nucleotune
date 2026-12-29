'use strict';
// Repeats marked on the alignment and in Waves, and two copies of one drawn above each other.
// The alignment has the button Repeats, and Waves the box with the same meaning.
const COPY_MOST = 200, // letters of a copy that are drawn and played
    COPY_POINTS = 900, // heights kept for each drawn wave
    REPEAT_WORK = 4e7; // pairs of letters compared for all rows together, before only the reference is searched fully
let repeatsOf = null, // { rows, kind, ref, list, columns }: what was found in each row, filled as rows are drawn
    copyView = false,
    copyPick = null, // { row, repeat }: the repeat whose copies are compared
    copyShapes = { key: '', a: [], b: [] },
    copyBegan = 0;

const repeatsShown = () => $('markRepeats').checked && !madeUp() && (bioView() || wavesShown()),
    // A large alignment is searched for stretches further on in its reference only.
    repeatsLimited = () => rows.length > 1 && rows.reduce((s, r) => s + Math.min(SS.REPEAT_LONGEST, r.seq.length) ** 2 / 2, 0) > REPEAT_WORK;
// Rows too long for the search of stretches further on. Their letters are counted only where the columns allow so many.
const longRows = () => L > SS.REPEAT_LONGEST && rows.some(r => Math.max(...SS.letterNumbers(r.seq).slice(SS.REPEAT_LONGEST)) >= SS.REPEAT_LONGEST);
function repeatsIn(j) {
    if (repeatsOf?.rows !== rows || repeatsOf.cols !== cols || repeatsOf.ref !== val('ref')) repeatsOf = { rows, cols, ref: val('ref'), limited: repeatsLimited(), list: [], columns: [] };
    if (madeUp() || !rows[j]) return [];
    return repeatsOf.list[j] ??= SS.rowRepeats(rows[j].seq, kind, !repeatsOf.limited || j === num('ref'))
}
// The repeat and the copy that column i of row j belongs to, while they are marked.
function repeatMark(j, i) {
    if (!repeatsShown()) return null;
    const list = repeatsIn(j);
    return list.length ? (repeatsOf.columns[j] ??= SS.repeatColumns(list, L))[i] ?? null : null
}
function repeatWords(j, i) {
    const m = repeatMark(j, i),
        r = m && repeatsIn(j)[m.repeat];
    return r ? 'repeat ' + (m.repeat + 1) + ', copy ' + (m.copy + 1) + ' of ' + r.copies.length + (r.word ? ' (' + shortWord(r.word) + ')' : '') : ''
}
const shortWord = word => word.length > 12 ? word.slice(0, 12) + '…' : word,
    repeatColor = m => legible([teal, purple, amber, pink][m.repeat % 4], P.bg, SEE);
// The bar under a letter. It begins a little later where a copy begins, so that copies can be counted without their color.
function drawRepeat(g, j, i, x, y, z, h) {
    const m = repeatMark(j, i);
    if (!m) return;
    const late = m.first ? Math.min(3, Math.max(1, z / 5)) : 0;
    rect(g, repeatColor(m), x + late, y, z - late, h)
}
function showRepeats() {
    const on = $('markRepeats').checked,
        none = madeUp() ? NO_SEQUENCES : '',
        shown = on && !none && bioView();
    $('repeatToggle').setAttribute('aria-pressed', String(on && !none));
    $('repeatToggle').disabled = $('markRepeats').disabled = !!none;
    $('repeatToggle').title = none;
    $('repeatNote').hidden = !shown;
    if (!shown) return;
    const all = rows.map((_, j) => repeatsIn(j).length),
        n = all.reduce((a, b) => a + b, 0),
        where = all.filter(Boolean).length;
    $('repeatNote').textContent = (n ? n + (n === 1 ? ' repeat in ' : ' repeats in ') + where + ' of ' + rows.length + (rows.length === 1 ? ' row' : ' rows') + '. The bar under the letters breaks where a copy begins.' : 'No repeat found in these rows.') +
        (repeatsOf.limited ? ' The alignment is large, so stretches that come back further on were looked for in the reference only.' : '') +
        (longRows() ? ' Rows over ' + SS.REPEAT_LONGEST.toLocaleString('en') + ' letters were searched only for exact copies side by side.' : '')
}
$('repeatToggle').onclick = () => {
    $('markRepeats').checked = !$('markRepeats').checked;
    $('markRepeats').onchange()
};
$('markRepeats').onchange = () => {
    showRepeats();
    draw();
    drawWaves()
};

/* bands behind the waves */
// Shades the columns of row j that lie in a repeat, between y and y + h, and numbers each copy where it begins.
function repeatBands(g, w, j, y, h) {
    if (!repeatsShown() || !rows[j]) return;
    const column = timing().dt / WAVE_SECONDS * w;
    waveLog.forEach((s, k) => {
        if (s.at < 0) return;
        const m = repeatMark(j, s.at);
        if (!m) return;
        const x = waveX(s.t, w),
            next = waveLog[k + 1];
        g.globalAlpha = .22;
        rect(g, repeatColor(m), x, y, next ? waveX(next.t, w) - x : Math.max(1, column / 8), h);
        g.globalAlpha = 1;
        if (!m.first || waveLog[k - 1]?.at === s.at) return;
        rect(g, repeatColor(m), x, y, 2, h);
        text(g, m.copy + 1, x + 5, y + 13, P.label)
    })
}

/* two copies of a repeat */
const rowsWithRepeats = () => madeUp() ? [] : rows.map((_, j) => j).filter(j => repeatsIn(j).length),
    copyLetters = () => copyPick.repeat.letters,
    lettersSaid = ([a, b]) => a + 1 + ' to ' + (b + 1),
    copyRange = id => copyLetters()[num(id)] ?? copyLetters()[0],
    copyList = () => SS.copyPairs(rows[copyPick.row].seq, copyRange('copyA'), copyRange('copyB'));
function fillCopies() {
    const row = copyPick.row,
        list = repeatsIn(row);
    // Searched again, as after a change of the reference, the same repeat is another object.
    copyPick.repeat = list.find(r => String(r.letters) === String(copyPick.repeat.letters)) ?? copyPick.repeat;
    const
        // A pair from the table under Repeats and melody may be a part of what is marked.
        all = list.includes(copyPick.repeat) ? list : [...list, copyPick.repeat];
    $('copyRow').replaceChildren(...[...new Set([...rowsWithRepeats(), row])].sort((a, b) => a - b).map(j => new Option(j + 1 + ' ' + rows[j].name, j)));
    $('copyRow').value = String(row);
    $('copyWhich').replaceChildren(...all.map((r, k) => new Option((r.word ? shortWord(r.word) + ', ' : '') + r.letters.length + ' copies, letters ' + (r.letters[0][0] + 1) + ' to ' + (r.letters.at(-1)[1] + 1), k)));
    $('copyWhich').value = String(all.indexOf(copyPick.repeat));
    for (const [id, k] of [['copyA', 0], ['copyB', 1]]) {
        $(id).replaceChildren(...copyLetters().map((x, n) => new Option(n + 1 + ', letters ' + lettersSaid(x), n)));
        $(id).value = String(k)
    }
}
function pickRepeat(row, repeat) {
    hushAside();
    copyPick = { rows, row, repeat };
    fillCopies();
    showWaves();
    drawCopies()
}
// The notes of both copies, letter by letter in step: A in the left ear and B in the right.
function copyEvents() {
    const { dt } = timing(),
        voices = letterVoices(),
        r = rows[copyPick.row],
        name = r.sound === 'Drums' ? 'Piano' : r.sound,
        list = [];
    copyList().slice(0, COPY_MOST).forEach((x, k) => {
        for (const [letter, pan] of [[x.a, -1], [x.b, 1]]) {
            const voice = voices[letter];
            if (voice?.p >= 0) list.push({ at: k * dt, sound: voice.sound && voice.sound !== 'Drums' ? voice.sound : name, p: clamp(voice.p + 12 * r.octave, 12, 119), l: Math.max(.025, dt * .9 * voice.l), v: voice.v * .8, pan })
        }
    });
    return { list, seconds: Math.max(1, Math.min(COPY_MOST, copyList().length)) * dt }
}
// The heights of each copy, from its own sound. Both are measured on one scale.
function renderCopies() {
    const { list, seconds } = copyEvents(),
        key = JSON.stringify([list, seconds]);
    // Asked for again while it is made: the same work.
    if (copyShapes.key !== key) copyShapes = { key, a: [], b: [], made: makeShapes(key, list, seconds) };
    return copyShapes.made
}
async function makeShapes(key, list, seconds) {
    const rate = 22050,
        heights = async side => {
            const c = new OfflineAudioContext(1, Math.ceil(rate * seconds), rate),
                notes = list.filter(e => e.pan === side).map(e => ({ ...e, pan: 0 }));
            prepareSounds(c, notes);
            const o = routing(c, false, true);
            // The volume of the page does not make a wave smaller.
            o.vol.gain.value = 1;
            for (const { at, ...e } of notes) sound(o, e, at);
            const data = (await c.startRendering()).getChannelData(0),
                out = Array(COPY_POINTS).fill(0);
            for (let i = 0; i < data.length; i++) {
                const k = Math.floor(i * COPY_POINTS / data.length),
                    v = Math.abs(data[i]);
                if (v > out[k]) out[k] = v
            }
            return out
        },
        [a, b] = [await heights(-1), await heights(1)];
    // Another pair was chosen in the meantime.
    if (copyShapes.key !== key) return;
    Object.assign(copyShapes, { a, b });
    drawCopies()
}
function drawCopies() {
    if (!copyView || !wavesShown() || !copyPick) return;
    const c = $('copyWave'),
        h = c.clientHeight || 260,
        [g, w] = waveSurface(c, h),
        pairs = copyList().slice(0, COPY_MOST),
        z = w / pairs.length,
        mid = (h - PAIR_ROOM) / 2,
        top = Math.max(1e-6, ...copyShapes.a, ...copyShapes.b),
        voices = letterVoices(),
        note = x => voices[x]?.p >= 0 ? pitch(clamp(voices[x].p + 12 * rows[copyPick.row].octave, 12, 119)) : '',
        wave = (list, color, way) => {
            g.fillStyle = color;
            g.beginPath();
            g.moveTo(0, mid);
            list.forEach((v, k) => g.lineTo((k + .5) / list.length * w, mid - way * waveHeight(v / top / 2) * (mid - 2)));
            g.lineTo(w, mid);
            g.fill()
        };
    g.font = '15px Arial, Helvetica, sans-serif';
    pairs.forEach(({ a, b, differ }, k) => {
        if (differ) rect(g, P.grid, k * z, 0, Math.max(2, z - 1), h);
        if (z < 11) return;
        g.textAlign = 'center';
        for (const [x, y] of [[a, h - 28], [b, h - 8]]) text(g, x + (note(x) && z > NOTE_ROOM ? ' ' + note(x) : ''), (k + .5) * z, y, P.label);
        g.textAlign = 'left'
    });
    rect(g, P.grid, 0, mid - .5, w, 1);
    wave(copyShapes.a, teal, 1);
    wave(copyShapes.b, amber, -1);
    text(g, 'A', 6, 18, P.label);
    text(g, 'B', 6, mid * 2 - 6, P.label);
    if (asideOut && copyBegan) {
        const at = (ctx.currentTime - copyBegan) / (pairs.length * timing().dt);
        if (at >= 0 && at <= 1) rect(g, P.cursor, at * w, 0, 2, h)
    }
    // The sound may have changed since the waves were made.
    if (copyShapes.key !== JSON.stringify(Object.values(copyEvents()))) renderCopies().catch(e => tell(e.message))
}
async function playCopies() {
    const { list } = copyEvents();
    if (!list.length) return tell('These letters have no notes.');
    await audio(list);
    await playAside(list);
    copyBegan = ctx.currentTime + .1;
    const mine = asideOut,
        step = () => {
            drawCopies();
            if (asideOut === mine && copyView) requestAnimationFrame(step)
        };
    step()
}
function openCopies(row, repeat) {
    endPair();
    // Going back to all channels may have begun the piece again.
    latestStart++;
    silence();
    copyView = true;
    pickRepeat(row, repeat)
}
const closeCopies = () => {
    if (!copyView) return;
    copyView = false;
    hushAside();
    showWaves()
};
$('waveCopies').onclick = () => {
    const known = copyPick?.rows === rows,
        row = rowsWithRepeats().includes(num('ref')) ? num('ref') : rowsWithRepeats()[0];
    if (known) openCopies(copyPick.row, copyPick.repeat);
    else if (row !== undefined) openCopies(row, repeatsIn(row)[0])
};
$('waveAll').onclick = () => {
    closeCopies();
    endPair()
};
$('waveTwo').onclick = () => {
    closeCopies();
    beginPair()
};
$('copyRow').onchange = () => {
    const [first] = repeatsIn(num('copyRow'));
    // With another reference, a large alignment may no longer show a repeat in this row.
    first ? pickRepeat(num('copyRow'), first) : fillCopies()
};
$('copyWhich').onchange = () => pickRepeat(copyPick.row, repeatsIn(copyPick.row)[num('copyWhich')] ?? copyPick.repeat);
$('copyA').onchange = $('copyB').onchange = () => {
    hushAside();
    showWaves();
    drawCopies()
};
$('copyPlay').onclick = () => playCopies().catch(e => tell(e.message));
// The buttons beside the list under Repeats and melody: a row, the first letter of both stretches, and their length.
ACTIONS.copies = (row, a, b, size) => {
    if (!rows[row]) return;
    setView('music');
    showStage('waves');
    const same = repeatsIn(row).find(r => r.letters.length === 2 && r.letters[0][0] === a && r.letters[1][0] === b);
    openCopies(row, same ?? { word: '', letters: [[a, a + size - 1], [b, b + size - 1]], copies: [] })
};

const showWavesBeforeCopies = showWaves;
showWaves = function() {
    showWavesBeforeCopies();
    if (!wavesShown() || !rows.length) return;
    // Other sequences: what was compared is gone.
    if (copyView && copyPick?.rows !== rows) copyView = false;
    const some = rowsWithRepeats().length > 0;
    $('waveCopies').disabled = !some && copyPick?.rows !== rows;
    $('waveCopies').title = madeUp() ? NO_SEQUENCES : !$('waveCopies').disabled ? '' : repeatsOf.limited || longRows() ? 'No repeat found. Large alignments and long rows are not searched fully.' : 'No repeat found in these sequences.';
    $('waveCopies').setAttribute('aria-pressed', String(copyView));
    $('copyBox').hidden = !copyView;
    if (!copyView) return;
    $('waveAll').setAttribute('aria-pressed', 'false');
    $('waveRows').hidden = true;
    $('waveNote').textContent = '';
    const pairs = copyList(),
        same = pairs.filter(p => !p.differ).length;
    $('copyNote').textContent = same + ' of ' + pairs.length + ' letters are equal. A is above the line and in your left ear, B below it and in your right. Letters that differ are shaded.' + (pairs.length > COPY_MOST ? ' The first ' + COPY_MOST + ' letters are drawn and played.' : '');
    $('copyWave').setAttribute('aria-label', 'Waves of letters ' + lettersSaid(copyRange('copyA')) + ' above the line and ' + lettersSaid(copyRange('copyB')) + ' below it, ' + same + ' of ' + pairs.length + ' equal')
};
const drawWavesBeforeCopies = drawWaves;
drawWaves = function() {
    // Drawn while other sequences are being opened: what was compared is gone.
    if (copyPick?.rows !== rows) copyView = false;
    copyView ? drawCopies() : drawWavesBeforeCopies()
};
// The player goes on with all channels.
const playBeforeCopies = play;
play = async function() {
    copyView = false;
    await playBeforeCopies()
};
const refreshBeforeRepeats = refresh;
refresh = function() {
    refreshBeforeRepeats();
    showRepeats()
};
const setViewBeforeRepeats = setView;
setView = function(name, showPanel) {
    setViewBeforeRepeats(name, showPanel);
    showRepeats()
};
