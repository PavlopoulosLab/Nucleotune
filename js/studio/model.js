'use strict';
// Alignment state, loading, variants, mixer and presets.
let rows = [],
    cols = [],
    L = 0,
    A = 0,
    B = 0,
    pos = 0,
    kind = '',
    total = 0,
    counts = {},
    map = {},
    // How long a letter lasts, in times the usual length. Only letters that differ are listed. Replaced, never changed.
    lengths = {},
    hits = [],
    raw = '',
    label = '',
    variantText = '',
    seqSpec = [],
    manual = [],
    plan = [],
    timer, ctx, chain, playing = false,
    start = 0,
    last = 0,
    anchor = null;
const rnd = (x) => {
    x = Math.imul(x ^ x >>> 16, 0x45d9f3b);
    x = Math.imul(x ^ x >>> 16, 0x45d9f3b);
    return ((x ^ x >>> 16) >>> 0) / 4294967296
};
const demos = [
    ['Island quartet', 'DNA', 'ACGTTGCAAGCTTGAC', 6, 4, 0],
    ['Variant walk', 'DNA', 'ACGT--GATCTAGCTA', 6, 5, 3],
    ['Triplet pulse', 'DNA', 'ACG', 32, 6, 6],
    ['Shuffled triplets', 'DNA', 'ACG', 32, 6, 6],
    ['Quiet repeats', 'Protein', 'GASGGASGGTPTQLVW', 6, 6, 1],
    ['Amino acid palette', 'Protein', 'ACDEFGHIKLMNPQRSTVWY', 6, 8, 2],
    ['Gap echoes', 'RNA', 'AUGCUUACGGAUCUAG', 6, 7, 5],
    ['Low complexity', 'DNA', 'GTCACGTAAAAAAAAAAAAAAAAAAGTCAGCT', 4, 6, 7],
    ['Polymer waltz', 'Protein', 'MGLKTAFENPQRSVYAHW', 6, 5, 5],
    ['Seven steps', 'RNA', 'AUGCCGU', 16, 4, 9],
    ['Conserved blocks', 'Protein', 'VLIAGKSTGDAWQFYP', 8, 9, 12],
    ['Long ensemble', 'DNA', 'ATCGGCTAATGCGTAA', 32, 12, 11],
    ['Sparse duet', 'RNA', 'UGCAACGU', 12, 2, 4],
    ['Every letter', 'Protein', 'ACDEFGHIKLMNPQRSTVWY', 8, 5, 10]
];
// The sequences of a test pattern, always the same.
function demoRows(i) {
    let [, k, m, n, r] = demos[i], base = m.repeat(n).split(''), abc = k === 'Protein' ? 'ACDEFGHIKLMNPQRSTVWY' : k === 'DNA' ? 'ACGT' : 'ACGU';
    if (i === 3)
        for (let j = base.length - 1; j; j--) {
            let a = Math.floor(rnd(j * 997) * (j + 1));
            [base[a], base[j]] = [base[j], base[a]]
        }
    return Array.from({
        length: r
    }, (_, j) => base.map((c, h) => {
        if (!j || i === 10 && h % 32 < 16) return c;
        let u = rnd(19 + j * 797 + h * 63 + i * 75);
        return u < (i === 6 ? .26 : .045) ? '-' : u < .33 ? abc[Math.floor(rnd(j * 771 + h) * abc.length)] : c
    }).join(''))
}

function demo(i) {
    const [name, k, , , , st] = demos[i],
        src = demoRows(i).map((s, j) => '>' + (j ? 'Member ' + (j + 1) : 'Reference') + '\n' + s).join('\n');
    $('type').value = k;
    load(src, name + ' · synthetic');
    preset(st);
    if (i === 1) {
        $('variants').value = 'CHROM,POS,REF,ALT\ndemo,2,C,T\ndemo,5,G,A\ndemo,8,C,T\ndemo,16,C,G';
        variants();
        refresh()
    }
}

const entropy = SS.entropy;
// What the matrix or profile was that is open, { format, sites }, or null for sequences.
let profile = null;
// Also true for the rows that earlier versions made up from a matrix. There is nothing to test in either.
const madeUp = () => !!profile || SS.fromMatrix(rows),
    NO_SEQUENCES = 'This comes from a matrix or profile and not from sequences, so there is nothing to test or to compare. Open the alignment it was made from.';

