'use strict';
// What a file holds, read from its content. A name can say anything, so it is only compared with what was found.
(() => {
    const SS = globalThis.SS ||= {};
    const AS_FASTA = 'Save the sequences as FASTA where they come from, and open that file.',
        UNPACK = 'Unpack it first and open the file inside.',
        // kind: [what it is, the group of the app that takes it or nothing, what can be done about it]
        KINDS = {
            fasta: ['sequences in FASTA format', 'sequences'],
            clustal: ['an alignment in Clustal format', 'sequences'],
            stockholm: ['an alignment in Stockholm format', 'sequences'],
            rows: ['sequences without names', 'sequences'],
            matrix: ['a matrix or profile', 'sequences'],
            variants: ['a list of variants', 'variants'],
            values: ['a table with values for each position', 'values'],
            gff: ['features in GFF or GTF format', 'gff'],
            structure: ['a structure in PDB or mmCIF format', 'structure'],
            midi: ['music in MIDI format', 'music'],
            musicxml: ['a score in MusicXML format', 'music'],
            mxl: ['a packed MusicXML score', 'music'],
            session: ['a Nucleotune session', 'session'],
            empty: ['an empty file', '', 'Check that it was saved or downloaded completely.'],
            picture: ['a picture', '', 'The letters in a picture cannot be read. Open the file the picture was made from.'],
            pdf: ['a PDF document', '', 'Copy the sequences out of it and paste them, or open the file they come from.'],
            word: ['a text document from a word processor', '', 'Copy the sequences out of it and paste them, or save it as plain text (.txt).'],
            sheet: ['a spreadsheet', '', 'Save the sheet as CSV and open that file.'],
            office: ['an Office document', '', 'Save it as plain text (.txt), or a table as CSV, and open that file.'],
            packed: ['a compressed file', '', UNPACK],
            sound: ['a sound recording', '', 'Music is read from MIDI and MusicXML files, which hold the notes.'],
            film: ['a video', ''],
            trace: ['a sequencing trace', '', AS_FASTA],
            fastq: ['sequencing reads in FASTQ format', '', AS_FASTA],
            sam: ['aligned reads in SAM format', '', AS_FASTA],
            genbank: ['a record in GenBank format', '', AS_FASTA],
            embl: ['a record in EMBL or UniProt text format', '', AS_FASTA],
            phylip: ['an alignment in PHYLIP format', '', 'Save the alignment as FASTA, Clustal or Stockholm, and open that file.'],
            nexus: ['a NEXUS file', '', 'Save the alignment as FASTA, Clustal or Stockholm, and open that file.'],
            msf: ['an alignment in MSF format', '', 'Save the alignment as FASTA, Clustal or Stockholm, and open that file.'],
            tree: ['a tree in Newick format', '', 'Trees are built here from the sequences. Open the alignment.'],
            bed: ['regions in BED format', '', 'Tracks are read from GFF3 and GTF files.'],
            html: ['a web page', '', 'A download may have failed and saved the page in place of the file. Download it again.'],
            xml: ['an XML file', ''],
            json: ['a JSON file, but not a session file', '', 'A session is a JSON file made with Save session.'],
            binary: ['not a text file', ''],
            prose: ['plain text, not sequences', '', 'Sequences need a line with > and a name above each one, or one sequence on each line.'],
            table: ['a table', ''],
            text: ['plain text', '']
        },
        // The ends of file names that promise something. A plain .txt promises nothing.
        PROMISES = [
            [/\.(pdb|ent|cif|mmcif)$/i, ['structure']],
            [/\.(gff3?|gtf)$/i, ['gff']],
            [/\.(midi?|kar|musicxml|mxl)$/i, ['music']],
            [/\.json$/i, ['session']],
            [/\.vcf$/i, ['variants']],
            [/\.(csv|tsv)$/i, ['sequences', 'variants', 'values']],
            [/\.(fa|fas|fasta|faa|fna|ffn|frn|afa|mfa|aln|clustal|clw|sto|stk|stockholm|jaspar|meme|transfac|hmm|pfm)$/i, ['sequences']]
        ],
        SAMPLE = 400;

    SS.nameGroups = name => PROMISES.find(([end]) => end.test(name ?? ''))?.[1] ?? [];

    // By the first bytes. Undefined when they could be text.
    function magic(b, name) {
        const latin = (from, to) => Array.from(b.subarray(from, to), x => String.fromCharCode(x)).join(''),
            head = latin(0, 16),
            starts = (...list) => list.some(x => head.startsWith(x));
        if (starts('MThd')) return 'midi';
        if (starts('%PDF')) return 'pdf';
        if (starts('PK\x03\x04', 'PK\x05\x06')) {
            const inside = latin(0, 65536) + latin(Math.max(0, b.length - 65536), b.length);
            return /word\/|opendocument\.text/.test(inside) ? 'word' : /xl\/|opendocument\.spreadsheet/.test(inside) ? 'sheet' : /ppt\/|opendocument/.test(inside) ? 'office' :
                /\.musicxml|META-INF\/container\.xml/.test(inside) || /\.mxl$/i.test(name) ? 'mxl' : 'packed'
        }
        if (starts('\xd0\xcf\x11\xe0')) return 'office';
        if (starts('\x1f\x8b', 'BZh', '\xfd7zXZ', '7z\xbc\xaf', 'Rar!', '\x28\xb5\x2f\xfd')) return 'packed';
        if (starts('\x89PNG', '\xff\xd8\xff', 'GIF8', 'II*\0', 'MM\0*') || starts('RIFF') && head.slice(8, 12) === 'WEBP' || starts('BM') && b.includes(0)) return 'picture';
        if (starts('ID3', 'OggS', 'fLaC', '\xff\xfb', '\xff\xf3', '\xff\xf1') || starts('RIFF', 'FORM') && /WAVE|AIF/.test(head.slice(8, 12))) return 'sound';
        if (head.slice(4, 8) === 'ftyp') return /^(hei|mif|avi)/.test(head.slice(8)) ? 'picture' : /^M4A/.test(head.slice(8)) ? 'sound' : 'film';
        if (starts('\x1aE\xdf\xa3', 'RIFF')) return 'film';
        if (starts('ABIF')) return 'trace'
    }

    const NUMBER = /^-?\d*[.,]?\d+(e[-+]?\d+)?$/i,
        WHOLE = /^\d+$/,
        LETTERS = /^[A-Z*]+$/i,
        ALLELES = /^[A-Z*.<>:,\s[\]-]+$/i,
        // More than half of these lines. One of them may be a heading.
        most = (list, f) => {
            const n = list.filter(f).length;
            return n > 0 && n >= (list.length - 1) / 2
        },
        cellsBy = (line, by) => line.split(by).map(x => x.trim().replace(/^"(.*)"$/, '$1'));

    // The letters of a sequence may stand in blocks of one width. Words do not.
    function wordy(line) {
        const words = line.trim().split(/\s+/),
            wide = words[0].length;
        if (words.length < 2) return false;
        return !(words.slice(0, -1).every(w => w.length === wide) && words.at(-1).length <= wide && (words.length > 2 || wide > 9 || [3, 5, 6].includes(wide)))
    }

    function tableKind(lines) {
        if (lines.some(l => {
                const names = l.replace(/^\s*#/, '').split(/[\t,;\s]+/).map(x => x.replaceAll('"', '').toUpperCase());
                return ['POS', 'REF', 'ALT'].every(x => names.includes(x))
            })) return 'variants';
        const body = lines.filter(l => !l.trim().startsWith('#'));
        if (!body.length) return;
        const isVariant = a => a.length >= 3 && [[0, 1, 2], [1, 2, 3], [1, 3, 4]].some(([p, r, x]) => WHOLE.test(a[p]) && LETTERS.test(a[r] ?? '') && a[x] && ALLELES.test(a[x]));
        if (most(body, l => l.includes('\t') && ((a = l.split('\t')) => a.length > 7 && WHOLE.test(a[3]) && WHOLE.test(a[4]))())) return 'gff';
        // Commas inside quotes part no cells.
        const plain = body.map(l => l.replace(/"[^"]*"/g, x => x.replace(/[,;]/g, ' ')));
        for (const by of ['\t', ',', /\s+/])
            if (most(plain, l => isVariant(cellsBy(l.trim(), by)))) return 'variants';
        if (most(body, l => ((a = l.split('\t')) => a.length > 2 && /^[A-Z]/i.test(a[0]) && WHOLE.test(a[1]) && WHOLE.test(a[2]))())) return 'bed';
        if (most(body, l => NUMBER.test(l.trim()))) return 'values';
        for (const by of ['\t', ';', ',']) {
            const rows = plain.map(l => cellsBy(l, by));
            if (/^(pos(ition)?|site|residue)$/i.test(rows[0][0]) && rows[0].length > 1) return 'values';
            if (most(rows, a => a.length > 1 && WHOLE.test(a[0]) && a.slice(1).some(x => NUMBER.test(x)))) return 'values'
        }
        if (body.length > 1) for (const by of ['\t', ';', ',']) {
            const n = body[0].split(by).length;
            if (n > 1 && body.every(l => l.split(by).length === n)) return 'table'
        }
    }

    function textKind(text) {
        const head = text.slice(0, 20000),
            odd = head.match(/[\0-\x08\x0e-\x1a\x1c-\x1f\uFFFD]/g)?.length ?? 0;
        if (!text.trim()) return odd ? 'binary' : 'empty';
        if (head.includes('\0') || odd * 20 > head.length) return 'binary';
        const from = text.trimStart(),
            start = from.slice(0, 20000);
        if (start.startsWith('%PDF')) return 'pdf';
        if (start.startsWith('{\\rtf')) return 'word';
        if (/^[{[]/.test(start)) {
            let x;
            try {
                x = JSON.parse(text)
            } catch {}
            if (x?.app === 'Nucleotune' || x?.version === 1 && Array.isArray(x.rows) && typeof x.raw === 'string') return 'session';
            if (x !== undefined || start[0] === '{') return 'json'
        }
        if (start[0] === '<') return /<score-(part|time)wise/.test(start) ? 'musicxml' : /<svg[\s>]/i.test(start) ? 'picture' : /<html|<!doctype html/i.test(start) ? 'html' : 'xml';
        const lines = [];
        for (let at = 0; at < from.length && lines.length < SAMPLE;) {
            const end = /\r\n?|\n/g;
            end.lastIndex = at;
            const m = end.exec(from),
                line = from.slice(at, m ? m.index : undefined);
            if (line.trim()) lines.push(line.slice(0, 5000));
            at = m ? end.lastIndex : from.length
        }
        const [first, second = ''] = lines;
        if (first[0] === '@') return /^@(HD|SQ|RG|PG|CO)\t/.test(first) ? 'sam' : lines[2]?.[0] === '+' ? 'fastq' : 'text';
        if (/^#NEXUS/i.test(first)) return 'nexus';
        if (/^LOCUS\s/.test(first)) return 'genbank';
        if (/^##fileformat=VCF/i.test(first) || /^#CHROM\s/m.test(text)) return 'variants';
        if (/^##gff-version/i.test(first)) return 'gff';
        const named = SS.alignmentFormat(first.trim());
        if (named) return named.toLowerCase();
        if (first[0] !== '>' && (/^(ATOM {2}|HETATM)/m.test(text) || /^_atom_site\./m.test(text) || /^(HEADER {4}|CRYST1)/.test(first))) return 'structure';
        try {
            if (text.length < 5e6 && SS.readMatrix(text)) return 'matrix'
        } catch {
            // It is one, and its reader says what is wrong with it.
            return 'matrix'
        }
        if ((first[0] === ';' ? lines.find(l => l[0] !== ';') ?? '' : first)[0] === '>') return 'fasta';
        if (/^ID {3}/.test(first)) return 'embl';
        if (first[0] === '(' && text.trimEnd().endsWith(';')) return 'tree';
        if (/^(PileUp|!![AN]A_)/.test(first) || /\bMSF: *\d/.test(start.slice(0, 2000))) return 'msf';
        if (/^\s*\d+\s+\d+(\s+[A-Z])?\s*$/i.test(first) && /[A-Z-]{4}/i.test(second)) return 'phylip';
        if (/^(track|browser) /.test(first)) return 'bed';
        const table = tableKind(lines);
        if (table) return table;
        const body = lines.filter(l => l[0] !== ';');
        if (body.every(l => /^[A-Z.*\s-]+$/i.test(l)) && !most(body, wordy)) return 'rows';
        return body.every(l => /^[\p{L}\d\s.,;:'"’!?()*-]+$/u.test(l)) && most(body, wordy) ? 'prose' : 'text'
    }

    // Reads a file once: { kind, what, group, hint, known, text }. `group` is empty for what the app cannot use, `known` is
    // false where the content could not be told, and `text` is missing for what is no text.
    SS.readFile = async file => {
        const name = file.name ?? '',
            told = (kind, text) => {
                const [what, group, hint = ''] = KINDS[kind];
                return { kind, what, group, hint, known: !['text', 'table', 'prose'].includes(kind), text }
            };
        if (!file.arrayBuffer) {
            const text = (await file.text()).replace(/^\uFEFF/, '');
            return told(textKind(text), text)
        }
        const b = new Uint8Array(await file.arrayBuffer()),
            found = magic(b, name);
        if (found) return told(found);
        const wide = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8',
            text = new TextDecoder(wide).decode(b);
        return told(textKind(text), text)
    }
})();
