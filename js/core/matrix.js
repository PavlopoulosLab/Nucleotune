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

    // The probability of each letter at each position. Counts are divided by their sum. Shares are taken as they are, and
    // where they add up to less than 1, the rest is the chance of a gap. `sites` says how many sequences a position was
    // counted in, for the correction of few rows, and is 0 where the file does not tell or has corrected its numbers itself.
    SS.matrixProfile = ({ format, positions, whole, sites = 0, more }) => {
        const sums = positions.map(p => Object.values(p).reduce((a, b) => a + b, 0)),
            most = Math.max(...sums),
            counted = !whole && most > 1.02;
        if (!(most > 0)) fail('all numbers are 0.');
        return {
            format, more: !!more,
            sites: counted ? Math.round(most) : whole ? 0 : sites,
            positions: positions.map((p, i) => {
                // The rounding of shares leaves sums a little under or over 1.
                const n = !sums[i] ? 0 : counted || sums[i] >= (whole ? .9995 : .98) ? 1 : sums[i],
                    c = {};
                for (const [x, v] of Object.entries(p)) if (v > 0) c[x.toUpperCase()] = v / sums[i] * n;
                return { n, c, sites: counted ? Math.round(sums[i]) : whole ? 0 : Math.round(sites * n) }
            })
        }
    };
    // Files hold up to thousands of matrices, and only the first is read, so only that is kept.
    const firstOnly = (text, m) => {
        if (!m.more) return text;
        const lines = text.split(/\r\n?|\n/),
            nth = (test, k) => lines.findIndex(l => test.test(l.trim()) && !k--),
            motif = nth(/^MOTIF\b/i, 1),
            end = m.format === 'JASPAR matrix' ? nth(/^>/, 1) : m.format === 'MEME motif' ? motif < 0 ? nth(/^letter-probability matrix/i, 1) : motif : nth(/^\/\/$/, 0) + 1;
        return end > 0 ? lines.slice(0, end).join('\n') + '\n' : text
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
            text: firstOnly(text, m), format: m.format, profile: SS.matrixProfile(m),
            note: 'Its probabilities are used as they are. The row shows the most probable letter of each position and is no real sequence.' +
                (m.format === 'HMMER profile' ? ' The insertions of the profile are left out.' : '') + (m.more ? ' The file holds several matrices. Only the first was read.' : '')
        }
    }
})();
