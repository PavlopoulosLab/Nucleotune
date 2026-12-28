'use strict';
// A tree of the rows by neighbor joining (Saitou and Nei, 1987), rooted halfway along its longest path.
(() => {
    const SS = globalThis.SS ||= {};

    // One minus the share of equal letters, over the columns where both rows have one. 1 where they share no column.
    // With the kind of molecule, uncertain letters such as N or X do not count.
    SS.rowDistances = (seqs, kind) => {
        const none = kind ? x => !SS.isKnown(x, kind) : SS.isGap,
            D = seqs.map(() => Array(seqs.length).fill(0));
        for (let a = 0; a < seqs.length; a++)
            for (let b = a + 1; b < seqs.length; b++) {
                let both = 0,
                    equal = 0;
                for (let i = 0; i < seqs[a].length; i++) {
                    if (none(seqs[a][i]) || none(seqs[b][i])) continue;
                    both++;
                    if (seqs[a][i] === seqs[b][i]) equal++
                }
                D[a][b] = D[b][a] = both ? 1 - equal / both : 1
            }
        return D
    };

    // Nodes are { row } for a leaf and { children } for a branching. `length` is the distance to the parent.
    SS.neighborJoining = distances => {
        const D = distances.map(r => [...r]),
            links = [], // the unrooted tree: links[node] = [[other, length], ...]
            join = (a, b, d) => {
                (links[a] ??= []).push([b, d]);
                (links[b] ??= []).push([a, d])
            },
            n = D.length;
        let live = D.map((_, i) => i);
        if (n < 2) return n ? { row: 0 } : null;
        while (live.length > 2) {
            const sum = new Map(live.map(i => [i, live.reduce((s, k) => s + D[i][k], 0)]));
            let best = Infinity,
                a = 0,
                b = 0;
            for (const i of live)
                for (const j of live) {
                    if (j <= i) continue;
                    const q = (live.length - 2) * D[i][j] - sum.get(i) - sum.get(j);
                    if (q < best - 1e-12) [best, a, b] = [q, i, j]
                }
            const u = D.length,
                // A branch cannot be shorter than nothing. What it lacks is taken from its sister.
                apart = Math.max(0, D[a][b]),
                toA = Math.min(apart, Math.max(0, D[a][b] / 2 + (sum.get(a) - sum.get(b)) / (2 * (live.length - 2)))),
                row = [];
            // Distances to the new node may be negative, and the search goes on with them as they are.
            for (const k of live) row[k] = (D[a][k] + D[b][k] - D[a][b]) / 2;
            row[u] = 0;
            for (const k of live) D[k][u] = row[k];
            D.push(row);
            join(a, u, toA);
            join(b, u, apart - toA);
            live = [...live.filter(k => k !== a && k !== b), u]
        }
        join(live[0], live[1], Math.max(0, D[live[0]][live[1]]));

        const farthest = from => {
            const seen = new Map([[from, [0, null]]]),
                queue = [from];
            let far = from;
            for (const x of queue)
                for (const [y, d] of links[x])
                    if (!seen.has(y)) {
                        seen.set(y, [seen.get(x)[0] + d, x]);
                        queue.push(y);
                        if (y < n && seen.get(y)[0] > seen.get(far)[0]) far = y
                    }
            return { far, seen }
        };
        const one = farthest(0).far,
            { far, seen } = farthest(one),
            half = seen.get(far)[0] / 2;
        // Walk back from the far end to the link that holds the middle.
        let low = far === one ? links[one][0][0] : far,
            high = far === one ? one : seen.get(far)[1];
        while (seen.get(high)[0] > half && seen.get(high)[1] !== null) [low, high] = [high, seen.get(high)[1]];
        const below = Math.max(0, seen.get(low)[0] - half),
            above = Math.max(0, half - seen.get(high)[0]),
            grow = (x, parent, length) => {
                const kids = links[x].filter(([y]) => y !== parent);
                return x < n ? { row: x, length } : { length, children: kids.map(([y, d]) => grow(y, x, d)) }
            };
        return { length: 0, children: [grow(high, low, above), grow(low, high, below)] }
    };

    SS.treeLeaves = node => node.children ? node.children.flatMap(SS.treeLeaves) : [node.row];
    const label = s => /^[\w.|-]+$/.test(s) ? s : "'" + s.replace(/'/g, "''") + "'",
        write = (node, names, share) => {
            if (!node.children) return label(names[node.row]);
            const sure = share(node);
            return '(' + node.children.map(c => write(c, names, share) + ':' + c.length.toFixed(5)).join(',') + ')' + (sure === null ? '' : Math.round(100 * sure))
        };
    // `share` gives the support of a branching, or null. Programs read it as the name of the branching, in percent.
    SS.newick = (tree, names, share = () => null) => write(tree, names, share) + ';\n';

    // The tree of the rows that have a letter, as a list in which each node comes after its parent. Nodes with one
    // branch left are joined with the next, so every length on the way counts. `letters` holds null for a gap.
    const pruned = (tree, letters) => {
        const nodes = [],
            has = n => n.children ? n.children.some(has) : letters[n.row] != null,
            walk = (n, up, before) => {
                const length = before + (up < 0 ? 0 : n.length ?? 0);
                if (!n.children) return nodes.push({ up, length, row: n.row });
                const kids = n.children.filter(has);
                if (kids.length === 1) return walk(kids[0], up, length);
                const at = nodes.push({ up, length, row: -1 }) - 1;
                for (const c of kids) walk(c, at, 0)
            };
        if (has(tree)) walk(tree, -1, 0);
        return nodes
    };
    // The fewest changes that give the leaves their letters (Fitch, 1971). `code` is a number for each row.
    const fewest = (nodes, code) => {
        const sets = nodes.map(() => 0);
        let changes = 0;
        for (let i = nodes.length - 1; i > 0; i--) {
            const { up, row } = nodes[i],
                own = row < 0 ? sets[i] : 1 << code[row];
            if (!sets[up]) sets[up] = own;
            else if (sets[up] & own) sets[up] &= own;
            else {
                sets[up] |= own;
                changes++
            }
        }
        return changes
    };
    const coded = letters => {
        const names = [...new Set(letters.filter(x => x != null))];
        return { kinds: names.length, code: letters.map(x => names.indexOf(x)) }
    };
    SS.treeChanges = (tree, letters) => fewest(pruned(tree, letters), coded(letters).code);

    // Do two groups of rows differ in a column by more than their descent explains? The letters are let to change
    // again on the tree, as many times as in the real column but on branches drawn by their length, blind to the
    // groups. p is the share of such columns whose letters tell the groups apart as well, as measured by the
    // information that letter and group share. The draw ends once `ENOUGH` of them do (Besag and Clifford, 1991).
    // A change may give any of the `alphabet` letters. With only those seen in the column, real columns, which have more
    // rare letters, would come out as different too often.
    const ENOUGH = 50;
    SS.treeSplit = (tree, letters, inFirst, random, most, alphabet = 20) => {
        const nodes = pruned(tree, letters),
            { kinds, code } = coded(letters),
            all = Math.max(kinds, alphabet),
            changes = fewest(nodes, code),
            // How far each branch reaches when all are laid end to end.
            ends = [];
        let total = 0;
        for (const n of nodes) ends.push(total += n.up < 0 ? 0 : n.length);
        const xlogx = x => x ? x * Math.log(x) : 0,
            leaves = nodes.filter(n => n.row >= 0).map(n => n.row),
            told = code => {
                const count = new Array(2 * all).fill(0);
                for (const j of leaves) count[2 * code[j] + (inFirst[j] ? 0 : 1)]++;
                let sum = 0;
                for (let x = 0; x < 2 * all; x += 2) sum += xlogx(count[x]) + xlogx(count[x + 1]) - xlogx(count[x] + count[x + 1]);
                return sum
            },
            real = told(code) - 1e-9;
        if (!changes || !total) return { p: 1, changes, versions: 0 };
        const branch = () => {
                const at = random() * total;
                let low = 0,
                    high = ends.length - 1;
                while (low < high) {
                    const mid = low + high >> 1;
                    if (ends[mid] > at) high = mid;
                    else low = mid + 1
                }
                return low
            },
            other = () => 1 + Math.floor(random() * (all - 1)),
            draw = () => {
                // Changes can hide one another, so more are added until as many show as in the real column.
                // Those that would leave fewer to be seen are not kept.
                let steps = nodes.map(() => 0),
                    made = leaves.map(() => 0),
                    shown = 0,
                    more = changes;
                const state = [];
                for (let round = 0; shown < changes && round < 1000; round++) {
                    const next = [...steps],
                        letters = [];
                    for (let k = 0; k < more; k++) {
                        const b = branch();
                        next[b] = (next[b] + other()) % all
                    }
                    nodes.forEach(({ up, row }, i) => {
                        state[i] = up < 0 ? 0 : (state[up] + next[i]) % all;
                        if (row >= 0) letters[row] = state[i]
                    });
                    const seen = fewest(nodes, letters);
                    if (seen < shown) {
                        more = 1;
                        continue
                    }
                    [steps, made, shown, more] = [next, letters, seen, changes - seen]
                }
                return made
            };
        let reached = 0,
            versions = 0;
        while (versions < most) {
            versions++;
            if (told(draw()) >= real && ++reached === ENOUGH) return { p: reached / versions, changes, versions }
        }
        return { p: (reached + 1) / (versions + 1), changes, versions }
    };

    // The tree itself as music, read outwards from the root: every branch is one note. A note begins where its
    // branch begins and lasts as long as the branch, so sister lineages sound together, and `depth` counts the
    // branching points between it and the root. Distances are the tree's own; the caller fits them to a span of time.
    SS.treeMusic = tree => {
        const notes = [];
        let span = 0;
        const walk = (node, at, depth) => {
            const length = node === tree ? 0 : node.length ?? 0;
            if (node !== tree) {
                const under = SS.treeLeaves(node);
                notes.push({ at, length, depth, row: node.children ? null : node.row, under, leaves: under.length });
                span = Math.max(span, at + length)
            }
            if (node.children)
                for (const c of node.children) walk(c, at + length, depth + 1)
        };
        if (tree) walk(tree, 0, 0);
        return { span: span || 1, notes }
    }
})();
