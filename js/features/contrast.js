'use strict';
// The Statistics section: where a sequence changes character, and which columns tell two groups of rows apart.
const SHORTEST_PART = 10,
    // A border counts when fewer than one shuffled version in a hundred changes as much.
    BORDER_SURE = .01,
    // Between these the answer is left to the draw, so the comparison goes on to ten times as many versions.
    BORDER_NEAR = [.003, .03],
    CHANGE_BY = { Letters: 'Letters', water: 'Water affinity', gc: 'G and C', share: 'Agreement of the rows' };

$('chanceHow').closest('section').insertAdjacentHTML('afterend',
    card('Where does the sequence change?', '<p>Finds the places in the selected range where one part ends and a different one begins.</p><div class="fields"><label>Sequence<select id="changeRow"></select></label><label>Look at<select id="changeBy"></select></label></div><div class="row"><button id="changeGo">Find the borders</button><button id="changeCsv" disabled>Save parts (CSV)</button></div><p id="changeNote" role="status"></p><div id="changeList"></div><details class="fold" id="changeHow"><summary>How this works</summary><p>The app looks for the cut that makes the two sides differ most: in their mix of letters (Bernaola-Galván and others, 1996), or in their average. It then shuffles the letters 999 times, or as often as Test settings say, and looks for the best cut again. If the result is near the limit, with p between 0.003 and 0.03, it goes on to ten times as many versions, so that the answer does not hang on the draw. The border stays if fewer than 1 in 100 shuffled versions differ as much. Each side is then searched in the same way. A part has at least ' + SHORTEST_PART + ' letters.</p><p>A border is the best single place for a change that may be gradual. Each search is a test of its own, so in a long sequence with many parts one of the borders may be chance.</p></details>') +
    card('Do two groups of rows differ?', '<p>Finds the columns of the selected range that have different letters in two groups, such as two branches of the tree.</p><p id="splitFew"></p><div id="splitWorks"><label>First group<select id="splitFrom"></select></label><details class="fold" id="splitPick"><summary>Choose the rows yourself</summary><div id="splitRows" class="scroll"></div></details><p id="splitSizes"></p><div class="row"><button id="splitGo">Compare the groups</button><button id="splitCsv" disabled>Save columns (CSV)</button></div><p id="splitNote" role="status"></p><div id="splitList"></div></div><details class="fold" id="splitHow"><summary>How this works</summary><p>Each column gets two tests, and gaps are left out of both. The first is an exact test (Fisher; Freeman and Halton, 1951): if the letters were dealt out to the rows at random, how often would the groups differ this much? It takes the rows as independent, and related sequences are not. Two branches of a tree differ in many columns only because each inherited its letters.</p><p>The second test takes the tree into account. It counts the fewest changes on the tree of the rows that give the column its letters (Fitch, 1971). Then it lets the letters change again, up to ten times as often as Test settings say: as many changes as in the real column, on branches drawn by their length, to any letter of the alphabet, without regard to the groups. p with the tree is the share of these columns in which the letters tell the groups apart as well as in yours. A letter that arose many times, each time in the same group, gets a small p. A letter that one ancestor passed on to a whole group does not, because one change on one branch is a single event.</p><p>Both sets of p values are corrected for all columns that were tested (Benjamini and Hochberg, 1995, unless Test settings say otherwise). The tree is made from the same letters by neighbor joining and is taken as right, although parts of it may not be. For the clearest answer, choose the rows that share a property, such as a host or a habitat, from different branches.</p></details>'));

/* where the sequence changes */
let parts = [],
    partsFor = '',
    // What was asked for when there was nothing to search.
    partsStopped = '',
    // The search that has ended, so that one still running is not taken for a result.
    bordersFor = '',
    changeRuns = 0;
// How far the rows agree depends on all of them, and the other measures on the chosen row alone.
const changeKey = () => [num('changeRow'), val('changeBy'), kind, A, B, testKey(), rows.length, val('changeBy') === CHANGE_BY.share ? rows.map(r => r.seq).join() : rows[num('changeRow')]?.seq].join('|');

