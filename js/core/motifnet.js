'use strict';
// The motifs of an alignment as a network of three layers: the rows, the motifs they hold and the chords each motif plays.
// A row links to every motif it holds, as often as it holds it; a motif links to the chords of its progression;
// and the chords of a progression link one to the next, so a progression can be followed along the chord layer.
(() => {
    const SS = globalThis.SS ||= {};
    SS.NET_LAYERS = ['Sequences', 'Motifs', 'Chords'];
    SS.NET_COLORS = { Sequences: '#2a9d8f', Motifs: '#e09f3e', Chords: '#7b5ea7' };

    // rows: [{ name, url }]; motifs: [{ text, kind, expected (blocks have none), places: [{ row, columns }], chords: [names] }].
    // Names are unique across the layers, since a name in two layers would be one node in both.
    SS.motifNetwork = (rows, motifs) => {
        const nodes = [],
            edges = [],
            taken = new Set,
            unique = name => {
                let n = name,
                    k = 2;
                while (taken.has(n)) n = name + ' (' + k++ + ')';
                taken.add(n);
                return n
            },
            add = (layer, name, extra) => (nodes.push({ name: unique(name), layer, ...extra }), nodes.at(-1).name),
            link = (source, target, channel, weight = 1) => {
                const old = edges.find(e => e.source === source && e.target === target && e.channel === channel);
                old ? old.weight += weight : edges.push({ source, target, channel, weight })
            };
        const used = [...new Set(motifs.flatMap(m => m.places.map(p => p.row)))].sort((a, b) => a - b),
            rowName = new Map(used.map(r => [r, add('Sequences', rows[r].name, { url: rows[r].url, description: 'Row ' + (r + 1) })])),
            chordName = new Map;
        motifs.forEach((m, k) => {
            const short = m.text.length > 16 ? m.text.slice(0, 15) + '…' : m.text,
                me = add('Motifs', 'Motif ' + (k + 1) + ' · ' + short, {
                    description: m.kind + ', ' + m.places.length + (m.places.length === 1 ? ' place, ' : ' places, ') + m.text + (m.expected != null ? ', ' + SS.fewDigits(m.expected) + ' expected from the letters alone' : '') + '. Plays ' + m.chords.join(' → '),
                    annotations: [m.kind]
                });
            for (const p of m.places) link(rowName.get(p.row), me, 'holds');
            m.chords.forEach((c, i) => {
                if (!chordName.has(c)) chordName.set(c, add('Chords', c, { description: 'Chord ' + c }));
                link(me, chordName.get(c), 'plays', m.places.length);
                if (i) link(chordName.get(m.chords[i - 1]), chordName.get(c), 'leads to', m.places.length)
            })
        });
        return { nodes, edges }
    };

    // What Arena3D's POST /api/open takes. Every edge names its layers and channel; sizes grow with the links of a node.
    SS.toArena3D = net => {
        const layerOf = new Map(net.nodes.map(n => [n.name, n.layer])),
            degree = new Map;
        for (const e of net.edges) for (const n of [e.source, e.target]) degree.set(n, (degree.get(n) ?? 0) + 1);
        return {
            edges: net.edges.map(e => ({ source: e.source, target: e.target, source_layer: layerOf.get(e.source), target_layer: layerOf.get(e.target), weight: e.weight, channel: e.channel })),
            nodes: net.nodes.map(n => ({
                name: n.name, layer: n.layer, color: SS.NET_COLORS[n.layer],
                size: Math.min(5, Math.round((0.8 + Math.sqrt(degree.get(n.name) ?? 0) * 0.5) * 10) / 10),
                ...n.url && { url: n.url }, ...n.description && { description: n.description }, ...n.annotations && { annotations: n.annotations }
            })),
            layout: 'Fruchterman-Reingold',
            directed: true
        }
    };

    // What NORMA's norma:load takes: the layers become groups, the channels edge types, and the rest node attributes.
    SS.toNorma = (net, name) => ({
        name,
        edges: net.edges.map(e => ({ source: e.source, target: e.target, type: e.channel, weight: e.weight, directed: true })),
        nodes: net.nodes.map(n => ({ id: n.name, layer: n.layer, ...n.description && { description: n.description }, ...n.url && { url: n.url } })),
        groups: SS.NET_LAYERS.map(layer => ({ name: layer, color: SS.NET_COLORS[layer], members: net.nodes.filter(n => n.layer === layer).map(n => n.name) }))
            .filter(g => g.members.length),
        settings: { layout: 'fr', showGroupHulls: true, legendShow: true, edgeDirection: 'data' }
    })
})();
