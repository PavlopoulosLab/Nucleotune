'use strict';
// Playing along: keys, a MIDI keyboard, and a part of your own that becomes notes of the piece.
$('takeSound').innerHTML = opts(['Same as the first row']) + instrumentOptions(instruments.slice(0, -1));
let recording = false,
    liveChain = null,
    // Whether the settings have changed since it was made.
    liveOld = false,
    liveTimer;

// Live keys share one sound path, which is dropped a while after the last one.
function liveOut() {
    liveChain ??= routing(ctx);
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
        if (held.size) return liveOut();
        if (liveChain) drop(liveChain);
        liveChain = null
    }, 6000);
    return liveChain
}
// The next key takes up the new effects, once no key is held. The last one may ring out.
function renewLive() {
    if (!liveOld || held.size) return;
    const old = liveChain;
    liveChain = null;
    liveOld = false;
    if (old) setTimeout(() => drop(old), 500)
}
// Volume and the two cut-offs also count for the keys.
const filterBeforeLive = filter;
filter = function(o) {
    filterBeforeLive(o);
    if (!o) filterBeforeLive(liveChain)
};
const liveSound = () => val('takeSound') === 'Same as the first row' ? rows[0]?.sound === 'Drums' ? 'Piano' : rows[0]?.sound ?? 'Piano' : val('takeSound');

// The nearest note of the chosen key and palette. Of two that are equally near, the lower one.
function fitKey(p) {
    const allowed = new Set(scales[val('scale')].map(s => (s + names.indexOf(val('key'))) % 12));
    for (let d = 0; d < 12; d++)
        for (const q of [p - d, p + d])
            if (allowed.has((q % 12 + 12) % 12)) return q;
    return p
}

// Which notes the piano gives: all of them, or only those of the chosen key and palette. The other keys are then dimmed,
// and play the nearest note that belongs. The box that holds the choice is not shown; sessions keep it.
function showPlayable() {
    const fit = $('takeFit').checked;
    $('playAll').setAttribute('aria-pressed', String(!fit));
    $('playInKey').setAttribute('aria-pressed', String(fit));
    for (const key of $('keys').children) key.classList.toggle('outside', fit && fitKey(+key.dataset.note) !== +key.dataset.note)
}
for (const [id, fit] of [['playAll', false], ['playInKey', true]]) $(id).onclick = () => {
    $('takeFit').checked = fit;
    showPlayable()
};
const refreshBeforePianoFit = refresh;
refresh = function() {
    refreshBeforePianoFit();
    // The columns that passed under a key count at the tempo they passed in.
    const { dt } = timing();
    for (const entry of held.values()) if (ctx && entry.dt !== dt) Object.assign(entry, { columns: heldColumns(entry), since: ctx.currentTime, dt });
    showPlayable()
};

// Where the listener is in the piece, in columns. What is heard lags a little behind what is sent, so it may still be
// the end of the pass before.
function columnNow() {
    const heard = ctx.currentTime - (ctx.outputLatency || 0);
    return (heard - (passes.findLast(t => t <= heard) ?? passes[0])) / timing().dt
}

const heldColumns = entry => entry.columns + (ctx.currentTime - entry.since) / entry.dt;
// `fromMidi` tells that it was played on a MIDI keyboard.
async function holdKey(p, v = .8, fromMidi = false) {
    // The piano belongs to the musician view, and so does a MIDI keyboard.
    if (view !== 'music') return;
    if (held.has(p)) letKey(p);
    const note = $('takeFit').checked ? fitKey(p) : p,
        entry = { note, v, from: playing && ctx ? columnNow() : null, since: ctx?.currentTime, dt: timing().dt, columns: 0, keep: recording && playing };
    held.set(p, entry);
    showHeld();
    await audio([{ sound: liveSound() }]);
    // The key may be up again before the browser lets sound start.
    entry.gain = sound(liveOut(), { sound: liveSound(), p: note, l: 6, v, pan: 0 }, ctx.currentTime);
    if (!fromMidi) toInstrument(entry);
    // It may also be down again already, as another entry.
    if (held.get(p) !== entry) quiet(entry)
}
// Keys of the page and of the computer go to the connected instrument too. What comes in by MIDI is never sent on:
// it may be what was sent out, returned by a port or a program under any name, and would then go round without end.
function toInstrument(entry) {
    if (!midiPort) return;
    const message = liveBytes({ sound: liveSound(), p: entry.note, v: entry.v });
    if (!message) return;
    const when = midiClear(message.off);
    if (!midiSend(atTime(message.on, when))) return;
    // Let go at once, it still ends after it began.
    midiFree.set(message.off.join(), when);
    entry.port = midiPort;
    entry.off = message.off
}
function quiet({ gain, port, off }) {
    if (!gain) return;
    gain.cancelScheduledValues(ctx.currentTime);
    gain.setTargetAtTime(0, ctx.currentTime, .06);
    if (off && port === midiPort) midiSend([[off, midiClear(off)]])
}
function letKey(p) {
    const entry = held.get(p);
    if (!entry) return;
    held.delete(p);
    showHeld();
    quiet(entry);
    renewLive();
    // A key that was down before the recording began belongs to what played then.
    if (entry.keep && recording && playing && entry.from !== null) keepNote(entry.note, entry.v, entry.from, heldColumns(entry))
}

