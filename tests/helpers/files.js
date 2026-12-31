// Files of many kinds, as a visitor may choose them: right ones, right ones under a wrong name, and wrong ones.
import { gzipSync, crc32 } from 'node:zlib';

const bytes = s => Buffer.from(s),
    noise = (start, n = 300) => Buffer.concat([Buffer.from(start), Buffer.from(Array.from({ length: n }, (_, i) => i * 37 % 256))]);
export const FASTA = '>a\nMKTAYIAKQRQISFVKSHFSRQ\n>b\nMKTAYIAKQRQISFVKAHFSRQ\n',
    CHAIN = ['MET', 'LYS', 'THR', 'ALA', 'TYR', 'ILE', 'ALA', 'LYS', 'GLN', 'ARG', 'GLN', 'ILE', 'SER', 'PHE', 'VAL', 'LYS', 'SER', 'HIS', 'PHE', 'SER', 'ARG', 'GLN'],
    PDB = CHAIN.map((r, i) => 'ATOM  ' + String(i + 1).padStart(5) + '  CA  ' + r + ' A' + String(i + 1).padStart(4) + '    ' + [i * 3.8, 0, 0].map(x => x.toFixed(3).padStart(8)).join('') + '  1.00 20.00           C').join('\n') + '\nEND\n',
    CIF = 'data_X\nloop_\n_atom_site.group_PDB\n_atom_site.label_atom_id\nATOM CA\n#\n',
    VCF = '##fileformat=VCFv4.2\n#CHROM\tPOS\tID\tREF\tALT\n1\t3\t.\tT\tA\n',
    GFF = '##gff-version 3\na\tme\tdomain\t2\t9\t.\t+\t.\tID=dom1\n',
    VALUES = 'position,score\n1,0.5\n2,1.5\n3,-2\n',
    JASPAR = '>MA0001.1 X\nA [ 3 2 0 1 ]\nC [ 0 1 9 1 ]\nG [ 1 1 0 9 ]\nT [ 6 6 1 0 ]\n',
    MIDI = Buffer.from('4d546864000000060000000100604d54726b0000000c00903c4060803c4000ff2f00', 'hex'),
    SCORE = '<?xml version="1.0"?><score-partwise><part-list><score-part id="P1"><part-name>x</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration></note></measure></part></score-partwise>';

// A ZIP archive with one file that is stored as it is.
export function zip(name, data) {
    const n = bytes(name),
        d = bytes(data),
        local = Buffer.alloc(30),
        entry = Buffer.alloc(46),
        end = Buffer.alloc(22);
    for (const [b, at] of [[local, 14], [entry, 16]]) {
        b.writeUInt32LE(crc32(d), at);
        b.writeUInt32LE(d.length, at + 4);
        b.writeUInt32LE(d.length, at + 8);
        b.writeUInt16LE(n.length, at + 12)
    }
    local.writeUInt32LE(0x04034b50, 0);
    entry.writeUInt32LE(0x02014b50, 0);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(1, 8);
    end.writeUInt16LE(1, 10);
    end.writeUInt32LE(46 + n.length, 12);
    end.writeUInt32LE(30 + n.length + d.length, 16);
    return Buffer.concat([local, n, d, entry, n, end])
}

