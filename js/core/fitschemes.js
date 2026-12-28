'use strict';
// What a note map can be scored against: tables of how readily amino acids replace each other, distances between
// their properties, and the genetic code. BLOSUM62 is in properties.js.
(() => {
    const SS = globalThis.SS ||= {},
        AMINO = 'ARNDCQEGHILKMFPSTWYV',
        CODE = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
    // Lower triangles without the diagonal, in the order of AMINO: BLOSUM45 and 80 (Henikoff and Henikoff 1992), PAM30 and
    // PAM250 (Dayhoff and others 1978) as BLAST has them, and two distances: Grantham (1974), and Miyata and others (1979) in hundredths.
    const TRIANGLES = {
        BLOSUM45: '-2 -1 0 -2 -1 2 -1 -3 -2 -3 -1 1 0 0 -3 -1 0 0 2 -3 2 0 -2 0 -1 -3 -2 -2 -2 0 1 0 -3 1 0 -2 -1 -3 -2 -4 -3 -2 -3 -4 -3 -1 -2 -3 -3 -2 -2 -2 -3 -2 2 -1 3 0 0 -3 1 1 -2 -1 -3 -3 -1 -1 -2 -3 -2 0 -2 -2 0 2 2 -1 -2 -2 -2 -4 -2 -4 -3 -3 -2 0 1 -3 0 -1 -2 -2 -1 -4 -1 0 -2 -2 -2 -3 -1 -2 -3 1 -1 1 0 -1 0 0 0 -1 -2 -3 -1 -2 -2 -1 0 -1 0 -1 -1 -1 -1 -2 -2 -1 -1 -1 -1 -1 -1 2 -2 -2 -4 -4 -5 -2 -3 -2 -3 -2 -2 -2 -2 1 -3 -4 -3 -2 -1 -2 -2 -3 -1 -2 -3 2 0 0 -1 0 3 -3 -2 -1 3 0 -2 -3 -3 -1 -3 -3 -3 -3 3 1 -2 1 0 -3 -1 0 -3 -1',
        BLOSUM80: '-3 -3 -1 -3 -3 2 -1 -6 -5 -7 -2 1 0 -1 -5 -2 -1 -1 2 -7 3 0 -4 -1 -3 -6 -4 -4 -3 0 1 -2 -7 1 0 -4 -3 -5 -6 -7 -2 -5 -6 -7 -6 -3 -4 -6 -7 -3 -4 -6 -7 -5 2 -1 3 0 -2 -6 2 1 -3 -1 -5 -4 -2 -3 -4 -6 -3 -1 -4 -5 -4 2 3 -3 -4 -5 -6 -6 -4 -5 -6 -6 -2 -1 0 -5 0 -1 -3 -4 -3 -6 -3 -2 -5 -4 -5 -5 -2 -4 -6 2 -2 1 -1 -2 -1 -1 -1 -2 -4 -4 -1 -3 -4 -2 0 -2 0 -2 -2 -1 -2 -3 -3 -2 -3 -1 -1 -4 -3 2 -5 -5 -7 -8 -5 -4 -6 -6 -4 -5 -4 -6 -3 0 -7 -6 -5 -4 -4 -4 -6 -5 -3 -5 -6 3 -3 -2 -4 -3 4 -6 -3 -3 3 -1 -4 -5 -6 -2 -4 -4 -6 -5 4 1 -4 1 -2 -4 -3 0 -5 -3',
        PAM30: '-7 -4 -6 -3 -10 2 -6 -8 -11 -14 -4 -2 -3 -2 -14 -2 -9 -2 2 -14 1 -2 -9 -3 -3 -9 -7 -4 -7 -2 0 -4 -7 1 -5 -9 -5 -5 -5 -7 -6 -8 -5 -11 -9 -6 -8 -7 -12 -15 -5 -9 -10 -6 -1 -7 0 -1 -4 -14 -3 -4 -7 -6 -6 -8 -5 -4 -9 -11 -13 -4 -7 -8 -10 -1 1 -2 -8 -9 -9 -15 -13 -13 -14 -9 -6 -2 -3 -14 -4 -2 -4 -6 -8 -8 -3 -5 -6 -4 -8 -7 -6 -8 -10 0 -3 0 -4 -3 -5 -4 -2 -6 -7 -8 -4 -5 -6 -2 -1 -6 -2 -5 -8 -5 -6 -6 -7 -2 -7 -3 -4 -9 -4 0 -13 -2 -8 -15 -15 -13 -17 -15 -7 -14 -6 -12 -13 -4 -14 -5 -13 -8 -10 -4 -11 -4 -12 -8 -14 -3 -6 -7 -9 -11 2 -13 -7 -6 -5 -2 -8 -8 -8 -6 -7 -6 -5 -6 2 -2 -9 -1 -8 -6 -6 -3 -15 -7',
        PAM250: '-2 0 0 0 -1 2 -2 -4 -4 -5 0 1 1 2 -5 0 -1 1 3 -5 2 1 -3 0 1 -3 -1 0 -1 2 2 1 -3 3 1 -2 -1 -2 -2 -2 -2 -2 -2 -3 -2 -2 -3 -3 -4 -6 -2 -3 -4 -2 2 -1 3 1 0 -5 1 0 -2 0 -2 -3 -1 0 -2 -3 -5 -1 -2 -3 -2 2 4 0 -3 -4 -3 -6 -4 -5 -5 -5 -2 1 2 -5 0 1 0 0 -1 -3 0 -1 0 0 -2 -3 -1 -2 -5 1 0 1 0 0 -1 0 1 -1 -1 -3 0 -2 -3 1 1 -1 0 0 -2 -1 0 0 -1 0 -2 0 -1 -3 0 1 -6 2 -4 -7 -8 -5 -7 -7 -3 -5 -2 -3 -4 0 -6 -2 -5 -3 -4 -2 -4 0 -4 -4 -5 0 -1 -1 -4 -2 7 -5 -3 -3 0 0 -2 -2 -2 -2 -2 -2 -1 -2 4 2 -2 2 -1 -1 -1 0 -6 -2',
        GRANTHAM: '112 111 86 126 96 23 195 180 139 154 91 43 46 61 154 107 54 42 45 170 29 60 125 80 94 159 87 98 86 29 68 81 174 24 40 98 94 97 149 168 198 109 134 135 94 96 102 153 172 198 113 138 138 99 5 106 26 94 101 202 53 56 127 32 102 107 84 91 142 160 196 101 126 127 87 10 15 95 113 97 158 177 205 116 140 153 100 21 22 102 28 27 103 91 108 169 76 93 42 77 95 98 103 87 114 99 110 46 65 112 68 80 56 89 142 145 121 135 155 74 58 71 65 85 149 42 65 59 47 89 92 78 81 103 38 58 148 101 174 181 215 130 152 184 115 61 61 110 67 40 147 177 128 112 77 143 160 194 99 122 147 83 33 36 85 36 22 110 144 92 37 64 96 133 152 192 96 121 109 84 29 32 97 21 50 68 124 69 88 55',
        MIYATA: '292 178 204 237 234 65 139 306 283 348 192 113 99 147 248 246 145 85 90 326 84 91 358 196 237 222 248 278 217 82 129 172 256 32 96 278 269 249 337 398 163 257 339 360 245 276 262 349 410 165 270 353 367 259 14 296 40 184 205 327 106 114 354 79 284 298 242 229 308 369 146 230 313 334 219 29 41 263 323 247 370 427 224 281 359 414 263 61 63 285 82 6 290 180 240 133 192 248 97 215 262 270 294 236 317 51 274 131 187 184 165 206 85 194 295 304 271 267 345 56 90 203 140 205 145 112 183 170 132 214 225 210 186 260 87 89 423 272 439 488 334 342 408 513 316 172 173 311 189 111 417 438 350 318 202 342 395 238 248 322 408 227 86 94 242 93 48 312 333 245 106 185 243 276 340 86 213 297 276 211 85 91 270 62 143 179 215 142 251 152'
    };

    const read = Object.fromEntries(Object.entries(TRIANGLES).map(([name, text]) => [name, text.split(' ').map(Number)])),
        cell = (name, a, b) => {
            const i = AMINO.indexOf(a),
                j = AMINO.indexOf(b),
                high = Math.max(i, j);
            return read[name][high * (high - 1) / 2 + Math.min(i, j)]
        },
        // The codons of an amino acid as three digits each.
        codons = x => Array.from(CODE).flatMap((y, n) => y === x ? [[n >> 4, n >> 2 & 3, n & 3]] : []),
        bases = (a, b) => Math.min(...codons(a).flatMap(p => codons(b).map(q => p.filter((n, k) => n !== q[k]).length)));
    // How alike two amino acids are: more is closer. A distance counts below zero.
    SS.FIT_SCHEMES = {
        BLOSUM62: { about: 'how readily amino acids replace each other in evolution', of: (a, b) => SS.blosum62(a, b) },
        BLOSUM45: { about: 'replacements between distant relatives', of: (a, b) => cell('BLOSUM45', a, b) },
        BLOSUM80: { about: 'replacements between close relatives', of: (a, b) => cell('BLOSUM80', a, b) },
        PAM30: { about: 'replacements over a short time, after Dayhoff', of: (a, b) => cell('PAM30', a, b) },
        PAM250: { about: 'replacements over a long time, after Dayhoff', of: (a, b) => cell('PAM250', a, b) },
        'Grantham distance': { about: 'composition, polarity and volume together', of: (a, b) => -cell('GRANTHAM', a, b) },
        'Miyata distance': { about: 'polarity and volume together', of: (a, b) => -cell('MIYATA', a, b) / 100 },
        'Water affinity': { about: 'the difference in hydropathy, after Kyte and Doolittle', of: (a, b) => -Math.abs(SS.hydropathy(a) - SS.hydropathy(b)) },
        'Residue size': { about: 'the difference in volume', of: (a, b) => -Math.abs(SS.volume(a) - SS.volume(b)) },
        'Genetic code': { about: 'the fewest base changes from a codon of one to a codon of the other', of: (a, b) => -bases(a, b) }
    };
    const kept = {};
    SS.alikeness = (scheme, a, b) => {
        const all = kept[scheme] ??= Object.fromEntries(Array.from(AMINO).flatMap((x, i) => Array.from(AMINO.slice(0, i), y => [x + y, SS.FIT_SCHEMES[scheme].of(x, y)])));
        return all[a + b] ?? all[b + a]
    };
    // From here on a pair counts as alike: the nine closest of the 190, and those as close as the ninth. For BLOSUM62 that is a score of 2.
    const limits = {};
    SS.alikeFrom = scheme => limits[scheme] ??= (SS.alikeness(scheme, 'A', 'R'), Object.values(kept[scheme]).sort((a, b) => b - a)[8]);

    // The two bases of a pair sound alike when the map keeps the group together.
    SS.BASE_SCHEMES = {
        'Transitions and transversions': [['A', 'G'], ['C', 'T']],
        'Base pairs': [['A', 'T'], ['C', 'G']],
        'Amino and keto': [['A', 'C'], ['G', 'T']]
    }
})();
