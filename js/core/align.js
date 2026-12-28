'use strict';
// Multiple alignment in the browser. A first guide tree comes from shared words, profiles are joined along it with gap costs
// that rise with length (Gotoh, 1982), a second tree from that alignment gives a second one, and each sequence is then
// taken out and put back once. The plan follows MUSCLE (Edgar, 2004) in a simple form.
globalThis.SS ??= {};
(() => {
    const AMINO = 'ACDEFGHIKLMNPQRSTVWY',
        BASES = 'ACGT',
        // Costs in the units of the scores: BLOSUM62 for proteins, +5 and -4 for bases, less for a transition.
        COSTS = { Protein: { open: 11, extend: 1 }, bases: { open: 15, extend: 2 } },
        // A gap at an end costs this share of one inside.
        ENDS = .4;

    // Joins two groups of rows into a tree by their mean distance, again and again (UPGMA). Leaves are { row }, others { children, height }.
    SS.upgma = distances => {
        let live = distances.map((_, row) => ({ node: { row, height: 0 }, size: 1, to: [...distances[row]] })),
            alive = live.map((_, i) => i);
        while (alive.length > 1) {
            let best = Infinity, a = 0, b = 0;
            for (const i of alive) for (const j of alive) if (j > i && live[i].to[j] < best - 1e-12) [best, a, b] = [live[i].to[j], i, j];
            const x = live[a],
                y = live[b],
                u = live.length,
                to = [];
            for (const k of alive) if (k !== a && k !== b) {
                to[k] = (x.to[k] * x.size + y.to[k] * y.size) / (x.size + y.size);
                live[k].to[u] = to[k]
            }
            live.push({ node: { children: [x.node, y.node], height: best }, size: x.size + y.size, to });
            alive = [...alive.filter(k => k !== a && k !== b), u]
        }
        return live[alive[0]]?.node ?? null
    };
    const leaves = node => node.children ? node.children.flatMap(leaves) : [node.row];

    // Distances from the words of `k` letters that two sequences share, without an alignment.
    function wordDistances(seqs, k) {
        const words = seqs.map(s => {
            const n = new Map;
            for (let i = 0; i + k <= s.length; i++) n.set(s.substr(i, k), (n.get(s.substr(i, k)) ?? 0) + 1);
            return n
        });
        return seqs.map((s, a) => seqs.map((t, b) => {
            if (a === b) return 0;
            let both = 0;
            for (const [w, n] of words[a]) both += Math.min(n, words[b].get(w) ?? 0);
            return 1 - both / Math.max(1, Math.min(s.length, t.length) - k + 1)
        }))
    }

    function* alignment(seqs, kind) {
        const protein = kind === 'Protein',
            letters = protein ? AMINO : BASES,
            size = letters.length,
            { open, extend } = COSTS[protein ? 'Protein' : 'bases'],
            code = x => letters.indexOf(protein ? SS.usual(x) : x.replace('U', 'T')),
            score = Array.from(letters, a => Float64Array.from(letters, b => protein ? SS.blosum62(a, b) : a === b ? 5 : ['AG', 'GA', 'CT', 'TC'].includes(a + b) ? -2 : -4));
        // A profile: the rows, and for each column the weighted share of every letter and of letters at all.
        const profile = rows => {
            const long = rows[0].length,
                share = new Float64Array(long * size),
                full = new Float64Array(long),
                // Rows that say what others say already count less (Henikoff and Henikoff, 1994).
                weight = new Float64Array(rows.length);
            if (rows.length > 1) for (let i = 0; i < long; i++) {
                const n = {};
                for (const r of rows) if (r[i] !== '-') n[r[i]] = (n[r[i]] ?? 0) + 1;
                const kinds = Object.keys(n).length;
                rows.forEach((r, j) => r[i] !== '-' && (weight[j] += 1 / kinds / n[r[i]]))
            }
            else weight[0] = 1;
            const all = weight.reduce((a, w) => a + w, 0) || 1;
            rows.forEach((r, j) => {
                for (let i = 0; i < long; i++) {
                    if (r[i] === '-') continue;
                    full[i] += weight[j] / all;
                    const x = code(r[i]);
                    if (x >= 0) share[i * size + x] += weight[j] / all
                }
            });
            return { rows, long, share, full }
        };
        const join = (P, Q) => {
            const n = P.long,
                m = Q.long,
                // What each letter scores against a column of P.
                against = new Float64Array(n * size);
            for (let i = 0; i < n; i++) for (let y = 0; y < size; y++) {
                const s = P.share[i * size + y];
                if (s) for (let x = 0; x < size; x++) against[i * size + x] += s * score[y][x]
            }
            // The columns of Q that hold letters of few kinds are read from short lists.
            const lists = Array.from({ length: m }, (_, j) => Array.from({ length: size }, (_, x) => x).filter(x => Q.share[j * size + x] > 0)),
                back = new Uint8Array((n + 1) * (m + 1)),
                M = new Float64Array(m + 1).fill(-Infinity),
                X = new Float64Array(m + 1).fill(-Infinity),
                Y = new Float64Array(m + 1).fill(-Infinity),
                // Opening a gap beside a column that has gaps already costs less.
                openP = Float64Array.from(P.full, f => open * f / 2),
                openQ = Float64Array.from(Q.full, f => open * f / 2);
            M[0] = 0;
            // X: a column of P against a gap. Y: a column of Q against a gap. Bits: 0-1 what M came from, 2-3 for X, 4-5 for Y.
            for (let j = 1; j <= m; j++) {
                Y[j] = -(ENDS * (open + extend * j));
                back[j] = j > 1 ? 2 << 4 : 0
            }
            for (let i = 1; i <= n; i++) {
                let diagonal = [M[0], X[0], Y[0]];
                M[0] = -Infinity;
                Y[0] = -Infinity;
                X[0] = -(ENDS * (open + extend * i));
                back[i * (m + 1)] = i > 1 ? 1 << 2 : 0;
                const own = openP[i - 1] + openP[Math.min(n - 1, i)],
                    base = (i - 1) * size;
                for (let j = 1; j <= m; j++) {
                    let s = 0;
                    for (const x of lists[j - 1]) s += Q.share[(j - 1) * size + x] * against[base + x];
                    const up = [M[j], X[j], Y[j]],
                        [dm, dx, dy] = diagonal,
                        endX = j === m ? ENDS : 1,
                        endY = i === n ? ENDS : 1,
                        costX = endX * (own + extend * P.full[i - 1]),
                        costY = endY * (openQ[j - 1] + openQ[Math.min(m - 1, j)] + extend * Q.full[j - 1]),
                        longX = endX * extend * P.full[i - 1],
                        longY = endY * extend * Q.full[j - 1];
                    let bits = dm >= dx && dm >= dy ? 0 : dx >= dy ? 1 : 2;
                    const now = Math.max(dm, dx, dy) + s,
                        x1 = Math.max(up[0], up[2]) - costX,
                        x2 = up[1] - longX,
                        y1 = Math.max(M[j - 1], X[j - 1]) - costY,
                        y2 = Y[j - 1] - longY;
                    bits |= (x2 >= x1 ? 1 : up[0] >= up[2] ? 0 : 2) << 2;
                    bits |= (y2 >= y1 ? 2 : M[j - 1] >= X[j - 1] ? 0 : 1) << 4;
                    M[j] = now;
                    X[j] = Math.max(x1, x2);
                    Y[j] = Math.max(y1, y2);
                    back[i * (m + 1) + j] = bits;
                    diagonal = up
                }
            }
            let i = n,
                j = m,
                at = M[m] >= X[m] && M[m] >= Y[m] ? 0 : X[m] >= Y[m] ? 1 : 2;
            const way = [];
            while (i || j) {
                if (!i) at = 2;
                else if (!j) at = 1;
                way.push(at);
                const bits = back[i * (m + 1) + j];
                if (at === 0) (at = bits & 3, i--, j--);
                else if (at === 1) (at = bits >> 2 & 3, i--);
                else (at = bits >> 4 & 3, j--)
            }
            way.reverse();
            const spread = (r, skip) => {
                let k = 0,
                    out = '';
                for (const w of way) out += w === skip ? '-' : r[k++];
                return out
            };
            return [...P.rows.map(r => spread(r, 2)), ...Q.rows.map(r => spread(r, 1))]
        };

        const total = 3 * (seqs.length - 1) + 1;
        let done = 0;
        function* along(node) {
            if (!node.children) return [seqs[node.row]];
            const a = yield* along(node.children[0]),
                b = yield* along(node.children[1]),
                made = join(profile(a), profile(b));
            yield ++done / total;
            return made
        }
        const inOrder = (tree, rows) => {
            const out = [];
            leaves(tree).forEach((row, k) => out[row] = rows[k]);
            return out
        };
        let tree = SS.upgma(wordDistances(seqs, protein ? 2 : 6)),
            rows = inOrder(tree, yield* along(tree));
        if (seqs.length > 2) {
            const D = rows.map((a, x) => rows.map((b, y) => {
                let both = 0, same = 0;
                if (x !== y) for (let i = 0; i < a.length; i++) if (a[i] !== '-' && b[i] !== '-') (both++, same += a[i] === b[i]);
                return x === y ? 0 : both ? 1 - same / both : 1
            }));
            tree = SS.upgma(D);
            rows = inOrder(tree, yield* along(tree));
            // Each sequence is taken out once and put back against all others. Columns left without letters go.
            for (let k = 0; k < rows.length; k++) {
                const others = tidy(rows.filter((_, j) => j !== k)),
                    made = join(profile(others), profile([seqs[k]])),
                    next = [...made.slice(0, k), made.at(-1), ...made.slice(k, -1)];
                if (worth(next, k) > worth(rows, k)) rows = next;
                yield Math.min(1, ++done / total)
            }
        }
        // What row `k` scores against all others, with its gaps.
        function worth(list, k) {
            let sum = 0;
            for (let j = 0; j < list.length; j++) {
                if (j === k) continue;
                let last = '';
                for (let i = 0; i < list[k].length; i++) {
                    const a = list[k][i], b = list[j][i];
                    if (a === '-' && b === '-') continue;
                    if (a === '-' || b === '-') {
                        const which = a === '-' ? 'a' : 'b';
                        sum -= last === which ? extend : open + extend;
                        last = which
                    } else {
                        const x = code(a), y = code(b);
                        if (x >= 0 && y >= 0) sum += score[x][y];
                        last = ''
                    }
                }
            }
            return sum
        }
        return tidy(rows)
    }
    const tidy = rows => {
        const keep = [...rows[0]].map((_, i) => rows.some(r => r[i] !== '-'));
        return rows.map(r => [...r].filter((_, i) => keep[i]).join(''))
    };

    // Goes on in steps, each of which gives the share that is done, and returns the rows at the end.
    SS.alignSequences = alignment
})();
