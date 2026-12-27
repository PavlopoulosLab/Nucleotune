'use strict';
// Live MIDI output, so the sequence can drive a synthesizer or music software.
let midiAccess = null,
    midiPort = null,
    // The chosen instrument, once it has gone away.
    midiLost = null;
const midiChannels = new Map(),
    // When each note was last begun on the instrument, by its bytes, to know it again when a port returns it.
    midiBegun = new Map(),
    RETURN_MS = 250; // how late it may come back
// Notes of the piece that have not ended on the instrument yet: how to end them, and from when to when they sound.
let midiSounding = [];
// Until when a note that was stopped still plays out, by its note off, because what is sent cannot be taken back.
const midiFree = new Map(),
    OFF_AHEAD = 50; // ms. Less than the pause before music that starts again, so that no old end falls into a new note.
// Whether a note had to be left out, because all channels were sounding.
let midiFull = false;

function loseMidi() {
    midiLost = midiPort;
    midiPort = null;
    midiChannels.clear();
    midiSounding = [];
    midiFull = false;
    sayMidi()
}
function sayMidi() {
    $('midiStatus').textContent = midiPort ? 'Sending notes to ' + midiPort.name + '.' + (midiFull ? ' MIDI has room for 15 instruments and the drums at the same time, so some notes are left out.' : '') : midiLost ? midiLost.name + ' is no longer connected. Plug it in again or choose another instrument.' : ''
}
// An instrument that was unplugged may refuse to be sent to. Returns whether it all went out.
function midiSend(list) {
    try {
        for (const [bytes, when] of list) {
            // Before it goes out, because it may be back before the next line.
            if (bytes[0] >> 4 === 9) midiBegun.set(bytes.join(), when ?? performance.now());
            midiPort.send(bytes, when)
        }
        return true
    } catch {
        loseMidi();
        return false
    }
}

// Whether a message is only one of the app's own notes coming back.
const isReturned = data => performance.now() < midiBegun.get(data.join()) + RETURN_MS;

// The bytes for a note, or null if every channel still has a note to end.
function liveBytes(event) {
    const now = performance.now(),
        busy = channel => midiSounding.some(n => (n.off[0] & 15) === channel && n.end > now) ||
            [...held.values()].some(h => h.port === midiPort && (h.off[0] & 15) === channel) ||
            [...midiFree].some(([off, until]) => (parseInt(off) & 15) === channel && until >= now),
        message = SS.midiMessages(event, voices, midiChannels, busy);
    if (!message && !midiFull) {
        midiFull = true;
        sayMidi()
    }
    return message
}

// Which instrument a channel is goes out at once, because the notes of a chord are not sent in the order they sound.
const atTime = (on, when) => on.map(bytes => [bytes, bytes[0] >> 4 === 12 ? undefined : when]);

// Returns false when the listener asked for the built-in synth to stay quiet.
function sendMidi(event, at) {
    if (!midiPort) return;
    const now = performance.now(),
        // Only the musician view has this box, so only there does it count.
        alone = view === 'music' && $('midiOnly').checked;
    let when = now + Math.max(0, at - ctx.currentTime) * 1000,
        end = when + event.l * 1000;
    const message = liveBytes({ ...event, p: midiNote(event) });
    if (!message) return alone ? false : undefined;
    const free = midiFree.get(message.off.join());
    // The end of a stopped note would cut this one, so this one begins after it, or ends before it if that keeps more.
    if (when <= free) free - when < end - free ? when = free + 1 : end = Math.min(end, free - 1);
    // An instrument has one voice for each pitch, and the first end it hears stops it. So a note that still sounds ends
    // just before it is struck again, and the last one lasts as long as the longest of them would have.
    const same = midiSounding.filter(n => !n.sent && n.when <= end && n.end > when && n.off.join() === message.off.join()),
        longest = Math.max(end, ...same.map(n => n.end));
    let next = null;
    for (const n of same) {
        // The notes of a column are not sent in the order they sound, so one that begins later may be here already.
        if (n.when > when + 1) {
            if (!next || n.when < next.when) next = n;
            continue
        }
        n.sent = true;
        n.end = when - 1;
        if (n.when < n.end && !midiSend([[n.off, n.end]])) return
    }
    if (next) {
        end = next.when - 1;
        const last = same.reduce((a, b) => b.when > a.when ? b : a);
        if (longest > last.end) {
            midiSounding = midiSounding.filter(n => n !== last);
            endLater({ ...last, end: longest })
        }
    } else end = longest;
    if (!midiSend(atTime(message.on, when))) return;
    midiSounding = midiSounding.filter(n => !n.sent || n.end > now);
    endLater({ off: message.off, when, end });
    if (alone) return false
}
function endLater(note) {
    midiSounding.push(note);
    setTimeout(() => endMidi(note), note.end - performance.now() - OFF_AHEAD)
}