// What is looked at, one value for each letter, and the column of each.
function changeValues() {
    const seq = rows[num('changeRow')].seq,
        by = val('changeBy'),
        measure = by === CHANGE_BY.water ? SS.hydropathy : by === CHANGE_BY.gc ? x => 'GC'.includes(x) ? 1 : 'ATU'.includes(x) ? 0 : undefined : by === CHANGE_BY.share ? (x, i) => SS.agreeing(cols[i], rows.length, kind) : x => SS.isKnown(x, kind) ? x : undefined,
        columns = [],
        values = [];
    for (let i = A; i <= B; i++) {
        const v = gap(seq[i]) ? undefined : measure(seq[i], i);
        if (v === undefined) continue;
        columns.push(i);
        values.push(v)
    }
    return { values, columns }
}
const average = list => list.reduce((s, x) => s + x, 0) / list.length;
// A part in words: the letters it has more of than the rest, or its average.
function tractOf(values, from, to) {
    const own = values.slice(from, to);
    if (typeof own[0] === 'number') {
        const mean = average(own),
            by = val('changeBy');
        return { mean, says: by === CHANGE_BY.water ? 'average water affinity ' + mean.toFixed(1).replace('-', '−') + (mean > .5 ? ', repels water' : mean < -.5 ? ', attracts water' : '') : by === CHANGE_BY.gc ? percentOf(mean) + ' G and C' : 'on average ' + percentOf(mean) + ' of the rows agree' }
    }
    const rest = [...values.slice(0, from), ...values.slice(to)],
        share = (list, x) => list.filter(y => y === x).length / (list.length || 1),
        rich = [...new Set(own)].map(x => ({ x, here: share(own, x), more: share(own, x) - share(rest, x) })).filter(r => r.more > .03).sort((a, b) => b.more - a.more).slice(0, 3);
    return { says: rich.length ? 'more ' + rich.map(r => r.x + ' (' + percentOf(r.here) + ')').join(', ') : 'a mix like the rest' }
}