/* the part */
// The click and the count-in help to play along.
const clicking = () => view === 'music' && $('click').checked;
let fresh = [],
    // Recorded notes on their way into the piece.
    ended = [];
function keepNote(p, v, from, length) {
    // Pressed just before the first note means on it.
    if (from < 0 && from > -1) from = 0;
    const end = plan.length,
        looped = $('loop').checked;
    // The player may not have noticed yet that the next pass has begun.
    if (looped) from %= end;
    if (from < 0 || from >= end || fresh.length >= 5000) return;
    if (val('takeGrid') === 'On the beat grid') {
        from = Math.round(from);
        // Early for the first column of the next pass, if there is one.
        if (from === end) from = looped ? 0 : end - 1;
        length = Math.max(1, Math.round(length))
    }
    // Notes of the piece go from C0 to B8.
    while (p < 12) p += 12;
    while (p > 119) p -= 12;
    fresh.push({ at: A + from, length: Math.max(.1, Math.min(64, length)), p, v: Math.round(v * 100) / 100, sound: liveSound(), ...recordingOn ? { track: recordingOn } : {} });
    $('takeStatus').textContent = 'Recording. ' + fresh.length + (fresh.length === 1 ? ' note' : ' notes') + ' so far.'
}
function showTake() {
    $('takeRecord').setAttribute('aria-pressed', String(recording));
    $('takeRecord').textContent = recording ? '■ Stop recording' : '● Record what I play';
    $('takeClear').disabled = !take.length
}
function dropTake() {
    recording = false;
    showTake();
    $('takeStatus').textContent = ''
}
$('takeRecord').onclick = () => {
    if (recording) {
        // It may still wait for its sound.
        if (!playing) dropTake();
        return stop()
    }
    if (!plan.length) return tell('There is nothing to play along with yet.');
    if (playing) silence();
    recording = true;
    recordingOn = trackForNew();
    fresh = [];
    pos = A;
    showTake();
    $('takeStatus').textContent = 'Recording. Play the keys, or type A W S E D F T G Y H U J K. Press Stop when you are done.';
    const mine = fresh;
    play().catch(e => tell(e.message)).then(() => {
        // Nothing started, and no newer recording waits.
        if (recording && !playing && fresh === mine) dropTake()
    })
};
$('takeClear').onclick = () => {
    take = [];
    takeTracks = [];
    $('takeStatus').textContent = 'Your part was deleted. Undo brings it back.';
    refresh()
};
silenceListeners.push(() => {
    if (!recording || !playing) return;
    for (const p of [...held.keys()]) letKey(p);
    recording = false;
    ended = fresh;
    fresh = [];
    showTake();
    const mine = trackOf({ track: recordingOn });
    $('takeStatus').textContent = ended.length ? soundOf(view) === 'music' && (!takeSounds() || mine.mute || tracksSolo() && !mine.solo) ? 'Your part is kept, but it rests while another part has Solo, its track is muted or two sequences are compared.' : 'Your part is in the piece now. It plays with it, and goes into the score, WAV, MIDI and separate tracks.' : 'Nothing was played, so nothing was kept.';
    // Later, because a refresh may be what ended the recording.
    Promise.resolve().then(keepTake)
});
function keepTake() {
    if (!ended.length) return;
    const mine = chosen?.kind === 'take' ? take[chosen.index] : null;
    take = [...take, ...ended].sort((a, b) => a.at - b.at);
    // The note chosen in the editor has another number now.
    if (mine) chosen = { ...chosen, index: take.indexOf(mine) };
    ended = [];
    refresh()
}
const refreshBeforeTake = refresh;
refresh = function() {
    // A change of settings starts the music again, so it ends a recording first.
    refreshBeforeTake();
    liveOld = !!liveChain;
    renewLive();
    showTake()
};
const loadBeforeTake = load;
load = function(src, title) {
    const kept = take;
    take = [];
    try {
        loadBeforeTake(src, title)
    } catch (e) {
        take = kept;
        throw e
    }
    // Notes played over the old sequence do not belong in the new one.
    $('takeStatus').textContent = ended.length ? 'Another sequence was loaded, so the recording was not kept.' : '';
    ended = []
};

