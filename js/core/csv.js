'use strict';
(() => {
    const SS = globalThis.SS ||= {};
    // A spreadsheet runs a cell that starts like a formula, even in quotes, so such text gets an apostrophe in front.
    // Numbers and a lone gap sign are safe as they are.
    const safe = x => {
            const s = String(x ?? ''),
                risky = typeof x === 'string' && /^\s*[=+\-@]./s.test(s) && !/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(s);
            return risky ? "'" + s : s
        },
        cell = x => '"' + safe(x).replaceAll('"', '""') + '"';
    SS.csv = table => table.map(row => row.map(cell).join(',')).join('\r\n');
    // Without quotes, so a tab or a new line in a cell becomes a space.
    SS.tsv = table => table.map(row => row.map(x => safe(x).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\r\n')
})();
