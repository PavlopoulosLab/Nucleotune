'use strict';
// The Statistics section: is a pattern more than chance, and how sure is an identity.
const CHANCE_LEAST = 12,
    CHANCE_MOST = 5000,
    // Below this a finding is called unlikely to be chance.
    SURE = .05;

$('p4').insertAdjacentHTML('afterbegin', card('Could this be chance?', '<p>Looks for a rhythm, a repeat and a motif in the selected range of one sequence. Then it looks for them again in many shuffled versions of the same letters.</p><div class="fields"><label>Sequence<select id="chanceRow"></select></label>' + field('chanceKeep', 'Shuffles keep', ['The letters', 'Pairs of letters']) + '<label>Motif, if you have one<input id="chanceMotif" placeholder="N-{P}-[ST]" spellcheck="false" autocomplete="off"></label></div><div class="row"><button id="chanceGo">Compare with shuffled versions</button><button id="chanceCsv" disabled>Save results (CSV)</button></div><p id="chanceNote" role="status"></p><div id="chanceList"></div><details class="fold" id="chanceHow"><summary>How this works</summary><p>p is the share of all versions, the real one included, that are as strong as yours or stronger. It is corrected for the number of findings tested together (Benjamini and Hochberg, 1995, unless Test settings say otherwise). Below 0.05 the app says that chance is unlikely.</p><p>The rhythm is the strongest of all periods from 2 to ' + SS.LONGEST_PERIOD + ' letters that fit in at least three times, in the sequence and in every shuffled version, so trying many periods is accounted for. The repeat is the longest stretch that comes back letter for letter. The two places may overlap.</p><p>Shuffles that keep pairs of letters also keep how often each letter follows each other one (Altschul and Erickson, 1985). This is the stricter test where neighbors depend on each other, as in DNA. The shuffles are the same each time, so a result can be repeated.</p><p>A finding that is unlikely by chance is not yet a function. It only says that the order of the letters matters.</p></details>'));
$('near').insertAdjacentHTML('afterend', '<div id="nearPair"><div class="fields"><label>Is this row closer<select id="nearA"></select></label><label>than this one?<select id="nearB"></select></label></div><p id="nearGap" role="status"></p></div><details class="fold" id="nearHow"><summary>How sure the numbers are</summary><p>An interval made in this way holds the true identity in about 95 of 100 cases (Wilson, 1927). For the difference of two rows, the columns are drawn anew as often as Test settings say, and at most 200 times in alignments of more than 5,000 columns. Both take every column as a separate observation. Neighboring columns often change together, so the real uncertainty is somewhat larger.</p></details>');

// The letters of the chosen row in the range, the column of each, and how many letters stand before each stop of a protein
// and before each letter that was not read, such as N or X. Nothing is found across these.
function chanceLetters() {
    const seq = rows[num('chanceRow')].seq,
        columns = [],
        stops = [];
    for (let i = A; i <= B; i++)
        if (SS.isKnown(seq[i], kind)) columns.push(i);
        else if (!gap(seq[i]) || seq[i] === '*' && kind === 'Protein') stops.push(columns.length);
    return { letters: columns.map(i => seq[i]).join(''), columns, stops }
}
const chanceKey = () => [num('chanceRow'), val('chanceKeep'), val('chanceMotif').trim(), kind, A, B, testKey(), rows[num('chanceRow')]?.seq].join('|');
let chanceFor = '',
    // What was asked for when there was nothing to compare.
    chanceStopped = '',
    chanceRuns = 0,
    findings = [];

