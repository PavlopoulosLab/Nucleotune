'use strict';
// Values of one's own for each position: measurements, predictions or scores from a table (CSV, TSV or pasted from a spreadsheet).
globalThis.SS ??= {};
(() => {
    const COLUMNS = 20,
        LINES = 1e5;

    function cellsOf(line, by) {
        const out = [];
        let cell = '',
            quoted = false;
        for (let k = 0; k < line.length; k++) {
            const x = line[k];
            if (quoted) {
                if (x !== '"') cell += x;
                else if (line[k + 1] === '"') cell += line[++k];
                else quoted = false
            } else if (x === '"' && !cell.trim()) {
                quoted = true;
                cell = ''
            } else if (x === by) {
                out.push(cell.trim());
                cell = ''
            } else cell += x
        }
        return [...out, cell.trim()]
    }

    // The first column holds the positions, from 1, and every other one a track. A single column counts from 1 by itself.
    // An empty cell, NA or any other word is no value. Returns { tracks: [{ name, at: [[position, value]] }], skipped }.
    SS.readValues = text => {
        // One column with decimal commas: some lines are whole numbers, or start with a zero, which is no position.
        const cells = String(text).split(/\s*\n\s*/).filter(Boolean);
        if (cells.every(c => /^-?\d+(,\d+)?$/.test(c)) && cells.some(c => c.includes(',')) && cells.some(c => !c.includes(',') || /^-?0,/.test(c))) text = cells.join('\n').replaceAll(',', '.');
        const all = String(text).split(/\r\n?|\n/).filter(l => !l.startsWith('#')),
            // In a single column an empty cell keeps its place. In a table it is only an empty line.
            single = !all.some(l => /[\t;,]/.test(l)),
            first = all.findIndex(l => l.trim()),
            lines = single && first >= 0 ? all.slice(first, all.findLastIndex(l => l.trim()) + 1) : all.filter(l => l.trim());
        if (lines.length > LINES) throw Error('The table has more than ' + LINES.toLocaleString('en') + ' lines. Keep those of your sequences and try again');
        const by = ['\t', ';', ','].find(x => lines[0]?.includes(x)) ?? ',',
            // Cells from a spreadsheet may have a comma for the decimal point. Three digits after it could be thousands.
            commas = by === ';' || by === '\t' && !/\d\.\d/.test(text) && /(^|\t)\s*-?(0,\d+|\d+,(\d{1,2}|\d{4,}))\s*(\t|$)/m.test(text),
            number = s => {
                const x = commas ? s.replace(',', '.') : s;
                return x !== '' && Number.isFinite(Number(x)) ? Number(x) : null
            },
            table = lines.map(l => cellsOf(l, by)),
            heading = table[0]?.every(x => number(x) === null) ? table.shift() : null,
            alone = table.every(r => r.length === 1),
            wide = alone ? 1 : Math.min(COLUMNS + 1, Math.max(0, ...table.map(r => r.length))),
            tracks = Array.from({ length: alone ? wide : wide - 1 }, (_, k) => ({ name: (heading?.[alone ? k : k + 1] || 'Values ' + (k + 1)).replace(/\s+/g, ' ').slice(0, 60), at: [] }));
        let skipped = 0;
        table.forEach((r, line) => {
            const position = alone ? line + 1 : number(r[0]);
            if (!Number.isInteger(position) || position < 1) return skipped++;
            tracks.forEach((t, k) => {
                const v = number(r[alone ? k : k + 1] ?? '');
                if (v !== null) t.at.push([position, v])
            })
        });
        const full = tracks.filter(t => t.at.length);
        if (!full.length) throw Error('There are no numbers in this table. The first column holds the position and the others the values');
        return { tracks: full, skipped }
    };

    // One value or null for each of the columns. With a sequence, positions count its letters without the gaps.
    SS.placeValues = ({ at }, columns, seq) => {
        const values = Array(columns).fill(null),
            place = seq ? [...seq].flatMap((x, i) => SS.isGap(x) ? [] : [i]) : null;
        let outside = 0;
        for (const [position, v] of at) {
            const i = place ? place[position - 1] : position - 1;
            if (i >= 0 && i < columns) values[i] = v;
            else outside++
        }
        return { values, outside }
    };

    // The mean of the values within a window around each column. A column without any near it stays empty.
    SS.slide = (values, width) => {
        const half = Math.floor(width / 2);
        return half < 1 ? values : values.map((_, i) => {
            const near = values.slice(Math.max(0, i - half), i + half + 1).filter(v => v !== null);
            return near.length ? near.reduce((a, v) => a + v, 0) / near.length : null
        })
    }
})();
