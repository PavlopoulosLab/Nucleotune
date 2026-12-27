'use strict';
// Motifs in sequences: well-known ones by their published pattern, and new ones by three searches.
// Every search gives a list of { name, text, places: [{ row, columns }], count, expected, p }.
(() => {
    const SS = globalThis.SS ||= {},
        isGap = x => '-.*'.includes(x),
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
        ['Protein', 'Calcium-binding loop, EF-hand', 'D-x-[DNS]-x-[DNS]-x-[DENSTQ]-x-[DENSTQ]-x(2)-E', 'Wraps around calcium', 'Kretsinger and Nockolds 1973', '10.1016/s0021-9258(19)44043-x'],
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

    // How likely it is to find `k` or more when `mean` are expected.
    SS.atLeast = (k, mean) => {
        if (k <= 0) return 1;
        if (mean <= 0) return 0;
        let term = Math.exp(-mean),
            below = 0;
        for (let i = 0; i < k; i++) {
            below += term;
            term *= mean / (i + 1)
        }
        // Far out in the tail the subtraction loses its digits, so the first terms of the tail are added instead.
        if (1 - below > 1e-9) return 1 - below;
        let tail = 0;
        for (let i = k; i < k + 60; i++) {
            tail += term;
            term *= mean / (i + 1)
        }
        return tail
    };

    const byChance = list => {
        SS.correctedP(list.map(x => x.p)).forEach((q, k) => list[k].q = q);
        return list.sort((a, b) => a.p - b.p || b.count - a.count)
    };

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
                        letters = lettersOf(r.seq, from, to).letters.map(x => kind !== 'Protein' && x === 'U' ? 'T' : x),
                        expected = expectedMatches(steps, letters);
                    return { count, expected, p: SS.atLeast(count, expected) }
                }),
                // Related rows are no independent witnesses, so the one that says most speaks for all.
                best = per.reduce((a, b) => b.p < a.p ? b : a);
            list.push({ name: m.name, text: m.pattern, what: m.what, source: m.source, doi: m.doi, count: hits.length, expected: best.expected, p: best.p, places: hits.map(h => ({ row: h.row, columns: h.columns })) })
        }
        return byChance(list)
    };

    /* words that come back */
    SS.repeatedWords = (rows, from, to, longest = 8) => {
        const list = [];
        rows.forEach((r, row) => {
            const { letters, columns } = lettersOf(r.seq, from, to),
                f = shares(letters),
                text = letters.join('');
            for (let k = 3; k <= longest; k++) {
                const at = new Map;
                for (let i = 0; i + k <= text.length; i++) {
                    const word = text.slice(i, i + k),
                        seen = at.get(word);
                    // Copies that overlap, as in AAAA, count once.
                    if (!seen) at.set(word, [i]);
                    else if (i - seen.at(-1) >= k) seen.push(i)
                }
                for (const [word, places] of at) {
                    if (places.length < 2) continue;
                    const expected = (text.length - k + 1) * [...word].reduce((s, x) => s * f[x], 1);
                    list.push({ name: word, text: word, row, count: places.length, expected, tried: at.size, p: SS.atLeast(places.length, expected), places: places.map(i => ({ row, columns: columns.slice(i, i + k) })) })
                }
            }
        });
        // Each length was tried with many words, so p counts them all. A word inside a longer one that comes back as often says nothing new.
        for (const x of list) x.p = Math.min(1, x.p * x.tried);
        const inside = (a, b) => a !== b && a.row === b.row && a.text.length < b.text.length && b.text.includes(a.text) && b.count >= a.count,
            kept = list.filter(a => a.p < .05 && !list.some(b => inside(a, b))),
            words = new Map;
        // The same word in several rows is one finding.
        for (const x of kept.sort((a, b) => a.p - b.p)) {
            const had = words.get(x.text);
            if (had) {
                had.places.push(...x.places);
                had.count += x.count
            } else words.set(x.text, x)
        }
        return [...words.values()].map(({ row, tried, ...x }) => ({ ...x, q: x.p }))
    };

    /* conserved blocks */
    // How much each column says, in bits: 0 when every letter is as common as any other. Gaps lower it.
    SS.columnBits = (rows, kind) => {
        const most = Math.log2(kind === 'Protein' ? 20 : 4);
        return Array.from({ length: rows[0].seq.length }, (_, i) => {
            const letters = rows.map(r => r.seq[i]).filter(x => !isGap(x));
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
            const p = (by.filter(v => v >= value - 1e-9).length + 1) / (rounds + 1);
            if (p >= .05) break;
            const columns = Array.from({ length: width }, (_, k) => from + at + k),
                text = columns.map(i => SS.commonLetter(rows.map(r => r.seq[i]))).join('');
            list.push({ name: 'Block ' + text, text, count: rows.length, bits: value / width, p, q: p, places: rows.flatMap((r, row) => {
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

    /* a motif that the sequences share, wherever it lies: the Gibbs sampler of Lawrence et al. (1993) */
    const sampleOnce = (lists, width, back, letters, random, sweeps) => {
        const at = lists.map(l => Math.floor(random() * (l.length - width + 1))),
            count = Array.from({ length: width }, () => new Float64Array(letters)),
            put = (r, by) => { for (let k = 0; k < width; k++) count[k][lists[r][at[r] + k]] += by },
            // One pseudocount in all, spread as the letters are in the sequences.
            odds = (k, x, n) => (count[k][x] + back[x]) / (n + 1) / back[x],
            value = () => {
                let s = 0;
                for (let r = 0; r < lists.length; r++) for (let k = 0; k < width; k++) s += Math.log2(odds(k, lists[r][at[r] + k], lists.length));
                return s
            };
        lists.forEach((_, r) => put(r, 1));
        let best = value(),
            where = [...at];
        for (let sweep = 0; sweep < sweeps; sweep++) {
            for (let r = 0; r < lists.length; r++) {
                put(r, -1);
                const l = lists[r],
                    table = count.map((_, k) => Array.from(back, (_, x) => odds(k, x, lists.length - 1))),
                    weight = new Float64Array(l.length - width + 1);
                let sum = 0;
                for (let i = 0; i < weight.length; i++) {
                    let w = 1;
                    for (let k = 0; k < width; k++) w *= table[k][l[i + k]];
                    sum += weight[i] = w
                }
                let u = random() * sum,
                    i = 0;
                while (i < weight.length - 1 && (u -= weight[i]) > 0) i++;
                at[r] = i;
                put(r, 1)
            }
            const v = value();
            if (v > best + 1e-9) [best, where] = [v, [...at]]
        }
        // The sampler can settle a few letters beside the motif in every sequence at once, so all places are moved together.
        const settled = [...where];
        for (let by = -Math.floor(width / 2); by <= width / 2; by++) {
            if (!by || settled.some((x, r) => x + by < 0 || x + by + width > lists[r].length)) continue;
            lists.forEach((_, r) => {
                put(r, -1);
                at[r] = settled[r] + by;
                put(r, 1)
            });
            const v = value();
            if (v > best + 1e-9) [best, where] = [v, [...at]]
        }
        return { value: best, at: where }
    };
    SS.sharedMotif = (lists, width, random, { starts = 6, sweeps = 25 } = {}) => {
        const kinds = [...new Set(lists.flat())],
            number = Object.fromEntries(kinds.map((x, i) => [x, i])),
            all = lists.flat(),
            back = Float64Array.from(kinds, x => all.filter(y => y === x).length / all.length),
            coded = lists.map(l => l.map(x => number[x]));
        let best = null;
        for (let s = 0; s < starts; s++) {
            const found = sampleOnce(coded, width, back, kinds.length, random, sweeps);
            if (!best || found.value > best.value) best = found
        }
        return best
    };
    SS.lettersOf = lettersOf
})();
