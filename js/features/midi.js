'use strict';
// Live MIDI output, so the sequence can drive a synthesiser or music software.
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

function loseMidi() {
    midiLost = midiPort;
    midiPort = null;
    midiChannels.clear();
    midiSounding = [];
    sayMidi()
}
function sayMidi() {
    $('midiStatus').textContent = midiPort ? 'Sending notes to ' + midiPort.name + '.' : midiLost ? midiLost.name + ' is no longer connected. Plug it in again or choose another instrument.' : ''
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

// Returns false when the listener asked for the built-in synth to stay quiet.
function sendMidi(event, at) {
    if (!midiPort) return;
    const message = SS.midiMessages(event, voices, midiChannels);
    if (!message) return;
    const when = performance.now() + Math.max(0, at - ctx.currentTime) * 1000,
        end = when + event.l * 1000;
    if (!midiSend([...message.on.map(bytes => [bytes, when]), [message.off, end]])) return;
    midiSounding = midiSounding.filter(n => n.end > performance.now());
    midiSounding.push({ off: message.off, when, end });
    // Only the musician view has this box, so only there does it count.
    if (view === 'music' && $('midiOnly').checked) return false
}

// Ends the notes of the piece, and only those, because a key that is held goes on sounding.
function midiQuiet() {
    if (!midiPort) return;
    const now = performance.now(),
        keys = [...held.values()].map(h => h.off?.join());
    // A note that was sent ahead cannot be taken back, so it ends as soon as it begins.
    midiSend(midiSounding.filter(n => n.end > now && !keys.includes(n.off.join())).map(n => [n.off, Math.max(now, n.when + 1)]));
    midiSounding = []
}

function chooseMidiPort() {
    const next = midiAccess.outputs.get($('midiOut').value) || null;
    midiQuiet();
    // The instrument that is left would never hear that a held key is up.
    if (midiPort && next?.id !== midiPort.id) midiSend(Array.from({ length: 16 }, (_, ch) => [[0xb0 + ch, 123, 0]]));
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

$('midiConnect').onclick = async () => {
    if (!navigator.requestMIDIAccess) return $('midiStatus').textContent = 'This browser has no Web MIDI support. Try Chrome, Edge or Firefox.';
    try {
        midiAccess = await navigator.requestMIDIAccess();
        midiAccess.onstatechange = listMidiPorts;
        listMidiPorts()
    } catch {
        $('midiStatus').textContent = 'MIDI access was not allowed. Change the site permission and try again.'
    }
};
$('midiOut').onchange = chooseMidiPort;
noteListeners.push(sendMidi);
silenceListeners.push(midiQuiet);
