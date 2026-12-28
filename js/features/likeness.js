'use strict';
// Do rows that are alike in biology sound alike? Every distance between the letters against every distance between the
// melodies, with Mantel's test, two trees face to face, and other note maps to compare with.
const LIKE_LEAST = 4,
    LIKE_MAPS = 99,
    // Notes times notes times pairs. Lining up melodies beyond this would take minutes.
    LIKE_WORK = 1.5e9,
    WARPING = 'Dynamic time warping';
$('p39').innerHTML = card('', '<p>Compares how far the rows are from one another by their letters and by their melodies, in the selected range. The melodies are those of the note map, one note for each letter.</p><div class="row compact"><button id="likeGo" class="primary">Compare</button>' + button('likeCsv', 'Results CSV') + button('likeR', 'R script') + '</div><p id="likeNote" class="hint" role="status"></p><div id="likeTable" class="scroll"></div>') +
    '<div id="likeMore" hidden>' + card('One pair of measures', '<p id="likeSays"></p><div id="likePlot"></div><div id="likeTrees"></div>') +
    card('Does it depend on the note map?', '<p>The pair of measures chosen under Biology against sound, with the notes in other orders and with the same notes dealt to the letters at random. Compare there first.</p><div class="row compact">' + button('likeMapsGo', 'Try other note maps') + '</div><p id="likeMaps" role="status"></p><div id="likeOrders"></div>') + '</div>' +
    '<details class="fold"><summary>What is measured</summary><p>Biology: the share of differing letters; BLOSUM62 scores over the scores of each row with itself; how often each letter occurs; the mean Miyata distance of the amino acids; and the share of changes corrected for repeated ones. DNA and RNA have the first, the third and the last. Selenocysteine (U) and pyrrolysine (O) have neither BLOSUM62 scores nor Miyata distances, so their columns are left out of those two measures.</p><p>Sound: the mean interval in semitones between notes of the same column; the distance after stretching one melody onto the other (dynamic time warping); the note names used; the periods from 2 to 24 notes; the share of steps that go another way; and the share of columns in which only one of the two sounds.</p><p>The correlation is that of the ranks. Mantel\'s test shuffles the rows, because pairs that share a row are not independent. Rows are related by descent, so a correlation says that the sound follows the biology here, and not that listeners would hear it.</p></details>';
// { key, bio, sound, cells: [{ bio, sound, r, p, corrected, shuffled }], at, maps, orders }
let likeness = null,
    likeNone = '', // the key of a comparison that had nothing to compare
    likeRuns = 0;
const likeKey = () => [kind, A, B, testKey(), JSON.stringify(map), ...rows.map(r => r.seq)].join('|'),
    likeRows = () => rows.map(r => r.seq.slice(A, B + 1)),
    likeText = r => (r < 0 ? '−' : '') + Math.abs(r).toFixed(2);

