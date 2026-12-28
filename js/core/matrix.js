'use strict';
// Position frequency matrices and profiles as probabilities: JASPAR, MEME, TRANSFAC, HMMER3 and plain tables.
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
            // The file rounds its numbers, so the shares of the letters are brought back to a sum of 1.
            const shares = letters.map((_, k) => chance(v[k + 1])),
                sum = shares.reduce((a, b) => a + b, 0) || 1;
            positions.push(Object.fromEntries(letters.map((x, k) => [x, share * shares[k] / sum])));
            [mm, mi, , , , dm] = moves(lines[i + 2]);
            there = share * (mm + mi) + (1 - share) * dm
        }
        return { format: 'HMMER profile', positions, whole: 1, more: lines.slice(1).some(l => /^HMMER3\//.test(l)), sites: +(/^NSEQ\s+(\d+)/m.exec(lines.join('\n'))?.[1] ?? 0) }
    }
    // The letters stand over the columns, and each line is a position. A first column without a letter counts the positions.
    function readTable(lines) {
        const cut = l => l.split(/\s*[,;\t]\s*|\s+/),
            head = cut(lines[0]).map(x => x.trim()),
            // Nucleotune saves a profile with the chance of a gap and the number of sites after the letters.
            own = head.length > 2 && /^gap$/i.test(head.at(-2)) && /^sites$/i.test(head.at(-1)) ? 2 : 0,
            from = head.length && !/^[A-Z]$/i.test(head[0]) && /^(pos(ition)?|#|column|)$/i.test(head[0]) ? 1 : 0,
            letters = head.slice(from, head.length - own).map(x => x.toUpperCase());
        if (letters.length < 4 || lines.length < 2 || letters.some(x => !/^[A-Z]$/.test(x)) || new Set(letters).size < letters.length) return null;
        const body = lines.slice(1).map(cut);
        if (!body.every(allNumbers)) return null;
        const extra = body[0].length - letters.length - own;
        if (extra < 0 || extra > 1 || body.some(v => v.length !== body[0].length)) fail('every line needs one number for each letter.');
        return { format: 'Frequency table', positions: body.map(v => Object.fromEntries(letters.map((x, k) => [x, +v[k + extra]]))), ...own && { whole: 1, counts: body.map(v => +v.at(-1)) } }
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

    // How far shares can miss their sum because the file rounds them: half of the last digit for every letter.
    const rounding = positions => {
        const values = positions.flatMap(Object.values),
            digits = [1, 2, 3, 4].find(d => values.every(v => Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) < 1e-6)) ?? 5;
        return Math.max(.02, Math.min(.25, Object.keys(positions[0]).length * .5 / 10 ** digits + 1e-6))
    };
    // The probability of each letter at each position. Counts are divided by their sum. Shares are taken as they are, and
    // where they add up to less than 1, the rest is the chance of a gap. `sites` says how many sequences a position was
    // counted in, for the correction of few rows, and is 0 where the file does not tell or has corrected its numbers itself.
    // `counts` has that number for each position, where the file gives it.
    SS.matrixProfile = ({ format, positions, whole, sites = 0, counts, more }) => {
        const total = p => Object.values(p).reduce((a, b) => a + b, 0),
            integers = positions.every(p => Object.values(p).every(Number.isInteger));
        // Percentages have decimals and add up to 100 at most.
        if (!whole && !integers && Math.abs(Math.max(...positions.map(total)) - 100) < 2) positions = positions.map(p => Object.fromEntries(Object.entries(p).map(([x, v]) => [x, v / 100])));
        const sums = positions.map(total),
            most = Math.max(...sums),
            counted = !whole && most > 1 + (integers ? 0 : rounding(positions));
        if (!(most > 0)) fail('all numbers are 0.');
        return {
            format, more: !!more,
            sites: counts ? Math.max(...counts) : counted ? Math.round(most) : whole ? 0 : sites,
            positions: positions.map((p, i) => {
                // The rounding of shares leaves sums a little under or over 1.
                const n = !sums[i] ? 0 : counted || sums[i] >= (whole ? .9995 : .98) ? 1 : sums[i],
                    c = {};
                for (const [x, v] of Object.entries(p)) if (v > 0) c[x.toUpperCase()] = v / sums[i] * n;
                return { n, c, sites: counts ? counts[i] : counted ? Math.round(sums[i]) : whole ? 0 : Math.round(sites * n) }
            })
        }
    };
    // Files hold up to thousands of matrices, and only the first is read, so only that is kept.
    const firstOnly = (text, m) => {
        if (!m.more) return text;
        const lines = text.split(/\r\n?|\n/),
            after = (test, from) => lines.findIndex((l, i) => i >= from && test.test(l.trim())),
            // Where the numbers of the first matrix begin, and what comes after them. What stands before may use the same words.
            [start, next] = {
                'JASPAR matrix': [/\S/, /^>/],
                'MEME motif': [/^letter-probability matrix/i, /^(MOTIF\b|letter-probability matrix)/i],
                'TRANSFAC matrix': [/^P[0O]\s+[A-Z](\s+[A-Z])+$/i, /^(\/\/$|P[0O]\s)/i],
                'HMMER profile': [/^HMM\s/, /^\/\/$/]
            }[m.format],
            end = after(next, after(start, 0) + 1);
        if (end < 0) return text;
        const cut = lines.slice(0, end + (lines[end].trim() === '//')).join('\n') + '\n';
        // What is kept has to give the same matrix again.
        try {
            return JSON.stringify(SS.readMatrix(cut)?.positions) === JSON.stringify(m.positions) ? cut : text
        } catch {
            return text
        }
    };
    // The one row that stands for a profile in the alignment.
    SS.CONSENSUS_ROW = 'Consensus of the profile';
    // Until version 1.0.0 a matrix became rows with this name, and sessions saved then still hold them.
    SS.MATRIX_ROW = 'Matrix row ';
    SS.fromMatrix = rows => rows.length > 1 && rows.every(r => r.name.startsWith(SS.MATRIX_ROW));
    // The matrix with its own text and what the visitor has to know, or null.
    SS.readProfile = text => {
        const m = SS.readMatrix(text);
        return m && {
            text: firstOnly(text, m), format: m.format, profile: { ...SS.matrixProfile(m), letters: Object.keys(m.positions[0]).join('').toUpperCase() },
            note: 'Its probabilities are used as they are. The row shows the most probable letter of each position and is no real sequence.' +
                (m.format === 'HMMER profile' ? ' The insertions of the profile are left out.' : '') + (m.more ? ' The file holds several matrices. Only the first was read.' : '')
        }
    }
})();
