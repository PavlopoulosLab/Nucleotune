'use strict';
// Reading chords and song forms as musicians write them, and the steps of an arpeggio. No page, no sound.
globalThis.SS ??= {};
(() => {
    const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
        LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 },
        // What stands after the root, and its notes in half steps above the root.
        KINDS = {
            '': [0, 4, 7], maj: [0, 4, 7], m: [0, 3, 7], min: [0, 3, 7], dim: [0, 3, 6], aug: [0, 4, 8], '+': [0, 4, 8],
            7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], min7: [0, 3, 7, 10], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10],
            6: [0, 4, 7, 9], m6: [0, 3, 7, 9], sus2: [0, 2, 7], sus4: [0, 5, 7], sus: [0, 5, 7], 5: [0, 7, 12], '(b5)': [0, 4, 6], 'sus2(b5)': [0, 2, 6]
        },
        CHORD = /^([A-G])([#b]?)([^:]*)(?::(\d{1,2})(?:\/(\d))?)?$/,
        MOST = 64;

    function readChord(word) {
        const [, letter, sign, kind, whole, part] = CHORD.exec(word) ?? [],
            bars = whole === undefined ? 1 : +whole / +(part ?? 1);
        if (!letter || !Object.hasOwn(KINDS, kind) || !(bars > 0 && bars <= 16)) return null;
        return { name: letter + sign + kind, root: (LETTERS[letter] + (sign === '#') - (sign === 'b') + 12) % 12, steps: KINDS[kind], bars }
    }
    // 'Am F C G7:2' becomes four chords, the last of two bars. Bar lines and commas may stand between them.
    SS.readChords = text => {
        const chords = [],
            unread = [];
        for (const word of String(text).split(/[\s|,]+/).filter(Boolean)) {
            const chord = readChord(word);
            if (chord && chords.length < MOST) chords.push(chord);
            else unread.push(word)
        }
        return { chords, unread }
    };
    // The chord at a time in bars. The list begins again at its end.
    SS.chordAt = (chords, bar) => {
        let left = (bar + 1e-6) % chords.reduce((sum, c) => sum + c.bars, 0);
        return chords.find(c => (left -= c.bars) < 0) ?? chords.at(-1)
    };
    SS.moveChords = (text, by) => by % 12 === 0 ? text : text.replace(/[^\s|,]+/g, word => {
        const chord = readChord(word);
        return chord ? NAMES[((chord.root + by) % 12 + 12) % 12] + word.slice(/^[A-G][#b]?/.exec(word)[0].length) : word
    });

    // Always the same number from 0 up to 1 for the same input.
    const chance = n => {
        const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
        return x - Math.floor(x)
    };
    SS.ARP_PATTERNS = ['Up', 'Down', 'Up and down', 'Outside in', 'Low note between', 'Random', 'Your own steps'];
    // The note of step `k`, or null for a rest. Steps of one's own count the notes of the chord from 1, and go on an octave higher.
    SS.arpNote = (chord, k, { pattern, octaves = 1, steps = '', seed = 1 }) => {
        const notes = Array.from({ length: octaves }, (_, o) => chord.map(p => p + 12 * o)).flat(),
            n = notes.length,
            turn = Math.max(1, 2 * n - 2);
        switch (pattern) {
            case 'Down': return notes[n - 1 - k % n];
            case 'Up and down': return notes[k % turn < n ? k % turn : turn - k % turn];
            case 'Outside in': return k % n % 2 ? notes[n - 1 - (k % n - 1) / 2] : notes[k % n / 2];
            case 'Low note between': return k % 2 ? notes[1 + (k - 1) / 2 % (n - 1)] : notes[0];
            case 'Random': {
                let at = Math.floor(chance(seed) * n);
                for (let j = 1; j <= k; j++) at = (at + 1 + Math.floor(chance(seed + j * 7.3) * (n - 1))) % n;
                return notes[at]
            }
            case 'Your own steps': {
                const own = steps.match(/[1-9]|-/g) ?? ['1'],
                    step = own[k % own.length];
                return step === '-' ? null : chord[(step - 1) % chord.length] + 12 * Math.floor((step - 1) / chord.length)
            }
            default: return notes[k % n]
        }
    };
    // The steps that begin in column `s` of a bar of `perBar` columns with `count` steps, each with how late in the column.
    SS.arpSteps = (s, perBar, count) => {
        const out = [];
        for (let k = Math.max(0, Math.floor(s * count / perBar) - 1); k < count - 1e-9; k++) {
            const at = k * perBar / count,
                column = Math.floor(at + 1e-9);
            if (column > s) break;
            if (column === s) out.push({ k, late: Math.max(0, at - s) })
        }
        return out
    };

    /* the form of a song */
    SS.SONG_PARTS = ['Intro', 'Verse', 'Chorus', 'Bridge', 'Outro'];
    SS.readSong = text => {
        const parts = [],
            unread = [];
        for (const word of String(text).split(/[,;\n]+/).map(x => x.trim()).filter(Boolean)) {
            const [, name, bars] = /^([a-z]+)\s*(\d{1,3})?$/i.exec(word) ?? [],
                kind = SS.SONG_PARTS.find(k => k.toLowerCase() === name?.toLowerCase());
            if (kind && bars !== '0' && parts.length < MOST) parts.push({ kind, bars: Math.max(1, +(bars ?? 4)) });
            else unread.push(word)
        }
        return { parts, unread }
    };
    SS.writeSong = parts => parts.map(p => p.kind + ' ' + p.bars).join(', ');
    // The same sections in as many bars as there are, each as long as before in proportion, and one bar at least.
    SS.fitSong = (parts, bars) => {
        const kept = parts.slice(0, bars),
            all = kept.reduce((sum, p) => sum + p.bars, 0),
            free = bars - kept.length;
        let before = 0,
            given = 0;
        return kept.map(p => {
            before += p.bars;
            const upTo = Math.round(free * before / all),
                more = upTo - given;
            given = upTo;
            return { ...p, bars: 1 + more }
        })
    };
    // For every bar the section it is in: { kind, part, from }. The last section lasts to the end.
    SS.songBars = (parts, bars) => {
        const out = [];
        parts.forEach(({ kind, bars: long }, part) => {
            const from = out.length;
            while (out.length < bars && (part === parts.length - 1 || out.length < from + long)) out.push({ kind, part, from })
        });
        return out
    };
    // A form from how well the rows agree in each bar: choruses where they agree most, a bridge where they agree least.
    SS.suggestSong = (agreement, size = 4) => {
        const bars = agreement.length;
        if (bars < 5) return [{ kind: 'Verse', bars: Math.max(1, bars) }];
        const long = Math.min(size, Math.floor(bars / 5)),
            blocks = Math.floor(bars / long),
            mean = Array.from({ length: blocks - 2 }, (_, b) => agreement.slice((b + 1) * long, (b + 2) * long).reduce((a, x) => a + x, 0) / long),
            high = Math.max(...mean),
            low = Math.min(...mean),
            average = mean.reduce((a, x) => a + x, 0) / mean.length,
            even = high - low < .02,
            lowest = even || mean.length < 4 ? -1 : mean.lastIndexOf(low),
            kinds = ['Intro', ...mean.map((x, b) => even ? b % 2 ? 'Chorus' : 'Verse' : b === lowest ? 'Bridge' : x > average ? 'Chorus' : 'Verse'), 'Outro'],
            out = [];
        kinds.forEach((kind, b) => {
            const length = b === blocks - 1 ? bars - b * long : long;
            if (out.at(-1)?.kind === kind) out.at(-1).bars += length;
            else out.push({ kind, bars: length })
        });
        return out
    }
})();
