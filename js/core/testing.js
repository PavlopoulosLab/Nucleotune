'use strict';
// What tests share: corrections for many tests, and how strong a difference is.
globalThis.SS ??= {};
SS.CORRECTIONS = ['Benjamini and Hochberg', 'Holm', 'Bonferroni', 'None'];
// The p values corrected for their number, in the order given.
SS.adjustP = (list, method = SS.CORRECTIONS[0]) => {
    if (method === 'None') return [...list];
    if (method === 'Bonferroni') return list.map(p => Math.min(1, p * list.length));
    if (method !== 'Holm') return SS.correctedP(list);
    const order = list.map((_, i) => i).sort((a, b) => list[a] - list[b]),
        out = [];
    let most = 0;
    order.forEach((i, k) => out[i] = most = Math.max(most, Math.min(1, list[i] * (list.length - k))));
    return out
};
// How strongly the letters of a column go with the group, from 0 to 1 (Cramér, 1946). `count` is { letter: [in the first, in the second] }.
SS.cramersV = count => {
    const list = Object.values(count),
        side = [0, 1].map(k => list.reduce((sum, n) => sum + n[k], 0)),
        all = side[0] + side[1];
    if (list.length < 2 || !side[0] || !side[1]) return 0;
    let chi = 0;
    for (const n of list) for (const k of [0, 1]) {
        const expected = (n[0] + n[1]) * side[k] / all;
        chi += (n[k] - expected) ** 2 / expected
    }
    return Math.sqrt(Math.min(1, chi / all))
};