async function findBorders() {
    const { values, columns } = changeValues(),
        key = changeKey(),
        run = ++changeRuns,
        random = testDice(),
        borders = [],
        todo = [[0, values.length]],
        stop = why => {
            showTracts([]);
            partsFor = bordersFor = '';
            partsStopped = key;
            $('changeNote').textContent = why
        };
    if (madeUp()) return stop(NO_SEQUENCES);
    if (values.length < 2 * SHORTEST_PART) return stop('The range needs ' + 2 * SHORTEST_PART + ' letters or more.');
    if (values.length > CHANCE_MOST) return stop('The range has ' + values.length.toLocaleString('en') + ' letters. Choose ' + CHANCE_MOST.toLocaleString('en') + ' or fewer with From and To.');
    if (new Set(values).size < 2) return stop('Everything in this range is the same, so there is no border.');
    showTracts([]);
    partsFor = key;
    bordersFor = '';
    $('changeGo').disabled = true;
    try {
        while (todo.length) {
            const [from, to] = todo.pop(),
                own = values.slice(from, to),
                best = SS.biggestChange(own, SHORTEST_PART);
            if (!best || best.value < 1e-9) continue;
            let reached = 0;
            // `limit` is the p at which the answer is no. Once so many versions do as well, the rest cannot change it.
            const compare = (times, all, limit) => inPieces(times, () => {
                    if (reached + 1 < limit * (all + 1) && SS.biggestChange(SS.shuffleList(own, random), SHORTEST_PART).value >= best.value - 1e-9) reached++
                }, () => $('changeNote').textContent = 'Looking for borders, ' + borders.length + ' found', () => run === changeRuns && changeKey() === key),
                [clear, far] = BORDER_NEAR;
            if (!await compare(shuffles(), shuffles(), far)) return forgetParts();
            let p = (reached + 1) / (shuffles() + 1);
            if (p > clear && p < far) {
                if (!await compare(moreShuffles() - shuffles(), moreShuffles(), BORDER_SURE)) return forgetParts();
                p = (reached + 1) / (moreShuffles() + 1)
            }
            if (p >= BORDER_SURE) continue;
            const at = from + best.at;
            borders.push({ at, p });
            todo.push([from, at], [at, to])
        }
    } finally {
        $('changeGo').disabled = false
    }
    borders.sort((a, b) => a.at - b.at);
    bordersFor = key;
    const cuts = [0, ...borders.map(b => b.at), values.length];
    showTracts(cuts.slice(1).map((to, k) => ({ from: columns[cuts[k]], to: columns[to - 1], row: num('changeRow'), size: to - cuts[k], p: borders[k]?.p, ...tractOf(values, cuts[k], to) })));
    $('changeNote').textContent = borders.length ? borders.length + (borders.length === 1 ? ' border' : ' borders') + ' in ' + values.length.toLocaleString('en') + ' letters. Lines in the overview, over the alignment in the Biology tab, show where.' : 'No border found. The ' + values.length.toLocaleString('en') + ' letters look like one part.'
}
function showTracts(list) {
    parts = list.length > 1 ? list : [];
    $('changeCsv').disabled = !parts.length;
    if (parts.length) {
        const number = SS.letterNumbers(rows[parts[0].row].seq),
            means = parts.map(p => p.mean ?? 0),
            [low, high] = [Math.min(...means), Math.max(...means)];
        $('changeList').innerHTML = '<div class="partsBar" aria-hidden="true">' + parts.map((p, k) => '<i style="flex:' + p.size + ';opacity:' + (p.mean === undefined ? k % 2 ? .35 : .8 : .2 + .75 * (p.mean - low) / (high - low || 1)).toFixed(2) + '"></i>').join('') + '</div><ol class="partsList">' + parts.map((p, k) => '<li><p><strong>' + (number[p.from] + 1) + ' to ' + (number[p.to] + 1) + '</strong> ' + esc(p.says) + '</p>' + (parts[k + 1] ? '<div class="row compact"><span>Border after ' + (number[p.to] + 1) + ', p = ' + showP(p.p) + '</span><button ' + act('show', p.to) + '>Go there</button><button ' + act('hearBorder', k) + '>Hear across it</button></div>' : '') + '</li>').join('') + '</ol>'
    } else $('changeList').innerHTML = '';
    draw()
}
// The letters on both sides of a border as notes, with a tick where the second part begins.
const BORDER_LETTERS = 20;
function borderNotes(k) {
    const { row, from, to } = parts[k],
        seq = rows[row].seq,
        next = parts[k + 1],
        pick = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => seq[a + i]).filter(x => !gap(x)),
        before = pick(from, to).slice(-BORDER_LETTERS),
        after = pick(next.from, next.to).slice(0, BORDER_LETTERS),
        sound = rows[row].sound === 'Drums' ? 'Piano' : rows[row].sound;
    return [...before, ...after].flatMap((x, i) => [
        ...map[x] >= 0 ? [{ sound, p: map[x], l: LETTER_SECONDS * 1.4, v: 1, pan: i < before.length ? -.5 : .5, at: i * LETTER_SECONDS }] : [],
        ...i === before.length ? [{ sound: 'Drums', p: 42, l: .1, v: .8, pan: 0, at: i * LETTER_SECONDS }] : []
    ])
}
ACTIONS.hearBorder = k => {
    if (parts[k + 1]) playAside(borderNotes(k)).catch(e => tell(e.message))
};
function forgetParts() {
    const about = partsFor || partsStopped;
    if (sameLetters || !about || about === changeKey()) return;
    partsFor = bordersFor = partsStopped = '';
    changeRuns++;
    showTracts([]);
    $('changeNote').textContent = 'The sequence, the range or a choice changed. Search again.'
}
$('changeGo').onclick = () => findBorders().catch(e => tell(e.message));
for (const id of ['changeRow', 'changeBy']) $(id).addEventListener('change', forgetParts);
$('changeCsv').onclick = () => {
    const number = SS.letterNumbers(rows[parts[0].row].seq);
    csv('parts', ['sequence', 'looked_at', 'first_letter', 'last_letter', 'first_column', 'last_column', 'description', 'average', 'p_of_border_after'], parts.map(p => [rows[p.row].name, val('changeBy'), number[p.from] + 1, number[p.to] + 1, p.from + 1, p.to + 1, p.says, p.mean?.toFixed(4) ?? '', p.p ? +p.p.toPrecision(3) : '']))
};
// Lines over the overview, where the parts meet.
const drawBeforeParts = draw;
draw = function() {
    drawBeforeParts();
    if (!parts.length || !bioView() || partsFor !== changeKey()) return;
    const g = $('overview').getContext('2d'),
        w = $('overview').clientWidth || 800;
    for (const p of parts.slice(1)) {
        rect(g, P.bg, w * p.from / L - 2, 0, 4, 53);
        rect(g, P.text, w * p.from / L - 1, 0, 2, 53)
    }
};

