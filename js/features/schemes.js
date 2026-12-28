'use strict';
// Finds the notes that score highest in the sound forecast, and recommends several schemes to choose from.
const TUNED_PALETTES = 6,
    TRIAL_NOTES = 1500,
    // Forecasts this close count as equal when the chords are chosen: 2 points out of 100.
    SAME_SOUND = .02,
    SLICE_MS = 30;
let searching = null,
    schemes = null,
    // { front: [{ score, fit, scale, map }], dots: [[score, fit]], trials }
    tradeoff = null;
// How much smoothness counts in each search for the trade-off. Closeness in pitch counts for the rest.
const TRADE_WEIGHTS = [0, .4, .6, .7, .8, .9, 1],
    TRADE_PALETTES = 4,
    TRADE_LISTED = 8,
    exactScore = f => {
        const parts = Object.values(f.levels).filter(x => x !== null);
        return 100 * parts.reduce((s, x) => s + x, 0) / parts.length
    };

// Letters choose the notes only in some listening modes.
const lettersPlay = () => now().plain && now().letters;
// Arranged moves notes to its chords, so there the pitch says nothing about how alike two amino acids are.
const fitCounts = () => kind === 'Protein' && val('mode') !== 'Arranged',
    chordsPlay = () => val('mode') === 'Arranged';
const pitchFit = m => SS.proteinFit(m, { shuffles: 0, scheme: val('fitBy') })?.fit ?? null,
    circleFit = m => SS.proteinFit(m, { shuffles: 0, circle: true, scheme: val('fitBy') })?.fit ?? null;
const rating = f => f ? f.slope : null;
// Palettes that are the same notes counted from another step, such as Dorian and Minor, sound alike.
// Major and minor ones stay apart, because their chords differ.
function family(name) {
    const sc = scales[name],
        turns = sc.map(from => sc.map(x => (x - from + 12) % 12).sort((a, b) => a - b).join());
    return turns.sort()[0] + (sc.includes(3) && !sc.includes(4) ? ' minor' : '')
}
const palettes = () => Array.from($('scale').options, o => o.value);
const letterOrder = name => letterNotes(SS.NOTE_ORDERS[kind][name]);

// Runs `f` with other notes, then puts everything back. `short` listens to the first part only, which is enough to compare.
function withNotes(short, f) {
    const before = { map, B, scale: val('scale'), prog: val('prog') };
    if (short) B = Math.min(B, A + clamp(Math.ceil(TRIAL_NOTES / Math.max(1, heardRows().length)), 24, 300) - 1);
    try {
        return f((scale, m, prog = before.prog) => {
            $('scale').value = scale;
            $('prog').value = prog;
            map = m;
            prepare();
            return SS.forecast(forecastNotes())
        })
    } finally {
        ({ map, B } = before);
        $('scale').value = before.scale;
        $('prog').value = before.prog;
        prepare()
    }
}

// Chords for a scheme. A drone would win on smoothness alone, because nothing moves in it, so it is not offered,
// but one that was chosen stays. Of the journeys that sound equally smooth, the one that moves most between neighbors
// on the circle of fifths is taken, and one that no other scheme has comes first, so that there is a choice.
function* findJourney(ask, s, taken) {
    const now = val('prog');
    if (!chordsPlay() || ['Drone', OWN_CHORDS].includes(now)) return now;
    const list = [];
    for (const { value: prog } of Array.from($('prog').options)) {
        if (['Drone', OWN_CHORDS].includes(prog)) continue;
        const score = rating(ask.rate(s.scale, s.map, prog));
        if (score !== null) list.push({ prog, score, close: SS.closeMoves(journeyChords(s.scale, prog).map(c => c.root)) ?? 0 });
        yield
    }
    if (!list.length) return now;
    const best = Math.max(...list.map(x => x.score)),
        good = list.filter(x => x.score >= best - SAME_SOUND).sort((a, b) => taken.has(a.prog) - taken.has(b.prog) || b.close - a.close || b.score - a.score);
    taken.add(good[0].prog);
    return good[0].prog
}