/* typed keys: held as long as the key is down */
// Whether letters pressed on `t` belong to it. A box or a slider has no use for them. A list jumps to an entry with
// them, but not next to the piano, where they are its keys.
const takesLetters = t => t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' && !t.closest?.('#piano, #p41') || t.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'file'].includes(t.type);
const OCTAVES = 2, // how far the letters move from middle C, down and up, and the piano with them
    typedDown = new Map(); // the note each letter started, because the octave may change before it is up
let typedOctave = 0;
function moveOctave(by) {
    typedOctave = Math.max(-OCTAVES, Math.min(OCTAVES, typedOctave + by));
    const low = TYPED.KeyA + 12 * typedOctave;
    $('typedRange').textContent = pitch(low) + ' to ' + pitch(low + 12);
    $('octaveDown').disabled = typedOctave === -OCTAVES;
    $('octaveUp').disabled = typedOctave === OCTAVES;
    // The piano moves with the letters, and shows which key each letter plays.
    placeKeys(48 + 12 * typedOctave);
    const letterOf = new Map(Object.entries(TYPED).map(([code, p]) => [String(p + 12 * typedOctave), code.slice(3)]));
    for (const key of $('keys').children) key.typed.textContent = letterOf.get(key.dataset.note) ?? '';
    showPlayable()
}
$('octaveDown').onclick = () => moveOctave(-1);
$('octaveUp').onclick = () => moveOctave(1);
moveOctave(0);
window.addEventListener('keydown', e => {
    const step = { KeyZ: -1, KeyX: 1 }[e.code];
    if (!TYPED[e.code] && !step || view !== 'music' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (takesLetters(e.target) || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    if (step) return moveOctave(step);
    const note = TYPED[e.code] + 12 * typedOctave;
    typedDown.set(e.code, note);
    holdKey(note)
});
window.addEventListener('keyup', e => {
    // A Mac does not say that a letter is up while Command is down.
    if (e.key === 'Meta') {
        for (const p of new Set(typedDown.values())) letKey(p);
        return typedDown.clear()
    }
    const note = typedDown.get(e.code);
    typedDown.delete(e.code);
    // Two letters can hold one note, when the octave changed between them.
    if (note && ![...typedDown.values()].includes(note)) letKey(note)
});
// Leaving the page as well, or a connected instrument would go on sounding.
for (const type of ['blur', 'pagehide']) window.addEventListener(type, () => {
    typedDown.clear();
    [...held.keys()].forEach(letKey)
});
// Clicking or tapping a key holds it too. A screen reader sends only the click.
// Every finger holds a key of its own.
const pressed = new Map();
function lift({ pointerId }) {
    if (pressed.has(pointerId)) letKey(pressed.get(pointerId));
    pressed.delete(pointerId)
}
$('keys').addEventListener('pointerdown', e => {
    const n = e.target.dataset?.note;
    if (!n || e.button) return;
    // The page may have missed the end of the last press, as when a menu opened over it.
    lift(e);
    pressed.set(e.pointerId, +n);
    holdKey(+n)
});
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, lift);
// A menu or another window may take the release. The mouse then comes back with no button down.
window.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' && buttonUp(e)) lift(e)
});

/* a MIDI keyboard */
// Which keyboard holds which key, because one that is pulled out never says that its keys are up.
const midiHeld = new Map();
function hearMidi({ data }, input) {
    const [status, p, strength] = data,
        kind = status & 0xf0;
    if (kind === 0x90 && strength) {
        // Some ports return what is sent to them. It sounds already.
        if (isReturned(data) || [...held.values()].some(h => h.off && h.note === p)) return;
        midiHeld.set(p, input.id);
        holdKey(p, Math.max(.15, strength / 127), true)
    } else if ((kind === 0x80 || kind === 0x90) && midiHeld.get(p) === input.id) {
        midiHeld.delete(p);
        letKey(p)
    }
}
function listMidiInputs() {
    const inputs = [...midiAccess.inputs.values()];
    for (const i of inputs) i.onmidimessage = e => hearMidi(e, i);
    for (const [p, from] of midiHeld)
        if (!inputs.some(i => i.id === from)) {
            midiHeld.delete(p);
            letKey(p)
        }
    $('takeStatus').textContent = inputs.length ? 'Listening to ' + inputs.map(i => i.name).join(', ') + '. Play a key to test it.' : 'No MIDI keyboard found. Plug one in and it will be picked up.'
}
$('midiIn').onclick = async () => {
    if (!navigator.requestMIDIAccess) return $('takeStatus').textContent = 'This browser has no Web MIDI support. Try Chrome, Edge or Firefox, or use the keys of your computer.';
    try {
        await openMidi();
        midiHears = true;
        listMidiInputs()
    } catch {
        $('takeStatus').textContent = 'MIDI access was not allowed. Change the site permission and try again.'
    }
};