// The motif in letters without their stops. No motif is found across a stop, which keeps its place in the shuffled versions.
function motifCount(letters, motif, stops = []) {
    const cuts = [0, ...stops, letters.length],
        seq = cuts.slice(1).map((end, k) => letters.slice(cuts[k], end)).join('*'),
        own = i => i - stops.filter((at, k) => at + k < i).length;
    return SS.findMotif([{ seq }], motif, kind).map(h => ({ ...h, from: own(h.from), to: own(h.to) }))
}
// The letters with something else at each of these places. Letters keep their distance, and what stands there is given its number.
function withStops(letters, stops, put) {
    if (!stops.length) return letters;
    const cuts = [0, ...stops, letters.length];
    return cuts.slice(1).flatMap((end, k) => [...letters.slice(cuts[k], end), ...k < stops.length ? [put(k)] : []])
}
// What there is in the sequence. `value` is what the shuffled versions are measured by.
function findPatterns(letters, motif, stops = []) {
    const rhythmOf = s => SS.strongestRhythm(withStops(s, stops, () => null)),
        repeatOf = s => SS.longestRepeat(withStops(s, stops, k => k)),
        own = i => i - stops.filter((at, k) => at + k < i).length,
        rhythm = rhythmOf(letters),
        repeat = repeatOf(letters),
        found = [];
    if (rhythm) found.push({ what: 'Rhythm', value: rhythm.power, period: rhythm.period, measure: s => rhythmOf(s)?.power ?? 0 });
    if (repeat.length) found.push({ what: 'Repeat', value: repeat.length, places: [own(repeat.from), own(repeat.again)], size: repeat.length, measure: s => repeatOf(s).length });
    if (motif) {
        const hits = motifCount(letters, motif, stops);
        found.push({ what: 'Motif', motif, value: hits.length, places: hits.map(h => h.from), size: hits.length ? hits[0].to - hits[0].from + 1 : 0, measure: s => motifCount(s, motif, stops).length })
    }
    return found
}

async function testChance() {
    const { letters, columns, stops } = chanceLetters(),
        motif = val('chanceMotif').trim(),
        key = chanceKey(),
        run = ++chanceRuns,
        stop = why => {
            showFindings([]);
            chanceFor = '';
            chanceStopped = key;
            $('chanceNote').textContent = why
        };
    if (madeUp()) return stop(NO_SEQUENCES);
    if (letters.length < CHANCE_LEAST) return stop('The range needs ' + CHANCE_LEAST + ' letters or more.');
    if (letters.length > CHANCE_MOST) return stop('The range has ' + letters.length.toLocaleString('en') + ' letters. Choose ' + CHANCE_MOST.toLocaleString('en') + ' or fewer with From and To.');
    if (new Set(letters).size < 2) return stop('The range has only one kind of letter, so every shuffled version is the same.');
    let found;
    try {
        found = findPatterns(letters, motif, stops)
    } catch (e) {
        return stop(e.message)
    }
    if (!found.length) return stop('No rhythm and no repeat to test in this range.');
    const random = testDice(),
        shuffle = val('chanceKeep') === 'Pairs of letters' ? SS.shufflePairs : SS.shuffleLetters;
    for (const f of found) f.shuffled = [];
    showFindings([]);
    chanceFor = key;
    $('chanceGo').disabled = true;
    try {
        if (!await inPieces(shuffles(), () => {
                const made = shuffle(letters, random);
                for (const f of found) f.shuffled.push(f.measure(made))
            }, share => $('chanceNote').textContent = 'Comparing with shuffled versions, ' + Math.round(100 * share) + '%', () => run === chanceRuns && chanceKey() === key)) return forgetFindings()
    } finally {
        $('chanceGo').disabled = false
    }
    for (const f of found) Object.assign(f, SS.reach(f.value, f.shuffled), { effect: distanceFrom(f.value, f.shuffled) });
    correct(found.map(f => f.p)).forEach((p, k) => found[k].corrected = p);
    for (const f of found) Object.assign(f, { row: num('chanceRow'), letters, columns });
    showFindings(found);
    $('chanceNote').textContent = 'Compared ' + letters.length.toLocaleString('en') + ' letters with ' + shuffles().toLocaleString('en') + ' shuffled versions.'
}

const showP = p => p < .001 ? String(+p.toPrecision(1)) : p < .0995 ? p.toFixed(3) : p.toFixed(2),
    timesWord = n => n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times',
    middleOf = list => [...list].sort((a, b) => a - b)[list.length >> 1],
    reachedBy = f => (f.reached ? f.reached : 'None') + ' of the ' + f.shuffled.length.toLocaleString('en') + ' shuffled versions ' + (f.reached === 1 ? 'has' : 'have') + ' ';
