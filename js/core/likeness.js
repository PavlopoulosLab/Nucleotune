'use strict';
// How far the rows of an alignment are from one another, by their letters and by their melodies, and whether the two agree.
globalThis.SS ??= {};
(() => {
    const matrix = (n, f) => {
            const D = Array.from({ length: n }, () => Array(n).fill(0));
            for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) D[a][b] = D[b][a] = f(a, b);
            return D
        },
        // Cosine similarity as a distance.
        turned = (a, b) => Math.max(0, 1 - SS.likeness(a, b)),
        mean = list => list.reduce((s, x) => s + x, 0) / list.length;

    // Distances from the letters. The kind says which letters count, and base alignments leave out what only amino acids have.
    SS.bioDistances = (seqs, kind) => {
        const n = seqs.length,
            protein = kind === 'Protein',
            known = seqs.map(s => [...s].map(x => SS.isKnown(x, kind) ? x : null)),
            shared = (a, b) => known[a].flatMap((x, i) => x && known[b][i] ? [[x, known[b][i]]] : []),
            identity = SS.rowDistances(seqs, kind),
            letters = [...new Set(known.flat().filter(Boolean))].sort(),
            part = known.map(s => letters.map(x => s.filter(y => y === x).length)),
            blosum = (x, y) => SS.blosum62(x, y),
            // U and O are residues, but neither table has values for them, so their columns say nothing there.
            scored = (a, b) => shared(a, b).filter(pair => pair.every(x => blosum(x, x) !== undefined)),
            // The share of sites that changed, corrected for changes on top of changes: by a gamma distance near PAM for proteins
            // (Kimura, 1983), by one rate for bases (Jukes and Cantor, 1969). Rows too far apart get the largest value.
            corrected = p => Math.min(5, protein ? p < .8541 ? -Math.log(1 - p - .2 * p * p) : 5 : p < .7499 ? -.75 * Math.log(1 - 4 / 3 * p) : 5);
        const out = { 'Sequence identity': identity };
        if (protein) out['BLOSUM62 similarity'] = matrix(n, (a, b) => {
            let ab = 0, aa = 0, bb = 0;
            for (const [x, y] of scored(a, b)) (ab += blosum(x, y), aa += blosum(x, x), bb += blosum(y, y));
            return aa + bb ? Math.max(0, 1 - 2 * ab / (aa + bb)) : 1
        });
        out.Composition = matrix(n, (a, b) => turned(part[a], part[b]));
        if (protein) out['Physicochemical properties'] = matrix(n, (a, b) => {
            const pairs = scored(a, b);
            return pairs.length ? mean(pairs.map(([x, y]) => x === y ? 0 : -SS.alikeness('Miyata distance', x, y))) : 5.13 // the largest there is, between G and W
        });
        out['Evolutionary distance'] = matrix(n, (a, b) => Math.max(0, corrected(identity[a][b])));
        return out
    };

    // The strength of the periods 2 to 24 in a melody, which does not ask where they begin.
    function periods(notes) {
        const middle = notes.length ? mean(notes) : 0;
        return Array.from({ length: 23 }, (_, k) => {
            let re = 0, im = 0;
            notes.forEach((p, i) => {
                const turn = 2 * Math.PI * i / (k + 2);
                re += (p - middle) * Math.cos(turn);
                im += (p - middle) * Math.sin(turn)
            });
            return Math.hypot(re, im)
        })
    }
    SS.SOUND_DISTANCES = ['Pitch intervals', 'Dynamic time warping', 'Note names (chroma)', 'Period spectrum', 'Melodic contour', 'Rhythm'];
    // Distances from the notes a map gives the letters. `only` limits them to some.
    SS.soundDistances = (seqs, map, only = SS.SOUND_DISTANCES) => {
        const n = seqs.length,
            lines = seqs.map(s => [...s].map(x => map[x] >= 0 ? map[x] : null)),
            tunes = lines.map(l => l.filter(p => p !== null)),
            both = (a, b) => lines[a].flatMap((p, i) => p !== null && lines[b][i] !== null ? [[p, lines[b][i]]] : []),
            ready = {},
            once = (name, f) => ready[name] ??= tunes.map(f),
            make = {
                'Pitch intervals': (a, b) => {
                    const pairs = both(a, b);
                    return pairs.length ? mean(pairs.map(([p, q]) => Math.abs(p - q))) : 24
                },
                'Dynamic time warping': (a, b) => SS.warp(tunes[a], tunes[b]).distance ?? 24,
                'Note names (chroma)': (a, b) => turned(once('chroma', SS.chroma)[a], once('chroma', SS.chroma)[b]),
                // Two melodies that stay on one note have no period at all, and in that they are the same.
                'Period spectrum': (a, b) => [a, b].some(j => once('periods', periods)[j].some(x => x > 1e-9)) ? turned(once('periods', periods)[a], once('periods', periods)[b]) : 0,
                // The share of steps that go another way: up, down or the same note.
                'Melodic contour': (a, b) => {
                    const pairs = both(a, b);
                    let other = 0;
                    for (let i = 1; i < pairs.length; i++) other += Math.sign(pairs[i][0] - pairs[i - 1][0]) !== Math.sign(pairs[i][1] - pairs[i - 1][1]);
                    return pairs.length > 1 ? other / (pairs.length - 1) : 1
                },
                // The share of columns where only one of the two sounds.
                Rhythm: (a, b) => {
                    let one = 0, any = 0;
                    lines[a].forEach((p, i) => {
                        const x = p !== null, y = lines[b][i] !== null;
                        any += x || y;
                        one += x !== y
                    });
                    return any ? one / any : 0
                }
            };
        return Object.fromEntries(only.map(name => [name, matrix(n, make[name])]))
    };

    // Time warping takes long, so it can be done one pair of rows at a time: `step(k)` for every k below `count`.
    SS.warpByPair = (seqs, map) => {
        const tunes = seqs.map(s => [...s].map(x => map[x]).filter(p => p >= 0)),
            n = seqs.length,
            D = matrix(n, () => 0),
            pairs = tunes.flatMap((_, a) => tunes.slice(a + 1).map((_, k) => [a, a + 1 + k]));
        return { D, count: pairs.length, step: k => {
            const [a, b] = pairs[k];
            D[a][b] = D[b][a] = SS.warp(tunes[a], tunes[b]).distance ?? 24
        } }
    };

    const upper = D => D.flatMap((r, a) => r.slice(a + 1));
    function ranked(list) {
        const order = list.map((_, i) => i).sort((a, b) => list[a] - list[b]),
            out = [];
        for (let i = 0; i < order.length;) {
            // It moves on by one at least, also where a value is not a number.
            let j = i + 1;
            while (j < order.length && Math.abs(list[order[j]] - list[order[i]]) < 1e-9) j++;
            for (let k = i; k < j; k++) out[order[k]] = (i + j - 1) / 2;
            i = j
        }
        return out
    }
    // Centered, with a length of one, so that the sum of products is the correlation. Null where nothing varies.
    function unit(list) {
        const m = mean(list),
            long = Math.sqrt(list.reduce((s, x) => s + (x - m) ** 2, 0));
        return long > 1e-12 ? list.map(x => (x - m) / long) : null
    }
    // The rank correlation of two sets of distances.
    SS.distanceFit = (X, Y) => {
        const x = unit(ranked(upper(X))),
            y = unit(ranked(upper(Y)));
        return x && y ? x.reduce((s, v, i) => s + v * y[i], 0) : null
    };
    // Mantel's test (1967) with ranks: the rows of one matrix are shuffled together, and p is how often the correlation is
    // as high. Null with fewer than three rows or where all distances are the same.
    SS.mantel = (X, Y, random, rounds = 999) => {
        const n = X.length,
            x = unit(ranked(upper(X))),
            y = unit(ranked(upper(Y)));
        if (n < 3 || !x || !y) return null;
        const at = Array.from({ length: n }, () => []);
        let k = 0;
        for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) at[a][b] = at[b][a] = k++;
        const r = x.reduce((s, v, i) => s + v * y[i], 0),
            shuffled = [];
        for (let round = 0; round < rounds; round++) {
            const to = SS.shuffleList(at.map((_, i) => i), random);
            let sum = 0;
            for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) sum += x[at[to[a]][to[b]]] * y[at[a][b]];
            shuffled.push(sum)
        }
        return { r, p: SS.reach(r, shuffled).p, shuffled }
    };

    /* trees of the rows, from SS.upgma */
    const rowsOf = node => node.children ? node.children.flatMap(rowsOf) : [node.row];
    // The groups of rows that a tree keeps together, without single rows and without all.
    SS.clades = tree => {
        const out = [],
            walk = node => {
                if (!node.children) return;
                if (node !== tree) out.push(rowsOf(node).sort((a, b) => a - b));
                node.children.forEach(walk)
            };
        walk(tree);
        return out
    };
    // The height at which two rows meet.
    SS.cophenetic = (tree, n) => {
        const D = Array.from({ length: n }, () => Array(n).fill(0)),
            walk = node => {
                if (!node.children) return;
                const [a, b] = node.children.map(rowsOf);
                for (const x of a) for (const y of b) D[x][y] = D[y][x] = node.height;
                node.children.forEach(walk)
            };
        walk(tree);
        return D
    };
    // The share of the groups of one tree that the other has too (Robinson and Foulds, 1981, turned round).
    SS.sharedClades = (one, other) => {
        const names = tree => new Set(SS.clades(tree).map(x => x.join())),
            a = names(one),
            b = names(other);
        return a.size ? [...a].filter(x => b.has(x)).length / Math.max(a.size, b.size) : 1
    }
})();
