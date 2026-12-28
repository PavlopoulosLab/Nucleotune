'use strict';
// Statistics on two, three or many rows of an alignment: tests, ordinations in three dimensions,
// covarying columns, a site-independent energy and a landscape of conserved letters. Nothing here touches the page.
(() => {
    const SS = globalThis.SS ||= {};
    const blank = SS.isGap,
        known = SS.isKnown;

    /* distributions */

    // The logarithm of the gamma function (Lanczos, g = 7, nine terms).
    const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
        12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    function lnGamma(x) {
        if (x < .5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x);
        x -= 1;
        let a = LANCZOS[0];
        const t = x + 7.5;
        for (let i = 1; i < 9; i++) a += LANCZOS[i] / (x + i);
        return .5 * Math.log(2 * Math.PI) + (x + .5) * Math.log(t) - t + Math.log(a)
    }
    // The upper regularized incomplete gamma function Q(s, x): a series below s + 1, a continued fraction above.
    function upperGamma(s, x) {
        if (x <= 0) return 1;
        if (x < s + 1) {
            let sum = 1 / s,
                term = sum;
            for (let n = 1; n < 500 && Math.abs(term) > Math.abs(sum) * 1e-15; n++) sum += term *= x / (s + n);
            return Math.max(0, 1 - sum * Math.exp(-x + s * Math.log(x) - lnGamma(s)))
        }
        let b = x + 1 - s,
            c = 1e300,
            d = 1 / b,
            h = d;
        for (let i = 1; i < 500; i++) {
            const an = -i * (i - s);
            b += 2;
            d = an * d + b;
            if (Math.abs(d) < 1e-300) d = 1e-300;
            c = b + an / c;
            if (Math.abs(c) < 1e-300) c = 1e-300;
            d = 1 / d;
            const step = d * c;
            h *= step;
            if (Math.abs(step - 1) < 1e-15) break
        }
        return Math.min(1, Math.exp(-x + s * Math.log(x) - lnGamma(s)) * h)
    }
    // The chance of a chi-square of `x` or more with `df` degrees of freedom.
    SS.chiSquareP = (x, df) => upperGamma(df / 2, x / 2);

    /* linear algebra */

    // Eigenvalues and eigenvectors of a symmetric matrix by Jacobi rotations, largest value first.
    // vectors[k] is the vector of values[k].
    SS.eigenSymmetric = M => {
        const n = M.length,
            A = M.map(r => [...r]),
            V = A.map((_, i) => A.map((_, j) => +(i === j)));
        for (let sweep = 0; sweep < 100; sweep++) {
            let off = 0;
            for (let i = 0; i < n; i++)
                for (let j = i + 1; j < n; j++) off += A[i][j] ** 2;
            if (off < 1e-22) break;
            for (let p = 0; p < n; p++)
                for (let q = p + 1; q < n; q++) {
                    if (Math.abs(A[p][q]) < 1e-300) continue;
                    const theta = (A[q][q] - A[p][p]) / (2 * A[p][q]),
                        t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1)),
                        c = 1 / Math.sqrt(t * t + 1),
                        s = t * c;
                    for (let k = 0; k < n; k++) {
                        const akp = A[k][p], akq = A[k][q];
                        A[k][p] = c * akp - s * akq;
                        A[k][q] = s * akp + c * akq
                    }
                    for (let k = 0; k < n; k++) {
                        const apk = A[p][k], aqk = A[q][k];
                        A[p][k] = c * apk - s * aqk;
                        A[q][k] = s * apk + c * aqk
                    }
                    for (let k = 0; k < n; k++) {
                        const vkp = V[k][p], vkq = V[k][q];
                        V[k][p] = c * vkp - s * vkq;
                        V[k][q] = s * vkp + c * vkq
                    }
                }
        }
        return A.map((r, i) => i).sort((a, b) => A[b][b] - A[a][a]).reduce((out, i) => {
            out.values.push(A[i][i]);
            out.vectors.push(V.map(r => r[i]));
            return out
        }, { values: [], vectors: [] })
    };
    // Coordinates on the axes of the largest eigenvalues of a doubly centered matrix B: each row gets `dims` numbers.
    // `explained` is the share of each axis in the sum of the positive eigenvalues. Distances that no space can hold
    // give negative ones too, and those have no axis.
    function axesOf(B, dims) {
        const { values, vectors } = SS.eigenSymmetric(B),
            kept = values.map(v => Math.max(0, v)),
            total = kept.reduce((a, b) => a + b, 0) || 1;
        return {
            coords: B.map((_, i) => Array.from({ length: dims }, (_, k) => (vectors[k]?.[i] ?? 0) * Math.sqrt(kept[k] ?? 0))),
            explained: Array.from({ length: dims }, (_, k) => (kept[k] ?? 0) / total)
        }
    }
    const centered = G => {
        const n = G.length,
            row = G.map(r => r.reduce((a, b) => a + b, 0) / n),
            all = row.reduce((a, b) => a + b, 0) / n;
        return G.map((r, i) => r.map((x, j) => x - row[i] - row[j] + all))
    };

    // Classical multidimensional scaling (Torgerson, 1952) of a distance matrix into `dims` dimensions.
    SS.mds = (D, dims = 3) => axesOf(centered(D.map(r => r.map(d => -.5 * d * d))), dims);

    // Principal components of the rows, each column written as one indicator per letter (a gap is a letter too).
    // Worked through the rows' inner products, so a long alignment costs no more than its rows.
    SS.pca = (seqs, dims = 3) => {
        const n = seqs.length,
            G = seqs.map(() => new Array(n).fill(0));
        for (let i = 0; i < seqs.length; i++)
            for (let j = i; j < n; j++) {
                let same = 0;
                for (let c = 0; c < seqs[i].length; c++) same += (blank(seqs[i][c]) ? '-' : seqs[i][c]) === (blank(seqs[j][c]) ? '-' : seqs[j][c]);
                G[i][j] = G[j][i] = same
            }
        return axesOf(centered(G), dims)
    };

    /* two and three rows */

    // From this many changes on, the chi-square is as good as the exact test.
    const MANY_CHANGES = 25;
    // The chance of counts that are no likelier than these, if each change fell on any of the rows alike.
    function exactEven(counts) {
        const n = counts.reduce((a, b) => a + b, 0),
            chance = list => Math.exp(lnGamma(n + 1) - list.reduce((s, k) => s + lnGamma(k + 1), 0) - n * Math.log(counts.length)),
            seen = chance(counts) * (1 + 1e-9);
        let p = 0;
        const deal = (left, made) => {
            if (made.length === counts.length - 1) {
                const c = chance([...made, left]);
                if (c <= seen) p += c;
                return
            }
            for (let k = 0; k <= left; k++) deal(left - k, [...made, k])
        };
        deal(n, []);
        return Math.min(1, p)
    }
    // Whether changes are spread evenly over the rows: the chi-square, and p from it or, with few changes, the exact one.
    function evenly(counts) {
        const n = counts.reduce((a, b) => a + b, 0),
            mean = n / counts.length;
        if (!n) return null;
        const chi2 = counts.reduce((s, k) => s + (k - mean) ** 2 / mean, 0),
            exact = n < MANY_CHANGES;
        return { chi2, exact, p: exact ? exactEven(counts) : SS.chiSquareP(chi2, counts.length - 1) }
    }

    // Distances between every two rows in windows along the alignment: the share of differing letters
    // among columns where both have one. null where they share fewer than half a window.
    SS.windowDistances = (seqs, width = 20, step = Math.max(1, Math.floor(width / 2)), kind = 'Protein') => {
        const L = seqs[0]?.length ?? 0,
            pairs = [];
        for (let i = 0; i < seqs.length; i++)
            for (let j = i + 1; j < seqs.length; j++) pairs.push([i, j]);
        const starts = [];
        for (let s = 0; s + width <= Math.max(L, width) && s < L; s += step) starts.push(s);
        // The last columns get a window too, when the steps leave some over.
        if (starts.length && starts.at(-1) + width < L) starts.push(L - width);
        const d = starts.map(s => pairs.map(([i, j]) => {
            let both = 0,
                differ = 0;
            for (let c = s; c < Math.min(L, s + width); c++)
                if (known(seqs[i][c], kind) && known(seqs[j][c], kind)) {
                    both++;
                    differ += seqs[i][c] !== seqs[j][c]
                }
            return both * 2 >= Math.min(width, L - s) ? differ / both : null
        }));
        return { starts, width, pairs, d }
    };

    // Three rows column by column: all the same, one of them different, or all different.
    // The relative rate test of Tajima (1993) asks whether a and b changed equally often since they parted from c,
    // from the columns where only a or only b differs. The second test asks whether one of the three stands out.
    SS.threeRows = (a, b, c, kind = 'Protein') => {
        let sites = 0, same = 0, aOnly = 0, bOnly = 0, cOnly = 0, allDiffer = 0;
        for (let i = 0; i < a.length; i++) {
            if (!known(a[i], kind) || !known(b[i], kind) || !known(c[i], kind)) continue;
            sites++;
            if (a[i] === b[i] && b[i] === c[i]) same++;
            else if (b[i] === c[i]) aOnly++;
            else if (a[i] === c[i]) bOnly++;
            else if (a[i] === b[i]) cOnly++;
            else allDiffer++
        }
        return { sites, same, aOnly, bOnly, cOnly, allDiffer, rate: evenly([aOnly, bOnly]), odd: evenly([aOnly, bOnly, cOnly]) }
    };

    // Where each window lies between three rows: the three distances, and a point of a triangle whose corners mean
    // "this row stands out". A row's weight is the length of its own branch in the tree of the three: its distances to the
    // other two, less the distance between those. In the middle all three are equally far apart, and a corner means that
    // the other two are the same. A branch shorter than nothing counts as 0.
    SS.threeWindows = (seqs, width = 20, kind = 'Protein') => {
        const w = SS.windowDistances(seqs.slice(0, 3), width, undefined, kind);
        return w.starts.map((start, k) => {
            const [ab, ac, bc] = w.d[k];
            if ([ab, ac, bc].some(x => x === null)) return { start, ab, ac, bc, share: null };
            const own = [ab + ac - bc, ab + bc - ac, ac + bc - ab].map(x => Math.max(0, x)),
                sum = own[0] + own[1] + own[2];
            return { start, ab, ac, bc, share: own.map(x => sum ? x / sum : 1 / 3) }
        })
    };

    /* many rows */

    // Columns that change together: mutual information with the average product correction of Dunn et al. (2008).
    // Columns that are the same in every row, or that are more than half gaps, are left out. `random` adds a test:
    // each column's letters are shuffled among the rows, and p is the share of shuffles whose best pair reaches the value.
    // With `later` the shuffles are left to the caller: each call of `again` is one, and `result` gives the pairs with their p.
    SS.coupledColumns = (seqs, kind = 'Protein', { random = null, rounds = 99, most = 20, longest = 400, later = false } = {}) => {
        const n = seqs.length,
            L = seqs[0]?.length ?? 0,
            used = [];
        let vary = 0;
        for (let c = 0; c < L; c++) {
            const letters = seqs.map(s => s[c]),
                filled = letters.filter(x => known(x, kind));
            if (filled.length * 2 > n && new Set(filled).size > 1 && ++vary <= longest) used.push(c)
        }
        // Letters as numbers from 0, and -1 for none, so that pairs are counted in arrays.
        const codes = used.map(c => seqs.map(s => known(s[c], kind) ? s.charCodeAt(c) - 65 : -1)),
            joint = new Uint16Array(26 * 26),
            one = new Uint16Array(26),
            two = new Uint16Array(26);
        const score = cols => {
            const m = cols.length,
                MI = cols.map(() => new Float64Array(m));
            for (let x = 0; x < m; x++)
                for (let y = x + 1; y < m; y++) {
                    const a = cols[x], b = cols[y];
                    joint.fill(0);
                    one.fill(0);
                    two.fill(0);
                    let both = 0;
                    for (let r = 0; r < n; r++) {
                        const p = a[r], q = b[r];
                        if (p < 0 || q < 0) continue;
                        both++;
                        joint[p * 26 + q]++;
                        one[p]++;
                        two[q]++
                    }
                    let mi = 0;
                    for (let r = 0; r < n; r++) {
                        const p = a[r], q = b[r];
                        if (p < 0 || q < 0) continue;
                        const k = joint[p * 26 + q];
                        // Each pair of letters is added once.
                        joint[p * 26 + q] = 0;
                        if (k) mi += k / both * Math.log(k * both / one[p] / two[q])
                    }
                    MI[x][y] = MI[y][x] = both > 1 ? mi : 0
                }
            const mean = MI.map(r => r.reduce((a, b) => a + b, 0) / Math.max(1, m - 1)),
                all = mean.reduce((a, b) => a + b, 0) / Math.max(1, m),
                out = [];
            // With only two columns there are no others to tell what they share by history, so nothing is taken off.
            for (let x = 0; x < m; x++)
                for (let y = x + 1; y < m; y++) out.push([x, y, MI[x][y] - (m > 2 && all ? mean[x] * mean[y] / all : 0), MI[x][y]]);
            return out
        };
        const found = score(codes).sort((p, q) => q[2] - p[2]).slice(0, most),
            best = [],
            again = () => best.push(score(codes.map(col => SS.shuffleList ? SS.shuffleList(col, random) : col)).reduce((m, p) => Math.max(m, p[2]), -Infinity)),
            result = () => found.map(([x, y, apc, mi]) => ({ a: used[x], b: used[y], score: apc, mi, p: best.length ? (best.filter(t => t >= apc - 1e-12).length + 1) / (best.length + 1) : null }));
        if (random && found.length && !later)
            for (let k = 0; k < rounds; k++) again();
        return { columns: used.length, vary, pairs: result(), again, result }
    };

    const SIZE = { Protein: 20, DNA: 4, RNA: 4 };
    // A site-independent statistical energy for each row: minus the summed log frequency of its letters among the other rows.
    // It is a profile model, the Potts model without couplings, so it cannot see letters that only work in pairs.
    // One pseudocount is spread evenly over the 4 or 20 letters.
    // Low energy means letters that the family uses; `z` says how far a row lies from the others.
    SS.siteEnergy = (seqs, kind = 'Protein') => {
        const q = SIZE[kind] ?? 20,
            // How often each letter stands in a column, in all rows. Each row takes its own letter off again.
            columns = Array.from({ length: seqs[0]?.length ?? 0 }, (_, c) => {
                const count = {};
                let n = 0;
                for (const s of seqs)
                    if (known(s[c], kind)) {
                        count[s[c]] = (count[s[c]] ?? 0) + 1;
                        n++
                    }
                return { count, n }
            }),
            raw = seqs.map(s => {
                let energy = 0,
                    sites = 0;
                for (let c = 0; c < s.length; c++) {
                    if (!known(s[c], kind) || columns[c].n < 2) continue;
                    energy -= Math.log((columns[c].count[s[c]] - 1 + 1 / q) / columns[c].n);
                    sites++
                }
                return { energy, sites, perSite: sites ? energy / sites : null }
            }),
            per = raw.map(x => x.perSite).filter(x => x !== null),
            mean = per.reduce((a, b) => a + b, 0) / (per.length || 1),
            sd = Math.sqrt(per.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, per.length - 1));
        return raw.map(x => ({ ...x, z: x.perSite === null || !sd ? null : (x.perSite - mean) / sd }))
    };

    // The alignment as a plane, with every letter that agrees with its column's most common letter as a mass,
    // as heavy as the share of rows that agree. The depth of a place is the softened gravitational potential of those masses,
    // so conserved stretches sink into wells. Long alignments are summed into at most `most` columns.
    SS.landscape = (seqs, kind = 'Protein', { reach = 6, soft = 1, most = 240 } = {}) => {
        const n = seqs.length,
            L = seqs[0]?.length ?? 0,
            bin = Math.max(1, Math.ceil(L / most)),
            W = Math.ceil(L / bin),
            mass = seqs.map(() => new Float64Array(W)),
            weight = new Float64Array(L);
        for (let c = 0; c < L; c++) {
            const count = new Map;
            for (const s of seqs)
                if (known(s[c], kind)) count.set(s[c], (count.get(s[c]) ?? 0) + 1);
            let top = null, k = 0;
            for (const [x, m] of count) if (m > k) [top, k] = [x, m];
            weight[c] = k / n;
            seqs.forEach((s, r) => {
                if (s[c] === top) mass[r][Math.floor(c / bin)] += weight[c] / bin
            })
        }
        const depth = seqs.map(() => new Float64Array(W));
        let deepest = 0;
        for (let r = 0; r < n; r++)
            for (let x = 0; x < W; x++) {
                let phi = 0;
                for (let rr = Math.max(0, r - reach); rr <= Math.min(n - 1, r + reach); rr++)
                    for (let xx = Math.max(0, x - reach); xx <= Math.min(W - 1, x + reach); xx++)
                        if (mass[rr][xx]) phi -= mass[rr][xx] / Math.sqrt((rr - r) ** 2 + (xx - x) ** 2 + soft * soft);
                depth[r][x] = phi;
                deepest = Math.min(deepest, phi)
            }
        return { depth: depth.map(r => Array.from(r)), bin, columns: W, deepest, conserved: Array.from(weight) }
    }
})();