/* two groups of rows */
let firstGroup = new Set,
    // The groups offered at first, until others are chosen.
    offeredGroup = '',
    split = null,
    splitRuns = 0,
    // What the comparison that runs is about.
    splitFor = '';
const LEAST_ROWS = 4,
    SPLIT_SHOWN = 60,
    SPLIT_HEARD = 24,
    groupList = () => [...firstGroup].sort((a, b) => a - b).join(),
    splitKey = () => [kind, A, B, testKey(), rows.length, [...firstGroup].sort((a, b) => a - b), rows.map(r => r.seq).join()].join('|'),
    // Whether one of the two groups is a branch, so that a single change can set them apart.
    isOneBranch = () => {
        const sizes = [rows.length - firstGroup.size, firstGroup.size];
        // A single row is a branch of its own.
        return sizes.includes(1) || branches.some(({ list }) => {
            const first = firstGroup.has(list[0]);
            return list.length === sizes[+first] && list.every(j => firstGroup.has(j) === first)
        })
    },
    groupsReady = () => contrastRows === rows && !madeUp() && rows.length >= LEAST_ROWS && firstGroup.size > 0 && firstGroup.size < rows.length;

function fillSplit() {
    const enough = rows.length >= LEAST_ROWS && !madeUp();
    $('splitFew').textContent = enough ? '' : madeUp() ? NO_SEQUENCES : 'This needs four rows or more. Try Sixteen globins, in the Data tab, under Import, Examples.';
    $('splitWorks').hidden = !enough;
    if (!enough) return firstGroup = new Set;
    rowTree();
    // The branch that comes closest to half of the rows.
    const half = branches.reduce((best, b, k) => Math.abs(b.list.length - rows.length / 2) < Math.abs((branches[best]?.list.length ?? 0) - rows.length / 2) ? k : best, 0);
    $('splitFrom').replaceChildren(...branches.map((b, k) => new Option('Branch of ' + b.list.length + ' rows: ' + shortNames(b.list), k)), new Option('My own choice', 'own'));
    $('splitFrom').value = branches.length ? String(half) : 'own';
    firstGroup = new Set(branches[half]?.list ?? []);
    offeredGroup = groupList();
    $('splitRows').replaceChildren(...rows.map((r, j) => {
        const label = document.createElement('label'),
            box = document.createElement('input');
        box.setAttribute('type', 'checkbox');
        box.setAttribute('data-split', j);
        box.onchange = () => {
            if (box.checked) firstGroup.add(j);
            else firstGroup.delete(j);
            $('splitFrom').value = 'own';
            showSplitGroups()
        };
        label.append(box, ' ' + (j + 1) + ' ' + nearName(r));
        return label
    }));
    showSplitGroups()
}
// Chosen groups are the visitor's work, so they are saved and undone with the rest.
KEPT.twoGroups = {
    label: 'Two groups of rows',
    get: () => contrastRows !== rows || groupList() === offeredGroup ? null : groupList().split(',').filter(Boolean).map(Number),
    set: list => {
        const own = Array.isArray(list) && list.every(j => within(j, rows)) ? list : null;
        // The menus of new rows are filled when Tests is opened, or now if there is something to choose in them.
        if (own) fillContrast();
        if (contrastRows !== rows || $('splitWorks').hidden) return;
        if (!own && groupList() === offeredGroup) return;
        firstGroup = new Set(own ?? offeredGroup.split(',').filter(Boolean).map(Number));
        const branch = branches.findIndex(b => b.list.join() === groupList());
        $('splitFrom').value = branch < 0 ? 'own' : String(branch);
        showSplitGroups()
    },
    clear: () => {}
};
function showSplitGroups() {
    document.querySelectorAll('[data-split]').forEach((box, j) => box.checked = firstGroup.has(j));
    const a = firstGroup.size,
        b = rows.length - a,
        ready = groupsReady(),
        // The p of a column in which the groups share no letter.
        least = ready ? SS.exactSplit([a, 0], [0, b]) : 1;
    $('splitSizes').textContent = ready ? a + (a === 1 ? ' row' : ' rows') + ' against the other ' + b + '.' + (least >= SURE ? ' With so few rows the exact test cannot tell any column from chance: its smallest p is ' + least.toFixed(2) + '.' : '') + (rowTree() && isOneBranch() ? ' One of the groups is one branch of the tree, so a single change can set the groups apart. Few columns will differ by more than the tree explains.' : '') : 'Choose at least one row, and leave at least one out.';
    $('splitGo').disabled = !ready;
    forgetSplit();
    if (mapsShown()) drawMaps()
}
async function compareGroups() {
    if (!groupsReady()) return;
    const run = ++splitRuns,
        key = splitFor = splitKey(),
        seqs = rows.map(r => r.seq),
        inFirst = rows.map((_, j) => firstGroup.has(j)),
        from = A,
        to = B,
        tree = rowTree(),
        tested = [];
    showSplit(null);
    $('splitGo').disabled = true;
    try {
        if (!await inPieces(to - from + 1, k => {
                const c = SS.splitColumn(seqs, inFirst, from + k, kind);
                if (!c) return;
                const letters = tree && seqs.map(s => SS.isKnown(s[from + k], kind) ? s[from + k] : null),
                    // Every column has draws of its own, so its p does not depend on the range.
                    { p: treeP, changes } = tree ? SS.treeSplit(tree, letters, inFirst, testDice(from + k), moreShuffles(), kind === 'Protein' ? 20 : 4) : {};
                tested.push({ i: from + k, ...c, p: SS.exactSplit(c.a, c.b), strength: SS.cramersV(c.count), treeP, changes })
            }, share => $('splitNote').textContent = 'Comparing the columns, ' + Math.round(100 * share) + '%', () => run === splitRuns && splitKey() === key)) return
    } finally {
        $('splitGo').disabled = !groupsReady()
    }
    correct(tested.map(c => c.p)).forEach((p, k) => tested[k].corrected = p);
    if (tree) correct(tested.map(c => c.treeP)).forEach((p, k) => tested[k].treeCorrected = p);
    // `clear` takes the rows as independent, and `beyond` takes their tree into account.
    showSplit({ key, from, to, tested, tree: !!tree, clear: tested.filter(c => c.corrected < SURE), beyond: tested.filter(c => c.treeCorrected < SURE) })
}
const lettersIn = (c, k) => Object.entries(c.count).filter(([, n]) => n[k]).sort((a, b) => b[1][k] - a[1][k] || a[0].localeCompare(b[0])),
    apartIn = c => Object.values(c.count).every(n => !n[0] || !n[1]);