// name: [what is in it, the kind it is]
export const RIGHT = {
    'seq.fasta': [FASTA, 'fasta'],
    'aln.aln': ['CLUSTAL W (1.83) multiple sequence alignment\n\na  ACGT-A\nb  ACGTTA\n', 'clustal'],
    'aln.sto': ['# STOCKHOLM 1.0\na ACGT-A\nb ACGTTA\n//\n', 'stockholm'],
    'rows.txt': ['ACGTAC-GT\nACGTACAGT\n', 'rows'],
    'blocks.txt': ['ACGTACGTAC GTACGTACGT ACG\n', 'rows'],
    'm.jaspar': [JASPAR, 'matrix'],
    'm.csv': ['A,C,G,T\n1,2,3,4\n4,3,2,1\n', 'matrix'],
    'v.vcf': [VCF, 'variants'],
    'v.csv': ['POS,REF,ALT\n3,T,A\n', 'variants'],
    'bare.csv': ['7,E,V\n9,S,"L,P"\n', 'variants'],
    'named.csv': ['position,ref,alt\n3,T,A\n5,Y,F\n', 'variants'],
    'val.csv': [VALUES, 'values'],
    'comma.csv': ['position;score\n1;0,5\n2;1,5\n', 'values'],
    'template.csv': ['"position","letter","my_value"\r\n"1","M","0.5"\r\n"2","K",""\r\n', 'values'],
    'one.csv': ['0.5\n1.5\n-2\n', 'values'],
    'f.gff3': [GFF, 'gff'],
    'g.gtf': ['chr1\tx\texon\t5\t20\t.\t+\t.\tgene_id "g"; gene_name "G";\n', 'gff'],
    's.pdb': [PDB, 'structure'],
    's.cif': [CIF, 'structure'],
    't.mid': [MIDI, 'midi'],
    't.musicxml': [SCORE, 'musicxml'],
    't.mxl': [zip('score.musicxml', SCORE), 'mxl'],
    'utf16.fasta': [Buffer.from('\uFEFF' + FASTA, 'utf16le'), 'fasta']
};
export const WRONG = {
    'empty.txt': ['', 'empty'],
    'blank.fasta': [' \n\n', 'empty'],
    'pic.png': [noise([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), 'picture'],
    'pic.fasta': [noise([0xff, 0xd8, 0xff, 0xe0]), 'picture'],
    'pic.svg': ['<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'picture'],
    'paper.pdf': ['%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n', 'pdf'],
    'text.docx': [zip('word/document.xml', '<w/>'), 'word'],
    'old.doc': [noise([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), 'office'],
    'text.rtf': ['{\\rtf1\\ansi ACGT}', 'word'],
    'table.xlsx': [zip('xl/workbook.xml', '<w/>'), 'sheet'],
    'seqs.zip': [zip('seq.fasta', FASTA), 'packed'],
    'seq.fasta.gz': [gzipSync(FASTA), 'packed'],
    'reads.fastq': ['@r1\nACGTACGT\n+\nIIIIIIII\n', 'fastq'],
    'reads.sam': ['@HD\tVN:1.6\n@SQ\tSN:1\tLN:5\n', 'sam'],
    'gene.gb': ['LOCUS       X 20 bp DNA linear\nDEFINITION  test.\nORIGIN\n        1 acgtacgtac gtacgtacgt\n//\n', 'genbank'],
    'gene.embl': ['ID   X; SV 1; linear; DNA; STD; HUM; 20 BP.\nSQ   Sequence 20 BP;\n     acgtacgtac gtacgtacgt        20\n//\n', 'embl'],
    'tree.nwk': ['((a:0.1,b:0.2):0.3,c:0.4);', 'tree'],
    'aln.phy': ['2 10\nseqa      ACGTACGTAC\nseqb      ACGTACGTAA\n', 'phylip'],
    'aln.nex': ['#NEXUS\nbegin data;\nend;\n', 'nexus'],
    'aln.msf': ['PileUp\n MSF: 10  Type: P  Check: 0 ..\n//\na ACDEFGHIKL\n', 'msf'],
    'page.html': ['<!DOCTYPE html>\n<html><body>404</body></html>', 'html'],
    'other.xml': ['<?xml version="1.0"?><note/>', 'xml'],
    'notes.txt': ['Meeting notes\nCall the lab tomorrow\nOrder new primers\n', 'prose'],
    'letter.txt': ['Dear all, the primers have arrived. We start on Monday, in the small lab.\n', 'prose'],
    'names.txt': ['seqA ACGTACGTACGT\nseqB ACGTACGTACGA\n', 'prose'],
    'other.json': ['{"name":"x","version":"1.0"}', 'json'],
    'broken.json': ['{"version":1,"rows":[', 'json'],
    'song.mp3': [noise('ID3'), 'sound'],
    'sound.wav': [Buffer.concat([bytes('RIFF\x24\0\0\0WAVEfmt '), Buffer.alloc(40)]), 'sound'],
    'film.mp4': [noise([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]), 'film'],
    'trace.ab1': [noise('ABIF'), 'trace'],
    'peaks.bed': ['chr1\t10\t20\tx\nchr1\t30\t40\ty\n', 'bed'],
    'sheet.csv': ['name,age,city\nAnn,31,Rome\nBob,44,Oslo\n', 'table'],
    'code.js': ['const x = 1;\nconsole.log(x)\n', 'text'],
    'bin.dat': [Buffer.alloc(300), 'binary']
};
// As the browser gives it.
export const asFile = (name, data) => {
    const b = Buffer.from(data),
        part = (from, to) => ({ arrayBuffer: async () => Uint8Array.from(b.subarray(from, to)).buffer, text: async () => new TextDecoder().decode(b.subarray(from, to)) });
    return { name, size: b.length, slice: (from, to) => part(from, to), ...part() }
};
