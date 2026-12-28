'use strict';
// Three buttons at the top of every tab. Surprise me makes another arrangement. Compare puts two sets of choices side by
// side. Explain says how the data became the sound that plays, and what the tests found.
$('undo').parentElement.insertAdjacentHTML('beforebegin', '<span class="three"><button id="surprise"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 3c.5 4 1.9 5.5 6 6-4.1.5-5.5 2-6 6-.5-4-1.9-5.5-6-6 4.1-.5 5.5-2 6-6Zm7.5-1.5c.2 1.7.8 2.3 2.5 2.5-1.7.2-2.3.8-2.5 2.5-.2-1.7-.8-2.3-2.5-2.5 1.7-.2 2.3-.8 2.5-2.5Zm0 12c.2 1.7.8 2.3 2.5 2.5-1.7.2-2.3.8-2.5 2.5-.2-1.7-.8-2.3-2.5-2.5 1.7-.2 2.3-.8 2.5-2.5Z"/></svg>Surprise me</button><button id="compare" aria-haspopup="dialog">Compare</button><button id="explainSound" aria-haspopup="dialog">Explain</button></span>');
$('playBox').insertAdjacentHTML('afterend', '<dialog id="compareBox" aria-labelledby="compareTitle"><h2 id="compareTitle">Two versions side by side</h2><p id="compareNote"></p><div id="compareRolls"></div><div id="compareTable" class="scroll"></div><div class="row" id="compareUse">' +
    ['A', 'B'].map(k => '<span class="pair"><button data-tip="compareHear" id="compareHear' + k + '">Hear ' + k + '</button><button data-tip="compareUse" id="compareUse' + k + '">Use ' + k + '</button></span>').join('') + '</div><div class="row"><button id="compareNew">Start again from what is open</button><button id="compareClose" class="primary">Close</button></div></dialog>' +
    '<dialog id="whyBox" aria-labelledby="whyTitle"><h2 id="whyTitle">What you hear and why</h2><div id="explainSoundText"></div><div class="row"><button id="whyClose" class="primary">Close</button></div></dialog>');

/* Surprise me */
$('surprise').onclick = () => {
    if (view !== 'music') setView('music');
    if (comparing()) restoreMix();
    if (val('mode') !== 'Arranged') {
        $('mode').value = 'Arranged';
        refresh()
    }
    remember();
    newVersion(true);
    remember();
    tab(pages.indexOf('Versions'));
    tell('Version ' + 'ABCDEFGH'[versions.at] + ' of the arrangement. The notes of the letters stay the same. Undo takes it back.')
};