function showSplit(made) {
    split = made;
    $('splitCsv').disabled = !made?.tested.length;
    $('splitNote').textContent = '';
    if (!made) return $('splitList').innerHTML = '';
    const { from, to, tested, clear, beyond, tree } = made,
        apart = clear.filter(apartIn).length,
        found = tree ? beyond : clear,
        n = to - from + 1;
    $('splitNote').textContent = !tested.length ? 'No column in this range has different letters to compare.' : (found.length || 'None') + ' of the ' + tested.length + (tested.length === 1 ? ' column that varies' : ' columns that vary') + (found.length === 1 ? ' differs' : ' differ') + ' between the groups by more than ' + (tree ? 'the tree explains. ' + (clear.length || 'None') + (clear.length === 1 ? ' differs' : ' differ') + ' if the rows are taken as independent, which relatives are not.' : 'chance, if the rows are taken as independent. There are too many rows here to take their tree into account.') + (apart ? ' In ' + apart + ' of them the groups have no letter in common.' : '') +
        // The smallest p there can be, corrected as the only small one among all columns.
        (tree && !beyond.length && val('testCorrect') !== 'None' && tested.length / (moreShuffles() + 1) >= SURE ? ' Corrected for so many columns, a single one cannot pass this test, however clear it is. Choose a smaller range to look at one place.' : '');
    if (!tested.length) return $('splitList').innerHTML = '';
    // One bar for each column, higher for a smaller p.
    const W = 600,
        H = 70,
        size = c => -Math.log10(c.corrected),
        top = Math.max(2, ...tested.map(size)),
        w = W / n,
        line = H - -Math.log10(SURE) / top * (H - 6),
        shown = tested.filter(c => c.corrected < SURE || c.treeCorrected < SURE),
        order = c => tree ? c.treeP : c.p,
        list = [...shown].sort((a, b) => order(a) - order(b) || a.p - b.p || a.i - b.i).slice(0, SPLIT_SHOWN),
        say = p => p < .001 ? '&lt; 0.001' : showP(p),
        cellOf = (c, k) => lettersIn(c, k).map(([x, m]) => x + ' ' + m[k]).join(', ');
    $('splitList').innerHTML = '<svg id="splitPlot" class="histo" viewBox="0 0 ' + W + ' ' + (H + 2) + '" preserveAspectRatio="none" role="img" aria-label="Columns ' + (from + 1) + ' to ' + (to + 1) + '. ' + clear.length + ' rise above the line of p = 0.05 if the rows are taken as independent' + (tree ? ', and ' + beyond.length + ' differ by more than the tree explains' : '') + '.">' +
        tested.map(c => '<rect class="' + (found.includes(c) ? 'here' : 'bar') + '" x="' + ((c.i - from) * w).toFixed(2) + '" y="' + (H - Math.max(1, size(c) / top * (H - 6))).toFixed(2) + '" width="' + Math.max(.8, w * .8).toFixed(2) + '" height="' + Math.max(1, size(c) / top * (H - 6)).toFixed(2) + '"/>').join('') +
        '<path class="floor" d="M0 ' + (H + .5) + 'H' + W + '"/><path class="limit" d="M0 ' + line.toFixed(1) + 'H' + W + '"/></svg><p class="hint">One bar for each column from ' + (from + 1) + ' to ' + (to + 1) + ', higher for a smaller p with the rows as independent. Above the dashed line p is below 0.05.' + (tree ? ' In color: more than the tree explains.' : '') + ' Click to go there.</p>' +
        (list.length ? '<div class="row"><button ' + act('hearSplit') + '>Hear ' + Math.min(SPLIT_HEARD, heardSplit(made).length) + ' of these columns, from left to right</button></div><div class="scroll splitTable"><table><thead><tr><th>Column</th><th>First group</th><th>Second group</th>' + (tree ? '<th>Changes</th><th>p with the tree</th>' : '') + '<th>p, rows independent</th><th>Strength</th></tr></thead><tbody>' + list.map(c => '<tr><td><button ' + act('show', c.i) + '>' + (c.i + 1) + '</button></td><td>' + esc(cellOf(c, 0)) + '</td><td>' + esc(cellOf(c, 1)) + '</td>' + (tree ? '<td>' + c.changes + '</td><td>' + (c.treeCorrected < SURE ? '<b>' + say(c.treeCorrected) + '</b>' : say(c.treeCorrected)) + '</td>' : '') + '<td>' + say(c.corrected) + '</td><td>' + c.strength.toFixed(2) + '</td></tr>').join('') + '</tbody></table></div><p class="hint">Strength is Cramér\'s V: 0 where both groups have the letters in the same shares, 1 where they share none.</p>' + (shown.length > list.length ? '<p class="hint">The ' + SPLIT_SHOWN + ' clearest are listed. The CSV file has all.</p>' : '') : '')
}
// What is heard: the columns that differ by more than the tree explains, or where there are none, all that separate the groups.
const heardSplit = ({ clear, beyond }) => beyond.length ? beyond : clear;
// In the order of the alignment: the commonest letter of the first group on the left, then that of the second on the right.
const splitNotes = () => heardSplit(split).slice(0, SPLIT_HEARD).flatMap((c, k) => [0, 1].flatMap(g => {
    const p = map[lettersIn(c, g)[0][0]];
    return p >= 0 ? [{ sound: 'Piano', p, l: .3, v: 1, pan: g ? .8 : -.8, at: k * .8 + g * .28 }] : []
}));
ACTIONS.hearSplit = () => {
    if (split && heardSplit(split).length) playAside(splitNotes()).catch(e => tell(e.message))
};
function forgetSplit() {
    if (sameLetters || !split && !$('splitNote').textContent) return;
    if ((split?.key ?? splitFor) === splitKey()) return;
    splitRuns++;
    splitFor = '';
    showSplit(null);
    $('splitNote').textContent = 'The rows, the groups or the range changed. Compare again.'
}
$('splitGo').onclick = () => compareGroups().catch(e => tell(e.message));
$('splitFrom').onchange = () => {
    const branch = branches[val('splitFrom')];
    if (branch) firstGroup = new Set(branch.list);
    else $('splitPick').open = true;
    showSplitGroups()
};
$('splitList').addEventListener('click', e => {
    const plot = e.target.closest?.('#splitPlot');
    if (!plot || !split) return;
    const box = plot.getBoundingClientRect();
    ACTIONS.show(clamp(split.from + Math.floor((e.clientX - box.left) / box.width * (split.to - split.from + 1)), split.from, split.to))
});
$('splitCsv').onclick = () => csv('two-groups', ['column', 'first_group', 'second_group', 'no_letter_in_common', 'p', 'p_corrected', 'cramers_v', 'changes_on_tree', 'p_tree', 'p_tree_corrected'], split.tested.map(c => [c.i + 1, ...[0, 1].map(k => lettersIn(c, k).map(([x, m]) => x + m[k]).join(' ')), apartIn(c) ? 'yes' : 'no', c.p.toExponential(3), c.corrected.toExponential(3), c.strength.toFixed(3), ...split.tree ? [c.changes, c.treeP.toExponential(3), c.treeCorrected.toExponential(3)] : ['', '', '']]));

let contrastRows = null,
    contrastKind = '';
function fillContrast() {
    if (contrastRows === rows && contrastKind === kind) return;
    contrastRows = rows;
    contrastKind = kind;
    $('changeRow').replaceChildren(...rows.map((r, j) => new Option(j + 1 + ' ' + r.name, j)));
    $('changeRow').value = String(num('ref'));
    const had = val('changeBy'),
        list = [CHANGE_BY.Letters, kind === 'Protein' ? CHANGE_BY.water : CHANGE_BY.gc, ...rows.length > 1 ? [CHANGE_BY.share] : []];
    $('changeBy').replaceChildren(...list.map(x => new Option(x, x)));
    $('changeBy').value = list.includes(had) ? had : list[0];
    fillSplit()
}
const analysisBeforeContrast = analysis;
analysis = function() {
    analysisBeforeContrast();
    fillContrast();
    forgetParts();
    forgetSplit()
};
