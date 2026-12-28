'use strict';
// Motifs in sequences: well-known ones by their published pattern, and new ones by two searches.
// Every search gives a list of { name, text, places: [{ row, columns }], count, order }. For patterns and words, `expected` is
// how many the letters of the same rows alone would give. `order` puts the most surprising first. It comes from a simple model in which every letter is drawn
// apart from its neighbors. Real sequences are not like that, repetitive ones least of all, and related rows are no
// independent witnesses, so it orders and cuts the list and is never shown as a p value.
(() => {
    const SS = globalThis.SS ||= {},
        isGap = SS.isGap,
        // Letters that stand for one residue. The others were not read, so no search counts them.
        known = SS.isKnown,
        // Letters of a row without gaps, and the column of each.
        lettersOf = (seq, from, to) => {
            const letters = [],
                columns = [];
            for (let i = from; i <= to; i++) if (!isGap(seq[i])) {
                letters.push(seq[i]);
                columns.push(i)
            }
            return { letters, columns }
        },
        shares = letters => {
            const f = {};
            for (const x of letters) f[x] = (f[x] ?? 0) + 1 / letters.length;
            return f
        };

    // The patterns are in the PROSITE style that Find a motif reads. Each has the paper that described it.
    SS.KNOWN_MOTIFS = [
        ['Protein', 'N-glycosylation site', 'N-{P}-[ST]', 'Sugars are attached to this N', 'Marshall 1972', '10.1146/annurev.bi.41.070172.003325'],
        ['Protein', 'P-loop (Walker A)', '[AG]-x(4)-G-K-[ST]', 'Holds the phosphates of ATP or GTP', 'Walker et al. 1982', '10.1002/j.1460-2075.1982.tb01276.x'],
        ['Protein', 'DEAD box', 'D-E-A-D', 'Helicases that unwind RNA', 'Linder et al. 1989', '10.1038/337121a0'],
        ['Protein', 'C2H2 zinc finger', 'C-x(2,4)-C-x(12)-H-x(3,5)-H', 'Holds zinc and reads DNA', 'Miller et al. 1985', '10.1002/j.1460-2075.1985.tb03825.x'],
        ['Protein', 'Leucine zipper', 'L-x(6)-L-x(6)-L-x(6)-L', 'Two helices zip together', 'Landschulz et al. 1988', '10.1126/science.3289117'],
        ['Protein', 'Heme binding, CxxCH', 'C-x(2)-C-H', 'Binds a heme for good, as in cytochrome c', 'Allen et al. 2003', '10.1098/rstb.2002.1192'],
        ['Protein', 'Zinc protease, HExxH', 'H-E-x(2)-H', 'Holds the zinc that cuts proteins', 'Jongeneel et al. 1989', '10.1016/0014-5793(89)80471-5'],
        ['Protein', 'Serine hydrolase, GxSxG', 'G-x-S-x-G', 'The S that attacks in many lipases and proteases', 'Brenner 1988', '10.1038/334528a0'],
        ['Protein', 'Protein kinase, HRDxxxxN', 'H-R-D-[LIVM]-[KA]-x(2)-N', 'The loop that moves the phosphate', 'Hanks et al. 1988', '10.1126/science.3291115'],
        ['Protein', 'Cell attachment, RGD', 'R-G-D', 'Integrins hold on to it', 'Pierschbacher and Ruoslahti 1984', '10.1038/309030a0'],
        ['Protein', 'Nuclear localization signal', 'K-[KR]-x-[KR]', 'Sends the protein to the nucleus', 'Chelsky et al. 1989', '10.1128/mcb.9.6.2487-2492.1989'],
        ['Protein', 'Calcium-binding loop, EF-hand', 'D-x-[DNS]-x-[DNS]-x(3)-[DENSTQ]-x(2)-E', 'Wraps around calcium', 'Kretsinger and Nockolds 1973', '10.1016/s0021-9258(19)44043-x'],
        ['Protein', 'SH3 ligand, PxxP', 'P-x(2)-P', 'SH3 domains hold on to it', 'Ren et al. 1993', '10.1126/science.8438166'],
        ['Protein', 'CK2 phosphorylation site', '[ST]-x(2)-[DE]', 'Protein kinase CK2 may put a phosphate here', 'Pinna 1990', '10.1016/0167-4889(90)90098-x'],
        ['DNA', 'TATA box', 'T-A-T-A-[AT]-A-[AT]', 'Start of transcription in eukaryotes', 'Bucher 1990', '10.1016/0022-2836(90)90223-9'],
        ['DNA', 'CCAAT box', 'C-C-A-A-T', 'Promoter element', 'Bucher 1990', '10.1016/0022-2836(90)90223-9'],
        ['DNA', 'GC box', 'G-G-G-C-G-G', 'Sp1 binds here', 'Bucher 1990', '10.1016/0022-2836(90)90223-9'],
        ['DNA', 'E-box', 'C-A-N-N-T-G', 'Helix-loop-helix proteins bind here', 'Ephrussi et al. 1985', '10.1126/science.3917574'],
        ['DNA', 'Kozak sequence', '[AG]-C-C-A-T-G-G', 'Start of translation', 'Kozak 1986', '10.1016/0092-8674(86)90762-2'],
        ['DNA', 'Polyadenylation signal', 'A-A-T-A-A-A', 'End of the messenger RNA', 'Proudfoot and Brownlee 1976', '10.1038/263211a0'],
        ['DNA', 'Bacterial -10 box', 'T-A-T-A-A-T', 'Start of transcription in bacteria', 'Harley and Reynolds 1987', '10.1093/nar/15.5.2343'],
        ['DNA', 'Bacterial -35 box', 'T-T-G-A-C-A', 'Start of transcription in bacteria', 'Harley and Reynolds 1987', '10.1093/nar/15.5.2343'],
        ['DNA', 'Shine-Dalgarno sequence', 'A-G-G-A-G-G', 'The bacterial ribosome binds here', 'Shine and Dalgarno 1974', '10.1073/pnas.71.4.1342'],
        ['DNA', 'G-quadruplex', 'G(3)-N(1,7)-G(3)-N(1,7)-G(3)-N(1,7)-G(3)', 'Four strands of G can form here', 'Huppert and Balasubramanian 2005', '10.1093/nar/gki609'],
        ['DNA', 'Telomere repeat', 'T-T-A-G-G-G', 'End of a chromosome', 'Moyzis et al. 1988', '10.1073/pnas.85.18.6622'],
        ['DNA', 'AU-rich element', 'A-T-T-T-A', 'Shortens the life of a messenger RNA', 'Shaw and Kamen 1986', '10.1016/0092-8674(86)90341-7']
    ].map(([kind, name, pattern, what, source, doi]) => ({ kind, name, pattern, what, source, doi }));

    // The logarithm of n!.
    const lnFactorial = n => {
        let s = 0;
        for (let i = 2; i <= n; i++) s += Math.log(i);
        return s
    };
    // How likely it is to find `k` or more when `mean` are expected. The largest term is worked out on a log scale,
    // since the first ones are too small to be written when hundreds are expected.
    SS.atLeast = (k, mean) => {
        if (k <= 0) return 1;
        if (mean <= 0) return 0;
        const chance = i => Math.exp(i * Math.log(mean) - mean - lnFactorial(i));
        // Far out in the tail, 1 minus the rest would lose its digits, so the tail itself is added.
        if (k > mean) {
            let term = chance(k),
                tail = 0;
            for (let i = k; term > tail * 1e-17; i++) {
                tail += term;
                term *= mean / (i + 1)
            }
            return Math.min(1, tail)
        }
        let term = chance(k - 1),
            below = 0;
        for (let i = k - 1; i >= 0 && term > below * 1e-17; i--) {
            below += term;
            term *= i / mean
        }
        return Math.max(0, 1 - below)
    };

    // Found at least ten times as often as the letters of the rows alone would give it. A block has no such number, and got
    // its place by being more conserved than the rest of the alignment.
    SS.fewDigits = x => x >= 100 ? String(Math.round(x)) : x >= .001 ? String(+x.toPrecision(2)) : x > 0 ? 'under 0.001' : '0';
    SS.standsOut = m => m.expected === undefined || m.count >= 10 * m.expected;

    // How many matches of a pattern a sequence with these letters would have if their order were random.
    const expectedMatches = (steps, letters) => {
        const f = shares(letters),
            choices = steps.reduce((s, x) => s * (x.most - x.least + 1), 1),
            size = steps.reduce((s, x) => s + x.least, 0),
            each = steps.reduce((s, x) => s * Object.keys(f).reduce((t, l) => t + (x.fits(l) ? f[l] : 0), 0) ** x.least, 1);
        return Math.max(0, letters.length - size + 1) * Math.min(1, each * choices)
    };
    SS.knownMotifs = (rows, kind, from, to) => {
        const list = [];
        for (const m of SS.KNOWN_MOTIFS) {
            if ((m.kind === 'Protein') !== (kind === 'Protein')) continue;
            const hits = SS.findMotif(rows, m.pattern, kind).filter(h => h.from >= from && h.to <= to);
            if (!hits.length) continue;
            const steps = SS.motifSteps(m.pattern, kind === 'Protein'),
                per = rows.map((r, j) => {
                    const count = hits.filter(h => h.row === j).length,
                        letters = lettersOf(r.seq, from, to).letters.filter(x => known(x, kind)).map(x => kind !== 'Protein' && x === 'U' ? 'T' : x),
                        expected = expectedMatches(steps, letters);
                    return { count, expected, order: SS.atLeast(count, expected) }
                }),
                // The row where it is most of a surprise speaks for all, which weighs less the more rows there are.
                best = per.reduce((a, b) => b.order < a.order ? b : a);
            list.push({ name: m.name, text: m.pattern, what: m.what, source: m.source, doi: m.doi, count: hits.length, expected: per.reduce((s, x) => s + x.expected, 0), order: Math.min(1, best.order * rows.length), places: hits.map(h => ({ row: h.row, columns: h.columns })) })
        }
        return list.sort((a, b) => a.order - b.order || b.count - a.count)
    };

    /* words that come back */
    SS.repeatedWords = (rows, from, to, longest = 8, kind = 'Protein') => {
        const list = [],
            every = new Map; // row and length -> the words of that length in that row, where they are, and the shares of its letters
        rows.forEach((r, row) => {
            const { letters, columns } = lettersOf(r.seq, from, to),
                f = shares(letters.filter(x => known(x, kind))),
                text = letters.join('');
            // How many known letters in a row end at each letter.
            let run = 0;
            const runs = letters.map(x => run = known(x, kind) ? run + 1 : 0);
            for (let k = 3; k <= longest; k++) {
                const at = new Map;
                let windows = 0;
                for (let i = 0; i + k <= text.length; i++) {
                    if (runs[i + k - 1] < k) continue;
                    windows++;
                    const word = text.slice(i, i + k),
                        seen = at.get(word);
                    // Copies that overlap, as in AAAA, count once.
                    if (!seen) at.set(word, [i]);
                    else if (i - seen.at(-1) >= k) seen.push(i)
                }
                every.set(row + ' ' + k, { at, windows, f, columns });
                for (const [word, places] of at) {
                    if (places.length < 2) continue;
                    const expected = windows * [...word].reduce((s, x) => s * f[x], 1);
                    list.push({ text: word, row, count: places.length, tried: Object.keys(f).length ** k, order: SS.atLeast(places.length, expected) })
                }
            }
        });
        // The order counts every word of that length that these letters can make, all lengths and all rows that were tried. A word inside a longer one that comes back as often says nothing new.
        for (const x of list) x.order = Math.min(1, x.order * x.tried * (longest - 2) * rows.length);
        const inside = (a, b) => a !== b && a.row === b.row && a.text.length < b.text.length && b.text.includes(a.text) && b.count >= a.count,
            kept = list.filter(a => a.order < .05 && !list.some(b => inside(a, b))),
            words = new Map;
        // The same word in several rows is one finding. It is counted in every row, also where it comes only once or not at
        // all, or the rows where it is rare would be left out of the comparison with its letters.
        for (const { text, order } of kept.sort((a, b) => a.order - b.order)) {
            if (words.has(text)) continue;
            const places = [];
            let expected = 0;
            rows.forEach((r, row) => {
                const { at, windows, f, columns } = every.get(row + ' ' + text.length);
                expected += windows * [...text].reduce((s, x) => s * (f[x] ?? 0), 1);
                for (const i of at.get(text) ?? []) places.push({ row, columns: columns.slice(i, i + text.length) })
            });
            words.set(text, { name: text, text, count: places.length, expected, order, places })
        }
        return [...words.values()]
    };

    /* conserved blocks */
    // How much each column says, in bits: 0 when every letter is as common as any other. Gaps and unknown letters lower it.
    SS.columnBits = (rows, kind) => {
        const most = Math.log2(kind === 'Protein' ? 20 : 4);
        return Array.from({ length: rows[0].seq.length }, (_, i) => {
            const letters = rows.map(r => r.seq[i]).filter(x => !isGap(x) && known(x, kind));
            if (!letters.length) return 0;
            const H = Object.values(shares(letters)).reduce((s, p) => s - p * Math.log2(p), 0);
            return Math.max(0, most - H) * letters.length / rows.length
        })
    };
    const bestWindow = (bits, width) => {
        let sum = 0,
            best = -1,
            at = 0;
        bits.forEach((b, i) => {
            sum += b - (i >= width ? bits[i - width] : 0);
            if (i >= width - 1 && sum > best + 1e-9) [best, at] = [sum, i - width + 1]
        });
        return { at, value: best }
    };
    // The windows that say most, without overlap. Shuffled orders of the columns tell what the best window reaches by chance.
    SS.conservedBlocks = (rows, kind, from, to, width, random, rounds = 999, most = 8) => {
        const bits = SS.columnBits(rows, kind).slice(from, to + 1);
        if (rows.length < 3 || bits.length < 2 * width) return [];
        const by = Array.from({ length: rounds }, () => bestWindow(SS.shuffleList(bits, random), width).value),
            free = [...bits],
            list = [];
        while (list.length < most) {
            const { at, value } = bestWindow(free, width);
            if (value <= 0) break;
            const order = (by.filter(v => v >= value - 1e-9).length + 1) / (rounds + 1);
            if (order >= .05) break;
            const columns = Array.from({ length: width }, (_, k) => from + at + k),
                text = columns.map(i => SS.commonLetter(rows.map(r => known(r.seq[i], kind) ? r.seq[i] : '-'))).join('');
            list.push({ name: 'Block ' + text, text, count: rows.length, bits: value / width, order, places: rows.flatMap((r, row) => {
                const own = columns.filter(i => !isGap(r.seq[i]));
                return own.length ? [{ row, columns: own }] : []
            }) });
            free.fill(-1e3, at, at + width)
        }
        return list
    };
    SS.commonLetter = letters => {
        const count = {};
        for (const x of letters) if (!isGap(x)) count[x] = (count[x] ?? 0) + 1;
        const [x, n] = Object.entries(count).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0] ?? ['-', 0];
        return n * 2 >= letters.length ? x : 'x'
    };
})();