// Every palette with every order of letters, then swaps between letters in the best palettes.
// `ask.rate` is set anew for each slice of work.
function* searchSchemes(ask) {
    const starts = [];
    for (const scale of palettes())
        for (const order of Object.keys(SS.NOTE_ORDERS[kind])) {
            $('scale').value = scale;
            const m = letterOrder(order),
                score = rating(ask.rate(scale, m));
            if (score !== null) starts.push({ scale, order, map: m, score });
            yield
        }
    starts.sort((a, b) => b.score - a.score);
    const found = [],
        taken = new Set(),
        // One scheme keeps the letters in the order of a property, so that its sound still has a meaning.
        plain = starts.find(s => s.order !== 'Alphabetical'),
        jobs = starts.filter((s, i) => starts.findIndex(x => family(x.scale) === family(s.scale)) === i).slice(0, TUNED_PALETTES);
    // For proteins, two more are judged by the sound and by how close similar amino acids stay, in equal parts:
    // close in pitch, and close on the circle of fifths. The second starts from the closest order, whatever its sound.
    if (plain && fitCounts()) {
        const start = SS.tuneMap(plain.map, circleFit);
        let step = start.next();
        while (!step.done) step = start.next();
        jobs.splice(1, 0, { ...plain, about: 'balance' }, { ...plain, about: 'circle', map: step.value.map })
    }
    for (const s of jobs) {
        const prog = yield* findJourney(ask, s, taken),
            fit = m => (s.about === 'balance' ? pitchFit(m) : s.about === 'circle' ? circleFit(m) : 0) ?? 0,
            work = SS.tuneMap(s.map, m => {
                const x = rating(ask.rate(s.scale, m, prog));
                return x === null ? null : x + fit(m)
            });
        for (let step = work.next(); ; step = work.next()) {
            // Stopped early, the palettes that are left keep the notes they have.
            if (step.done || ask.enough) {
                found.push({ ...s, prog, map: step.value.map });
                break
            }
            yield
        }
        if (s.about === 'balance') ask.balanced = true
    }
    return plain ? [...found, { ...plain, about: 'order', prog: yield* findJourney(ask, plain, taken) }] : found
}

const changedLetters = (m, scale, order) => {
    const before = val('scale');
    $('scale').value = scale;
    const plain = letterOrder(order);
    $('scale').value = before;
    return Object.keys(counts).filter(x => counts[x] && x in m && m[x] !== plain[x]).length
};
// Everything the scores depend on, apart from the notes themselves.
function schemeSetting() {
    // `sounds` is what each view remembers of its settings. The ones in use are in `settings`.
    const { settings, map: _, view, marks, sounds, ...rest } = JSON.parse(snapshot().text);
    for (const id of ['scale', 'mapBy', 'prog', 'volume', 'tempo', 'fitSound', 'fitHow', 'fitBases', ...fitCounts() ? [] : ['fitBy']]) delete settings[id];
    return JSON.stringify([settings, rest])
}

// Runs a search in short slices, so that the page stays alive. Null when it was dropped on the way.
async function inSlices(job, work) {
    let end;
    while (!end) {
        await new Promise(r => setTimeout(r));
        if (searching !== job) return null;
        withNotes(true, forecast => {
            job.rate = (scale, m, prog) => {
                job.trials++;
                return forecast(scale, m, prog)
            };
            const until = performance.now() + SLICE_MS;
            while (!end && performance.now() < until) {
                const { value, done } = work.next();
                if (done) end = value
            }
        });
        $('schemesNow').textContent = job.trials.toLocaleString('en') + ' mappings tried'
    }
    return end
}

