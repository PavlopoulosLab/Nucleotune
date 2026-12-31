'use strict';
// Reading an alignment, its column statistics and its variants. The Studio and the Explorer share this.
(() => {
    const SS = globalThis.SS ||= {};
    SS.isGap = x => '-.*'.includes(x);
    SS.entropy = a => {
        const n = a.reduce((s, x) => s + x, 0);
        return n ? -a.reduce((s, x) => s + x / n * Math.log2(x / n), 0) : 0
    };

    // Letters that say something about a column. B, J, X and Z in proteins, and every letter but A, C, G, T and U in DNA or RNA,
    // stand for more than one residue, so a row of them is no agreement.
    const known = (x, kind) => kind === 'Protein' ? !'BJXZ'.includes(x) : 'ACGTU'.includes(x);
    // Tables of scores and properties hold twenty amino acids. Selenocysteine is read there as cysteine and pyrrolysine as
    // lysine, the residues they are closest to, as HMMER does.
    SS.usual = x => ({ U: 'C', O: 'K' })[x] ?? x;
    // A letter that names one residue, so neither a gap nor uncertain.
    SS.isKnown = (x, kind) => !SS.isGap(x) && known(x, kind);
    SS.hasKnown = (c, kind) => Object.keys(c.c).some(x => known(x, kind));
    // The share of all rows that have the most common known letter. A gap counts against it. Everything that calls a column conserved goes by this.
    SS.agreeing = (c, rows, kind) => Math.max(0, ...Object.keys(c.c).filter(x => known(x, kind)).map(x => c.c[x])) / rows;

    // A matrix or profile as columns. They hold the probabilities where an alignment has counts, so together they weigh as
    // much as one row. The row itself is the consensus. No sequences are made up. `sites` marks such a column.
    function profileColumns({ text, format, note, profile }, type) {
        const all = [...new Set(profile.positions.flatMap(p => Object.keys(p.c)))].join(''),
            // A letter that no base code has makes it a protein, even where its share is 0 everywhere.
            kind = type !== 'Auto' ? type : /[^ACGTUN]/.test(all) || /[EFILPQ]/.test(profile.letters) ? 'Protein' : all.includes('U') ? 'RNA' : 'DNA',
            length = profile.positions.length;
        if (length > 20000) throw Error('Limit is 20,000 columns.');
        const columns = profile.positions.map(({ c, n, sites }, index) => {
            const letters = Object.keys(c).sort((a, b) => c[b] - c[a] || a.localeCompare(b)),
                top = letters[0] || '-';
            return { index, c, n, top, share: n ? c[top] / n : 0, h: SS.entropy(Object.values(c)), sites, variable: letters.length > 1, conserved: n === 1 && letters.length === 1 && known(top, kind) }
        });
        return { text, format, note, profile: { format, sites: profile.sites }, rows: [{ name: SS.CONSENSUS_ROW, seq: columns.map(c => c.top).join('') }], length, kind, padded: false, columns }
    }

    SS.readAlignment = (source, type = 'Auto') => {
        const made = SS.toFasta(source);
        if (made.profile) return profileColumns(made, type);
        const { text, format, note } = made,
            rows = [],
            lines = text.trim().split(/\r\n?|\n/),
            // Empty lines at the top count too when a line is named.
            above = /^\s*/.exec(text)[0].split(/\r\n?|\n/).length - 1,
            // A remark may stand above the first record.
            named = lines.find(l => l.trim() && !l.trim().startsWith(';'))?.trim().startsWith('>');
        for (let [k, line] of lines.entries()) {
            line = line.trim();
            if (!line || line.startsWith(';')) continue;
            if (line.startsWith('>')) {
                rows.push({ name: line.slice(1).trim().slice(0, 100) || 'Row ' + (rows.length + 1), seq: '' });
                continue
            }
            if (!named) rows.push({ name: 'Row ' + (rows.length + 1), seq: '' });
            const s = line.toUpperCase().replace(/\s/g, '');
            const odd = /[^A-Z.*-]/u.exec(s)?.[0];
            if (odd) throw Error('Use FASTA or one sequence per line. Only letters, gaps and stops are supported. Line ' + (above + k + 1) + ' has ' + (/[\p{L}\p{N}\p{P}\p{S}]/u.test(odd) ? '"' + odd + '"' : 'a sign that cannot be shown') + '.');
            rows.at(-1).seq += s
        }
        if (!rows.length || rows.some(x => !x.seq)) throw Error('Provide at least one sequence and fill every FASTA record.');
        if (rows.length > 64) throw Error('Choose up to 64 sequences. This input has ' + rows.length + '.');
        const length = Math.max(...rows.map(x => x.seq.length));
        if (length > 20000 || length * rows.length > 500000) throw Error('Limit is 20,000 columns and 500,000 cells. Choose a smaller region.');
        const padded = rows.some(x => x.seq.length !== length);
        rows.forEach(x => x.seq = x.seq.padEnd(length, '-'));
        const all = rows.map(x => x.seq).join(''),
            kind = type === 'Auto' ? (/[^ACGTUN.*-]/.test(all) ? 'Protein' : all.includes('U') ? 'RNA' : 'DNA') : type;
        // T in DNA is U in RNA. Where both occur they are written as one letter, or they would count as different.
        const mixed = kind !== 'Protein' && all.includes('T') && all.includes('U');
        if (mixed) rows.forEach(r => r.seq = kind === 'RNA' ? r.seq.replaceAll('T', 'U') : r.seq.replaceAll('U', 'T'));
        const columns = Array.from({ length }, (_, index) => {
            const c = {};
            let n = 0;
            for (const r of rows) {
                const x = r.seq[index];
                if (SS.isGap(x)) continue;
                c[x] = (c[x] || 0) + 1;
                n++
            }
            const letters = Object.keys(c).sort((a, b) => c[b] - c[a] || a.localeCompare(b)),
                top = letters[0] || '-';
            return {
                index, c, n, top,
                share: n ? c[top] / n : 0,
                h: SS.entropy(Object.values(c)),
                variable: letters.length > 1,
                conserved: n === rows.length && letters.length === 1 && known(top, kind)
            }
        });
        const notes = [note, mixed && (kind === 'RNA' ? 'T was read as U.' : 'U was read as T.')].filter(Boolean).join(' ');
        return { text, format, note: notes || undefined, rows, length, kind, padded, columns }
    };

    // Numbers the reference letters from its first position. Gaps have no number. Clears earlier variants.
    SS.numberColumns = (columns, reference, first) => {
        let next = first;
        columns.forEach((c, i) => {
            c.v = [];
            c.ref = reference[i];
            c.coord = SS.isGap(c.ref) ? null : next++
        })
    };

    // T and U are the same base in DNA and RNA. In a protein U is selenocysteine and T is threonine.
    SS.asDna = (x, kind) => kind === 'Protein' ? x : x.replace('U', 'T');

    // Reads VCF or a table and puts each usable substitution on its column.
    // Whatever is skipped is counted under its reason.
    SS.placeVariants = (columns, kind, text, contig = '') => {
        const found = [],
            issues = {},
            skip = why => issues[why] = (issues[why] || 0) + 1,
            place = new Map(columns.filter(c => c.coord !== null).map(c => [c.coord, c.index])),
            // Cells are parted by tabs, by spaces, or by commas outside quotes. A list of alleles may hold commas in all three.
            split = l => {
                l = l.trimEnd().replace(/^ *#/, '');
                const tabs = l.includes('\t');
                if (!tabs) l = l.trim();
                if (!tabs && (!l.includes(',') || /^([^\s,]+\s+)?(\d+|pos)\s+[^\s,]+\s/i.test(l))) return l.split(/\s+/).map(x => x.replace(/^"|"$/g, ''));
                return Array.from(((tabs ? '\t' : ',') + l).matchAll(tabs ? /\t(?: *"([^"]*)" *|([^\t]*))/g : /,(?:\s*"([^"]*)"\s*|([^,]*))/g), m => (m[1] ?? m[2]).trim())
            },
            names = l => {
                const cells = split(l).map(x => x.toUpperCase());
                return ['POS', 'REF', 'ALT'].every(x => cells.includes(x))
            },
            // Of the lines with a # in front, only the one that names the columns counts.
            lines = text.split(/\r\n?|\n/).filter(l => l.trim() && (!l.trim().startsWith('#') || names(l)));
        let head = split(lines[0] || '').map(s => s.toUpperCase());
        const header = head.includes('POS'),
            vcf = lines[0]?.startsWith('#CHROM') || !header && head.length >= 5;
        if (header) lines.shift();
        else head = vcf ? ['CHROM', 'POS', 'ID', 'REF', 'ALT'] : head.length === 4 ? ['CHROM', 'POS', 'REF', 'ALT'] : ['POS', 'REF', 'ALT'];
        const records = lines.filter(x => !x.startsWith('#')).map(l => {
            const a = split(l),
                get = k => (a[head.indexOf(k)] || '').trim();
            return [get('CHROM'), +get('POS'), get('REF').toUpperCase(), get('ALT').toUpperCase(), get('ID')]
        });
        if (new Set(records.map(x => x[0])).size > 1 && !contig) skip('Select a contig first');
        else for (const [chr, p, r, alt, id] of records) {
            if (contig && contig !== chr) {
                skip('other contig');
                continue
            }
            const i = place.get(p);
            if (i === undefined) {
                skip('outside reference');
                continue
            }
            // In a protein a variant is one amino acid for another, as UniProt lists them: 7,E,V.
            const letter = kind === 'Protein' ? /^[ACDEFGHIKLMNOPQRSTUVWY]$/ : /^[ACGTU]$/;
            for (const a of alt.split(/ *, */)) {
                if (!letter.test(a) || !letter.test(r) || SS.asDna(a, kind) === SS.asDna(r, kind)) skip(kind === 'Protein' ? 'not one amino acid' : 'not SNV');
                else if (SS.asDna(columns[i].ref, kind) !== SS.asDna(r, kind)) skip('REF mismatch');
                else {
                    const x = { i, p, r, a, id, chr };
                    found.push(x);
                    columns[i].v.push(x)
                }
            }
        }
        return { found, issues }
    }
})();