// The end is sent late, because the music may stop or jump before it.
function endMidi(note) {
    if (note.sent || !midiSounding.includes(note)) return;
    note.sent = true;
    midiSend([[note.off, note.end]])
}

// From when on a key can be struck or let go without a stopped note getting in its way.
const midiClear = off => Math.max(performance.now(), (midiFree.get(off.join()) ?? 0) + 1);

// Ends the notes of the piece, and only those, because a key that is held goes on sounding.
function midiQuiet() {
    if (!midiPort) return;
    const now = performance.now(),
        keys = [...held.values()].filter(h => h.port === midiPort).map(h => h.off.join()),
        ends = [];
    for (const { off, when, end, sent } of midiSounding) {
        if (sent && end <= now) continue;
        const key = off.join(),
            // A note that was sent ahead ends as soon as it begins.
            early = Math.max(now, when + 1);
        midiFree.set(key, Math.max(midiFree.get(key) ?? 0, early, sent ? end : 0));
        if (!keys.includes(key)) ends.push([off, early])
    }
    midiSounding = [];
    if (midiFull) {
        midiFull = false;
        sayMidi()
    }
    midiSend(ends)
}

function chooseMidiPort() {
    const next = midiAccess.outputs.get($('midiOut').value) || null;
    // A port also reports a change when it opens, at the first note, and when something else is plugged in.
    if (next && next === midiPort) return sayMidi();
    midiQuiet();
    // The instrument that is left would never hear that a held key is up.
    if (midiPort) midiSend(Array.from({ length: 16 }, (_, ch) => [[0xb0 + ch, 123, 0]]));
    midiChannels.clear();
    midiPort = next;
    if (midiPort) midiLost = null;
    sayMidi()
}

function listMidiPorts() {
    if (midiPort && !midiAccess.outputs.has(midiPort.id)) loseMidi();
    const ports = [...midiAccess.outputs.values()],
        mine = midiPort ?? midiLost;
    $('midiOut').replaceChildren(...ports.map(p => new Option(p.name, p.id)));
    // One that went away is chosen again when it comes back, and no other takes its place unasked.
    if (mine) $('midiOut').value = mine.id;
    $('midiOut').hidden = $('midiOnlyLabel').hidden = !ports.length;
    chooseMidiPort();
    if (!ports.length && !midiLost) $('midiStatus').textContent = 'No MIDI output found. Connect a device or a virtual port.'
}

// Which of the two buttons were pressed. They share one access, or every key would be heard twice.
let midiHears = false,
    midiPlays = false;
async function openMidi() {
    const access = midiAccess ?? await navigator.requestMIDIAccess();
    // The other button may have been faster.
    midiAccess ??= access;
    midiAccess.onstatechange = () => {
        if (midiHears) listMidiInputs();
        if (midiPlays) listMidiPorts()
    }
}
$('midiConnect').onclick = async () => {
    if (!navigator.requestMIDIAccess) return $('midiStatus').textContent = 'This browser has no Web MIDI support. Try Chrome, Edge or Firefox.';
    try {
        await openMidi();
        midiPlays = true;
        listMidiPorts()
    } catch {
        $('midiStatus').textContent = 'MIDI access was not allowed. Change the site permission and try again.'
    }
};
$('midiOut').onchange = chooseMidiPort;
noteListeners.push(sendMidi);
silenceListeners.push(midiQuiet);
window.addEventListener('pagehide', midiQuiet);
