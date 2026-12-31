'use strict';
// From music back to letters: reads note names and finds the letter each note stands for.
// Nothing here touches the page.
(() => {
    const SS = globalThis.SS ||= {},
        STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

    // Note names to MIDI numbers, middle C as C4 (60). Anything that is not a note of MIDI, 0 to 127, is skipped.
    SS.readNotes = text => Array.from(String(text).matchAll(/([A-Ga-g])(##|♯♯|bb|♭♭|[#b♯♭]?)(-?\d{1,2})?/g)).flatMap(m => {
        const before = String(text).slice(0, m.index),
            after = String(text).slice(m.index + m[0].length);
        // Only whole words count, so a letter inside a word is not a note.
        if (/[A-Za-z0-9#]$/.test(before) || /^[A-Za-z0-9#♯♭]/.test(after)) return [];
        const step = STEP[m[1].toUpperCase()] + ({ '#': 1, '♯': 1, b: -1, '♭': -1, '##': 2, '♯♯': 2, bb: -2, '♭♭': -2 }[m[2]] ?? 0),
            octave = m[3] === undefined ? 4 : +m[3],
            p = step + 12 * (octave + 1);
        return p >= 0 && p <= 127 ? [p] : []
    });

    // The letter whose note is nearest, counted inside the octave, so the same tune in any octave gives
    // the same sequence. Letters that rest have no note and are never produced.
    SS.lettersFromNotes = (notes, map) => {
        const pairs = Object.entries(map).filter(([, p]) => p >= 0);
        if (!pairs.length) return '';
        return notes.map(p => {
            let best = '',
                near = Infinity;
            for (const [x, q] of pairs) {
                const d = Math.abs(((p - q) % 12 + 18) % 12 - 6);
                if (d < near) {
                    near = d;
                    best = x
                }
            }
            return best
        }).join('')
    };

    /* Music to sequence. Four ways to write notes as letters, and the way back for each. Times are in quarter notes. */
    SS.TUNE_LETTERS = { DNA: 'ACGT', RNA: 'ACGU', Protein: 'ACDEFGHIKLMNPQRSTVWY' };
    SS.TUNE_WAYS = ['Nearest note, any octave', 'Nearest note, octave counted', 'Steps of the melody', 'Code that keeps every note'];
    SS.TUNE_VOICES = ['Highest note', 'Lowest note', 'Every note in turn'];

    // One melody out of notes that may sound together.
    SS.oneVoice = (notes, voice) => {
        const sorted = [...notes].sort((a, b) => a.at - b.at || a.p - b.p);
        if (voice === SS.TUNE_VOICES[2]) return sorted;
        const out = [];
        for (const n of sorted) {
            const last = out.at(-1);
            if (last && n.at - last.at < 1 / 24) {
                if (voice === SS.TUNE_VOICES[0] ? n.p > last.p : n.p < last.p) out[out.length - 1] = n
            } else out.push(n)
        }
        return out
    };
    const nearest = (p, map, octaves) => {
            let best = '',
                near = Infinity;
            for (const [x, q] of Object.entries(map)) if (q >= 0) {
                const d = octaves ? Math.abs(p - q) : Math.abs(((p - q) % 12 + 18) % 12 - 6);
                if (d < near) {
                    near = d;
                    best = x
                }
            }
            return best
        },
        // Steps of the melody, down to up, spread over the letters: from a fourth down to a fourth up with four letters,
        // and from nine semitones down to ten up, one letter for each, with twenty.
        STEPS = { 4: [-4, -1, 1, 4], 20: Array.from({ length: 20 }, (_, i) => i - 9) },
        stepLetter = (d, letters) => letters[STEPS[letters.length].reduce((best, s, i, all) => Math.abs(s - d) < Math.abs(all[best] - d) ? i : best, 0)],
        // The code: for each note its pitch, the time since the note before it, and its length, as numbers in base 4 or
        // 20. Times are counted in twelfths of a quarter note, which holds sixteenths and triplets.
        TICKS = 12,
        digits = n => n === 4 ? [4, 5, 5] : [2, 3, 3],
        write = (x, count, letters) => {
            let out = '';
            for (let i = 0; i < count; i++, x = Math.floor(x / letters.length)) out = letters[x % letters.length] + out;
            return out
        };

    // Letters for the notes of one track. `grid` writes one letter for each step of that length, a gap for silence.
    // The code stops before `room` letters, at the end of a note.
    SS.lettersFromTrack = (notes, { way, letters, map, grid = 0, from = 0, steps = 0, room = Infinity }) => {
        const [any, octave, melody, code] = SS.TUNE_WAYS;
        if (way === code) {
            const [a, b, c] = digits(letters.length),
                most = Math.min(1023, letters.length ** b - 1);
            const out = [];
            let last = 0,
                size = 0;
            for (const n of notes) {
                const wait = Math.max(0, Math.round((n.at - from) * TICKS) - last),
                    // A longer wait than one number holds is spread over rests, which have a pitch that no note has.
                    rests = Math.max(0, Math.ceil(wait / most) - 1),
                    text = (write(128, a, letters) + write(most, b, letters) + write(1, c, letters)).repeat(rests) + write(n.p, a, letters) + write(wait - rests * most, b, letters) + write(Math.min(most, Math.max(1, Math.round(n.length * TICKS))), c, letters);
                size += text.length;
                if (size > room) break;
                out.push(text);
                last += wait
            }
            return out.join('')
        }
        if (way === melody) return notes.slice(1).map((n, i) => stepLetter(n.p - notes[i].p, letters)).join('');
        const own = Object.fromEntries(Object.entries(map).filter(([x]) => letters.includes(x))),
            letter = n => nearest(n.p, own, way === octave);
        if (!grid) return notes.map(letter).join('');
        const out = Array(steps).fill('-');
        for (const n of notes) {
            const first = Math.round((n.at - from) / grid),
                end = Math.max(first + 1, Math.round((n.at + n.length - from) / grid));
            for (let i = Math.max(0, first); i < Math.min(steps, end); i++) out[i] = letter(n)
        }
        return out.join('')
    };

    // The notes that the letters stand for. Without a grid every note lasts `each`.
    SS.trackFromLetters = (seq, { way, letters, map, grid = 0, from = 0, start = 60, each = .5 }) => {
        const [, , melody, code] = SS.TUNE_WAYS,
            out = [];
        if (way === code) {
            const sizes = digits(letters.length),
                whole = sizes.reduce((a, b) => a + b),
                read = s => Array.from(s).reduce((x, y) => x * letters.length + letters.indexOf(y), 0);
            let now = 0;
            for (let i = 0; i + whole <= seq.length; i += whole) {
                const [p, wait, length] = sizes.map((n, k) => read(seq.substr(i + sizes.slice(0, k).reduce((a, b) => a + b, 0), n)));
                now += wait;
                if (p < 128) out.push({ at: from + now / TICKS, length: length / TICKS, p })
            }
            return out
        }
        if (way === melody) {
            let p = start;
            return [p, ...Array.from(seq, x => p += STEPS[letters.length][letters.indexOf(x)])].map((p, i) => ({ at: from + i * each, length: each, p: Math.min(127, Math.max(0, p)) }))
        }
        if (!grid) return Array.from(seq, (x, i) => ({ at: from + i * each, length: each, p: map[x] }));
        for (let i = 0; i < seq.length; i++) {
            if (seq[i] === '-') continue;
            const last = out.at(-1);
            if (last?.x === seq[i] && last.end === i) last.end++;
            else out.push({ x: seq[i], i, end: i + 1 })
        }
        return out.map(n => ({ at: from + n.i * grid, length: (n.end - n.i) * grid, p: map[n.x] }))
    };

    // How much of a tune is left. Each note is compared with the one at its place, or, where the numbers of notes differ,
    // with the one that sounds in its middle.
    SS.compareTunes = (a, b) => {
        const same = a.length === b.length,
            pairs = a.map((n, i) => [n, same ? b[i] : b.find(m => m.at <= n.at + n.length / 2 && m.at + m.length > n.at + n.length / 2)]),
            share = f => a.length ? pairs.filter(([n, m], i) => m && f(n, m, i)).length / a.length : 0,
            turn = (x, y) => Math.sign(y.p - x.p),
            steps = pairs.slice(1).map(([n, m], i) => [pairs[i], [n, m]]).filter(([[, m], [, k]]) => m && k);
        return {
            notes: a.length,
            back: b.length,
            pitch: share((n, m) => n.p === m.p),
            name: share((n, m) => (n.p - m.p) % 12 === 0),
            // The direction of each step of the melody: up, down or the same.
            contour: a.length > 1 ? steps.filter(([[n, m], [k, j]]) => turn(n, k) === turn(m, j)).length / (a.length - 1) : 0,
            rhythm: share((n, m) => Math.abs(n.at - m.at) <= 1 / 24 + 1e-9 && Math.abs(n.length - m.length) <= 1 / 24 + 1e-9)
        }
    }
})();
