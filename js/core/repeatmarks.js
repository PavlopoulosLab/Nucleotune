'use strict';
// Repeats of a row, as copies with their places: exact copies side by side, and stretches that come back further on.
(() => {
    const SS = globalThis.SS ||= {},
        // The longest row whose stretches are compared with all others of the same row.
        LONGEST = 3000;
    SS.REPEAT_LONGEST = LONGEST;

    // Whether a text is a shorter one written several times: it then shows up inside its own double.
    const isRepeat = s => (s + s).indexOf(s, 1) < s.length;

    // Exact copies side by side, of units of 1 to 20 letters: { from, to, unit, count, word }, in letters from 0.
    // At least `copies` of them, and `size` letters in all.
    SS.tandemRepeats = (s, { size, copies }) => {
        const runs = [],
            out = [];
        for (let i = 0; i < s.length; i++) {
            for (let k = 1; k <= 20 && i + k * copies <= s.length; k++) {
                if (i && s[i - 1] === s[i + k - 1]) continue;
                let end = i + k;
                while (end < s.length && s[end] === s[end - k]) end++;
                const count = Math.floor((end - i) / k);
                // Every unit length is tried, because a short run may begin inside the unit of a longer repeat. A unit
                // that is itself a repeat was found before, and so was a longer repeat around this one.
                if (count < copies || count * k < size || isRepeat(s.slice(i, i + k))) continue;
                runs.push([i, i + k * count, k, count])
            }
        }
        let reached = 0;
        for (const [i, stop, k, count] of runs.sort((a, b) => a[0] - b[0] || b[1] - a[1])) {
            if (stop <= reached) continue;
            reached = stop;
            out.push({ from: i, to: stop - 1, unit: k, count, word: s.slice(i, i + k) })
        }
        return out
    };

    // The repeats of a row with gaps: { letters, copies, word, same }. `letters` holds the first and last letter of each
    // copy, `copies` its columns, `word` the unit of an exact repeat, and `same` the share of equal letters.
    // Side by side: three copies or more over 8 residues or 12 bases. Further on: the windows and cutoffs of SS.repeats.
    SS.rowRepeats = (seq, kind, apart = true) => {
        const at = [];
        for (let i = 0; i < seq.length; i++) if (!SS.isGap(seq[i])) at.push(i);
        const s = at.map(i => seq[i]).join(''),
            protein = kind === 'Protein',
            list = SS.tandemRepeats(s, { size: protein ? 8 : 12, copies: 3 })
                // A run of letters that were not read is no repeat.
                .filter(r => [...r.word].every(x => SS.isKnown(x, kind)))
                .map(r => ({ word: r.word, same: 1, letters: Array.from({ length: r.count }, (_, k) => [r.from + k * r.unit, r.from + (k + 1) * r.unit - 1]) }));
        if (apart && s.length <= LONGEST) {
            const covered = new Uint8Array(s.length),
                cover = letters => letters.forEach(([a, b]) => covered.fill(1, a, b + 1)),
                free = (a, b) => covered.slice(a, b + 1).reduce((n, x) => n + !x, 0) > (b - a + 1) / 2;
            list.forEach(r => cover(r.letters));
            for (const r of SS.repeats(s, protein ? 12 : 24, protein ? .6 : .8, 30, kind)) {
                const size = r.to - r.from + 1,
                    lag = r.again - r.from;
                // A run of one letter with a few others in it has no copies to tell apart.
                if (lag < 2) continue;
                const
                    // A stretch that overlaps itself is several copies side by side, as long as the step between them.
                    long = Math.min(size, lag),
                    letters = Array.from({ length: Math.floor((r.again + size - r.from) / lag) + (lag > size ? 1 : 0) }, (_, k) => [r.from + k * lag, r.from + k * lag + long - 1]).filter(([, b]) => b < s.length);
                if (letters.length < 2 || !letters.slice(1).some(([a, b]) => free(a, b)) || [...s.slice(r.from, r.from + long)].filter(x => SS.isKnown(x, kind)).length * 2 < long) continue;
                cover(letters);
                list.push({ word: '', same: r.same, letters })
            }
        }
        return list.sort((a, b) => a.letters[0][0] - b.letters[0][0]).map(r => ({ ...r, copies: r.letters.map(([a, b]) => ({ from: at[a], to: at[b] })) }))
    };

    // What each column belongs to: { repeat, copy, first }, or null. Where two repeats overlap, an exact one has the column
    // before one with differences, and then the first. `first` is the first column that a copy has.
    SS.repeatColumns = (repeats, length) => {
        const out = Array(length).fill(null);
        for (const exact of [true, false]) repeats.forEach((r, repeat) => {
            if (!!r.word === exact) r.copies.forEach(({ from, to }, copy) => {
                let first = true;
                for (let i = from; i <= to; i++) if (!out[i]) {
                    out[i] = { repeat, copy, first };
                    first = false
                }
            })
        });
        return out
    };

    // Two stretches of a row, letter against letter: { a, b, i, j, differ }, with the column of each letter.
    SS.copyPairs = (seq, [a0, a1], [b0, b1]) => {
        const at = [];
        for (let i = 0; i < seq.length; i++) if (!SS.isGap(seq[i])) at.push(i);
        return Array.from({ length: Math.min(a1 - a0, b1 - b0) + 1 }, (_, k) => {
            const i = at[a0 + k],
                j = at[b0 + k];
            return { a: seq[i], b: seq[j], i, j, differ: seq[i] !== seq[j] }
        })
    }
})();
