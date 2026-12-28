'use strict';
// The motif network as the app draws it itself: the rows, the motifs they hold, the chord progression each motif plays
// and the chords of the progressions. A graph is { nodes, links, width, height }, with nodes placed by their middle.
(() => {
    const SS = globalThis.SS ||= {};
    SS.NET_COLUMNS = { row: 'Sequences', motif: 'Molecular motifs', tune: 'Musical motifs', chord: 'Chords' };
    SS.NET_INK = { row: '#0f8f7e', motif: '#ef7d2d', tune: '#8a6fe0', chord: '#8a6fe0', holds: '#9fb1c6', plays: '#ef7d2d', uses: '#b9a8ee', text: '#0b2545', paper: '#ffffff' };
    const SIZE = 13,
        ROW = 180,
        MOTIF = 210,
        CHIP = 42,
        CHORD = 38,
        HEAD = 44;

    // Neighbors on the circle of fifths get neighboring hues, dark enough for white letters. Minor chords are paler.
    const SHARPS = 'C C# D D# E F F# G G# A A# B'.split(' ');
    SS.chordColor = name => {
        const root = /^[A-G]#?/.exec(name)?.[0] ?? 'C',
            hue = (SHARPS.indexOf(root) * 7 % 12 * 30 + 190) % 360,
            strong = /^[A-G]#?m/.test(name) ? .38 : .62,
            part = (n, l) => {
                const k = (n + hue / 30) % 12;
                return l - strong * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
            },
            light = l => [0, 8, 4].map(n => part(n, l)).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4).reduce((s, x, i) => s + x * [.2126, .7152, .0722][i], 0);
        let l = .6;
        while (1.05 / (light(l) + .05) < 4.7) l -= .01;
        return '#' + [0, 8, 4].map(n => Math.round(255 * part(n, l)).toString(16).padStart(2, '0')).join('')
    };

    // rows: [{ name, url }]; motifs: [{ text, kind, count, expected (blocks have none), places: [{ row, columns }], chords: [names], degrees }].
    SS.netGraph = (rows, motifs, { standing = false } = {}) => {
        const nodes = [],
            links = [],
            link = (a, b, kind, weight) => {
                const old = links.find(l => l.a === a && l.b === b);
                old ? old.weight += weight : links.push({ a, b, kind, weight })
            },
            shown = motifs.map((m, k) => ({ ...m, k, common: !SS.standsOut(m) })).filter(m => !standing || !m.common),
            chords = new Map;
        for (const r of [...new Set(shown.flatMap(m => m.places.map(p => p.row)))].sort((a, b) => a - b))
            nodes.push({ id: 'r' + r, type: 'row', row: r, text: rows[r].name, url: rows[r].url, w: ROW, h: 20 });
        for (const m of shown) {
            const me = { motif: m.k, common: m.common, h: 32 };
            nodes.push({ ...me, id: 'm' + m.k, type: 'motif', text: m.text, w: MOTIF });
            for (const p of m.places) link('r' + p.row, 'm' + m.k, 'holds', 1)
        }
        for (const m of shown) {
            nodes.push({ id: 't' + m.k, type: 'tune', motif: m.k, text: m.chords.join(' → '), chords: m.chords, degrees: m.degrees, w: CHIP * 4, h: 32 });
            link('m' + m.k, 't' + m.k, 'plays', m.places.length);
            [...new Set(m.degrees.map(d => d % 7))].forEach(d => {
                if (!chords.has(d)) chords.set(d, { name: m.chords[m.degrees.findIndex(x => x % 7 === d)], at: [] });
                chords.get(d).at.push(m.k);
                link('t' + m.k, 'c' + d, 'uses', m.places.length)
            })
        }
        // A chord stands near the motifs that use it, so fewer links cross.
        const middle = c => c.at.reduce((s, x) => s + x, 0) / c.at.length;
        for (const [d, c] of [...chords].sort((a, b) => middle(a[1]) - middle(b[1]) || a[0] - b[0]))
            nodes.push({ id: 'c' + d, type: 'chord', degree: d, text: c.name, w: CHORD, h: CHORD });
        return { nodes, links }
    };

    // Everything on the ways that pass through a node: what leads to it and what it leads to.
    SS.netWays = (graph, id) => {
        const on = new Set([id]);
        for (const [from, to] of [['a', 'b'], ['b', 'a']]) {
            let edge = [id];
            while (edge.length) {
                edge = [...new Set(graph.links.filter(l => edge.includes(l[from])).map(l => l[to]))];
                edge.forEach(x => on.add(x))
            }
        }
        return on
    };

    SS.netColumns = graph => {
        const x = { row: 12 + ROW / 2, motif: 0, tune: 0, chord: 0 };
        x.motif = x.row + ROW / 2 + 96 + MOTIF / 2;
        x.tune = x.motif + MOTIF / 2 + 30 + CHIP * 2;
        x.chord = x.tune + CHIP * 2 + 100 + CHORD / 2;
        const of = Object.keys(x).map(type => graph.nodes.filter(n => n.type === type)),
            room = Math.max(120, ...of.map(list => list.length * ((list[0]?.h ?? 0) + (list[0]?.type === 'row' ? 3 : 12))));
        for (const list of of) list.forEach((n, i) => {
            n.x = x[n.type];
            n.y = HEAD + room * (i + .5) / list.length
        });
        return Object.assign(graph, { free: false, width: x.chord + CHORD / 2 + 24, height: HEAD + room + 12, heads: Object.entries(x).map(([type, x]) => ({ type, x, y: 24 })) })
    };

    const clash = (a, b, room) => [(a.w + b.w) / 2 + room - Math.abs(a.x - b.x), (a.h + b.h) / 2 + room - Math.abs(a.y - b.y)];
    // Linked nodes draw together and all others push each other away (Fruchterman and Reingold, 1991). It starts from
    // the columns and not from chance, so the same network always looks the same.
    SS.netFree = graph => {
        const { nodes, links } = SS.netColumns(graph),
            n = nodes.length,
            at = new Map(nodes.map((x, i) => [x.id, i])),
            k = 120;
        nodes.forEach((x, i) => {
            const turn = i * 2.399963;
            x.x = 40 * Math.sqrt(i + 1) * Math.cos(turn);
            x.y = 40 * Math.sqrt(i + 1) * Math.sin(turn)
        });
        for (let round = 0; round < 300; round++) {
            const move = nodes.map(() => [0, 0]),
                pull = (i, j, f) => {
                    const dx = nodes[i].x - nodes[j].x,
                        dy = nodes[i].y - nodes[j].y,
                        d = Math.max(1, Math.hypot(dx, dy)),
                        s = f(d) / d;
                    move[i][0] += dx * s;
                    move[i][1] += dy * s;
                    move[j][0] -= dx * s;
                    move[j][1] -= dy * s
                };
            for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) pull(i, j, d => k * k / d);
            for (const l of links) pull(at.get(l.a), at.get(l.b), d => -d * d / k);
            const most = 60 * (1 - round / 300) + 1;
            nodes.forEach((x, i) => {
                const d = Math.hypot(...move[i]) || 1;
                x.x += move[i][0] / d * Math.min(d, most) - x.x * .01;
                x.y += move[i][1] / d * Math.min(d, most) - x.y * .01
            })
        }
        // Names are wide, so nodes that still touch are pushed apart, and what is left after that is spread out.
        for (let round = 0, touching = true; touching; round++) {
            touching = false;
            for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
                const [ox, oy] = clash(nodes[i], nodes[j], 8);
                if (ox <= 0 || oy <= 0) continue;
                touching = true;
                const way = oy < ox ? 'y' : 'x',
                    by = Math.min(ox, oy) / 2 + .5,
                    side = nodes[i][way] < nodes[j][way] ? -1 : 1;
                nodes[i][way] += side * by;
                nodes[j][way] -= side * by
            }
            if (round > 200) for (const x of nodes) (x.x *= 1.05, x.y *= 1.05)
        }
        const left = Math.min(...nodes.map(x => x.x - x.w / 2)) - 12,
            top = Math.min(...nodes.map(x => x.y - x.h / 2)) - HEAD;
        for (const x of nodes) (x.x -= left, x.y -= top);
        return Object.assign(graph, {
            free: true, heads: [],
            width: Math.max(...nodes.map(x => x.x + x.w / 2)) + 12,
            height: Math.max(...nodes.map(x => x.y + x.h / 2)) + 12
        })
    };

    // Where a link starts and ends, with the two points that bend it.
    SS.netCurve = (graph, a, b) => {
        if (graph.free) {
            // The dot of a row stands at the end of its name.
            const [p, q] = [a, b].map(n => [n.type === 'row' ? n.x + n.w / 2 - 7 : n.x, n.y]);
            return [p, p, q, q]
        }
        const from = a.x + a.w / 2,
            to = b.x - b.w / 2,
            bend = Math.max(20, Math.abs(to - from) / 2);
        return [[from, a.y], [from + bend, a.y], [to - bend, b.y], [to, b.y]]
    };
    SS.netThick = weight => 1 + .9 * Math.log2(1 + weight);

    // The boxes of a progression, one for each chord.
    SS.netChips = n => n.chords.map((name, i) => ({ name, x: n.x - n.w / 2 + i * n.w / n.chords.length, w: n.w / n.chords.length }));

    // The drawing for a file, 180 mm wide on white. With `lit`, a set of ids, the rest is pale, as on the screen.
    SS.netFigure = (graph, lit = null) => {
        const width = 180 / 25.4 * 96,
            // The picture is as it stands, also when nodes were moved past its edges.
            left = Math.min(0, ...graph.nodes.map(n => n.x - n.w / 2 - 8)),
            top = Math.min(0, ...graph.nodes.map(n => n.y - n.h / 2 - 8)),
            right = Math.max(graph.width, ...graph.nodes.map(n => n.x + n.w / 2 + 8)),
            bottom = Math.max(graph.height, ...graph.nodes.map(n => n.y + n.h / 2 + 8)),
            s = width / (right - left),
            I = SS.NET_INK,
            items = [],
            pale = hex => '#' + [1, 3, 5].map(i => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * .18).toString(16).padStart(2, '0')).join(''),
            X = x => (x - left) * s,
            Y = y => (y - top) * s,
            text = (t, x, y, more) => items.push({ text: t, x: X(x), y: Y(y), size: +(SIZE * s).toFixed(2), fill: I.text, anchor: 'middle', ...more }),
            box = (x, y, w, h, fill) => items.push({ x: X(x), y: Y(y), w: w * s, h: h * s, fill }),
            disc = (x, y, r, fill) => items.push({ fill, shape: Array.from({ length: 48 }, (_, i) => [X(x + r * Math.cos(i * Math.PI / 24)), Y(y + r * Math.sin(i * Math.PI / 24))]) }),
            of = new Map(graph.nodes.map(n => [n.id, n])),
            // Lit ones come last, so that they lie on top.
            order = (list, on) => lit ? [...list.filter(x => !on(x)), ...list.filter(on)] : list,
            onLink = l => lit.has(l.a) && lit.has(l.b);
        for (const h of graph.heads) text(SS.NET_COLUMNS[h.type], h.x, h.y, { bold: true });
        for (const l of order(graph.links, onLink)) {
            const p = SS.netCurve(graph, of.get(l.a), of.get(l.b)),
                points = Array.from({ length: graph.free ? 2 : 25 }, (_, i, t = i / (graph.free ? 1 : 24)) => [0, 1].map(k => (1 - t) ** 3 * p[0][k] + 3 * (1 - t) ** 2 * t * p[1][k] + 3 * (1 - t) * t * t * p[2][k] + t ** 3 * p[3][k]));
            items.push({ points: points.map(([x, y]) => [X(x), Y(y)]), stroke: lit && !onLink(l) ? pale(I[l.kind]) : I[l.kind], width: +(SS.netThick(l.weight) * s).toFixed(2) })
        }
        for (const n of order(graph.nodes, n => lit.has(n.id))) {
            const tint = lit && !lit.has(n.id) ? pale : x => x,
                x = n.x - n.w / 2,
                y = n.y - n.h / 2;
            if (n.type === 'row') {
                if (graph.free) box(x, y, n.w, n.h, I.paper);
                disc(n.x + n.w / 2 - 7, n.y, 6, tint(I.row));
                text(SS.shorten(n.text, SIZE, n.w - 22), n.x + n.w / 2 - 18, n.y + 4.5, { anchor: 'end', fill: tint(I.text) })
            } else if (n.type === 'motif') {
                box(x, y, n.w, n.h, tint(I.motif));
                if (n.common) box(x + 1.5, y + 1.5, n.w - 3, n.h - 3, I.paper);
                text(SS.shorten(n.text, SIZE * 1.05, n.w - 16), n.x, n.y + 4.5, { bold: !n.common, fill: tint(I.text) })
            } else if (n.type === 'tune') for (const c of SS.netChips(n)) {
                box(c.x + 1, y, c.w - 2, n.h, tint(SS.chordColor(c.name)));
                text(c.name, c.x + c.w / 2, n.y + 4.5, { bold: true, fill: I.paper })
            } else {
                disc(n.x, n.y, n.w / 2, tint(SS.chordColor(n.text)));
                text(n.text, n.x, n.y + 4.5, { bold: true, fill: I.paper })
            }
        }
        return { title: 'Motif network', width, height: (bottom - top) * s, items }
    };

    // The network as a table of links or of nodes, or as GraphML, which Cytoscape, Gephi and igraph open.
    const HOLDS = { holds: 'holds', plays: 'plays', uses: 'uses chord' };
    SS.netLinkTable = graph => {
        const of = new Map(graph.nodes.map(n => [n.id, n]));
        return [['source', 'source_name', 'source_type', 'relation', 'target', 'target_name', 'target_type', 'weight'],
            ...graph.links.map(l => [l.a, of.get(l.a).text, SS.NET_COLUMNS[of.get(l.a).type], HOLDS[l.kind], l.b, of.get(l.b).text, SS.NET_COLUMNS[of.get(l.b).type], l.weight])]
    };
    SS.netNodeTable = graph => [['id', 'name', 'type', 'stands_out', 'x', 'y'],
        ...graph.nodes.map(n => [n.id, n.text, SS.NET_COLUMNS[n.type], n.type === 'motif' ? n.common ? 'no' : 'yes' : '', +n.x.toFixed(1), +n.y.toFixed(1)])];
    const xml = s => String(s).replace(/[&<>"]/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[x]).replace(/[\0-\x08\x0b\x0c\x0e-\x1f]/g, '');
    SS.netGraphML = graph => {
        const keys = [['name', 'node', 'string'], ['type', 'node', 'string'], ['x', 'node', 'double'], ['y', 'node', 'double'], ['relation', 'edge', 'string'], ['weight', 'edge', 'double']],
            data = list => list.map(([k, v]) => `<data key="${k}">${xml(v)}</data>`).join('');
        return '<?xml version="1.0" encoding="UTF-8"?>\n<graphml xmlns="http://graphml.graphdrawing.org/xmlns">\n' +
            keys.map(([k, on, type]) => `<key id="${k}" for="${on}" attr.name="${k}" attr.type="${type}"/>`).join('\n') +
            '\n<graph id="motifs" edgedefault="directed">\n' +
            graph.nodes.map(n => `<node id="${n.id}">${data([['name', n.text], ['type', SS.NET_COLUMNS[n.type]], ['x', +n.x.toFixed(1)], ['y', +n.y.toFixed(1)]])}</node>`).join('\n') + '\n' +
            graph.links.map((l, i) => `<edge id="e${i}" source="${l.a}" target="${l.b}">${data([['relation', HOLDS[l.kind]], ['weight', l.weight]])}</edge>`).join('\n') +
            '\n</graph>\n</graphml>\n'
    }
})();
