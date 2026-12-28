'use strict';
// Two pianos of three octaves and a C, key over key. The upper one shows what the sequence plays and cannot be pressed.
// The lower one is played, and shows the keys that are held. They start at C3. The octave buttons move both, so that
// the letter keys always play the second octave.
let KEY_LOW = 48,
    KEY_HIGH = 84;
const
    TYPED = {
        KeyA: 60, KeyW: 61, KeyS: 62, KeyE: 63, KeyD: 64, KeyF: 65, KeyT: 66,
        KeyG: 67, KeyY: 68, KeyH: 69, KeyU: 70, KeyJ: 71, KeyK: 72
    };
const keyTimers = new Set(),
    // Keys that are down: { note, … } for each.
    held = new Map();
const isBlack = n => [1, 3, 6, 8, 10].includes(n % 12);
// Notes outside the drawn range light the same note name inside it.
const onBoard = p => {
    while (p < KEY_LOW) p += 12;
    while (p > KEY_HIGH) p -= 12;
    return p
};

(() => {
    const whites = [];
    for (let n = KEY_LOW; n <= KEY_HIGH; n++)
        if (!isBlack(n)) whites.push(n);
    const step = 100 / whites.length,
        part = (key, name) => {
            const span = document.createElement('span');
            span.className = name;
            key.append(span);
            return span
        };
    let seen = 0;
    for (let n = KEY_LOW; n <= KEY_HIGH; n++) {
        const black = isBlack(n);
        for (const id of ['hearKeys', 'keys']) {
            const key = document.createElement(id === 'keys' ? 'button' : 'span');
            key.className = black ? 'black' : 'white';
            key.at = n - KEY_LOW;
            key.style.left = (black ? seen * step - step * .31 : seen * step) + '%';
            key.style.width = (black ? step * .62 : step) + '%';
            if (id === 'keys') {
                // Every key shows its note, the Cs with their octave. Above it, the letter of the computer keyboard that plays it.
                key.typed = part(key, 'keyType');
                // Pointer presses are held in perform.js. A click without one comes from a keyboard or a screen reader.
                key.onclick = e => {
                    if (!e?.detail) playKey(+key.dataset.note)
                }
            }
            key.named = part(key, 'keyName');
            $(id).append(key)
        }
        if (!black) seen++
    }
    placeKeys(KEY_LOW)
})();

// Moves the pianos to start at `low`, a C. Every key shows its note, the Cs with their octave.
function placeKeys(low) {
    KEY_LOW = low;
    KEY_HIGH = low + 36;
    for (const id of ['hearKeys', 'keys'])
        for (const key of $(id).children) {
            const n = low + key.at;
            key.named.textContent = n % 12 ? names[n % 12] : pitch(n);
            key.classList.remove('lit');
            if (id === 'hearKeys') continue;
            key.dataset.note = String(n);
            key.setAttribute('aria-label', pitch(n))
        }
    showHeld()
}

const keyOf = (id, p) => $(id).children[onBoard(p) - KEY_LOW];
// The notes of the keys that are held now, on the lower piano.
function showHeld() {
    const down = new Set([...held.values()].map(h => keyOf('keys', h.note)));
    for (const key of $('keys').children) key.classList.toggle('lit', down.has(key))
}

// A note of the sequence, on the upper piano.
function light(p, delay, length) {
    const after = (ms, f) => {
        const t = setTimeout(() => {
            keyTimers.delete(t);
            f()
        }, ms);
        keyTimers.add(t)
    };
    after(delay, () => {
        // The pianos may have moved since the note was planned.
        const key = keyOf('hearKeys', p);
        key.classList.add('lit');
        after(length, () => key.classList.remove('lit'))
    })
}

// A press without an end, so the key goes up again by itself.
async function playKey(p) {
    await holdKey(p);
    const entry = held.get(p);
    setTimeout(() => {
        if (held.get(p) === entry) letKey(p)
    }, 600)
}

noteListeners.push((e, at) => {
    if (e.sound !== 'Drums') light(e.p, Math.max(0, at - ctx.currentTime) * 1000, Math.min(e.l, 2) * 900)
});
silenceListeners.push(() => {
    keyTimers.forEach(clearTimeout);
    keyTimers.clear();
    $('hearKeys').querySelectorAll('.lit').forEach(k => k.classList.remove('lit'))
});