/* Compare */
// A and B: { raw, state, used, notes, says }, how the work stood when each was taken.
let compared = { A: null, B: null };
function capture() {
    const notes = forecastNotes(),
        f = SS.forecast(notes),
        fit = noteFit(),
        heard = [...new Set(notes.map(n => n.part))].length;
    return {
        raw,
        state: snapshot(),
        used: Object.fromEntries(usedTable().filter(([group]) => group !== 'Set, but not used in this mode').map(([group, name, value]) => [group + '\n' + name, value])),
        notes: notes.slice(0, 4000),
        numbers: {
            'Smoothness score': f ? f.score + ', ' + forecastWord(f.score).toLowerCase() : 'no tune',
            'Biology kept in the notes': !fit ? 'not known' : kind === 'Protein' ? fit.fit.toFixed(2) + ' (' + val('fitBy') + ')' : fit.right + ' of 8 comparisons',
            'Parts': String(heard),
            'Length': Math.round(plan.length * timing().dt) + ' s'
        }
    }
}
// The notes as a small picture: time to the right, pitch up.
function smallRoll({ notes }, name) {
    const end = Math.max(1, ...notes.map(n => n.at + n.l)),
        low = Math.min(127, ...notes.map(n => n.p)),
        high = Math.max(low + 1, ...notes.map(n => n.p)),
        shown = notes.filter((_, i) => i % Math.ceil(notes.length / 700) === 0);
    return '<figure><figcaption>' + name + '</figcaption><svg viewBox="0 0 300 90" preserveAspectRatio="none" role="img" aria-label="Notes of ' + name + ', from ' + pitch(low) + ' to ' + pitch(high) + '">' + shown.map(n => '<rect' + (n.band ? ' class="band"' : '') + ' x="' + (n.at / end * 298).toFixed(1) + '" y="' + (84 - (n.p - low) / (high - low) * 80).toFixed(1) + '" width="' + Math.max(1.2, n.l / end * 298).toFixed(1) + '" height="3"/>').join('') + '</svg></figure>'
}
function showCompare() {
    const now = capture();
    if (!compared.A) compared = { A: now, B: null };
    else if (!same(now.state, compared.A.state)) compared.B = now;
    const { A: a, B: b } = compared,
        names = b ? [...new Set([...Object.keys(a.used), ...Object.keys(b.used)])].filter(k => a.used[k] !== b.used[k]) : [];
    $('compareNote').textContent = b ? 'A is what you kept first, and B is what came after it. ' + (names.length ? 'They differ in ' + names.length + (names.length === 1 ? ' choice.' : ' choices.') : 'Every choice in use is the same.') : 'What you hear now is kept as A. Close this, change something, and press Compare again.';
    $('compareRolls').innerHTML = [[a, 'A'], [b, 'B']].filter(x => x[0]).map(([x, name]) => smallRoll(x, name)).join('');
    const line = (name, x, y) => [esc(name), esc(x ?? 'not in use'), esc(y ?? 'not in use')];
    $('compareTable').innerHTML = b ? table(['', 'A', 'B'], [...Object.keys(a.numbers).map(k => line(k, a.numbers[k], b.numbers[k])), ...names.map(k => line(k.split('\n')[1], a.used[k], b.used[k]))]) : table(['', 'A'], Object.entries(a.numbers).map(x => x.map(esc)));
    for (const k of ['Hear', 'Use']) $('compare' + k + 'B').disabled = !b
}
function useCompared(k) {
    const x = compared[k];
    if (!x) return;
    // A recording ends first, and what was played is a step of its own.
    if (recording) silence();
    keepTake();
    remember();
    const before = present;
    attempt(() => bringBack(x.state));
    remember();
    // Opened, the same work may be written in another way. It is still this version.
    compared = { ...compared, [k]: { ...x, state: present } };
    tell('Now ' + k + ' is open.' + (same(before, present) ? '' : ' Undo brings back the other.'))
}
for (const k of ['A', 'B']) {
    $('compareUse' + k).onclick = () => useCompared(k);
    $('compareHear' + k).onclick = async () => {
        try {
            if (playing) stop();
            useCompared(k);
            seek(A);
            await play()
        } catch (e) {
            tell(e.message)
        }
    }
}
$('compare').onclick = () => {
    showCompare();
    $('compareBox').showModal()
};
$('compareNew').onclick = () => {
    compared = { A: null, B: null };
    showCompare()
};
$('compareClose').onclick = () => $('compareBox').close();
const refreshBeforeButtons = refresh;
refresh = function() {
    refreshBeforeButtons();
    // Both belong to one alignment.
    if (compared.A && compared.A.raw !== raw) compared = { A: null, B: null }
};