function sentenceOf(f) {
    if (f.what === 'Rhythm') return 'The strongest rhythm has a period of ' + f.period.toFixed(1) + ' letters. ' + reachedBy(f) + 'one as strong.';
    if (f.what === 'Repeat') return 'The longest repeat has ' + f.size + (f.size === 1 ? ' letter, ' : ' letters, ') + (f.size > 30 ? f.letters.substr(f.places[0], 30) + '…' : f.letters.substr(f.places[0], f.size)) + '. ' + reachedBy(f) + 'one as long.';
    if (!f.value) return 'The motif ' + f.motif + ' does not occur in this range.';
    return 'The motif ' + f.motif + ' occurs ' + timesWord(f.value) + '. Shuffled versions have ' + (f.shuffled.reduce((s, x) => s + x, 0) / f.shuffled.length).toFixed(1) + ' on average. ' + reachedBy(f) + 'as many.'
}
const isSure = f => f.corrected < SURE,
    // How far a value lies from the shuffled ones, in their standard deviations. Null where they are all the same.
    distanceFrom = (value, shuffled) => {
        const mean = shuffled.reduce((a, x) => a + x, 0) / shuffled.length,
            sd = Math.sqrt(shuffled.reduce((a, x) => a + (x - mean) ** 2, 0) / shuffled.length);
        return sd > 1e-12 ? (value - mean) / sd : null
    },
    distanceWords = z => z === null ? '' : ', ' + Math.abs(z).toFixed(1) + ' standard deviations ' + (z < 0 ? 'below' : 'above') + ' their mean';

// The shuffled versions as gray bars and the sequence itself as a line in color.
function histogram({ value, shuffled, what }) {
    const W = 280,
        H = 58,
        whole = what !== 'Rhythm',
        low = whole ? Math.min(value, ...shuffled) : 0,
        high = Math.max(value, ...shuffled),
        // Whole numbers get a bar each, as long as there is room.
        wide = whole ? Math.max(1, Math.ceil((high - low + 1) / 40)) : high / 40,
        bars = Array(whole ? Math.floor((high - low) / wide) + 1 : 40).fill(0),
        bin = x => Math.min(bars.length - 1, Math.floor((x - low) / wide));
    for (const x of shuffled) bars[bin(x)]++;
    const top = Math.max(...bars),
        w = W / bars.length,
        here = (bin(value) + .5) * w;
    return '<svg class="histo" viewBox="0 0 ' + W + ' ' + (H + 2) + '" preserveAspectRatio="none" role="img" aria-label="' + (whole ? 'Shuffled versions reach from ' + Math.min(...shuffled) + ' to ' + Math.max(...shuffled) + ', half of them ' + middleOf(shuffled) + ' or less. This sequence has ' + value + '.' : 'This sequence is ' + (value / middleOf(shuffled)).toFixed(1) + ' times as strong as the middle one of the shuffled versions.') + '">' +
        bars.map((n, k) => n ? '<rect class="bar" x="' + (k * w + w * .08).toFixed(2) + '" y="' + (H - Math.max(1, n / top * (H - 4))).toFixed(2) + '" width="' + (w * .84).toFixed(2) + '" height="' + Math.max(1, n / top * (H - 4)).toFixed(2) + '"/>' : '').join('') +
        '<path class="floor" d="M0 ' + (H + .5) + 'H' + W + '"/><rect class="here" x="' + clamp(here - 1.5, 0, W - 3).toFixed(2) + '" y="0" width="3" height="' + H + '"/></svg>'
}