// Mappings between the one that keeps similar amino acids closest and the smoothest one. Each search starts where the
// one before it ended and lets smoothness count a little more. All mappings tried on the way take part.
function* searchTradeoff(ask, starts) {
    let front = [];
    const dots = [];
    for (const { scale, map: start } of starts) {
        let at = start;
        for (const w of TRADE_WEIGHTS) {
            const work = SS.tuneMap(at, m => {
                const f = ask.rate(scale, m),
                    fit = pitchFit(m);
                if (!f || fit === null) return null;
                const score = exactScore(f);
                dots.push([score, fit]);
                if (!front.some(p => p.score >= score && p.fit >= fit)) front = SS.paretoFront([...front, { score, fit, scale, map: m }]);
                return w * f.slope + (1 - w) * fit
            });
            for (let step = work.next(); ; step = work.next()) {
                if (step.done || ask.enough) {
                    at = step.value.map;
                    break
                }
                yield
            }
            if (ask.enough) return { front, dots }
        }
    }
    return { front, dots }
}
async function findTradeoff() {
    if (searching || !schemes?.list.length || !fitCounts()) return;
    const job = searching = { enough: false, trials: 0, raw },
        order = Object.keys(SS.NOTE_ORDERS[kind]).find(x => x !== 'Alphabetical'),
        now = val('scale'),
        fitBy = val('fitBy'),
        ordered = scale => {
            $('scale').value = scale;
            const m = letterOrder(order);
            $('scale').value = now;
            return { scale, map: m }
        },
        // The palette from before the search and those with the highest forecasts.
        work = searchTradeoff(job, [...new Set([schemes.old.scale, ...schemes.list.map(s => s.scale)])].slice(0, TRADE_PALETTES).map(ordered));
    showSchemes();
    const end = await inSlices(job, work);
    if (!end) return;
    searching = null;
    // The search listens to the first part of a long range only. What is shown counts for all of it.
    const known = [schemes.old, ...schemes.list].filter(s => s.f);
    tradeoff = withNotes(false, forecast => ({
        setting: schemeSetting(),
        trials: job.trials,
        fitBy,
        dots: end.dots,
        front: SS.paretoFront([...known, ...end.front].map(p => ({ score: exactScore(forecast(p.scale, p.map)), fit: pitchFit(p.map), scale: p.scale, order, map: p.map })))
    }));
    showSchemes()
}
ACTIONS.tradeoff = () => findTradeoff().catch(e => {
    searching = null;
    showSchemes();
    tell(e.message)
});
ACTIONS.trade = i => {
    const s = tradeoff?.front[i];
    if (!s) return;
    remember();
    putScheme({ ...s, prog: val('prog') });
    hearIt()
};
ACTIONS.tradeCsv = () => {
    if (!tradeoff) return;
    const letters = Object.keys(tradeoff.front[0].map).sort();
    csv('trade-off', ['smoothness', 'similarity_' + tradeoff.fitBy, 'palette', ...letters.map(x => 'note_' + x)], tradeoff.front.map(s => [s.score.toFixed(3), s.fit.toFixed(4), s.scale, ...letters.map(x => s.map[x])]))
};

// The line of the best compromises over all mappings that were tried.
function tradeoffHtml() {
    if (!tradeoff) return '<div class="row"><button ' + act('tradeoff') + '>Show the trade-off</button><span class="hint">Smooth notes against notes that keep similar amino acids close. Takes a few seconds.</span></div>';
    const { front, dots, trials } = tradeoff,
        was = schemes.old,
        marks = [...front, ...was.f && was.fit !== null ? [{ score: exactScore(was.f), fit: was.fit }] : []],
        [W, H, left, foot] = [380, 270, 46, 42],
        span = list => {
            const [lo, hi] = [Math.min(...list), Math.max(...list)], room = (hi - lo || 1) * .08;
            return [lo - room, hi + room]
        },
        some = dots.filter((_, i) => i % Math.ceil(dots.length / 1500) === 0),
        [x0, x1] = span([...marks.map(p => p.fit), ...some.map(d => d[1])]),
        [y0, y1] = span([...marks.map(p => p.score), ...some.map(d => d[0])]),
        x = v => (left + (v - x0) / (x1 - x0) * (W - left - 12)).toFixed(1),
        y = v => (H - foot - (v - y0) / (y1 - y0) * (H - foot - 12)).toFixed(1),
        ticks = (lo, hi, step) => Array.from({ length: Math.floor(hi / step + 1e-9) - Math.ceil(lo / step - 1e-9) + 1 }, (_, i) => (Math.ceil(lo / step - 1e-9) + i) * step),
        listed = front.length <= TRADE_LISTED ? front.map((_, i) => i) : Array.from({ length: TRADE_LISTED }, (_, k) => Math.round(k * (front.length - 1) / (TRADE_LISTED - 1)));
    return '<h4>Smoothness against similarity</h4><svg class="tradePlot" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Smoothness against similarity for ' + trials.toLocaleString('en') + ' mappings. The best compromises run from smoothness ' + Math.round(front[0].score) + ' with similarity ' + front[0].fit.toFixed(2) + ' to smoothness ' + Math.round(front.at(-1).score) + ' with similarity ' + front.at(-1).fit.toFixed(2) + '.">' +
        ticks(x0, x1, .2).map(v => '<text class="axis" text-anchor="middle" x="' + x(v) + '" y="' + (H - 24) + '">' + (Math.abs(v) < 1e-9 ? 0 : v).toFixed(1).replace('-', '−') + '</text>').join('') +
        ticks(y0, y1, y1 - y0 > 40 ? 20 : y1 - y0 > 16 ? 10 : 5).map(v => '<text class="axis" text-anchor="end" x="' + (left - 8) + '" y="' + (+y(v) + 4) + '">' + v + '</text>').join('') +
        '<text class="axis" text-anchor="middle" x="' + (left + W) / 2 + '" y="' + (H - 6) + '">Similar letters close in pitch (' + esc(tradeoff.fitBy) + ')</text>' +
        '<text class="axis" text-anchor="middle" transform="translate(13 ' + (H - foot) / 2 + ') rotate(-90)">Smoothness score</text>' +
        '<g class="tried">' + some.map(([s, f]) => '<circle cx="' + x(f) + '" cy="' + y(s) + '" r="1.2"></circle>').join('') + '</g>' +
        // Between two points of the line no mapping is known, so it goes in steps.
        '<path class="front" d="M' + front.map((p, i) => (i ? 'V' + y(p.score) + 'H' : x(p.fit) + ' ' + y(p.score) + 'H') + x(p.fit)).join('') + '"></path>' +
        front.map((p, i) => '<circle class="best" ' + act('trade', i) + ' cx="' + x(p.fit) + '" cy="' + y(p.score) + '" r="4"><title>Smoothness ' + Math.round(p.score) + ', similarity ' + p.fit.toFixed(2) + ', ' + esc(p.scale) + '</title></circle>').join('') +
        (marks.length > front.length ? '<circle class="was" cx="' + x(was.fit) + '" cy="' + y(exactScore(was.f)) + '" r="5"><title>Your notes before</title></circle>' : '') + '</svg>' +
        '<p class="hint">Each dot is a mapping that was tried. No mapping found is better in both respects than one on the line. The ring marks your notes before the search. Select a point of the line, or a row below, to use its notes and hear them.' + (tradeoff.setting === schemeSetting() ? '' : ' <b>Other settings have changed since.</b>') + '</p>' +
        table(['Smoothness', 'Similar letters close in pitch', 'Palette', ''], listed.map(i => [Math.round(front[i].score), front[i].fit.toFixed(2), esc(front[i].scale), '<button ' + act('trade', i) + '>▶︎ Hear it</button>'])) +
        '<div class="row"><button ' + act('tradeCsv') + '>Trade-off CSV</button></div>'
}

