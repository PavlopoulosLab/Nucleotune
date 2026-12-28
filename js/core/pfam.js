'use strict';
// Pfam families as InterPro sends them: the seed alignment, in Stockholm format and often packed with gzip.
(() => {
    const SS = globalThis.SS ||= {};
    SS.PFAM_ID = /^PF\d{5}$/;
    SS.pfamUrl = id => 'https://www.ebi.ac.uk/interpro/api/entry/pfam/' + id + '/?annotation=alignment:seed';
    SS.pfamPage = id => 'https://www.ebi.ac.uk/interpro/entry/pfam/' + id + '/';

    // The text of an answer, unpacked when it starts as gzip does. A small packed file can hold a very large text,
    // so unpacking stops at `most` bytes.
    SS.unpackText = async (bytes, most = Infinity) => {
        bytes = new Uint8Array(bytes);
        const tooLarge = () => Error('The alignment is too large to import here.');
        if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) {
            if (bytes.length > most) throw tooLarge();
            return new TextDecoder().decode(bytes)
        }
        const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(),
            decoder = new TextDecoder();
        let text = '',
            size = 0;
        for (;;) {
            const { done, value } = await reader.read();
            if (done) return text + decoder.decode();
            size += value.length;
            if (size > most) {
                reader.cancel().catch(() => {});
                throw tooLarge()
            }
            text += decoder.decode(value, { stream: true })
        }
    };

    // The family's code and name, and each member: its name, UniProt accession, first and last residue, and aligned letters.
    // A name may come back in several blocks of the alignment, and its letters are joined.
    SS.readPfamSeed = text => {
        const members = new Map(),
            accession = {};
        let id = '',
            name = '';
        for (const line of String(text).split(/\r?\n/)) {
            if (line.startsWith('#=GF AC')) id = line.slice(7).trim().split('.')[0];
            else if (line.startsWith('#=GF DE')) name = line.slice(7).trim();
            else if (line.startsWith('#=GS ')) {
                const [, who, tag, value] = line.split(/\s+/);
                if (tag === 'AC') accession[who] = value.split('.')[0]
            } else if (line.trim() && !line.startsWith('#') && line.trim() !== '//') {
                const [who, letters] = line.trim().split(/\s+/);
                if (letters) members.set(who, (members.get(who) ?? '') + letters)
            }
        }
        return {
            id,
            name,
            members: Array.from(members, ([who, seq]) => {
                const [label, range = ''] = who.split('/'),
                    [from, to] = range.split('-').map(Number);
                return { name: label, acc: accession[who] ?? '', from: from || null, to: to || null, seq }
            })
        }
    };

    // UniProt lists the structures of each protein in the Protein Data Bank, with the residues every chain covers.
    SS.pdbOfUrl = accessions => 'https://rest.uniprot.org/uniprotkb/stream?format=json&fields=accession,xref_pdb&query=' +
        encodeURIComponent(accessions.map(a => 'accession:' + a).join(' OR '));
    // { accession: [{ id, method, resolution, chains }] } from what UniProt sends.
    SS.readPdbOf = json => Object.fromEntries((json?.results ?? []).map(r => [r.primaryAccession, (r.uniProtKBCrossReferences ?? [])
        .filter(x => x.database === 'PDB')
        .map(x => {
            const get = k => x.properties?.find(p => p.key === k)?.value ?? '';
            return { id: x.id, method: get('Method'), resolution: parseFloat(get('Resolution')) || null, chains: get('Chains') }
        })]));
    // The share of residues from to to that a structure holds, from chains written as A/B=2-105, C=1-50.
    SS.pdbCover = (chains, from, to) => {
        const held = new Set();
        for (const [, a, b] of String(chains).matchAll(/=\s*(\d+)-(\d+)/g))
            for (let i = Math.max(from, +a); i <= Math.min(to, +b); i++) held.add(i);
        return to >= from ? held.size / (to - from + 1) : 0
    };
    // The structure that shows a member's part of the family best: one that holds at least 80% of it,
    // from crystals first, then NMR, then electron microscopy, the sharpest first. Null when there is none.
    const METHOD = { 'X-ray': 0, NMR: 1, EM: 2 };
    SS.bestPdb = (structures, from, to) => (structures ?? [])
        .map(s => ({ ...s, cover: from ? SS.pdbCover(s.chains, from, to) : 1 }))
        .filter(s => s.cover >= .8)
        .sort((a, b) => (METHOD[a.method] ?? 3) - (METHOD[b.method] ?? 3) || (a.resolution ?? 99) - (b.resolution ?? 99) || b.cover - a.cover || (a.id < b.id ? -1 : 1))[0] ?? null;

    // Aligned FASTA of the chosen members. Letters outside the model, in small letters, are written in capitals,
    // dots become gaps, and columns that are a gap in every chosen row are left out. The header keeps the accession and residues.
    SS.pfamFasta = members => {
        if (!members.length) return '';
        const rows = members.map(m => m.seq.toUpperCase().replace(/\./g, '-')),
            width = Math.max(...rows.map(r => r.length)),
            keep = [];
        for (let i = 0; i < width; i++)
            if (rows.some(r => r[i] && r[i] !== '-')) keep.push(i);
        return members.map((m, k) => '>' + m.name + (m.acc ? ' ' + m.acc : '') + (m.from ? ' residues ' + m.from + '-' + m.to : '') + '\n' +
            keep.map(i => rows[k][i] ?? '-').join('')).join('\n')
    }
})();