function showFindings(list) {
    findings = list;
    $('chanceCsv').disabled = !list.length;
    $('chanceList').innerHTML = list.length ? list.map((f, k) => {
        const number = SS.letterNumbers(rows[f.row].seq),
            places = (f.places ?? []).slice(0, 12).map(i => '<button ' + act('show', f.columns[i]) + '>' + (number[f.columns[i]] + 1) + '</button>').join(' ');
        return '<div class="finding"><div><p>' + esc(sentenceOf(f)) + '</p><p><span class="verdict' + (isSure(f) ? ' sure' : '') + '">' + (isSure(f) ? 'Unlikely to be chance' : 'Could be chance') + ', p = ' + showP(f.corrected) + '</span>' + distanceWords(f.effect) + '</p><div class="row compact">' + (f.what === 'Rhythm' || f.places.length ? '<button ' + act('hearFinding', k) + '>' + (f.what === 'Rhythm' ? 'Hear the rhythm' : f.what === 'Repeat' ? 'Hear both places' : f.places.length === 1 ? 'Hear it' : f.places.length > 12 ? 'Hear the first 12' : 'Hear all ' + f.places.length) + '</button>' : '') + (places && '<span>At ' + places + (f.places.length > 12 ? ' and ' + (f.places.length - 12) + ' more' : '') + '</span>') + '</div></div>' + histogram(f) + '</div>'
    }).join('') + '<p class="hint">Gray: how the shuffled versions spread. Line: this sequence.</p>' : ''
}

// The letters of a finding as notes, apart from the music and its settings. In a rhythm, one letter of every period
// is louder and has a tick: the place in the period where the letters agree most.
const LETTER_SECONDS = .16,
    RHYTHM_LETTERS = 120;
function findingNotes(f) {
    const note = (x, k, loud = 1) => map[x] >= 0 ? [{ sound: rows[f.row].sound === 'Drums' ? 'Piano' : rows[f.row].sound, p: map[x], l: LETTER_SECONDS * 1.4, v: loud, pan: 0, at: k * LETTER_SECONDS }] : [];
    if (f.what !== 'Rhythm') {
        let k = 0;
        return f.places.slice(0, 12).flatMap(from => {
            const part = [...f.letters.substr(from, Math.min(f.size, 60))].flatMap((x, i) => note(x, k + i));
            k += Math.min(f.size, 60) + 3;
            return part
        })
    }
    const letters = f.letters.slice(0, RHYTHM_LETTERS),
        beats = start => {
            const list = [];
            for (let x = start; Math.round(x) < letters.length; x += f.period) list.push(Math.round(x));
            return list
        },
        agree = list => {
            const n = {};
            for (const i of list) n[letters[i]] = (n[letters[i]] ?? 0) + 1;
            return Math.max(...Object.values(n)) / list.length
        },
        best = Array.from({ length: Math.floor(f.period) }, (_, k) => beats(k)).reduce((a, b) => agree(b) > agree(a) ? b : a),
        strong = new Set(best);
    return [...letters].flatMap((x, k) => [
        ...note(x, k, strong.has(k) ? 1 : .35),
        ...strong.has(k) ? [{ sound: 'Drums', p: 42, l: .1, v: .6, pan: 0, at: k * LETTER_SECONDS }] : []
    ])
}
ACTIONS.hearFinding = k => {
    if (findings[k]) playAside(findingNotes(findings[k])).catch(e => tell(e.message))
};

$('chanceGo').onclick = () => testChance().catch(e => tell(e.message));
$('chanceCsv').onclick = () => csv('chance-tests', ['finding', 'sequence', 'first_column', 'last_column', 'shuffles_keep', 'value', 'period', 'text', 'positions', 'shuffled_versions', 'shuffled_mean', 'shuffled_as_strong', 'p', 'p_corrected', 'standard_deviations_from_mean'], findings.map(f => {
    const number = SS.letterNumbers(rows[f.row].seq);
    return [f.what, rows[f.row].name, f.columns[0] + 1, f.columns.at(-1) + 1, val('chanceKeep'), f.what === 'Rhythm' ? f.value.toFixed(4) : f.value, f.period?.toFixed(3) ?? '', f.motif ?? (f.what === 'Repeat' ? f.letters.substr(f.places[0], f.size) : ''), (f.places ?? []).map(i => number[f.columns[i]] + 1).join(' '), f.shuffled.length, (f.shuffled.reduce((s, x) => s + x, 0) / f.shuffled.length).toFixed(4), f.reached, f.p.toFixed(4), f.corrected.toFixed(4), f.effect?.toFixed(2) ?? '']
}));

