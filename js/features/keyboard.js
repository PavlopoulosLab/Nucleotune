'use strict';
// A three octave piano that can be played, and lights up with the sequence.
const KEY_LOW = 48,
    KEY_HIGH = 83,
    TYPED = {
        KeyA: 60, KeyW: 61, KeyS: 62, KeyE: 63, KeyD: 64, KeyF: 65, KeyT: 66,
        KeyG: 67, KeyY: 68, KeyH: 69, KeyU: 70, KeyJ: 71, KeyK: 72
    };
const keyTimers = new Set();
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
    const step = 100 / whites.length;
    let seen = 0;
    for (let n = KEY_LOW; n <= KEY_HIGH; n++) {
        const b = document.createElement('button'),
            black = isBlack(n);
        b.className = black ? 'black' : 'white';
        b.dataset.note = n;
        b.setAttribute('aria-label', pitch(n));
        b.style.left = (black ? seen * step - step * .31 : seen * step) + '%';
        b.style.width = (black ? step * .62 : step) + '%';
        if (n % 12 === 0) b.textContent = pitch(n);
        // Pointer presses are held in perform.js. A click without one comes from a keyboard or a screen reader.
        b.onclick = e => {
            if (!e?.detail) playKey(n)
        };
        $('keys').append(b);
        if (!black) seen++
    }
})();

function light(p, delay, length) {
    const key = $('keys').querySelector('[data-note="' + onBoard(p) + '"]');
    const after = (ms, f) => {
        const t = setTimeout(() => {
            keyTimers.delete(t);
            f()
        }, ms);
        keyTimers.add(t)
    };
    after(delay, () => key.classList.add('lit'));
    after(delay + length, () => key.classList.remove('lit'))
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
    $('keys').querySelectorAll('.lit').forEach(k => k.classList.remove('lit'))
});
