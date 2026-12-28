'use strict';
// A column of the sequence logo as notes.
(() => {
    const SS = globalThis.SS ||= {};
    SS.LOGO_WAYS = ['Chord', 'Arpeggio', 'Two most common letters', 'Three most common letters'];
    // One note for each letter, the most common first. It is as loud as the letter is tall in the logo, where a full
    // column is 1, so gaps and agreement count once. `late` and `long` are shares of the column.
    SS.logoNotes = (c, kind, rows, { how = SS.LOGO_WAYS[0], few = false } = {}) => {
        if (!c.n) return [];
        const top = SS.logoTop(kind),
            most = how.startsWith('Two') ? 2 : how.startsWith('Three') ? 3 : Infinity,
            heard = SS.logo(c, kind, rows, few).slice(0, most).map(({ letter, bits }) => ({ letter, loud: Math.min(1, bits / top) })).filter(x => x.loud > .001),
            part = how === 'Arpeggio' ? 1 / heard.length : 1;
        return heard.map((x, k) => ({ ...x, late: how === 'Arpeggio' ? k * part : 0, long: part }))
    }
})();
