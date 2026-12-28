'use strict';
(() => {
    const SS = globalThis.SS ||= {};
    const isGap = SS.isGap;
    // Identity over columns where both sequences have a letter. With the kind of molecule, uncertain letters such as N or X do not count.
    SS.comparePair = (a, b, kind) => {
        const none = kind ? x => !SS.isKnown(x, kind) : isGap;
        let compared = 0,
            identical = 0;
        const diff = [];
        for (let i = 0; i < Math.min(a.length, b.length); i++) {
            if (none(a[i]) || none(b[i])) continue;
            compared++;
            if (a[i] === b[i]) identical++;
            else diff.push(i)
        }
        return { compared, identical, identity: compared ? identical / compared : null, diff }
    };
    // Two figures for a whole alignment: the identity of every pair of rows, averaged, and the share of cells without a letter.
    SS.alignmentFigures = (seqs, kind) => {
        const shares = seqs.flatMap((a, i) => seqs.slice(0, i).map(b => SS.comparePair(a, b, kind).identity)).filter(x => x !== null),
            cells = seqs.reduce((n, s) => n + s.length, 0);
        return {
            identity: shares.length ? shares.reduce((s, x) => s + x, 0) / shares.length : null,
            gaps: cells ? seqs.reduce((n, s) => n + Array.from(s).filter(isGap).length, 0) / cells : 0
        }
    }
})();
