'use strict';
(() => {
    const SS = globalThis.SS ||= {};
    const isGap = x => '-.*'.includes(x);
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
    }
})();