async function compareLikeness() {
    const run = ++likeRuns,
        say = s => $('likeNote').textContent = s,
        seqs = likeRows();
    likeness = null;
    showLikeness();
    if (madeUp()) return say(NO_SEQUENCES);
    if (rows.length < LIKE_LEAST) return say('This takes four rows or more. With fewer, too few orders of the rows are left to compare with.');
    const key = likeKey(),
        still = () => run === likeRuns && likeKey() === key,
        bio = SS.bioDistances(seqs, kind),
        long = B - A + 1,
        heavy = rows.length * (rows.length - 1) / 2 * long * long > LIKE_WORK,
        names = SS.SOUND_DISTANCES.filter(x => !heavy || x !== WARPING),
        sound = Object.fromEntries(names.map(x => [x, null])),
        quick = names.filter(x => x !== WARPING),
        warping = heavy ? null : SS.warpByPair(seqs, map),
        cells = [];
    $('likeGo').disabled = true;
    try {
        if (!await inPieces(quick.length + (warping?.count ?? 0), k => k < quick.length ? Object.assign(sound, SS.soundDistances(seqs, map, [quick[k]])) : warping.step(k - quick.length), share => say('Measuring the melodies, ' + Math.round(100 * share) + '%'), still)) return say('');
        if (warping) sound[WARPING] = warping.D;
        const pairs = Object.keys(bio).flatMap(b => names.map(s => [b, s]));
        if (!await inPieces(pairs.length, k => {
                const [b, s] = pairs[k];
                cells.push({ bio: b, sound: s, ...SS.mantel(bio[b], sound[s], testDice(), shuffles()) ?? { r: null, p: null, shuffled: [] } })
            }, share => say('Comparing, ' + Math.round(100 * share) + '%'), still)) return say('')
    } finally {
        $('likeGo').disabled = false
    }
    const tested = cells.filter(c => c.p !== null);
    correct(tested.map(c => c.p)).forEach((p, k) => tested[k].corrected = p);
    if (!tested.length) {
        likeNone = key;
        return say('All rows are equally far apart, so there is nothing to compare.')
    }
    likeness = { key, bio, sound, cells, at: cells.indexOf(tested.find(c => c.sound === 'Pitch intervals') ?? tested[0]), maps: null, orders: null };
    say(rows.length + ' rows, ' + rows.length * (rows.length - 1) / 2 + ' pairs, ' + shuffles().toLocaleString('en') + ' orders of the rows for each test. Press a number to see its pairs.' + (heavy ? ' Dynamic time warping was left out, because the range is too long for it.' : ''));
    showLikeness()
}
// The groups of rows as a tree on its side. `left` is where the leaves are.
function sideTree(tree, order, x0, x1, step) {
    const top = tree.height || 1;
    let out = '';
    const x = h => x0 + (x1 - x0) * h / top,
        walk = node => {
            if (!node.children) return (order.indexOf(node.row) + .5) * step;
            const [a, b] = node.children.map(walk);
            node.children.forEach((c, k) => out += '<path d="M' + x(c.height).toFixed(1) + ' ' + [a, b][k].toFixed(1) + 'H' + x(node.height).toFixed(1) + '"/>');
            out += '<path d="M' + x(node.height).toFixed(1) + ' ' + a.toFixed(1) + 'V' + b.toFixed(1) + '"/>';
            return (a + b) / 2
        };
    walk(tree);
    return out
}
function showLikeness() {
    $('likeMore').hidden = !likeness;
    $('likeCsv').disabled = $('likeR').disabled = !likeness;
    if (!likeness) return void ($('likeTable').innerHTML = $('likePlot').innerHTML = $('likeTrees').innerHTML = $('likeOrders').innerHTML = $('likeMaps').textContent = '');
    const { bio, sound, cells, at } = likeness,
        names = Object.keys(sound),
        one = cells[at],
        X = bio[one.bio],
        Y = sound[one.sound],
        n = rows.length;
    $('likeTable').innerHTML = '<table class="likeGrid"><thead><tr><th scope="col">Biology</th>' + names.map(s => '<th scope="col">' + s + '</th>').join('') + '</tr></thead><tbody>' + Object.keys(bio).map(b => '<tr><th scope="row">' + b + '</th>' + names.map(s => {
        const k = cells.findIndex(c => c.bio === b && c.sound === s),
            c = cells[k];
        return '<td>' + (c.r === null ? '<span class="hint">none</span>' : '<button ' + act('likeCell', k) + ' aria-pressed="' + (k === at) + '" class="' + (k === at ? 'sel' : '') + (c.corrected < SURE ? ' sure' : '') + '" aria-label="' + b + ' and ' + s + ', correlation ' + likeText(c.r) + ', p ' + showP(c.corrected) + '">' + likeText(c.r) + '</button>') + '</td>'
    }).join('') + '</tr>').join('') + '</tbody></table><p class="hint">Rank correlations from −1 to 1. Bold: p below 0.05 after correction.</p>';
    // One dot for each pair of rows.
    const W = 340,
        H = 230,
        pairs = X.flatMap((r, a) => r.slice(a + 1).map((x, k) => [x, Y[a][a + 1 + k], a, a + 1 + k])),
        topX = Math.max(...pairs.map(p => p[0])) || 1,
        topY = Math.max(...pairs.map(p => p[1])) || 1,
        px = v => 44 + v / topX * (W - 54),
        py = v => H - 34 - v / topY * (H - 46),
        ticks = top => [0, top / 2, top];
    $('likeSays').textContent = one.bio + ' against ' + one.sound.replace(/^[A-Z](?![A-Z])/, x => x.toLowerCase()) + ': correlation ' + likeText(one.r) + ', ' + one.shuffled.filter(x => x >= one.r - 1e-9).length + ' of ' + one.shuffled.length.toLocaleString('en') + ' shuffled orders reach it, p = ' + showP(one.corrected) + '. ' + (one.corrected < SURE ? 'Rows that are close in one tend to be close in the other.' : 'This could be chance.');
    $('likePlot').innerHTML = '<svg class="likeDots" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + pairs.length + ' pairs of rows: ' + one.bio + ' across, ' + one.sound + ' up."><g class="grid">' + ticks(topX).map(v => '<path d="M' + px(v).toFixed(1) + ' 12V' + (H - 34) + '"/>').join('') + ticks(topY).map(v => '<path d="M44 ' + py(v).toFixed(1) + 'H' + (W - 10) + '"/>').join('') + '</g>' +
        ticks(topX).map(v => '<text x="' + px(v).toFixed(1) + '" y="' + (H - 19) + '" text-anchor="' + (px(v) > W - 18 ? 'end' : 'middle') + '">' + +v.toPrecision(2) + '</text>').join('') + ticks(topY).map(v => '<text x="40" y="' + (py(v) + 4).toFixed(1) + '" text-anchor="end">' + +v.toPrecision(2) + '</text>').join('') +
        '<text x="' + (W / 2 + 17) + '" y="' + (H - 4) + '" text-anchor="middle">' + one.bio + ' (distance)</text>' +
        pairs.slice(0, 2100).map(([x, y, a, b]) => '<circle cx="' + px(x).toFixed(1) + '" cy="' + py(y).toFixed(1) + '" r="3.5"><title>' + esc(clip(rows[a].name) + ' and ' + clip(rows[b].name) + ': ' + x.toPrecision(3) + ', ' + y.toPrecision(3)) + '</title></circle>').join('') + '</svg><p class="hint">Up: ' + one.sound + '. One dot for each pair of rows. Point at one to see which.</p>';
    // Groups by mean distance, the biology on the left and the sound on the right.
    const left = SS.upgma(X),
        right = SS.upgma(Y),
        order = [SS.treeLeaves(left), SS.treeLeaves(right)],
        step = n > 40 ? 9 : 16,
        tall = n * step,
        shared = SS.sharedClades(left, right),
        height = SS.distanceFit(SS.cophenetic(left, n), SS.cophenetic(right, n));
    $('likeTrees').innerHTML = '<p>Grouped by mean distance, the two trees share ' + Math.round(100 * shared) + '% of their groups' + (height === null ? '' : ', and the heights at which rows meet correlate at ' + likeText(height)) + '.</p><svg class="likeFacing" viewBox="0 0 340 ' + (tall + 20) + '" role="img" aria-label="Two trees of the rows, by ' + one.bio + ' on the left and by ' + one.sound + ' on the right. Lines join the same row."><text x="4" y="12">Biology</text><text x="336" y="12" text-anchor="end">Sound</text><g transform="translate(0 18)">' +
        sideTree(left, order[0], 100, 4, step) + sideTree(right, order[1], 240, 336, step) +
        order[0].map((row, k) => { const y = order[1].indexOf(row); return '<path class="same" d="M126 ' + (k + .5) * step + 'L214 ' + (y + .5) * step + '"/>' + (n > 40 ? '' : '<text x="104" y="' + ((k + .5) * step + 4) + '">' + (row + 1) + '</text><text x="236" y="' + ((y + .5) * step + 4) + '" text-anchor="end">' + (row + 1) + '</text>') }).join('') + '</g></svg><p class="hint">The numbers are those of the rows. The fewer lines cross, the better the two agree.</p>';
    const { maps, orders: tried } = likeness;
    $('likeMaps').textContent = maps ? 'With the notes as they are now the correlation is ' + likeText(one.r) + '. ' + (maps.filter(r => r >= one.r - 1e-9).length || 'None') + ' of ' + maps.length + ' shuffled note maps reach it (p = ' + showP(SS.reach(one.r, maps).p) + '). Half of them give ' + likeText(middleOf(maps)) + ' or less.' : '';
    $('likeOrders').innerHTML = tried ? table(['Notes ordered by', 'Correlation'], tried.map(([name, r]) => [esc(name), r === null ? 'none' : likeText(r)])) : ''
}
ACTIONS.likeCell = k => {
    if (!likeness?.cells[k]) return;
    Object.assign(likeness, { at: k, maps: null, orders: null });
    showLikeness()
};
async function shuffleMaps() {
    if (!likeness || likeness.key !== likeKey()) return;
    const mine = likeness,
        { bio, sound } = mine.cells[mine.at],
        X = mine.bio[bio],
        seqs = likeRows(),
        orders = Object.entries(SS.NOTE_ORDERS[kind]),
        letters = Object.keys(map).filter(x => map[x] >= 0),
        notes = letters.map(x => map[x]),
        random = testDice(),
        // Shuffled maps, then the orders with a name.
        all = [...Array.from({ length: LIKE_MAPS }, () => {
            const dealt = SS.shuffleList(notes, random);
            return Object.fromEntries(letters.map((x, i) => [x, dealt[i]]))
        }), ...orders.map(([, order]) => notesFor(order, Object.keys(counts).sort()))],
        each = sound === WARPING ? seqs.length * (seqs.length - 1) / 2 : 1,
        found = [];
    if (each > 1 && all.length * each * (B - A + 1) ** 2 > 10 * LIKE_WORK) return void ($('likeMaps').textContent = 'With this many letters it would take many minutes to try other note maps by time warping. Choose a shorter range or another measure.');
    let warping;
    $('likeMapsGo').disabled = true;
    try {
        if (!await inPieces(all.length * each, k => {
                const m = all[Math.floor(k / each)];
                if (each === 1) return found.push(SS.distanceFit(X, SS.soundDistances(seqs, m, [sound])[sound]));
                if (k % each === 0) warping = SS.warpByPair(seqs, m);
                warping.step(k % each);
                if (k % each === each - 1) found.push(SS.distanceFit(X, warping.D))
            }, share => $('likeMaps').textContent = 'Trying note maps, ' + Math.round(100 * share) + '%', () => likeness === mine && mine.cells[mine.at].sound === sound && mine.cells[mine.at].bio === bio)) return
    } finally {
        $('likeMapsGo').disabled = false
    }
    // A map that makes all rows sound equally far apart follows nothing.
    mine.maps = found.slice(0, LIKE_MAPS).map(r => r ?? 0);
    mine.orders = orders.map(([name], k) => [name, found[LIKE_MAPS + k]]).sort((a, b) => (b[1] ?? -2) - (a[1] ?? -2));
    showLikeness()
}
$('likeGo').onclick = () => compareLikeness().catch(e => tell(e.message));
$('likeMapsGo').onclick = () => shuffleMaps().catch(e => tell(e.message));
$('likeCsv').onclick = () => csv('biology-and-sound', ['biology', 'sound', 'mantel_r', 'p', 'p_corrected', 'shuffled_orders', 'random_start', 'correction'], likeness.cells.map(c => [c.bio, c.sound, c.r?.toFixed(4) ?? '', c.p ?? '', c.corrected ?? '', c.shuffled.length, testSeed(), val('testCorrect')]));
// The same comparison for base R, with the distances in the script itself.
function likeScript() {
    const { bio, sound } = likeness,
        matrix = D => 'matrix(c(' + D.map(r => r.map(x => +x.toPrecision(8)).join(',')).join(',\n') + '), ' + rows.length + ', byrow = TRUE)',
        list = all => 'list(\n' + Object.entries(all).map(([name, D]) => JSON.stringify(name) + ' = ' + matrix(D)).join(',\n') + ')',
        method = { 'Benjamini and Hochberg': 'BH', Holm: 'holm', Bonferroni: 'bonferroni', None: 'none' }[val('testCorrect')];
    return '# Biological against musical distances, from Nucleotune. Runs in base R.\n# Columns ' + (A + 1) + ' to ' + (B + 1) + ' of ' + rows.length + ' rows.\n# Nucleotune ' + SS.BUILD.version + ', built ' + SS.buildDay() + '. Biology against sound: algorithm version ' + SS.ALGORITHMS.likeness.version + '.\n' +
        'rows <- c(' + rows.map(r => JSON.stringify(r.name.replace(/[^\x20-\x7e]/g, '?'))).join(',\n') + ')\nbiology <- ' + list(bio) + '\nsound <- ' + list(sound) + '\n\nset.seed(' + testSeed() + ')\nshuffles <- ' + shuffles() + '\n' +
        'mantel <- function(x, y) {\n  half <- lower.tri(x)\n  if (sd(x[half]) == 0 || sd(y[half]) == 0) return(c(r = NA, p = NA))\n  fit <- function(y) cor(x[half], y[half], method = "spearman")\n  r <- fit(y)\n  again <- replicate(shuffles, { k <- sample(nrow(y)); fit(y[k, k]) })\n  c(r = r, p = (sum(again >= r - 1e-9) + 1) / (shuffles + 1))\n}\n' +
        'result <- expand.grid(sound = names(sound), biology = names(biology), stringsAsFactors = FALSE)\nfound <- mapply(function(b, s) mantel(biology[[b]], sound[[s]]), result$biology, result$sound)\nresult$mantel_r <- found["r", ]\nresult$p <- found["p", ]\nresult$p_corrected <- p.adjust(result$p, "' + method + '")\nprint(result, digits = 3)\n\n' +
        '# Trees by mean distance, for any pair of measures.\npar(mfrow = c(1, 2))\nfor (d in list(biology[[1]], sound[[1]])) {\n  dimnames(d) <- list(rows, rows)\n  plot(hclust(as.dist(d), "average"), xlab = "", sub = "", main = "")\n}\n'
}
$('likeR').onclick = () => download('biology-and-sound.R', likeScript(), 'text/plain');

function forgetLikeness() {
    if (!likeness || likeness.key === likeKey()) return;
    likeness = null;
    likeRuns++;
    showLikeness();
    $('likeNote').textContent = 'The rows, the range, the notes or a setting changed. Compare again.'
}
// A change of the test settings asks for the analysis alone.
const analysisBeforeLikeness = analysis;
analysis = function() {
    analysisBeforeLikeness();
    forgetLikeness()
};
const refreshBeforeLikeness = refresh;
refresh = function() {
    refreshBeforeLikeness();
    forgetLikeness()
};
showLikeness();
