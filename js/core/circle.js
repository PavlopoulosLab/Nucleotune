'use strict';
// The circle of fifths: the twelve notes in the order C G D A E B F# C# G# D# A# F and back to C.
// Neighbors on it share most of their key, and seven in a row are the notes of a major key.
(() => {
    const SS = globalThis.SS ||= {};

    // Steps on the circle between two notes, the short way round: 0 for the same note in any octave, 6 at most.
    SS.fifthsApart = (p, q) => {
        const steps = (Math.abs(p - q) * 7) % 12;
        return Math.min(steps, 12 - steps)
    };

    // The share of chord changes that go to a neighbor on the circle, in a loop of chord roots. Null when the chord never changes.
    SS.closeMoves = roots => {
        const moves = roots.map((p, i) => SS.fifthsApart(p, roots[(i + 1) % roots.length])).filter(Boolean);
        return moves.length ? moves.filter(x => x === 1).length / moves.length : null
    }
})();