/* Explain */
const inWords = list => list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list.at(-1);
// What the data are.
function dataWords() {
    const same = cols.filter(c => c.conserved).length;
    if (profile) return [label + ' is a ' + (kind === 'Protein' ? 'protein' : kind) + ' profile of ' + L.toLocaleString('en') + ' positions, with the probability of each letter at each of them. It holds no sequences.' + (A || B < L - 1 ? ' You hear positions ' + (A + 1) + ' to ' + (B + 1) + '.' : '')];
    return [label + ' has ' + rows.length + ' ' + (kind === 'Protein' ? 'protein' : kind) + (rows.length === 1 ? ' sequence' : ' sequences') + ' in ' + L.toLocaleString('en') + ' columns.' +
        (rows.length > 1 ? ' In ' + same.toLocaleString('en') + ' of them every row has the same letter.' : '') + (A || B < L - 1 ? ' You hear columns ' + (A + 1) + ' to ' + (B + 1) + '.' : '')]
}
// How a letter becomes a note, in the mode that is chosen, with the column under the cursor as the example.
function soundWords() {
    const mode = val('mode'),
        m = now(),
        out = [MODE_NOTES[mode] ?? 'The mapping ' + mode + '. ' + explanations[bioID()]];
    if (m.letters && mode !== 'Imported SNVs') out.push('The letters have their notes from this order: ' + val('mapBy').toLowerCase() + '. Letters that follow one another in it sit next to one another on the ' + val('scale') + ' palette from ' + val('key') + ', unless you changed them in the Note map.');
    if (m.arranged) {
        const here = events().find(e => e.i === pos && e.src === 'Harmony');
        out.push('The band turns this into music: each row is a player with a role, and its notes move to the nearest note of the chord. The chords are those of ' + (val('prog') === OWN_CHORDS ? 'your own list' : 'the journey ' + val('prog')) + ($('motifChords').checked ? ', and motifs in the sequences choose chords of their own' : '') + '.' + (here ? '' : ' No chord is struck at this column.'))
    }
    const at = events().filter(e => e.i === pos && /^Row \d+$/.test(e.src)).slice(0, 6).map(e => {
            const j = +e.src.slice(4) - 1;
            return clip(rows[j].name.split(/\s/)[0]) + ' has ' + rows[j].seq[pos] + ' and plays ' + (e.sound === 'Drums' ? 'a drum' : pitch(e.p) + ' on ' + e.sound)
        }),
        c = cols[pos];
    out.push('Now at column ' + (pos + 1) + ': ' + (at.length ? inWords(at) + '.' : 'no row plays a note of its own.') + (profile && c?.n ? ' The profile has ' + likelyLetters(c, 3) + ' here.' : rows.length > 1 && c?.n ? ' ' + Math.round(100 * keptShare(c)) + '% of the rows agree here.' : ''));
    const also = PARAMETERS.filter(p => ['consLoud', 'shapePitch', 'shapeLoud', 'shapeRough', 'domainLoud', 'effectRough', 'foldRhythm', 'markAt', 'bright', 'charge', 'lcMode', 'site'].includes(p.id) && p.uses(m) && val(p.id) !== String(SCIENCE_REST[p.id])).map(p => p.label.toLowerCase() + ': ' + String(valueOf(p)).toLowerCase()),
        mine = ROW_MODES.includes(mode) && !m.arranged ? Object.entries(OWN_USES).filter(([use]) => ownChosen(use)).map(([use, name]) => name.toLowerCase() + ' follows your ' + ownChosen(use).name) : [];
    if (also.length || mine.length) out.push('Also at work: ' + [...also, ...mine].join('; ') + '.');
    return out
}
// What the numbers say about the sound and the data.
function resultWords() {
    const out = [],
        f = SS.forecast(forecastNotes()),
        fit = noteFit();
    if (fit) out.push(kind === 'Protein' ? 'Biology in the sound: amino acids that are alike (' + val('fitBy') + ') agree with notes that are close at a correlation of ' + fit.fit.toFixed(2) + ', where 0 is none and 1 is complete' + (fit.p === null ? '' : ' (p = ' + showP(fit.p) + ' against notes dealt at random)') + '.' : 'Biology in the sound: bases that change into each other more easily agree with smaller steps in ' + fit.right + ' of 8 comparisons.');
    if (f) out.push('Smoothness score ' + f.score + ' of 100, ' + forecastWord(f.score).toLowerCase() + '. It rates keys, clashes and leaps by rules of Western harmony, and not taste.');
    const found = [];
    for (const x of findings) found.push(sentenceOf(x) + ' ' + (isSure(x) ? 'That is unlikely to be chance' : 'That could be chance') + ' (p = ' + showP(x.corrected) + ').');
    if (bordersFor === changeKey() && $('changeNote').textContent) found.push('Where the sequence changes: ' + $('changeNote').textContent.split('. ')[0].replace(/\.?$/, '.'));
    if (split?.key === splitKey()) found.push('Two groups of rows: ' + $('splitNote').textContent);
    if (coupledFound && coupledFor === coupledKey()) found.push('Columns that change together: the highest value is that of columns ' + (A + coupledFound.pairs[0].a + 1) + ' and ' + (A + coupledFound.pairs[0].b + 1) + '. It describes the alignment and was not tested.');
    if (likeness?.key === likeKey()) found.push($('likeSays').textContent);
    return [...out, ...found.length ? found : ['No test has been run on this range yet. The Analysis tab has them.']]
}
function showExplanation() {
    const parts = [['The data', dataWords()], ['From letters to notes', soundWords()], ['What the numbers say', resultWords()]];
    // The tab of the tests begins with what they found.
    if (view === 'stats') parts.splice(1, 0, parts.pop());
    $('explainSoundText').innerHTML = parts.map(([title, says]) => '<h3>' + title + '</h3>' + says.map(s => '<p>' + esc(s) + '</p>').join('')).join('')
}
$('explainSound').onclick = () => {
    showExplanation();
    $('whyBox').showModal()
};
$('whyClose').onclick = () => $('whyBox').close();
