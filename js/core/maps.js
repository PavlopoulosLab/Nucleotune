'use strict';
// Square maps: two sequences or two structures against each other. Nothing here touches the page.
(() => {
    const SS = globalThis.SS ||= {},
        isGap = x => '-.*'.includes(x);
    // A dot plot of two sequences without their gaps. Each value is how many of the letters in a window around that pair
    // are the same, from 0 to 1. A window evens out the dots that chance alone would give.
    SS.dotPlot = (a, b, window = 11) => {
        const clean = s => {
                const at = [];
                Array.from(s).forEach((x, i) => isGap(x) || at.push(i));
                return at
            },
            columnsA = clean(a),
            columnsB = clean(b),
            n = columnsA.length,
            m = columnsB.length,
            values = new Float32Array(n * m),
            half = window >> 1;
        // Along each diagonal the count is carried on: one pair comes in, one goes out.
        for (let d = 1 - n; d < m; d++) {
            const from = Math.max(0, -d),
                to = Math.min(n, m - d),
                same = i => i >= from && i < to && a[columnsA[i]] === b[columnsB[i + d]] ? 1 : 0;
            let count = 0;
            for (let i = from; i < Math.min(to, from + half); i++) count += same(i);
            for (let i = from; i < to; i++) {
                count += same(i + half) - same(i - half - 1);
                // At the ends the window is shorter, and what is missing counts as different.
                values[i * m + i + d] = count / (2 * half + 1)
            }
        }
        return { n, m, values, columnsA, columnsB }
    };
    // Distances between all alpha carbons of one structure, by letter. Not a number where one is missing.
    SS.contactMap = ca => {
        const n = ca.length,
            out = new Float32Array(n * n).fill(NaN);
        for (let i = 0; i < n; i++)
            for (let j = i; j < n; j++)
                if (ca[i] && ca[j]) out[i * n + j] = out[j * n + i] = Math.hypot(ca[i][0] - ca[j][0], ca[i][1] - ca[j][1], ca[i][2] - ca[j][2]);
        return out
    };
    // How much farther apart two residues are in b than in a, for the columns that both have. No superposition is needed.
    SS.distanceDifference = (a, b, lettersA, lettersB) => {
        const columns = lettersA.flatMap((k, i) => k >= 0 && lettersB[i] >= 0 && a[k] && b[lettersB[i]] ? [i] : []),
            pick = (ca, letters) => SS.contactMap(columns.map(i => ca[letters[i]])),
            [p, q] = [pick(a, lettersA), pick(b, lettersB)];
        return { columns, values: q.map((v, i) => v - p[i]) }
    };
    // The share of the same letters for every pair of rows, over the columns that both have. Null where none is shared.
    // With the kind of molecule, uncertain letters such as N or X do not count.
    SS.identities = (seqs, kind) => seqs.map((a, i) => seqs.map((b, j) => {
        if (i === j) return 1;
        const none = kind ? x => !SS.isKnown(x, kind) : isGap;
        let same = 0,
            both = 0;
        for (let c = 0; c < a.length; c++)
            if (!none(a[c]) && !none(b[c])) {
                both++;
                same += a[c] === b[c]
            }
        return both ? same / both : null
    }));

    // Rows as points in a plane, so that their distances there come as near as they can to the real ones (Gower, 1966).
    // `share` is how much of all the distance the plane holds, from 0 to 1.
    SS.rowPoints = D => {
        const n = D.length,
            mean = D.map(r => r.reduce((s, d) => s + d * d, 0) / n),
            all = mean.reduce((s, x) => s + x, 0) / n,
            M = D.map((r, i) => r.map((d, j) => (mean[i] + mean[j] - all - d * d) / 2)),
            V = D.map((_, i) => D.map((_, j) => +(i === j)));
        // Jacobi: turns two axes at a time until none depends on another.
        for (let round = 0; round < 60; round++) {
            let off = 0;
            for (let p = 0; p < n; p++)
                for (let q = p + 1; q < n; q++) {
                    if (Math.abs(M[p][q]) < 1e-14) continue;
                    off += M[p][q] ** 2;
                    const w = (M[q][q] - M[p][p]) / 2 / M[p][q],
                        t = (w < 0 ? -1 : 1) / (Math.abs(w) + Math.sqrt(w * w + 1)),
                        c = 1 / Math.sqrt(t * t + 1),
                        s = t * c;
                    for (let k = 0; k < n; k++)[M[k][p], M[k][q]] = [c * M[k][p] - s * M[k][q], s * M[k][p] + c * M[k][q]];
                    for (let k = 0; k < n; k++)[M[p][k], M[q][k]] = [c * M[p][k] - s * M[q][k], s * M[p][k] + c * M[q][k]];
                    for (let k = 0; k < n; k++)[V[k][p], V[k][q]] = [c * V[k][p] - s * V[k][q], s * V[k][p] + c * V[k][q]]
                }
            if (off < 1e-20) break
        }
        const size = M.map((r, i) => r[i]),
            [x, y] = size.map((_, i) => i).sort((a, b) => size[b] - size[a]),
            total = size.reduce((s, v) => s + Math.abs(v), 0),
            // An axis has no direction of its own. The row farthest out on it is on its right, or on top.
            axis = k => {
                if (k === undefined || size[k] <= 1e-12) return Array(n).fill(0);
                const far = V.reduce((b, r) => Math.abs(r[k]) > Math.abs(b) + 1e-9 ? r[k] : b, 0);
                return V.map(r => r[k] * Math.sqrt(size[k]) * Math.sign(far))
            },
            [xs, ys] = [axis(x), axis(y)];
        return { points: xs.map((v, i) => [v, ys[i]]), share: total > 1e-12 ? (Math.max(0, size[x]) + Math.max(0, size[y] ?? 0)) / total : 1 }
    }
})();