function load(src, title) {
    const read = SS.readAlignment(src, val('type'));
    src = read.text;
    stop();
    marks = [];
    $('regionResults').innerHTML = '';
    if (bioID() >= 0) $('mode').value = 'Direct';
    for (const x of Object.values(KEPT)) x.clear();
    // The list itself tells the page whether other sequences came.
    if (sameLetters) rows.splice(0, rows.length, ...read.rows);
    else rows = read.rows;
    L = read.length;
    kind = read.kind;
    profile = read.profile ?? null;
    const pad = read.padded;
    raw = src;
    label = title;
    $('input').value = src;
    $('msg').textContent = pad ? 'Unequal lengths. Shorter rows padded at the right.' : 'Loaded ' + (profile ? 'a profile of ' + L + (L === 1 ? ' position' : ' positions') : rows.length + (rows.length === 1 ? ' row' : ' rows')) + (read.format ? ' from ' + read.format + ' format' : '') + '.' + (read.note ? ' ' + read.note : '');
    $('dataLabel').innerHTML = SS.sourceHtml(title + (pad ? ' · right padded' : ''));
    $('alphabet').textContent = kind;
    $('ref').innerHTML = rows.map((r, j) => '<option value="' + j + '">' + (j + 1) + ' · ' + esc(r.name) + '</option>').join('');
    $('origin').value = 1;
    $('contig').value = $('variants').value = $('stops').value = '';
    A = pos = 0;
    B = L - 1;
    anchor = null;
    $('seek').max = L;
    $('from').value = 1;
    $('to').value = L;
    cols = read.columns;
    counts = {};
    total = 0;
    for (const c of cols) {
        total += c.n;
        for (const x in c.c) counts[x] = (counts[x] || 0) + c.c[x]
    }
    variants();
    assign();
    lengths = {};
    remap();
    refresh()
}

function variants() {
    const first = Math.max(1, Math.floor(num('origin') || 1)),
        ref = rows[num('ref')].seq,
        idx = [];
    variantText = val('variants').trim();
    // What Find regions lists goes by the reference and the low complexity.
    $('regionResults').innerHTML = '';
    $('origin').value = first;
    SS.numberColumns(cols, rows[num('ref')].seq, first);
    cols.forEach((c, i) => {
        c.low = false;
        c.local = null;
        if (c.coord !== null) idx.push(i)
    });
    let w = num('win'),
        half = w >> 1,
        bag = {};
    for (let k = 0; k < idx.length; k++) {
        let x = ref[idx[k]];
        bag[x] = (bag[x] || 0) + 1;
        if (k >= w) {
            let y = ref[idx[k - w]];
            if (!--bag[y]) delete bag[y]
        }
        if (k >= w - 1) {
            let c = cols[idx[k - half]];
            c.local = entropy(Object.values(bag));
            c.low = c.local <= num('threshold')
        }
    }
    const { found, issues } = SS.placeVariants(cols, kind, variantText, val('contig').trim());
    hits = found;
    // A new letter gets its note, one that is gone gives it back, and the other notes stay.
    if (kind === 'Protein') for (const x of ['O', 'U']) if (map[x] !== undefined && !counts[x] && !hits.some(h => h.a === x)) {
        delete map[x];
        renderMap()
    }
    if (kind === 'Protein' && hits.some(h => !(h.a in map))) {
        map = { ...letterNotes(SS.NOTE_ORDERS[kind][val('mapBy')]), ...map };
        renderMap()
    }
    $('report').textContent = [hits.length + (hits.length === 1 ? ' mapped alternate allele' : ' mapped alternate alleles'), ...Object.entries(issues).map(([k, n]) => k + ' (' + n + ')')].join(' · ');
    $('variantTable').innerHTML = hits.length ? table(['Contig', 'Position', 'REF', 'ALT', 'ID', 'Column', profile ? 'Probability of ALT' : 'ALT in rows'], hits.slice(0, 500).map(x => [esc(x.chr), x.p, x.r, x.a, esc(x.id), jumpLink(x.i), profile ? pct(Object.entries(cols[x.i].c).reduce((s, [y, v]) => s + (SS.asDna(y, kind) === SS.asDna(x.a, kind) ? v : 0), 0)) : rows.filter(r => SS.asDna(r.seq[x.i], kind) === SS.asDna(x.a, kind)).length])) : '';
    // A musician sees how much there is to play. The rest is for the scientist view.
    $('stats').innerHTML = (profile ? [
        ['Profile', 1],
        [L === 1 ? 'Position' : 'Positions', L],
        ['Mean information', (cols.reduce((s, c) => s + SS.logo(c, kind, 1).reduce((t, x) => t + x.bits, 0), 0) / L).toFixed(2) + ' bits'],
        ['Mean occupancy', pct(total / L)],
        ...profile.format === 'HMMER profile' ? [] : [['Sites counted', profile.sites ? profile.sites.toLocaleString('en') : 'Not given']],
        [kind === 'Protein' ? 'Variant sites' : 'SNV sites', cols.filter(c => c.v.length).length]
    ] : [
        [rows.length === 1 ? 'Sequence' : 'Sequences', rows.length],
        [L === 1 ? 'Column' : 'Columns', L],
        ['Conserved', cols.filter(c => c.conserved).length],
        ['Variable', cols.filter(c => c.variable).length],
        ['Missing', pct(1 - total / (L * rows.length))],
        [kind === 'Protein' ? 'Variant sites' : 'SNV sites', cols.filter(c => c.v.length).length]
    ]).map(([k, v], i) => '<div class="stat' + (i > 1 ? ' science-only' : '') + '"><strong>' + v + '</strong><small>' + k + '</small></div>').join('')
}

