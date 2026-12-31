'use strict';
// Tracks of your own: features from GFF3 and GTF files, placed on the rows of an alignment.
(() => {
    const SS = globalThis.SS ||= {},
        MOST = 5000,
        clean = (s, most) => String(s).replace(/\s+/g, ' ').trim().slice(0, most),
        // GFF3 writes a semicolon, a tab and the like as % and two digits.
        plain = s => {
            try {
                return decodeURIComponent(s)
            } catch {
                return s
            }
        };

    // What a person would call the feature. GFF3 has key=value, and GTF key "value".
    function nameIn(attributes) {
        const found = {};
        for (const part of attributes.split(';')) {
            const m = /^\s*([\w.-]+)\s*(?:=\s*(.*)|\s"(.*)")\s*$/.exec(part);
            if (m) found[m[1].toLowerCase()] ??= m[2] === undefined ? m[3] : plain(m[2])
        }
        return clean(found.name ?? found.gene_name ?? found.product ?? found.note ?? found.gene ?? found.description ?? found.id ?? found.gene_id ?? '', 160)
    }

    // Positions count from 1, and both ends belong to the feature.
    SS.readGff = text => {
        const features = [];
        let skipped = 0;
        for (const raw of text.split(/\r\n?|\n/)) {
            if (raw.startsWith('##FASTA') || raw.startsWith('>')) break;
            if (!raw.trim() || raw.startsWith('#')) continue;
            const [id, , type, a, b, , strand, , attributes = ''] = raw.split('\t'),
                from = Number(a),
                to = Number(b);
            if (!id || !type || !Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from) {
                skipped++;
                continue
            }
            if (features.length === MOST) throw Error('The file has more than ' + MOST.toLocaleString('en') + ' features. Keep those of your sequences and try again');
            features.push({ id: plain(id), type: clean(plain(type), 40), from, to, strand: '+-'.includes(strand) ? strand : '', text: nameIn(attributes) })
        }
        if (!features.length) throw Error('There are no features in this file. A GFF line has nine columns with tabs between them');
        return { features, skipped }
    };

    const versionless = x => x.replace(/\.\d+$/, '');
    // The names a file may use for a row: the first word, each part between bars, and an accession further on, that is a
    // word of letters and digits.
    function namesOf(row) {
        const [first, ...rest] = row.name.trim().split(/\s+/),
            word = first.replace(/\/\d+-\d+$/, ''),
            codes = rest.map(x => x.replace(/^\W+|\W+$/g, '')).filter(x => x.length > 4 && /^[A-Z]\w*\d/i.test(x));
        return new Set([row.name.trim(), word, ...word.split('|'), ...codes].filter(Boolean))
    }
    // `from` and `to` of a track count the letters of its row from 0, without the gaps.
    SS.placeGff = (features, rows) => {
        const called = rows.map(namesOf),
            // The rows with this very name come first. A name with a version fits one without, and the other way round,
            // but two versions of one record are two sequences.
            fitting = id => {
                const with_ = test => rows.map((_, j) => j).filter(j => test(called[j])),
                    exact = with_(names => names.has(id)),
                    base = versionless(id);
                return exact.length ? exact : base !== id ? with_(names => names.has(base)) : with_(names => [...names].some(x => versionless(x) === id))
            },
            ids = [...new Set(features.map(f => f.id))],
            alone = rows.length === 1 && ids.length === 1,
            holds = rows.map(r => {
                const letters = Array.from(r.seq).filter(x => !SS.isGap(x)).length,
                    // A row may hold a part of its record, such as HBB_HUMAN/7-112, or P53_HUMAN P04637 residues 97-289.
                    [, a, b] = /\/(\d+)-(\d+)(?=\s|$)/.exec(r.name) ?? /\bresidues? (\d+)-(\d+)\b/i.exec(r.name) ?? [];
                // A range that does not fit the letters leaves open which letter is which.
                return { letters, before: a ? a - 1 : 0, fits: !a || b - a + 1 === letters }
            }),
            tracks = [],
            missing = [],
            unfit = new Set;
        let outside = 0;
        for (const id of ids) {
            const found = alone ? [0] : fitting(id),
                mine = found.filter(j => holds[j].fits);
            found.filter(j => !holds[j].fits).forEach(j => unfit.add(j));
            if (!found.length) missing.push(clean(id, 60));
            for (const f of features) {
                if (f.id !== id) continue;
                for (const row of mine) {
                    const { letters, before } = holds[row],
                        from = Math.max(0, f.from - 1 - before),
                        to = Math.min(letters - 1, f.to - 1 - before);
                    if (from > to) outside++;
                    else tracks.push({ row, type: f.type, from, to, strand: f.strand, text: f.text })
                }
            }
        }
        return { tracks: tracks.slice(0, MOST), other: alone && !fitting(ids[0]).length ? clean(ids[0], 60) : '', missing, outside, unfit: [...unfit] }
    };

    // `letters` holds how many letters each row has.
    SS.safeTracks = (list, letters) => (Array.isArray(list) ? list : []).flatMap(t => {
        const { row, type, from, to, strand, text } = t ?? {},
            here = Number.isInteger(row) && row >= 0 && row < letters.length,
            whole = n => here && Number.isInteger(n) && n >= 0 && n < letters[row],
            words = (s, most) => typeof s === 'string' && s.length <= most;
        return whole(from) && whole(to) && from <= to && words(type, 40) && type && words(text, 160) && ['', '+', '-'].includes(strand) ? [{ row, type, from, to, strand, text }] : []
    }).slice(0, MOST)
})();
