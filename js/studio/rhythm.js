'use strict';
// Plays the rhythms of js/data/rhythms.js. js/studio/music.js asks for each column of a bar.
const TOUCH = { X: 1.25, x: 1, o: .55 },
    // How loud each drum is by itself.
    DRUM_TOUCH = { 36: 1.05, 37: .6, 38: .72, 40: .7, 42: .3, 45: .62, 46: .32, 49: .42, 52: .42, 53: .32 };

// The notes of the band in column `s` of the `perBar` columns of a bar: { part, p, steps, v }, with their length in steps.
// `chord` holds the three notes of the bar and `next` the first of the bar after it. `quarters` is the length of a bar in quarter notes.
function rhythmNotes(rhythm, { bar, s, perBar, quarters, chord, next }) {
    const out = [],
        step = s / perBar * quarters * rhythm.steps,
        k = Math.round(step);
    // A column that falls between two steps, as triplets do, is left to the rows.
    if (Math.abs(step - k) > 1e-6) return out;
    const read = pattern => {
        const bars = pattern.split('|'),
            row = bars[bar % bars.length],
            at = k % row.length,
            held = /^-*/.exec(row.slice(at + 1))[0].length;
        return [row[at], Math.min(1 + held, quarters * rhythm.steps - k)]
    };
    const up = 12 * (rhythm.up ?? 0),
        [struck, long] = read(rhythm.chords),
        [root, third, fifth] = chord.map(p => p + up),
        single = { 1: root, 2: third, 3: fifth, 4: root + 12 }[struck];
    if (single) out.push({ part: 0, p: single, steps: long, v: 1.2 });
    else if (struck === 'p') for (const p of [root - 12, fifth - 12, root]) out.push({ part: 0, p, steps: long, v: 1 });
    else if (TOUCH[struck]) for (const p of [root, third, fifth]) out.push({ part: 0, p, steps: long, v: TOUCH[struck] });
    const [low, lasts] = read(rhythm.bass);
    let p = { 1: chord[0], 3: chord[1], 5: chord[2], 8: chord[0] + 12, n: next }[low];
    if (p) {
        // An octave below the chords, and never up among them.
        for (p -= 12; p > (low === '8' ? 57 : 50);) p -= 12;
        out.push({ part: 1, p, steps: lasts, v: 1 })
    }
    for (const [drum, pattern] of Object.entries(rhythm.drums)) {
        const [hit] = read(pattern);
        if (TOUCH[hit]) out.push({ part: 2, p: +drum, v: TOUCH[hit] * DRUM_TOUCH[drum] })
    }
    return out
}
