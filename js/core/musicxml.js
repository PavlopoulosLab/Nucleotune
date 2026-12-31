'use strict';
// Writes a score as MusicXML 4.0, which notation programs open.
(() => {
    const SS = globalThis.SS ||= {},
        DIVISIONS = 24, // parts of a quarter note: 3 is a thirty-second, 8 a third of a beat
        SHARP = ['C', 'C1', 'D', 'D1', 'E', 'F', 'F1', 'G', 'G1', 'A', 'A1', 'B'],
        FLAT = ['C', 'D-1', 'D', 'E-1', 'E', 'F', 'G-1', 'G', 'A-1', 'A', 'B-1', 'B'],
        // Length, name, dots, triplet.
        VALUES = [[96, 'whole', 0], [72, 'half', 1], [48, 'half', 0], [36, 'quarter', 1], [24, 'quarter', 0], [18, 'eighth', 1], [16, 'quarter', 0, true], [12, 'eighth', 0], [9, '16th', 1], [8, 'eighth', 0, true], [6, '16th', 0], [4, '16th', 0, true], [3, '32nd', 0], [2, '32nd', 0, true], [1, '64th', 0, true]],
        // Where each drum sits on a percussion staff, and its note head.
        DRUMS = { 36: ['F', 4, 'Bass drum'], 37: ['C', 5, 'Side stick', 'x'], 38: ['C', 5, 'Snare'], 40: ['C', 5, 'Snare'], 42: ['G', 5, 'Closed hi-hat', 'x'], 45: ['A', 4, 'Low tom'], 46: ['G', 5, 'Open hi-hat', 'x'], 49: ['A', 5, 'Crash cymbal', 'x'], 52: ['B', 5, 'Chinese cymbal', 'x'], 53: ['F', 5, 'Ride bell', 'x'] },
        esc = s => String(s).replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD]/g, '').replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x]);

    // Names the notes of a key: seven letters for its seven steps, so D Hijaz has E flat, F sharp and B flat.
    // `chords` are the seven steps its chords are built on. They may hold notes the key has not, such as B flat in D Dorian.
    SS.spellKey = (tonic, steps, chords = steps) => {
        const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'],
            natural = [0, 2, 4, 5, 7, 9, 11],
            named = (first, steps) => steps.map((s, i) => {
                const k = (first + i) % 7;
                return { k, p: (tonic + s) % 12, alter: (tonic + s - natural[k] + 18) % 12 - 6 }
            }),
            tries = natural.map((_, first) => named(first, steps)).filter(t => t.every(x => Math.abs(x.alter) < 2)),
            // Of two that are equally simple, the one that begins on a plain letter: B Lydian, not C flat Lydian.
            cost = t => t.reduce((sum, x) => sum + Math.abs(x.alter), Math.abs(t[0].alter) / 2),
            best = tries.reduce((a, b) => !a || cost(b) < cost(a) ? b : a, null) ?? [],
            out = [...best.find(x => x.alter)?.alter < 0 ? FLAT : SHARP];
        for (const { k, p, alter } of best.length ? [...named(best[0].k, chords), ...best] : [])
            if (Math.abs(alter) < 2) out[p] = letters[k] + (alter || '');
        return out
    };

    // Splits a stretch of time into lengths that have a written form, showing the beats. Beats are of one length, or begin at `starts`.
    // `triplets` is the length of a column that is a third of a beat or a part of it, or 0.
    function split(from, to, beat, triplets, starts) {
        const out = [];
        while (from < to) {
            const inBeat = starts ? from - starts.findLast(x => x <= from) : from % beat,
                ends = starts ? starts.find(x => x > from) ?? to : from - inBeat + beat,
                room = inBeat ? Math.min(to, ends) - from : to - from,
                fits = ([n, , , t]) => n <= room && (!t || triplets || room % 3),
                // A dotted quarter would end inside a triplet, so whole columns come first there.
                [length, type, dots, triplet] = VALUES.find(v => fits(v) && !(v[0] % (triplets || 1))) ?? VALUES.find(fits);
            out.push({ from, length, type, dots, triplet });
            from += length
        }
        return out
    }

    function noteXml(piece, sound, { chord, tieIn, tieOut, short, part, k }) {
        const drum = sound && part.drums && (DRUMS[sound.p] ?? DRUMS[38]),
            name = sound && !drum && part.names[sound.p % 12],
            marks = (tieIn ? '<tied type="stop"/>' : '') + (tieOut ? '<tied type="start"/>' : '') + (short ? '<articulations><staccato/></articulations>' : '');
        return '<note>' + (chord ? '<chord/>' : '') +
            (!sound ? '<rest/>' : drum ? `<unpitched><display-step>${drum[0]}</display-step><display-octave>${drum[1]}</display-octave></unpitched>` :
                `<pitch><step>${name[0]}</step>${name.length > 1 ? `<alter>${name.slice(1)}</alter>` : ''}<octave>${Math.floor((sound.p - name.slice(1)) / 12) - 1}</octave></pitch>`) +
            `<duration>${piece.length}</duration>` + (tieIn ? '<tie type="stop"/>' : '') + (tieOut ? '<tie type="start"/>' : '') +
            (drum ? `<instrument id="P${k}-I${DRUMS[sound.p] ? sound.p : 38}"/>` : '') +
            `<voice>1</voice><type>${piece.type}</type>` + '<dot/>'.repeat(piece.dots) +
            (piece.triplet ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' : '') +
            (drum?.[3] ? `<notehead>${drum[3]}</notehead>` : '') + (marks ? `<notations>${marks}</notations>` : '') + '</note>'
    }

    // The written form of a score: parts, bars, and in each bar chords and rests with lengths that exist on paper.
    // Times are in columns of the alignment: { at, length, p, short }. Notes of a part that start together
    // become a chord. A chord ends when the next one starts, so each part stays one readable line.
    SS.scorePlan = score => {
        const { beats, unit, columns, perBar, parts } = score,
            bar = DIVISIONS * 4 * beats / unit,
            column = bar / perBar,
            triplets = perBar % 3 === 0 && Number.isInteger(column) && column % 3 !== 0 ? column : 0,
            // Triplets divide a quarter note, also where three eighths make a beat.
            beat = triplets ? DIVISIONS : unit === 8 && beats % 3 === 0 ? DIVISIONS * 1.5 : unit === 8 ? DIVISIONS / 2 : DIVISIONS,
            // Uneven groups, such as 2 + 2 + 2 + 3 eighths, given in quarter notes.
            groupStarts = score.groups?.map((_, i, all) => all.slice(0, i).reduce((a, x) => a + x, 0) * DIVISIONS),
            // Between two columns, as the steps of an arpeggio may be, times go to the nearest thirty-second, and so do
            // columns that do not divide the bar. With triplets they go to a sixteenth or to a triplet, whichever is
            // nearer, because a part of a triplet cannot be written.
            to = (x, grid) => Math.round(x / grid) * grid,
            at = place => {
                const x = place * column,
                    [plain, third] = [to(x, 6), to(x, triplets || 1)];
                return !triplets ? Number.isInteger(place) && Number.isInteger(column) ? x : to(x, 3) : Math.abs(plain - x) < Math.abs(third - x) ? plain : third
            },
            bars = Math.max(1, Math.ceil(columns / perBar)),
            end = bars * bar;
        const lay = part => {
            const starts = new Map();
            for (const n of part.notes) {
                const from = at(n.at);
                if (!starts.has(from)) starts.set(from, new Map());
                const chord = starts.get(from),
                    old = chord.get(n.p);
                if (!old || old.length < n.length) chord.set(n.p, n)
            }
            const times = [...starts.keys()].sort((a, b) => a - b),
                measures = Array.from({ length: bars }, () => []),
                average = part.notes.reduce((s, n) => s + n.p, 0) / Math.max(1, part.notes.length);
            let now = 0;
            // Cuts at bar lines, then into written lengths.
            const write = (from, to, chord) => {
                const pieces = [],
                    notes = chord && [...chord.values()].sort((a, b) => a.p - b.p).map(({ p }) => part.drums ? { p: DRUMS[p] ? p : 38, drum: DRUMS[p] ?? DRUMS[38] } : { p }),
                    short = !!chord && [...chord.values()].some(n => n.short);
                for (let a = from; a < to;) {
                    const stop = Math.min(to, (Math.floor(a / bar) + 1) * bar),
                        shift = Math.floor(a / bar) * bar;
                    for (const p of split(a - shift, stop - shift, beat, triplets, groupStarts)) pieces.push([p, shift / bar]);
                    a = stop
                }
                // A drum is struck once and cannot be tied, so what is left of its time is a rest.
                pieces.forEach(([piece, m], i) => measures[m].push({ ...piece, chord: part.drums && i ? null : notes, tieIn: !!chord && i > 0 && !part.drums, tieOut: !!chord && i < pieces.length - 1 && !part.drums, short: short && pieces.length === 1 }))
            };
            times.forEach((from, i) => {
                const chord = starts.get(from),
                    longest = Math.max(...[...chord.values()].map(n => at(n.at + n.length) - from)),
                    to = Math.min(end, times[i + 1] ?? end, from + Math.max(1, longest));
                if (from > now) write(now, from, null);
                write(from, to, chord);
                now = to
            });
            if (now < end) write(now, end, null);
            return { ...part, measures, clef: part.drums ? 'drums' : average < 57 ? 'F' : 'G' }
        };
        return { ...score, names: score.names ?? (score.flats ? FLAT : SHARP), bar, beat, starts: groupStarts, bars, parts: parts.map(lay) }
    };

    SS.musicXml = score => {
        const { title, tempo, beats, unit, parts, names, kit, groups } = score.bars ? score : SS.scorePlan(score);
        // Uneven groups are written as a sum, 2+2+2+3, so that a notation program beams them in the same way.
        const sum = groups?.map(x => x * unit / 4).join('+') ?? beats;
        const partXml = (part, k) => {
            const measures = part.measures.map(pieces => pieces.flatMap(piece => piece.chord ? piece.chord.map((n, j) => noteXml(piece, n, { part: { ...part, names }, k, chord: j > 0, tieIn: piece.tieIn, tieOut: piece.tieOut, short: piece.short && j === 0 })) : [noteXml(piece, null, { part, k })]));
            const clef = part.drums ? '<sign>percussion</sign>' : part.clef === 'F' ? '<sign>F</sign><line>4</line>' : '<sign>G</sign><line>2</line>',
                first = `<attributes><divisions>${DIVISIONS}</divisions><key><fifths>0</fifths></key><time><beats>${sum}</beats><beat-type>${unit}</beat-type></time><clef>${clef}</clef></attributes>` +
                (k === 1 ? `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${tempo}</per-minute></metronome></direction-type><sound tempo="${tempo}"/></direction>` : '');
            return `<part id="P${k}">\n` + measures.map((notes, m) => `<measure number="${m + 1}">${m ? '' : first}${notes.join('')}</measure>`).join('\n') + '\n</part>'
        };
        let channel = 0;
        const list = parts.map((part, i) => {
            const k = i + 1;
            if (part.drums) return `<score-part id="P${k}"><part-name>${esc(part.name)}</part-name>` + Object.entries(DRUMS).map(([p, d]) => `<score-instrument id="P${k}-I${p}"><instrument-name>${kit?.[p]?.[1] ?? d[2]}</instrument-name></score-instrument>`).join('') + Object.keys(DRUMS).map(p => `<midi-instrument id="P${k}-I${p}"><midi-channel>10</midi-channel><midi-unpitched>${(kit?.[p]?.[0] ?? +p) + 1}</midi-unpitched></midi-instrument>`).join('') + '</score-part>';
            // Channel 10 belongs to the drums.
            const ch = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16][channel++ % 15];
            return `<score-part id="P${k}"><part-name>${esc(part.name)}</part-name><score-instrument id="P${k}-I1"><instrument-name>${esc(part.instrument ?? part.name)}</instrument-name></score-instrument><midi-instrument id="P${k}-I1"><midi-channel>${ch}</midi-channel><midi-program>${(part.program ?? 0) + 1}</midi-program></midi-instrument></score-part>`
        });
        return '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="4.0">\n' +
            `<work><work-title>${esc(title)}</work-title></work>\n<identification><encoding><software>Nucleotune</software></encoding></identification>\n<part-list>${list.join('\n')}</part-list>\n` +
            parts.map((p, i) => partXml(p, i + 1)).join('\n') + '\n</score-partwise>\n'
    }
})();