// Results belong to one sequence, range and choice. Once those change, they go.
function forgetFindings() {
    const about = chanceFor || chanceStopped;
    if (sameLetters || !about || about === chanceKey()) return;
    chanceFor = chanceStopped = '';
    chanceRuns++;
    showFindings([]);
    $('chanceNote').textContent = 'The sequence, the range or a choice changed. Compare again.'
}
for (const id of ['chanceRow', 'chanceKeep', 'chanceMotif']) $(id).addEventListener('change', forgetFindings);
$('chanceMotif').addEventListener('keydown', e => {
    if (e.key === 'Enter') $('chanceGo').click()
});

// Identity to the reference with its interval, for every other row.
const nearName = r => r.name.slice(0, 32),
    percentOf = x => (100 * x).toFixed(0) + '%';
let nearRows = null,
    nearRef = -1;
function showNear() {
    if (madeUp()) {
        nearRows = null;
        $('nearPair').hidden = true;
        return void ($('near').innerHTML = '<p>' + NO_SEQUENCES + '</p>')
    }
    const ref = num('ref'),
        others = rows.map((r, j) => ({ j, ...SS.comparePair(rows[ref].seq, r.seq, kind) })).filter(x => x.j !== ref && x.compared).sort((a, b) => b.identity - a.identity);
    $('nearPair').hidden = others.length < 2;
    $('near').innerHTML = others.length ? '<p>Identity to ' + esc(nearName(rows[ref])) + ', the reference, with 95% intervals.</p><div class="scroll nearRows">' + others.map(x => {
        const [low, high] = SS.wilson(x.identical, x.compared);
        return '<div><span>' + esc(nearName(rows[x.j])) + '</span><span class="track" aria-hidden="true"><i style="left:' + (100 * low).toFixed(1) + '%;width:' + (100 * (high - low)).toFixed(1) + '%"></i><b style="left:' + (100 * x.identity).toFixed(1) + '%"></b></span><span>' + percentOf(x.identity) + ' <small>' + percentOf(low) + ' to ' + percentOf(high) + '</small></span></div>'
    }).join('') + '</div>' : '';
    if (nearRows !== rows || nearRef !== ref) {
        nearRows = rows;
        nearRef = ref;
        for (const [k, id] of ['nearA', 'nearB'].entries()) {
            $(id).replaceChildren(...others.map(x => new Option(x.j + 1 + ' · ' + nearName(rows[x.j]), x.j)));
            if (others[k]) $(id).value = String(others[k].j)
        }
    }
    showGap()
}
function showGap() {
    const a = num('nearA'),
        b = num('nearB');
    if ($('nearPair').hidden || !within(a, rows) || !within(b, rows)) return;
    const found = a === b ? null : SS.identityGap(rows[num('ref')].seq, rows[a].seq, rows[b].seq, testDice(), L > 5000 ? Math.min(200, draws()) : draws(), kind);
    if (!found) return $('nearGap').textContent = 'Choose two different rows.';
    const { gap: by, low, high } = found,
        clear = low > 0 || high < 0,
        // Adding 0 turns a negative zero into zero.
        points = x => (Math.round(1000 * x) / 10 + 0).toFixed(1),
        [closer, less, from, to] = by < 0 ? [b, a, -high, -low] : [a, b, low, high];
    $('nearGap').innerHTML = '<span class="verdict' + (clear ? ' sure' : '') + '">' + (clear ? 'Clear difference' : 'Could be chance') + '</span> ' + (by ? esc(nearName(rows[closer])) + ' is closer than ' + esc(nearName(rows[less])) + ' by ' + (100 * Math.abs(by)).toFixed(1) + ' percentage points, 95% interval ' + points(from) + ' to ' + points(to) + '.' : 'Both are equally close to the reference.')
}
for (const id of ['nearA', 'nearB']) $(id).addEventListener('change', showGap);

let chanceRows = null;
const analysisBeforeStats = analysis;
analysis = function() {
    analysisBeforeStats();
    if (chanceRows !== rows) {
        chanceRows = rows;
        $('chanceRow').replaceChildren(...rows.map((r, j) => new Option(j + 1 + ' ' + r.name, j)));
        $('chanceRow').value = String(num('ref'))
    }
    forgetFindings();
    showNear()
};
