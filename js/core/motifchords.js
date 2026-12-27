'use strict';
// Chords from motifs. Every motif gets a short progression in a key of its own, and plays it wherever it occurs,
// as a theme comes back in film music: a motif can be heard returning before it is seen.
// Degrees count the steps of the scale from 0: I is 0, IV is 3, V is 4.
(() => {
    const SS = globalThis.SS ||= {};
    // The chords of the scale in the order of the circle of fifths, without the diminished one:
    // IV, I, V, ii, vi, iii. Side by side means a fifth apart, the closest of key relations.
    SS.MOTIF_RING = [3, 0, 4, 1, 5, 2];

    // Two motifs are alike when one lies inside the other, or when they are as long and differ in one letter.
    SS.motifLike = (a, b) => {
        a = a.toUpperCase();
        b = b.toUpperCase();
        if (a === b || a.includes(b) || b.includes(a)) return true;
        return a.length === b.length && [...a].filter((x, i) => x !== b[i]).length <= 1
    };

    // The home chord of each motif, strongest first. The first is at home. One like an earlier motif goes next to it
    // on the ring; one like none goes as far as it can from the chords taken.
    // avoid: degrees whose chord is diminished in the present scale, which never serve as a home.
    SS.motifHomes = (texts, avoid = [6]) => {
        const ring = SS.MOTIF_RING.filter(d => !avoid.includes(d)),
            home = Math.max(0, ring.indexOf(0)),
            at = [],
            taken = new Set,
            far = pos => Math.min(...[...taken].map(t => Math.abs(t - pos)));
        texts.forEach((text, k) => {
            let pos;
            if (!k) pos = home;
            else {
                const like = texts.slice(0, k).findIndex(t => SS.motifLike(t, text)),
                    free = ring.map((_, p) => p).filter(p => !taken.has(p));
                if (like >= 0) {
                    const near = [at[like] + 1, at[like] - 1].filter(p => p >= 0 && p < ring.length);
                    pos = near.find(p => !taken.has(p)) ?? near[0]
                } else pos = free.length ? free.reduce((a, b) => far(b) > far(a) ? b : a) : k % ring.length
            }
            at.push(pos);
            taken.add(pos)
        });
        return at.map(p => ring[p])
    };

    // The progression of a place n columns long, in the key of its home chord: four chords or more go home, to the
    // fourth and the fifth above it, and home again; two or three go from the fifth home; one stays home.
    // A diminished chord on the way is replaced by the chord a third above it, which shares two of its notes.
    SS.motifCadence = (home, n, avoid = [6]) => (n >= 4 ? [home, home + 3, home + 4, home] : n >= 2 ? [home + 4, home] : [home])
        .map(d => d % 7).map(d => avoid.includes(d) ? (d + 2) % 7 : d);

    // For every column inside a place of a motif: its degree, the motif and where in the place it lies.
    // The stronger motif, listed first, keeps the columns where two overlap.
    SS.motifChordMap = (motifs, homes, avoid = [6]) => {
        const map = new Map;
        motifs.forEach((m, k) => {
            for (const place of m.places) {
                const from = Math.min(...place.columns),
                    n = Math.max(...place.columns) - from + 1,
                    steps = SS.motifCadence(homes[k], n, avoid);
                for (let i = 0; i < n; i++)
                    if (!map.has(from + i)) map.set(from + i, { degree: steps[Math.min(steps.length - 1, Math.floor(i * steps.length / n))], motif: k })
            }
        });
        return map
    }
})();