async function findNotes() {
    if (searching) {
        searching.enough = true;
        return
    }
    if (!lettersPlay()) return;
    remember();
    const job = searching = { enough: false, trials: 0, raw },
        start = performance.now(),
        work = searchSchemes(job),
        old = { scale: val('scale'), order: val('mapBy'), prog: val('prog'), map: { ...map } };
    showSchemes();
    tradeoff = null;
    const end = await inSlices(job, work);
    if (!end) return;
    const seen = new Set(),
        list = withNotes(false, forecast => {
            old.f = forecast(old.scale, old.map, old.prog);
            return end.map(s => ({ ...s, f: forecast(s.scale, s.map, s.prog) }))
        }).filter(s => {
            const id = JSON.stringify(Object.entries(s.map).sort());
            return s.f && !seen.has(id) && seen.add(id)
        });
    for (const s of list) {
        s.moved = changedLetters(s.map, s.scale, s.order);
    }
    for (const s of [old, ...list]) {
        s.fit = fitCounts() ? pitchFit(s.map) : null;
        s.circle = fitCounts() ? circleFit(s.map) : null
    }
    // Schemes that score the same are ordered by how well they keep similar amino acids close.
    list.sort((a, b) => b.f.score - a.f.score || (b.fit ?? 0) - (a.fit ?? 0));
    searching = null;
    schemes = { raw, list, old, trials: job.trials, seconds: (performance.now() - start) / 1000, setting: schemeSetting() };
    if (list.length && (!old.f || list[0].f.score > old.f.score)) putScheme(list[0]);
    else showSchemes()
}

function putScheme(s) {
    putControl($('scale'), s.scale);
    putControl($('mapBy'), s.order);
    putControl($('prog'), s.prog);
    remap();
    // A variant may have brought a letter since the search.
    map = { ...map, ...s.map };
    renderMap();
    refresh()
}
// Uses scheme i of the list and plays it, or goes back to the notes from before the search.
ACTIONS.scheme = i => {
    const s = i === 'before' ? schemes?.old : schemes?.list[i];
    if (!s) return;
    remember();
    putScheme(s);
    if (i !== 'before') hearIt()
};