function table(h, r) {
    return '<table><thead><tr>' + h.map(x => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>' + r.map(a => '<tr>' + a.map(x => '<td>' + (x ?? '') + '</td>').join('') + '</tr>').join('') + '</tbody></table>'
}
const jumpLink = i => '<button ' + act('show', i) + '>' + (i + 1) + '</button>';
const roles = ['Lead', 'Answer', 'Pulse', 'Anchor', 'Sustain', 'Spark'];

function assign() {
    rows.forEach((r, i) => Object.assign(r, seat($('style').selectedIndex, i)));
    mixer()
}

// The instrument and place in the mix that a style gives a row.
function seat(style, i) {
    return {
        sound: styles[style][6].split('|')[i % 6],
        role: roles[i % 6],
        octave: 0,
        level: i === 0 ? 90 : i < 6 ? 54 : 34,
        pan: i === 0 ? 0 : (i % 2 ? -1 : 1) * (25 + i * 11 % 54),
        mute: false,
        solo: false,
        high: 0,
        low: 0,
        echo: 0,
        reverb: 0
    }
}

// Whether the mixer lets a row through.
const isHeard = (r, _, all = rows) => !r.mute && r.level > 0 && (r.solo || !all.some(x => x.solo) && !bandAlone());

function remap() {
    const orders = SS.NOTE_ORDERS[kind],
        chosen = val('mapBy');
    if ($('mapBy').options.length !== Object.keys(orders).length || !Array.from($('mapBy').options).every(o => o.value in orders)) {
        $('mapBy').innerHTML = opts(Object.keys(orders));
        $('mapBy').value = chosen in orders ? chosen : 'Alphabetical'
    }
    map = letterNotes(orders[val('mapBy')]);
    renderMap()
}

// Gives letters notes from the chosen key and palette, in the order given.
function notesFor(order, others = []) {
    const sc = scales[val('scale')],
        out = {};
    [...order, ...others.filter(x => !order.includes(x))].forEach((x, i) => {
        if (x !== '.') out[x] = 48 + names.indexOf(val('key')) + sc[i % sc.length] + 12 * Math.floor(i / sc.length)
    });
    return out
}

// The notes of the alphabet and of any other letter in the rows. Selenocysteine and pyrrolysine may come with a variant
// alone. Each has its place after the others then, so nothing else moves.
function letterNotes(order) {
    const rare = kind === 'Protein' ? ['O', 'U'].filter(x => !counts[x]) : [],
        out = notesFor(order, [...Object.keys(counts).sort(), ...rare]);
    for (const x of rare) if (!hits.some(h => h.a === x)) delete out[x];
    return out
}

// The lengths a letter can have, in times the usual one.
const LONG = Object.entries(TIMES).sort((a, b) => a[1] - b[1]),
    LOWEST = 24,
    HIGHEST = 119;
function renderMap() {
    const pitches = [-1, ...Array.from({ length: HIGHEST - LOWEST + 1 }, (_, i) => i + LOWEST)];
    $('map').innerHTML = Object.keys(map).map(x => '<div class="row compact" style="--letter:' + SS.letterColor(x) + ';--high:' + (map[x] < 0 ? 0 : Math.round(clamp((map[x] - 36) / 72, .04, 1) * 100)) + '%"><button ' + act('hear', x) + '>' + x + '</button><select aria-label="Note for ' + x + '" data-note="' + x + '">' +
        pitches.map(n => '<option value="' + n + '" ' + (n === map[x] ? 'selected' : '') + '>' + (n < 0 ? 'Rest' : pitch(n)) + '</option>').join('') + '</select><span class="octaves"><button ' + act('octave', x, 'down') + ' aria-label="' + x + ' one octave lower">−8</button><button ' + act('octave', x, 'up') + ' aria-label="' + x + ' one octave higher">+8</button></span><select aria-label="Length of ' + x + '" data-long="' + x + '">' +
        LONG.map(([name, n]) => '<option value="' + n + '" ' + (n === (lengths[x] ?? 1) ? 'selected' : '') + '>' + name + '</option>').join('') + '</select></div>').join('')
}
function setLength(x, n) {
    const { [x]: _, ...rest } = lengths;
    lengths = n === 1 ? rest : { ...rest, [x]: n };
    refresh()
}
// A rest has no octave, and a note at either end stays where it is.
function shiftLetter(x, way) {
    const to = map[x] + (way === 'up' ? 12 : -12);
    if (map[x] < 0 || to < LOWEST || to > HIGHEST) return;
    map[x] = to;
    renderMap();
    // The buttons are new, and the keyboard was on one of them.
    $('map').querySelector('[data-do="octave ' + x + ' ' + way + '"]')?.focus();
    refresh()
}

const progressions = ['1564', '1645', '2511', '1451', '1625', '1415', '111144115415', '1111', '1541', '1471', '1'];

// The settings a style stands for.
function presetValues(i) {
    let [s, b, t, k, sc, pr, inst] = styles[i], anal = i === 13 || i === 14;
    return {
        mode: anal ? i === 13 ? 'Direct' : 'Differences' : 'Arranged',
        tempo: t,
        key: k,
        scale: sc,
        beat: b,
        meter: i === 5 ? '3/4' : i === 8 ? '6/8' : i === 9 ? '7/8' : '4/4',
        step: i === 1 ? 'Quarter note' : 'Eighth note',
        oct: 0,
        form: anal ? 'Rows only' : i === 2 || i === 5 ? 'Trade phrases' : 'Build & resolve',
        // A shuffle is nearly a triplet, and jazz at this pace a little straighter.
        swing: i === 2 ? 55 : i === 10 ? 65 : i === 7 ? 30 : 0,
        human: anal ? 0 : 6,
        fxEcho: i === 1 ? 42 : 16,
        fxEchoTime: 'Dotted eighth',
        fxRepeats: 0,
        sustain: i === 1 ? 155 : anal ? 75 : 85,
        phrase: 4,
        breath: anal ? 0 : 1,
        drop: 0,
        random: 0,
        mask: 'Every column',
        density: anal ? 100 : 85,
        back0: 52,
        back1: 64,
        back2: [1, 12].includes(i) ? 0 : 54,
        sound0: inst.split('|')[2],
        sound1: inst.split('|')[3],
        sound2: i === 6 ? 'Electronic' : [2, 4, 7].includes(i) ? 'Soft brushes' : 'Studio kit',
        ...BAND_REST,
        accent: 0,
        stops: '',
        ...anal ? Object.fromEntries(FX.map(id => [id, 0])) : {},
        prog: $('prog').options[Math.max(0, progressions.indexOf(pr))].value,
        // What a style from js/data/rhythms.js does its own way.
        ...styles[i][8]
    }
}

function preset(i) {
    // A file or a link may ask for a style that is not here.
    if (!styles[i]) return;
    $('style').selectedIndex = i;
    let v = presetValues(i);
    for (let k in v) typeof v[k] === 'boolean' ? $(k).checked = v[k] : $(k).value = v[k];
    $('desc').textContent = styles[i][7];
    assign();
    remap();
    refresh()
}
