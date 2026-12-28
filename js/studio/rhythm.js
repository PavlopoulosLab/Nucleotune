'use strict';
// Plays the rhythms of js/data/rhythms.js. js/studio/music.js asks for each column of a bar.
const TOUCH = { X: 1.25, x: 1, o: .55 },
    // How loud each drum is by itself.
    DRUM_TOUCH = { 36: 1.05, 37: .6, 38: .72, 42: .3, 45: .62, 46: .32, 49: .42, 52: .42, 53: .32 };

// How much a step counts when a column holds several of them.
const weight = c => ({ X: 3, o: 1, '.': 0, '-': 0 })[c] ?? 2;

// The notes of the band in column `s` of the `perBar` columns of a bar: { part, p, steps, v }, with their length in steps.
// `chord` holds the three notes of the bar and `next` the first of the bar after it. `quarters` is the length of a bar in quarter notes.
function rhythmNotes(rhythm, { bar, s, perBar, quarters, chord, next }) {
    const out = [],
        total = quarters * rhythm.steps,
        wide = total / perBar,
        // Each step belongs to one column, so that no player falls silent in long columns. In triplets, a step
        // that lies between two columns waits for the later one, as in a shuffle.
        columnOf = k => wide < 1 ? Math.ceil(k / wide - 1e-6) : Math.floor(k / wide + 1e-6),
        mine = [];
    for (let k = Math.max(0, Math.floor((s - 1) * wide)); k < total && columnOf(k) <= s; k++)
        if (columnOf(k) === s) mine.push(k);
    if (!mine.length) return out;
    // The strongest stroke within the column, or the first of several.
    const read = pattern => {
        const bars = pattern.split('|'),
            row = bars[bar % bars.length],
            k = mine.reduce((a, b) => weight(row[b % row.length]) > weight(row[a % row.length]) ? b : a),
            at = k % row.length,
            held = /^-*/.exec(row.slice(at + 1))[0].length;
        return [row[at], Math.min(1 + held, total - k)]
    };
    const up = 12 * (rhythm.up ?? 0),
        [struck, long] = read(rhythm.chords),
        [root, third, fifth] = chord.map(p => p + up),
        single = { 1: root, 2: third, 3: fifth, 4: root + 12 }[struck];
    if (single) out.push({ part: 0, p: single, steps: long, v: 1.2 });
    else if (struck === 'p') for (const p of [root - 12, fifth - 12, root]) out.push({ part: 0, p, steps: long, v: 1 });
    else if (TOUCH[struck]) for (const p of chord.map(p => p + up)) out.push({ part: 0, p, steps: long, v: TOUCH[struck] });
    const [low, lasts] = read(rhythm.bass);
    // An octave below the chords or lower. A bass that jumps an octave starts deeper, so that it never lands among them.
    const deep = (p, top) => {
            for (p -= 12; p > top;) p -= 12;
            return p
        },
        first = deep(chord[0], rhythm.bass.includes('8') ? 45 : 50),
        p = { 1: first, 3: deep(chord[1], 50), 5: deep(chord[2], 50), 8: first + 12, n: deep(next, 50) }[low];
    if (p) out.push({ part: 1, p, steps: lasts, v: 1 });
    for (const [drum, pattern] of Object.entries(rhythm.drums)) {
        const [hit] = read(pattern);
        if (TOUCH[hit]) out.push({ part: 2, p: +drum, v: TOUCH[hit] * DRUM_TOUCH[drum] })
    }
    return out
}