function schemeRow(s, i) {
    const same = s.scale === val('scale') && s.prog === val('prog') && Object.keys(s.map).every(x => s.map[x] === map[x]),
        cell = x => x === null ? '' : Math.round(x * 100),
        share = x => x == null ? '' : (Math.round(x * 100) / 100 + 0).toFixed(2),
        // A chord that stays for several bars is named once.
        chords = chordsPlay() ? journeyChords(s.scale, s.prog).map(c => c.name).filter((x, j, a) => x !== a[j - 1]).join(' ') : '',
        about = i === 'before' ? 'Your notes before' : s.about === 'balance' ? 'Similar amino acids close in pitch, and smooth' : s.about === 'circle' ? 'Similar amino acids close on the circle of fifths, and smooth' : s.moved ? 'Notes tuned to these sequences' : 'Letters in order of ' + s.order.toLowerCase();
    return ['<b>' + esc(s.scale) + '</b><br><small>' + esc(about) + (chords ? '<br>' + esc(s.prog + ': ' + chords) : '') + '</small>', s.f ? '<b>' + s.f.score + '</b> ' + forecastWord(s.f.score) : 'Silent', cell(s.f?.levels.inKey ?? null), cell(s.f?.levels.harmony ?? null), cell(s.f?.levels.melody ?? null),
        ...fitCounts() ? [share(s.fit), share(s.circle)] : [],
        (same ? '<b>In use</b> ' : '') + '<button ' + act('scheme', i) + '>' + (i === 'before' ? 'Go back' : '▶︎ Hear it') + '</button>'
    ]
}

function showSchemes() {
    const button = $('findNotes'),
        off = !lettersPlay();
    button.disabled = off && !searching;
    button.textContent = searching ? '■ Stop and use the best so far' : 'Find the best notes';
    $('findHint').textContent = off ? 'Not in this listening mode: its notes do not come from the letters.' : 'Tries thousands of ways to give the letters notes, uses the one with the highest smoothness score and recommends others.' + (chordsPlay() ? ' Each comes with chords that suit it.' : '');
    if (searching) {
        $('schemes').innerHTML = '<p id="schemesNow" class="hint">Starting</p>';
        return
    }
    if (!schemes) {
        $('schemes').innerHTML = '';
        return
    }
    const { list, old, trials, seconds, setting } = schemes,
        best = list[0]?.f.score,
        from = old.f?.score ?? 0;
    $('schemes').innerHTML = '<p role="status">' + trials.toLocaleString('en') + ' mappings tried in ' + Math.max(1, Math.round(seconds)) + ' s. ' +
        (!list.length ? 'No letter sounds as a note with these settings, so there was nothing to compare.' : best > from ? 'The smoothness score went <b>from ' + from + ' to ' + best + '</b>.' : 'Your notes already score as high as any of them, so they were kept.') +
        (schemeSetting() === setting ? '' : ' <b>Other settings have changed since, so these scores are out of date. Search again.</b>') + '</p>' +
        table(['Scheme', 'Smoothness', 'In key', 'Harmony', 'Melody', ...fitCounts() ? ['Similar letters close in pitch', 'Close in harmony'] : [], ''], [...list.map(schemeRow), schemeRow(old, 'before')]) +
        '<p class="hint">The smoothness score measures how smooth the notes are, not how beautiful. Every letter keeps a note of its own.' + (fitCounts() ? ' Two of the schemes keep similar amino acids close. Close in pitch suits one sequence, where you follow a line. Close in harmony suits rows played together: a mild change then tends to blend, while notes next to each other in pitch clash. With the panel wide, two columns show both for every scheme: 0 is chance and 1 is perfect.' : chordsPlay() && old.prog !== 'Drone' ? ' Each scheme brings its chords. Of those that sound equally smooth, it takes the ones that move most between neighbors on the circle of fifths.' : '') + '</p>' +
        (!list.length || kind !== 'Protein' ? '' : fitCounts() ? tradeoffHtml() : '<p class="hint">To weigh smooth notes against the biology of the letters, set Listening mode to Direct first.</p>')
}
$('findNotes').onclick = () => findNotes().catch(e => {
    searching = null;
    showSchemes();
    tell(e.message)
});
const refreshBeforeSchemes = refresh;
refresh = function() {
    searching = null;
    refreshBeforeSchemes();
    if (schemes?.raw !== raw) schemes = tradeoff = null;
    showSchemes()
};
