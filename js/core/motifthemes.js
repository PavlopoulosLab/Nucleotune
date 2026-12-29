'use strict';
// Motif melodies: motifs searched in an alignment by letters, by pattern or by matrix, how well the other rows keep each
// place, and a short melody for each motif. The three kinds of search and the score of a place follow MAFin (Patsakis et
// al. 2025, 10.1093/bioinformatics/btaf125).
(() => {
    const SS = globalThis.SS ||= {},
        isGap = SS.isGap,
        CHANCE = 1e-4, // a match of a matrix is what random letters reach at this share of the places
        SUMS = 1e5,
        MOTIFS_MOST = 8;
    SS.THEMES_MOST = MOTIFS_MOST;

    const numbers = l => (l.match(/\d+(?:\.\d+)?(?:e-?\d+)?/gi) ?? []).length,
        // Matrices are lines of numbers. A pattern has at most a few in brackets.
        looksMatrix = lines => /^(MEME version|HMMER3\/)/i.test(lines[0]) || lines.filter(l => numbers(l.replace(/\([\d,\s]*\)/g, '')) >= 3).length >= 3;

    // One text for each matrix. JASPAR has them under a line with >, HMMER3 under its first line, and TRANSFAC ends each
    // with //. MEME has a header that belongs to all of them.
    function matrixParts(lines) {
        const all = lines.join('\n'),
            whole = (parts, sign) => (list => list.length ? list : [all])(parts.filter(p => sign.test(p)));
        if (lines[0].startsWith('>')) return all.split(/\n(?=>)/);
        if (/^HMMER3\//i.test(lines[0])) return all.split(/\n(?=HMMER3\/)/i);
        if (/^MEME version/im.test(all)) {
            const [head, ...parts] = all.split(/\n(?=MOTIF\b)/);
            return whole(parts, /^letter-probability matrix/im).map(p => p === all ? all : head + '\n' + p)
        }
        return whole(all.split(/^\/\/$/m).map(p => p.trim()), /^P[O0]\b/m)
    }

    // Reads what was typed: [{ name, text }] for letters and patterns, [{ name, positions, sites }] for matrices.
    SS.readMotifList = (text, kind) => {
        const lines = String(text).split(/\r\n?|\n/).map(l => l.trim()).filter(Boolean);
        if (!lines.length) return [];
        let list;
        if (looksMatrix(lines)) {
            const parts = matrixParts(lines);
            list = parts.map((part, k) => {
                const read = SS.readMatrix(part);
                if (read?.more) throw Error('Matrix ' + (k + 1) + ' holds several that cannot be told apart. Write a line with > and a name above each.');
                if (!read) throw Error('Matrix ' + (k + 1) + ' could not be read. JASPAR, MEME, TRANSFAC and HMMER3 are understood.');
                const { positions, sites } = SS.matrixProfile(read),
                    letters = Object.keys(read.positions[0]).length;
                if (letters < 20 === (kind === 'Protein')) throw Error(letters < 20 ? 'This matrix is for DNA or RNA, and the sequences are proteins.' : 'This matrix is for proteins, and the sequences are ' + kind + '.');
                return {
                    name: (/^>\s*(.+)/.exec(part)?.[1] ?? /^MOTIF\s+(.+?)(?:\s+width\s*=.*)?$/im.exec(part)?.[1] ?? /^(?:NAME|ID)\s+(.+)/m.exec(part)?.[1] ?? 'Matrix ' + (k + 1)).trim().slice(0, 40),
                    positions: positions.map(p => p.c), sites
                }
            })
        } else list = lines.flatMap(l => l.split(/[;,](?![^(]*\))/)).map(l => l.trim()).filter(Boolean).map(l => {
            const [, name, text] = /^([^:]{1,40}):\s*(.+)$/.exec(l) ?? [null, l, l];
            // A word that cannot be read is named, so that it can be found in the list.
            try {
                SS.motifSteps(text, kind === 'Protein')
            } catch (e) {
                throw Error(text + ': ' + e.message)
            }
            return { name: name.trim(), text }
        });
        if (list.length > MOTIFS_MOST) throw Error('Up to ' + MOTIFS_MOST + ' motifs have a melody at a time, and these are ' + list.length + '.');
        return list
    };

    const PAIRS = { A: 'T', C: 'G', G: 'C', T: 'A', R: 'Y', Y: 'R', K: 'M', M: 'K', B: 'V', V: 'B', D: 'H', H: 'D', S: 'S', W: 'W', N: 'N' },
        // The letters of a row, and the column of each, on one strand or the other. The stop of a protein stays, as a letter
        // that no motif has, so that none is found across it.
        strandOf = (seq, protein, back) => {
            const letters = [],
                columns = [];
            for (let i = 0; i < seq.length; i++) if (!isGap(seq[i]) || protein && seq[i] === '*') {
                letters.push(protein ? seq[i] : seq[i].replace('U', 'T'));
                columns.push(i)
            }
            return back ? { letters: letters.reverse().map(x => PAIRS[x] ?? 'N'), columns: columns.reverse() } : { letters, columns }
        };

    // The scores of a matrix against equally common letters, in hundredths of a bit, or in coarser steps where a long one
    // would have more than SUMS of them. `least` is the least score that random letters reach at no more than CHANCE of the
    // places, and `p` gives the share that reaches a score. Both are exact for the scores as rounded.
    const scoresOf = new WeakMap;
    SS.motifScores = (motif, kind) => {
        if (!scoresOf.has(motif)) scoresOf.set(motif, makeScores(motif, kind));
        return scoresOf.get(motif)
    };
    function makeScores({ positions, sites }, kind) {
        const alphabet = kind === 'Protein' ? 'ACDEFGHIKLMNPQRSTVWY' : 'ACGT',
            even = 1 / alphabet.length,
            weight = sites > 0 ? sites : 100,
            bits = positions.map(c => {
                const sum = Object.values(c).reduce((a, b) => a + b, 0) || 1;
                // One letter is added to the sites of a position, shared by all, or a letter never seen would rule a place out.
                return [...alphabet].map(x => Math.log2(((c[x] ?? (x === 'T' ? c.U : 0) ?? 0) / sum * weight + even) / (weight + 1) / even))
            }),
            wide = bits.reduce((s, p) => s + Math.max(...p) - Math.min(...p), 0),
            per = Math.min(100, SUMS / wide),
            whole = bits.map(p => p.map(x => Math.round(per * x))),
            lows = whole.map(p => Math.min(...p)),
            low = lows.reduce((a, b) => a + b, 0),
            size = whole.reduce((s, p, k) => s + Math.max(...p) - lows[k], 1);
        // How often each sum comes up when all letters are equally common, counted from the lowest one.
        let spread = new Float64Array(size),
            next = new Float64Array(size),
            top = 0;
        spread[0] = 1;
        whole.forEach((p, k) => {
            next.fill(0);
            for (let s = 0; s <= top; s++) if (spread[s]) for (const x of p) next[s + x - lows[k]] += spread[s] * even;
            top += Math.max(...p) - lows[k];
            [spread, next] = [next, spread]
        });
        let reached = 0,
            least = Infinity;
        for (let s = top; s >= 0; s--) if (spread[s]) {
            reached += spread[s];
            next[s] = reached;
            if (reached <= CHANCE * (1 + 1e-9)) least = s + low
        }
        const table = whole.map(p => Object.fromEntries([...alphabet].map((x, i) => [x, p[i]])));
        return { table, least, p: score => next[score - low] }
    }

    // Every place of every motif: { motif, row, columns, strand, p }, with the columns in the order of the alignment.
    // `from` is the row that is searched, or null for all. `both` reads the other strand of DNA and RNA too.
    SS.motifHits = (rows, motifs, kind, { from, both = false }) => {
        const protein = kind === 'Protein',
            hits = [],
            seen = new Set,
            add = (motif, row, columns, strand, p) => {
                const at = strand === '-' ? [...columns].reverse() : columns,
                    // A palindrome is the same place on both strands.
                    key = [motif, row, at[0], at.at(-1)].join();
                if (seen.has(key)) return;
                seen.add(key);
                hits.push({ motif, row, columns: at, strand, ...p === undefined ? {} : { p } })
            };
        motifs.forEach((m, motif) => {
            const scores = m.positions && SS.motifScores(m, kind),
                test = !m.positions && new RegExp(SS.motifSteps(m.text, protein).map(s => s.test).join(''), 'y');
            if (scores?.least === Infinity) throw Error(m.name + ' is too short or too vague: even its best match turns up by chance more often than once in 10,000 places.');
            rows.forEach((r, row) => {
                if (from !== null && row !== from) return;
                for (const strand of both && !protein ? ['+', '-'] : ['+']) {
                    const { letters, columns } = strandOf(r.seq, protein, strand === '-'),
                        text = letters.join('');
                    for (let s = 0; s < letters.length; s++) {
                        if (scores) {
                            const n = m.positions.length;
                            if (s + n > letters.length) break;
                            let score = 0;
                            for (let k = 0; k < n; k++) score += scores.table[k][letters[s + k]] ?? -Infinity;
                            if (score >= scores.least) add(motif, row, columns.slice(s, s + n), strand, scores.p(score))
                        } else {
                            test.lastIndex = s;
                            const size = test.exec(text)?.[0].length;
                            if (size) add(motif, row, columns.slice(s, s + size), strand)
                        }
                    }
                }
            })
        });
        return hits.sort((a, b) => a.columns[0] - b.columns[0] || a.motif - b.motif || a.row - b.row)
    };

    // How the other rows keep a place found in `row`. For each of them a sign for each position: 1 where it has the same
    // letter, 0 where it has another or none, and - where it has a letter and the row of the motif a gap. Its share is the
    // ones among the signs. `mean` is the mean over the other rows, and `kept` the share of them that keeps each letter.
    SS.motifFate = (rows, row, columns, kind) => {
        const own = rows[row].seq,
            same = (a, b) => SS.isKnown(a, kind) && SS.asDna(a, kind) === SS.asDna(b, kind),
            others = rows.map((_, j) => j).filter(j => j !== row),
            list = others.map(j => {
                let vector = '';
                for (let i = columns[0]; i <= columns.at(-1); i++) {
                    const a = own[i],
                        b = rows[j].seq[i];
                    if (isGap(a) && isGap(b)) continue;
                    vector += isGap(a) ? '-' : same(a, b) ? '1' : '0'
                }
                return { row: j, vector, share: vector.split('1').length > 1 ? (vector.split('1').length - 1) / vector.length : 0 }
            });
        return {
            rows: list,
            mean: list.length ? list.reduce((s, x) => s + x.share, 0) / list.length : null,
            kept: columns.map(i => list.length ? others.filter(j => same(own[i], rows[j].seq[i])).length / others.length : 1)
        }
    };

    // The melodies, in steps of the scale from the home note. The first three notes tell them all apart.
    const FIGURES = [
        [0, 2, 4, 7, 4, 2, 4, 0], [7, 4, 2, 0, 2, 4, 2, 0], [0, 4, 2, 5, 4, 7, 5, 4], [4, 5, 4, 2, 0, 2, 4, 4],
        [0, 0, 4, 4, 5, 5, 4, 2], [7, 6, 7, 4, 5, 4, 2, 4], [2, 0, 2, 4, 2, 0, 1, 0], [0, 1, 2, 4, 5, 4, 2, 1]
    ];
    // One note for each of the n letters of motif k. A longer motif goes round again.
    SS.motifFigure = (k, n) => Array.from({ length: n }, (_, i) => FIGURES[k % FIGURES.length][i % 8])
})();
