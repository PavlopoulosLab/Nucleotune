'use strict';
// How sure a finding is: shuffled versions of a sequence, trees from redrawn columns, and intervals.
(() => {
    const SS = globalThis.SS ||= {};

    // Random numbers that are the same every time, so a result can be repeated.
    SS.dice = seed => {
        let s = seed | 0;
        return () => {
            s = s + 0x6D2B79F5 | 0;
            let t = Math.imul(s ^ s >>> 15, 1 | s);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296
        }
    };
    const mix = (list, random) => {
        for (let i = list.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [list[i], list[j]] = [list[j], list[i]]
        }
        return list
    };
    SS.shuffleLetters = (seq, random) => mix([...seq], random).join('');

    // Keeps the first and last letter and how often each letter follows each other one (Altschul and Erickson, 1985).
    // The sequence is a walk from letter to letter. A new walk uses the same steps in another order.
    SS.shufflePairs = (seq, random) => {
        if (seq.length < 4) return seq;
        const steps = {},
            end = seq.at(-1);
        for (let i = 0; i + 1 < seq.length; i++)(steps[seq[i]] ??= []).push(seq[i + 1]);
        const others = Object.keys(steps).filter(x => x !== end),
            // The last step from a letter never goes to the same letter, since that would lead nowhere. Drawing only
            // among the others changes no chance, and it does not go on forever in long runs of one letter.
            onward = Object.fromEntries(others.map(x => [x, steps[x].filter(y => y !== x)])),
            last = {},
            // From every letter, the last steps must lead to the end, or the walk stops too early.
            arrives = x => {
                for (let k = 0; x !== end; x = last[x])
                    if (k++ > others.length) return false;
                return true
            };
        do
            for (const x of others) last[x] = onward[x][Math.floor(random() * onward[x].length)];
        while (!others.every(arrives));
        for (const x of Object.keys(steps)) {
            if (x !== end) steps[x].splice(steps[x].indexOf(last[x]), 1);
            mix(steps[x], random);
            if (x !== end) steps[x].push(last[x])
        }
        const at = {};
        let made = seq[0];
        for (let x = made; made.length < seq.length; made += x) x = steps[x][at[x] = (at[x] ?? -1) + 1];
        return made
    };

    function fft(re, im) {
        const N = re.length;
        for (let i = 1, j = 0; i < N; i++) {
            let bit = N >> 1;
            for (; j & bit; bit >>= 1) j ^= bit;
            j ^= bit;
            if (i < j) {
                [re[i], re[j]] = [re[j], re[i]];
                [im[i], im[j]] = [im[j], im[i]]
            }
        }
        for (let half = 1; half < N; half *= 2)
            for (let k = 0; k < half; k++) {
                const c = Math.cos(Math.PI * k / half),
                    s = -Math.sin(Math.PI * k / half);
                for (let a = k; a < N; a += 2 * half) {
                    const b = a + half,
                        x = re[b] * c - im[b] * s,
                        y = re[b] * s + im[b] * c;
                    re[b] = re[a] - x;
                    im[b] = im[a] - y;
                    re[a] += x;
                    im[a] += y
                }
            }
    }
    // The same spectrum as the periodicity plot, over periods of 2 to 30 letters that fit in at least three times.
    // Null when no period can be told: too few letters, or only one kind.
    SS.LONGEST_PERIOD = 30;
    // A place without a letter that is known is null: it keeps its room and adds nothing.
    SS.strongestRhythm = seq => {
        const n = seq.length,
            letters = [...new Set(seq)].filter(x => x !== null),
            known = typeof seq === 'string' ? n : seq.filter(x => x !== null).length;
        if (known < 12 || letters.length < 2) return null;
        const N = 2 ** Math.ceil(Math.log2(n)),
            power = new Float64Array(N / 2 + 1);
        // Two letters go through one transform: the powers of both are in its two halves.
        for (let k = 0; k < letters.length; k += 2) {
            const re = new Float64Array(N),
                im = new Float64Array(N),
                [a, b] = letters.slice(k, k + 2);
            let x = 0,
                y = 0;
            for (let i = 0; i < n; i++) {
                if (seq[i] === a) re[i] = 1, x++;
                else if (seq[i] === b) im[i] = 1, y++
            }
            for (let i = 0; i < n; i++) {
                if (seq[i] === null) continue;
                re[i] -= x / known;
                im[i] -= y / known
            }
            fft(re, im);
            for (let i = 1; i <= N / 2; i++) power[i] += (re[i] ** 2 + im[i] ** 2 + re[N - i] ** 2 + im[N - i] ** 2) / 2
        }
        let best = 0,
            at = 0;
        for (let i = Math.ceil(N / Math.min(SS.LONGEST_PERIOD, n / 3)); i <= N / 2; i++)
            if (power[i] > best)[best, at] = [power[i], i];
        return best > 1e-9 ? { power: best / known, get period() { return finePeriod(seq, letters, at, N) } } : null
    };
    // The spectrum has one value for each N / k letters, so the period is looked for between the neighbors of the
    // strongest. It is worked out only where it is read: the shuffled versions need only the power.
    const finePeriod = (seq, letters, at, N) => {
        const which = Array.from(seq, x => letters.indexOf(x)),
            share = letters.map((_, j) => which.filter(k => k === j).length / which.filter(k => k >= 0).length);
        let most = -1,
            best = at / N;
        for (let step = -20; step <= 20; step++) {
            // Within the periods that were tried.
            const f = Math.min(.5, Math.max(1 / Math.min(SS.LONGEST_PERIOD, seq.length / 3), (at + step / 20) / N)),
                re = letters.map(() => 0),
                im = letters.map(() => 0);
            let x = 0,
                y = 0;
            which.forEach((j, i) => {
                if (j < 0) return;
                const c = Math.cos(2 * Math.PI * f * i),
                    s = Math.sin(2 * Math.PI * f * i);
                re[j] += c;
                im[j] += s;
                x += c;
                y += s
            });
            const power = letters.reduce((sum, _, j) => sum + (re[j] - share[j] * x) ** 2 + (im[j] - share[j] * y) ** 2, 0);
            if (power > most)[most, best] = [power, f]
        }
        return 1 / best
    };

    // The longest stretch that comes back letter for letter. The two may overlap.
    // Places that share k letters are sorted again by the next letter, until no two are left together.
    SS.longestRepeat = seq => {
        let together = [Array.from(seq, (_, i) => i)],
            best = { length: 0, from: 0, again: 0 };
        for (let k = 1; together.length; k++) {
            const next = [];
            for (const places of together) {
                const by = new Map;
                for (const i of places) {
                    const x = seq[i + k - 1];
                    if (x === undefined) continue;
                    const same = by.get(x);
                    if (same) same.push(i);
                    else by.set(x, [i])
                }
                for (const same of by.values()) if (same.length > 1) next.push(same)
            }
            if (next.length) {
                const [from, again] = next.reduce((a, b) => b[0] < a[0] ? b : a);
                best = { length: k, from, again }
            }
            together = next
        }
        return best
    };

    // How many shuffled versions reach a value. The sequence itself counts as one of them, so p is never 0.
    SS.reach = (value, shuffled) => {
        const reached = shuffled.filter(x => x >= value - 1e-9).length;
        return { reached, p: (reached + 1) / (shuffled.length + 1) }
    };
    // Benjamini and Hochberg (1995), in the order given.
    SS.correctedP = list => {
        const order = list.map((_, i) => i).sort((a, b) => list[b] - list[a]),
            fixed = [];
        let least = 1;
        order.forEach((i, k) => fixed[i] = least = Math.min(least, list[i] * list.length / (list.length - k)));
        return fixed
    };

    // The 95% interval of a share (Wilson, 1927), or null without any.
    const Z = 1.959964;
    SS.wilson = (k, n) => {
        if (!n) return null;
        const p = k / n,
            mid = (p + Z * Z / 2 / n) / (1 + Z * Z / n),
            half = Z / (1 + Z * Z / n) * Math.sqrt(p * (1 - p) / n + Z * Z / 4 / n / n);
        return [k ? Math.max(0, mid - half) : 0, k < n ? Math.min(1, mid + half) : 1]
    };

    // By how much `a` is closer to the reference than `b`, with an interval from redrawn columns.
    // Null when one of them shares no column with the reference. With the kind of molecule, uncertain letters do not count.
    SS.identityGap = (reference, a, b, random, rounds = 1000, kind) => {
        const none = kind ? x => !SS.isKnown(x, kind) : SS.isGap,
            columns = [];
        for (let i = 0; i < reference.length; i++) {
            if (none(reference[i])) continue;
            const state = s => none(s[i]) ? 0 : s[i] === reference[i] ? 2 : 1,
                both = 3 * state(a) + state(b);
            if (both) columns.push(both)
        }
        const share = pick => {
                let na = 0, ka = 0, nb = 0, kb = 0;
                for (let i = 0; i < columns.length; i++) {
                    const c = columns[pick(i)],
                        x = Math.floor(c / 3),
                        y = c % 3;
                    if (x) na++;
                    if (x === 2) ka++;
                    if (y) nb++;
                    if (y === 2) kb++
                }
                return na && nb ? ka / na - kb / nb : null
            },
            gap = share(i => i);
        if (gap === null) return null;
        const drawn = Array.from({ length: rounds }, () => share(() => Math.floor(random() * columns.length))).filter(x => x !== null).sort((x, y) => x - y),
            at = q => drawn[Math.round(q * (drawn.length - 1))];
        // Where all letters of a row are equal to the reference, or none, columns drawn anew say so every time. The interval then
        // comes from those of the two shares (Newcombe, 1998), which know how few the letters may be.
        const count = turn => [2, 1].map(want => columns.filter(c => turn(c) === want).length),
            [[ka, xa], [kb, xb]] = [count(c => Math.floor(c / 3)), count(c => c % 3)];
        if (gap && [ka, xa, kb, xb].includes(0)) {
            const [p, q] = [ka / (ka + xa), kb / (kb + xb)],
                [a0, a1] = SS.wilson(ka, ka + xa),
                [b0, b1] = SS.wilson(kb, kb + xb);
            return { gap, low: gap - Math.hypot(p - a0, b1 - q), high: gap + Math.hypot(a1 - p, q - b0) }
        }
        return { gap, low: at(.025), high: at(.975) }
    };

    // Support for the branches of a neighbor joining tree (Felsenstein, 1985). Every call of `again` draws the
    // columns anew, with some twice and some not at all, and builds one more tree. `share` tells in how many of the
    // trees a branch parts the rows in the same two groups. A branch without length parts nothing.
    SS.treeSupport = (seqs, random, kind) => {
        const none = kind ? x => !SS.isKnown(x, kind) : SS.isGap,
            n = seqs.length,
            L = seqs[0].length,
            pairs = [],
            found = new Map;
        for (let a = 0; a < n; a++)
            for (let b = a + 1; b < n; b++) {
                // 0 where one has a gap or an uncertain letter, 1 for equal letters, 2 for different ones.
                const how = new Uint8Array(L);
                for (let i = 0; i < L; i++) how[i] = none(seqs[a][i]) || none(seqs[b][i]) ? 0 : seqs[a][i] === seqs[b][i] ? 1 : 2;
                pairs.push([a, b, how])
            }
        const name = node => {
                const under = new Set(SS.treeLeaves(node)),
                    side = !under.has(0);
                return under.size < 2 || under.size > n - 2 ? '' : Array.from(seqs, (_, j) => +(under.has(j) === side)).join('')
            },
            weight = new Uint16Array(L),
            count = new Float64Array(3);
        let rounds = 0;
        return {
            again() {
                weight.fill(0);
                for (let i = 0; i < L; i++) weight[Math.floor(random() * L)]++;
                const D = seqs.map(() => Array(n).fill(0));
                for (const [a, b, how] of pairs) {
                    count.fill(0);
                    for (let i = 0; i < L; i++) count[how[i]] += weight[i];
                    D[a][b] = D[b][a] = count[1] + count[2] ? count[2] / (count[1] + count[2]) : 1
                }
                const tree = SS.neighborJoining(D),
                    length = new Map,
                    walk = node => node.children?.forEach(c => {
                        const key = c.children ? name(c) : '';
                        // The two branches at the root are one branch of the tree.
                        if (key) length.set(key, (length.get(key) ?? 0) + c.length);
                        walk(c)
                    });
                walk(tree);
                for (const [key, x] of length) if (x > 1e-9) found.set(key, (found.get(key) ?? 0) + 1);
                rounds++
            },
            // Null for a branch that every tree has: one row against the rest.
            share(node) {
                const key = node.children ? name(node) : '';
                return key ? (found.get(key) ?? 0) / rounds : null
            }
        }
    };

    // What a few letters lack in entropy by chance alone, in bits, for n letters drawn from equally common ones.
    // This is the exact mean, as Schneider and others (1986) use for small samples.
    const lacks = new Map;
    SS.fewRows = (n, kind) => {
        if (!n) return 0;
        const s = kind === 'Protein' ? 20 : 4,
            key = s + ' ' + n;
        if (!lacks.has(key)) {
            // The chance of k equal letters among n, one k after the other, on a log scale.
            let chance = n * Math.log(1 - 1 / s),
                mean = 0;
            for (let k = 1; k <= n; k++) {
                chance += Math.log((n - k + 1) / k / (s - 1));
                mean -= s * Math.exp(chance) * k / n * Math.log2(k / n)
            }
            lacks.set(key, Math.log2(s) - mean)
        }
        return lacks.get(key)
    };

    // Do two groups of rows have different letters in a column? The exact test of Fisher, for any number of letters
    // (Freeman and Halton, 1951): the chance of a split of the same letters over the two groups that is as rare as this
    // one or rarer. `a` and `b` count each letter in the two groups.
    const ways = [0];
    const logChoose = (n, k) => {
        for (let i = ways.length; i <= n; i++) ways.push(ways[i - 1] + Math.log(i));
        return ways[n] - ways[k] - ways[n - k]
    };
    const splits = new Map;
    SS.exactSplit = (a, b) => {
        const sizes = a.map((x, i) => x + b[i]).sort((x, y) => x - y),
            left = a.reduce((s, x) => s + x, 0),
            seen = a.reduce((s, x, i) => s + logChoose(x + b[i], x), 0),
            key = sizes.join() + '/' + left;
        // Every split, letter by letter: how many letters went to the left, and in how many ways. Splits that are
        // equally rare are kept together, or there would be too many. The same sizes come back in many columns.
        if (!splits.has(key)) {
            let made = Array.from({ length: left + 1 }, () => new Map);
            made[0].set(0, [0, 1]);
            for (const n of sizes) {
                const next = made.map(() => new Map);
                made.forEach((list, at) => {
                    for (const [log, times] of list.values())
                        for (let k = 0; k <= n && at + k <= left; k++) {
                            const sum = log + logChoose(n, k),
                                name = Math.round(sum * 1e8),
                                had = next[at + k].get(name);
                            if (had) had[1] += times;
                            else next[at + k].set(name, [sum, times])
                        }
                });
                made = next
            }
            splits.set(key, [...made[left].values()])
        }
        const all = logChoose(sizes.reduce((s, x) => s + x, 0), left);
        let p = 0;
        for (const [log, times] of splits.get(key)) if (log <= seen + 1e-6) p += times * Math.exp(log - all);
        return Math.min(1, p)
    };
    // The letters of a column in two groups of rows, gaps left out, or null where there is nothing to compare:
    // one letter in all rows, or a group with only gaps. With the kind of molecule, uncertain letters are left out too.
    SS.splitColumn = (seqs, inFirst, i, kind) => {
        const count = {};
        seqs.forEach((s, j) => {
            if (kind ? SS.isKnown(s[i], kind) : !SS.isGap(s[i]))(count[s[i]] ??= [0, 0])[inFirst[j] ? 0 : 1]++
        });
        const both = Object.values(count),
            [a, b] = [0, 1].map(k => both.map(x => x[k]));
        return both.length > 1 && [a, b].every(x => x.some(Boolean)) ? { count, a, b } : null
    };

    // Where a sequence changes most: the cut after `at` letters that sets its two sides farthest apart. Each side keeps
    // `least` letters. Letters are compared by their mix (Bernaola-Galvan and others, 1996), numbers by their mean.
    const xlogx = [0];
    SS.biggestChange = (list, least) => {
        const n = list.length;
        let best = -1,
            at = 0;
        if (n < 2 * least) return null;
        if (typeof list[0] === 'number') {
            const all = list.reduce((s, x) => s + x, 0);
            for (let k = 1, sum = 0; k <= n - least; k++) {
                sum += list[k - 1];
                const apart = (sum - k / n * all) ** 2 / k / (n - k) * n;
                if (k >= least && apart > best)[best, at] = [apart, k]
            }
            return { at, value: best }
        }
        for (let i = xlogx.length; i <= n; i++) xlogx.push(i * Math.log2(i));
        const right = {},
            left = {};
        for (const x of list) {
            right[x] = (right[x] ?? 0) + 1;
            left[x] = 0
        }
        let mixed = 0;
        for (const x in right) mixed += xlogx[right[x]];
        const whole = mixed;
        for (let k = 1; k <= n - least; k++) {
            const x = list[k - 1];
            mixed += xlogx[left[x] + 1] - xlogx[left[x]++] + xlogx[right[x] - 1] - xlogx[right[x]--];
            const apart = mixed - whole + xlogx[n] - xlogx[k] - xlogx[n - k];
            if (k >= least && apart > best)[best, at] = [apart, k]
        }
        return { at, value: best }
    };
    SS.shuffleList = (list, random) => mix([...list], random)
})();
