'use strict';
// Position frequency matrices and profiles as sequences: JASPAR, MEME, TRANSFAC, HMMER3 and plain tables.
(() => {
    const SS = globalThis.SS ||= {};
    const NUMBER = /^-?\d*\.?\d+(?:e[-+]?\d+)?$/i,
        ROWS = 64,
        numbers = s => s.replace(/[[\]]/g, ' ').trim().split(/[\s,;]+/).filter(Boolean),
        allNumbers = list => list.length > 0 && list.every(x => NUMBER.test(x)),
        AMINO = 'ACDEFGHIKLMNPQRSTVWY';
    const fail = why => {
        throw Error('The matrix cannot be read: ' + why)
    };
    // Lists by letter as one object for each position.
    const turned = (letters, lists) => {
        if (lists.some(l => l.length !== lists[0].length)) fail('every letter needs the same number of positions.');
        return lists[0].map((_, i) => Object.fromEntries(letters.map((x, k) => [x, +lists[k][i]])))
    };

    function readJaspar(lines) {
        const at = lines[0].startsWith('>') ? 1 : 0,
            next = lines.findIndex((l, i) => i >= at && l.startsWith('>')),
            body = lines.slice(at, next < 0 ? undefined : next),
            named = body.map(l => /^([A-Z])\s*[|:]?\s*(\[?.*)$/i.exec(l));
        if (body.length && named.every(m => m && allNumbers(numbers(m[2])))) {
            const letters = named.map(m => m[1].toUpperCase());
            if (letters.length < 4 || new Set(letters).size < letters.length) return null;
            return { format: 'JASPAR matrix', positions: turned(letters, named.map(m => numbers(m[2]))), more: next > 0 }
        }
        // The older form has four lines of numbers, for A, C, G and T.
        if (at && body.length === 4 && body.every(l => allNumbers(numbers(l)))) return { format: 'JASPAR matrix', positions: turned([...'ACGT'], body.map(numbers)), more: next > 0 };
        return null
    }
    function readMeme(lines) {
        const at = lines.findIndex(l => /^letter-probability matrix/i.test(l));
        if (at < 0) return null;
        const given = /^ALPHABET\s*=?\s*([A-Z]+)/im.exec(lines.join('\n'))?.[1],
            width = +(/alength\s*=\s*(\d+)/.exec(lines[at])?.[1] ?? 4),
            letters = given?.length === width ? given : width === 20 ? AMINO : 'ACGT',
            body = [];
        for (const l of lines.slice(at + 1)) {
            const v = numbers(l);
            if (!allNumbers(v)) break;
            if (v.length !== letters.length) fail('line ' + (body.length + 1) + ' has ' + v.length + ' numbers for ' + letters.length + ' letters.');
            body.push(v)
        }
        if (!body.length) fail('the motif has no positions.');
        return {
            format: 'MEME motif', sites: +(/nsites\s*=\s*(\d+)/.exec(lines[at])?.[1] ?? 0), more: lines.slice(at + 1).some(l => /^letter-probability matrix/i.test(l)),
            positions: body.map(v => Object.fromEntries([...letters].map((x, k) => [x, +v[k]])))
        }
    }
    function readTransfac(lines) {
        const at = lines.findIndex(l => /^P[0O]\s+[A-Z](\s+[A-Z])+$/i.test(l));
        if (at < 0) return null;
        const letters = lines[at].toUpperCase().split(/\s+/).slice(1),
            positions = [];
        for (const l of lines.slice(at + 1)) {
            if (!/^\d+\s/.test(l)) break;
            const v = l.split(/\s+/).slice(1, 1 + letters.length);
            if (v.length < letters.length || !allNumbers(v)) fail('position ' + (positions.length + 1) + ' has too few numbers.');
            positions.push(Object.fromEntries(letters.map((x, k) => [x, +v[k]])))
        }
        return positions.length ? { format: 'TRANSFAC matrix', positions, more: lines.slice(at + 1).some(l => /^P[0O]\s/i.test(l)) } : null
    }
    // The match states of a profile: the share of each letter, times the share of sequences that do not skip the position.
    // It holds -ln(p), and * for 0.
    function readHmmer(lines) {
        const at = lines.findIndex(l => /^HMM\s/.test(l)),
            letters = lines[at]?.split(/\s+/).slice(1) ?? [];
        if (at < 0 || letters.length < 4) fail('the profile has no HMM section.');
        const chance = x => x === '*' ? 0 : Math.exp(-x),
            moves = l => l.split(/\s+/).slice(0, 7).map(chance),
            first = lines.findIndex((l, i) => i > at && /^1\s/.test(l)),
            positions = [];
        if (first < 0) fail('the profile has no positions.');
        // From the line before position k: the share of sequences that match at k.
        let [mm, mi, , , , dm] = moves(lines[first - 1]),
            there = mm + mi;
        for (let i = first; i + 2 < lines.length && lines[i] !== '//'; i += 3) {
            const v = lines[i].split(/\s+/);
            if (+v[0] !== positions.length + 1) fail('position ' + (positions.length + 1) + ' is missing.');
            const share = Math.min(1, there);
            positions.push(Object.fromEntries(letters.map((x, k) => [x, share * chance(v[k + 1])])));
            [mm, mi, , , , dm] = moves(lines[i + 2]);
            there = share * (mm + mi) + (1 - share) * dm
        }
        return { format: 'HMMER profile', positions, whole: 1, more: lines.slice(1).some(l => /^HMMER3\//.test(l)), sites: +(/^NSEQ\s+(\d+)/m.exec(lines.join('\n'))?.[1] ?? 0) }
    }
    // The letters stand over the columns, and each line is a position. A first column without a letter counts the positions.
    function readTable(lines) {
        const cut = l => l.split(/\s*[,;\t]\s*|\s+/),
            head = cut(lines[0]).map(x => x.trim()),
            from = head.length && !/^[A-Z]$/i.test(head[0]) && /^(pos(ition)?|#|column|)$/i.test(head[0]) ? 1 : 0,
            letters = head.slice(from).map(x => x.toUpperCase());
        if (letters.length < 4 || lines.length < 2 || letters.some(x => !/^[A-Z]$/.test(x)) || new Set(letters).size < letters.length) return null;
        const body = lines.slice(1).map(cut);
        if (!body.every(allNumbers)) return null;
        const extra = body[0].length - letters.length;
        if (extra < 0 || extra > 1 || body.some(v => v.length !== body[0].length)) fail('every line needs one number for each letter.');
        return { format: 'Frequency table', positions: body.map(v => Object.fromEntries(letters.map((x, k) => [x, +v[k + extra]]))) }
    }

    // Null when the text is no matrix.
    SS.readMatrix = text => {
        const lines = text.split(/\r\n?|\n/).map(l => l.trim()).filter(Boolean);
        if (!lines.length) return null;
        const made = /^HMMER3\//.test(lines[0]) ? readHmmer(lines) : lines.some(l => /^MEME version/i.test(l)) ? readMeme(lines) ?? fail('the MEME file has no motif.') : readTransfac(lines) ?? readJaspar(lines) ?? readTable(lines);
        if (!made) return null;
        for (const p of made.positions) for (const v of Object.values(p)) if (v < 0) fail('a number is below 0. A matrix of scores cannot be used, only counts or shares.');
        return made
    };

    // Rows whose columns hold the letters of the matrix in its proportions. Letters are put into the rows at random, so
    // only what is said about a column is true. Where a position adds up to less than the others, the rest is gaps.
    SS.matrixRows = ({ positions, whole, sites = 0 }) => {
        const sums = positions.map(p => Object.values(p).reduce((a, b) => a + b, 0)),
            most = whole ?? Math.max(...sums);
        if (!(most > 0)) fail('all numbers are 0.');
        const counted = !whole && positions.every(p => Object.values(p).every(Number.isInteger)) && most > 1,
            wanted = counted ? most : sites,
            // The rounding of shares leaves sums a little under 1. That is no gap.
            full = s => s >= most * .98 ? s : most,
            n = wanted >= 2 && wanted <= ROWS ? wanted : ROWS,
            seed = positions.length * 7919 + n;
        let state = seed,
            worst = 0;
        const random = () => (state = Math.imul(state ^ state >>> 15, 1 | state) + 0x6D2B79F5 | 0, ((state ^ state >>> 14) >>> 0) / 4294967296),
            rows = Array.from({ length: n }, () => []);
        positions.forEach((p, i) => {
            const all = full(sums[i]),
                exact = [...Object.entries(p), ['-', Math.max(0, all - sums[i])]].filter(x => x[1] > 0).map(([x, v]) => ({ x, v: v / all * n, k: Math.floor(v / all * n + 1e-9) }));
            let left = n - exact.reduce((s, e) => s + e.k, 0);
            for (const e of [...exact].sort((a, b) => b.v - b.k - (a.v - a.k) || (a.x < b.x ? -1 : 1))) if (left-- > 0) e.k++;
            for (const e of exact) worst = Math.max(worst, Math.abs(e.v - e.k) / n);
            const letters = exact.flatMap(e => Array(e.k).fill(e.x));
            for (let k = letters.length - 1; k > 0; k--) {
                const j = Math.floor(random() * (k + 1));
                [letters[k], letters[j]] = [letters[j], letters[k]]
            }
            letters.forEach((x, k) => rows[k].push(x))
        });
        return { n, worst, sites: wanted, text: rows.map((r, k) => '>' + SS.MATRIX_ROW + (k + 1) + '\n' + r.join('')).join('\n') }
    };
    // How the rows made from a matrix are called. By this name they are known again after a session is opened.
    SS.MATRIX_ROW = 'Matrix row ';
    SS.fromMatrix = rows => rows.length > 1 && rows.every(r => r.name.startsWith(SS.MATRIX_ROW));
    // The matrix as FASTA, with what the visitor has to know, or null.
    SS.matrixFasta = text => {
        const m = SS.readMatrix(text);
        if (!m) return null;
        const { text: fasta, n, worst } = SS.matrixRows(m),
            points = worst * 100;
        return {
            text: fasta, format: m.format,
            note: 'The ' + n + ' rows are made from the matrix and are not real sequences. Each column has the letters of its position' + (points < .05 ? '' : ', at most ' + points.toFixed(1) + ' percentage points off') + '. Tests that compare rows mean nothing here.' +
                (m.format === 'HMMER profile' ? ' The insertions of the profile are left out.' : '') + (m.more ? ' The file holds several matrices. Only the first was read.' : '')
        }
    }
})();
