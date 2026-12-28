'use strict';
// The Piano view of the Music tab: the same two pianos as in the drawer above the play bar, larger, with the alignment
// under it. Every note played is written under the keys, and notes pressed together as one chord.
const PLAYED_MOST = 40, // chords and notes kept in the line
    CHORD_WINDOW = 90; // milliseconds within which presses make one chord
let playedNotes = []; // [{ at, notes: [midi] }], oldest first

$('keysBox').insertAdjacentHTML('afterend', '<div id="playedBox" class="row compact"><span class="hint">Notes played</span><div id="played" role="log" aria-live="polite"></div><button id="playedClear">Clear</button></div>');

// The piano sits in the Piano view while that is shown, and in its drawer otherwise.
function placePiano() {
    const inView = document.body.dataset.show === 'piano' && view === 'music',
        arrives = inView && !document.body.classList.contains('piano-view');
    document.body.classList.toggle('piano-view', inView);
    if (inView) {
        if ($('piano').parentElement !== $('pianoStage')) $('pianoStage').append($('piano'));
        $('piano').hidden = false;
        // Where the keys do not fit they scroll, and start at middle C.
        if (arrives) $('keysBox').scrollLeft = $('keysBox').scrollWidth / 3;
        // On a phone the drawer takes the place of the panel. This view does not.
        document.body.classList.remove('playing-along')
    } else {
        if ($('piano').parentElement === $('pianoStage')) $('pianoHome').after($('piano'));
        $('piano').hidden = !(kept.piano && view === 'music');
        document.body.classList.toggle('playing-along', !$('piano').hidden)
    }
    // In the view the piano is always there, so its button has nothing to do.
    $('pianoOpen').disabled = inView;
    $('pianoOpen').setAttribute('aria-expanded', String(!$('piano').hidden))
}
const showStageBeforePiano = showStage,
    showPianoBeforeView = showPiano;
showStage = function(what) {
    showStageBeforePiano(what);
    placePiano()
};
showPiano = function(on) {
    showPianoBeforeView(on);
    placePiano()
};

// Major or minor, when the notes held make one of them. Any of them can be the root.
function chordNameOf(notes) {
    const classes = [...new Set(notes.map(n => n % 12))];
    if (classes.length !== 3) return '';
    for (const root of classes) {
        const steps = classes.map(c => (c - root + 12) % 12).sort((a, b) => a - b).join();
        if (steps === '0,4,7') return names[root];
        if (steps === '0,3,7') return names[root] + 'm'
    }
    return ''
}
function showPlayed() {
    $('played').innerHTML = playedNotes.map(({ notes }) => {
        const sorted = [...notes].sort((a, b) => a - b),
            chord = sorted.length > 1 ? chordNameOf(sorted) : '';
        return '<span class="playedNote' + (sorted.length > 1 ? ' chord' : '') + '">' + sorted.map(pitch).join(' ') + (chord ? ' <b>' + chord + '</b>' : '') + '</span>'
    }).join('');
    $('played').scrollLeft = $('played').scrollWidth
}
// Every key that sounds is written down: tapped, clicked, typed or from a MIDI keyboard. Kept in key, it is the note heard.
const holdKeyBeforeLog = holdKey;
holdKey = function(p, v, fromMidi) {
    if (view === 'music') {
        const note = $('takeFit').checked ? fitKey(p) : p,
            // When the finger landed, not when this ran: the first key also starts the sound, which takes a while.
            now = globalThis.event?.timeStamp || performance.now(),
            last = playedNotes.at(-1);
        // A chord is pressed at once and held together. A finger sliding on lets the last key go first.
        if (last && now - last.at < CHORD_WINDOW && last.notes.some(n => [...held.values()].some(h => h.note === n))) {
            if (!last.notes.includes(note)) last.notes.push(note)
        } else playedNotes.push({ at: now, notes: [note] });
        playedNotes = playedNotes.slice(-PLAYED_MOST);
        showPlayed()
    }
    return holdKeyBeforeLog(p, v, fromMidi)
};
$('playedClear').onclick = () => {
    playedNotes = [];
    showPlayed()
};

// On a touch screen a finger may slide from key to key, and each finger keeps a key of its own. What counts is the key
// under it and not its note, which changes when the octave is moved.
const keyUnder = new Map();
$('keys').addEventListener('pointerdown', e => keyUnder.set(e.pointerId, e.target));
$('keys').addEventListener('pointermove', e => {
    if (!pressed.has(e.pointerId) || e.pointerType === 'mouse' && !e.buttons) return;
    const key = document.elementFromPoint?.(e.clientX, e.clientY),
        under = key?.dataset?.note;
    if (!under || key === keyUnder.get(e.pointerId)) return;
    keyUnder.set(e.pointerId, key);
    letKey(pressed.get(e.pointerId));
    pressed.set(e.pointerId, +under);
    holdKey(+under)
});
placePiano();
