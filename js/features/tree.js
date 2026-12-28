'use strict';
// The tree of the rows beside the alignment, and hearing one branch against another.
let treeFor = null,
    treeNow = null,
    branches = [],
    treeSpots = [];
const TREE_LETTERS = 2e8;

// Null when there are too few rows, or too many to compare quickly.
function rowTree() {
    if (treeFor === rows) return treeNow;
    treeFor = rows;
    treeNow = rows.length < 3 || madeUp() || rows.length > 300 || rows.length ** 2 / 2 * L > TREE_LETTERS ? null : SS.neighborJoining(SS.rowDistances(rows.map(r => r.seq), kind));
    branches = [];
    const collect = node => {
        if (!node.children) return;
        const list = SS.treeLeaves(node).sort((a, b) => a - b);
        if (node !== treeNow && list.length < rows.length) branches.push({ node, list });
        node.children.forEach(collect)
    };
    if (treeNow) collect(treeNow);
    return treeNow
}
const treeShown = () => look('rowOrder') === 'Tree' && !!rowTree();
// The support values need a little more room.
const treeRoomFor = width => treeShown() ? Math.round(supportOf() ? Math.min(170, width * .24) : Math.min(110, width * .16)) : 0;

// Lets the page draw and answer between two pieces of work.
let breathe = () => new Promise(done => setTimeout(done));
// Calls `work` so many times, in short pieces. False when `wanted` says that nobody waits for it any more.
async function inPieces(times, work, tell, wanted) {
    for (let k = 0; k < times;) {
        const until = performance.now() + 30;
        do work(k++); while (k < times && performance.now() < until);
        tell(k / times);
        await breathe();
        if (!wanted()) return false
    }
    return true
}

// How sure each branch is: the share of trees from redrawn columns that have it too. It belongs to one tree.
let support = null,
    supportRuns = 0;
const SUPPORT_WORK = 1.5e9,
    WEAK = .7,
    supportOf = () => support && support.tree === rowTree() ? support : null,
    // Fewer trees where the alignment is large, so that it takes seconds and not minutes.
    supportRounds = () => {
        const pairs = rows.length * (rows.length - 1) / 2;
        return [2000, 1000, 500, 200, 100].find(n => n <= draws() && n * pairs * L <= SUPPORT_WORK) ?? 0
    };
// `show` puts the tree beside the alignment.
async function testBranches(show = true) {
    const tree = rowTree(),
        rounds = supportRounds(),
        run = ++supportRuns;
    if (!tree || rows.length < 4 || !rounds) return;
    const draws = SS.treeSupport(rows.map(r => r.seq), testDice(), kind);
    $('supportGo').disabled = true;
    try {
        if (!await inPieces(rounds, draws.again, share => $('supportNote').textContent = 'Building ' + rounds + ' trees, ' + Math.round(100 * share) + '%', () => run === supportRuns && rowTree() === tree)) return
    } finally {
        showSupport()
    }
    support = { tree, rounds, share: new Map(branches.map(b => [b.node, draws.share(b.node)])) };
    const chosen = val('branch');
    fillBranches();
    // The tree is the same, so its branches have the same numbers.
    $('branch').value = chosen;
    if (show && !treeShown()) $('treeShow').click();
    else draw()
}
const forgetSupport = () => {
    if (!support) return void supportRuns++;
    support = null;
    supportRuns++;
    const chosen = val('branch');
    fillBranches();
    $('branch').value = chosen;
    draw()
};
const shareOf = node => supportOf()?.share.get(node) ?? null,
    isWeak = node => $('supportFade').checked && shareOf(node) !== null && shareOf(node) < WEAK;
function showSupport() {
    const now = supportOf(),
        why = !rowTree() ? '' : rows.length < 4 ? 'Three sequences have only one possible tree, so there is nothing to test.' : !supportRounds() ? 'This alignment is too large to test its tree here.' : '',
        list = now ? branches.filter(b => shareOf(b.node) !== null).sort((a, b) => shareOf(a.node) - shareOf(b.node)) : [];
    $('supportGo').disabled = !!why || !rowTree();
    $('supportFadeBox').hidden = !now;
    $('supportNote').textContent = why || (!now ? '' : 'From ' + now.rounds + ' trees. The numbers in the tree say in how many of 100 each branch came back. ' +
        (list.length ? 'The least sure branch is ' + shortNames(list[0].list) + ', with ' + Math.round(100 * shareOf(list[0].node)) + '.' : ''))
}

// Draws into the room left of the names. `line` gives the height of a row's middle.
function drawTree(g, room, step) {
    treeSpots = [];
    if (!room) return;
    const line = new Map(viewOrder().map((j, k) => [j, (k + .5) * step])),
        deepest = (n, d = 0) => n.children ? Math.max(...n.children.map(c => deepest(c, d + c.length))) : d,
        scale = (room - 14) / (deepest(treeNow) || 1),
        chosen = branches[num('branch')]?.node,
        numbers = [],
        walk = (node, x, inside) => {
            const color = inside ? teal : P.label,
                w = inside ? 2 : 1,
                ink = (c, on) => isWeak(c) ? SS.mix(on ? teal : P.label, .35, P.bg) : on ? teal : P.label;
            if (!node.children) {
                rect(g, P.grid, x + 2, line.get(node.row), Math.max(0, room - 6 - x - 2), 1);
                return line.get(node.row)
            }
            const ys = node.children.map(c => {
                    const on = inside || c === chosen,
                        end = x + c.length * scale,
                        y = walk(c, end, on);
                    rect(g, ink(c, on), x, y - (on ? 1 : .5), Math.max(1, end - x), on ? 2 : 1);
                    return y
                }),
                y = (ys[0] + ys.at(-1)) / 2;
            rect(g, color, x - w / 2, Math.min(...ys), w, Math.max(...ys) - Math.min(...ys));
            treeSpots.push({ x, y, node });
            // Written inside the fork, where there is room even if the branches are short.
            if (shareOf(node) !== null) numbers.push([String(Math.round(100 * shareOf(node))), x, y, isWeak(node)]);
            return y
        };
    walk(treeNow, 3, treeNow === chosen);
    g.save();
    g.font = '11px Arial, Helvetica, sans-serif';
    for (const [s, x, y, weak] of numbers) {
        const w = g.measureText(s).width,
            at = x + 5;
        rect(g, P.bg, at - 1, y - 5, w + 2, 10);
        text(g, s, at, y + 4, weak ? P.label : P.text)
    }
    g.restore()
}

const shortNames = list => list.slice(0, 4).map(j => rows[j].name.slice(0, 24)).join(', ') + (list.length > 4 ? ' and ' + (list.length - 4) + ' more' : '');
function fillBranches() {
    const tree = rowTree();
    $('treeBox').hidden = rows.length < 3;
    $('fewRows').hidden = rows.length > 2;
    $('treeNote').textContent = tree ? '' : madeUp() ? NO_SEQUENCES : 'This alignment is too large to compare every pair of rows here.';
    $('treeWorks').hidden = !tree;
    $('treeHear').disabled = !tree;
    $('branch').replaceChildren(...branches.map((b, k) => new Option(b.list.length + ' rows' + (shareOf(b.node) === null ? '' : ', support ' + Math.round(100 * shareOf(b.node))) + ': ' + shortNames(b.list), k)));
    $('branch').value = '0';
    showSupport()
}
// The mixer as it was before the first branch was heard. It is kept with the sounds, so that Undo and a refresh keep it too.
const keepMix = () => sounds.beforeBranch ??= rows.map(({ mute, solo, pan, level }) => ({ mute, solo, pan, level }));
function hearBranch(how) {
    const list = branches[num('branch')]?.list;
    if (!list) return;
    const on = playing;
    keepMix();
    if (how === 'sides') rows.forEach((r, j) => r.pan = list.includes(j) ? -70 : 70);
    else rows.forEach((r, j) => r.pan = sounds.beforeBranch[j].pan);
    chooseRows(rows.map((_, j) => j).filter(j => how === 'sides' || list.includes(j) === (how === 'only')));
    // While music is on, it goes on from where it is.
    if (!on) hearIt()
}
// The tree as music: every branch a note, the root first. Pitch rises with the distance from the root in
// branching points, and a branch sits where its sequences sit in the picture, from left to right.
const TREE_SECONDS = 7;
function treeNotes() {
    const tree = rowTree();
    if (!tree) return [];
    const { span, notes } = SS.treeMusic(tree),
        order = viewOrder(),
        deep = Math.max(...notes.map(n => n.depth)),
        // Where a branch sits from left to right: the middle of its own sequences in the picture.
        seat = under => {
            if (order.length < 2) return 0;
            const mid = under.reduce((s, j) => s + order.indexOf(j), 0) / under.length;
            return clamp(2 * mid / (order.length - 1) - 1, -1, 1)
        };
    return notes.map(n => ({
        at: n.at / span * TREE_SECONDS,
        l: Math.max(.16, n.length / span * TREE_SECONDS),
        p: fitKey(Math.round(42 + 36 * (n.depth - 1) / Math.max(1, deep - 1))),
        pan: seat(n.under),
        leaves: n.leaves,
        row: n.row
    }))
}
// The instrument of the first row. What the musician plays along with has no menu in this view.
const treeSound = () => rows[0].sound === 'Drums' ? 'Piano' : rows[0].sound;
const hearTree = () => playAside(treeNotes().map(n => ({ at: n.at, sound: n.row === null ? 'Pad' : treeSound(), p: n.p, l: n.l, v: n.row === null ? .5 : .8, pan: n.pan })));
$('treeHear').onclick = () => hearTree().catch(e => tell(e.message));
$('branchOnly').onclick = () => hearBranch('only');
$('branchRest').onclick = () => hearBranch('rest');
$('branchSides').onclick = () => hearBranch('sides');
$('branchBack').onclick = () => {
    if (!sounds.beforeBranch) return;
    rows.forEach((r, j) => Object.assign(r, sounds.beforeBranch[j]));
    sounds.beforeBranch = null;
    mixer();
    refresh()
};
$('branch').onchange = () => draw();
// The order of the rows before the tree, which comes back when it is hidden.
let orderBeforeTree = 'As loaded';
$('treeShow').onclick = $('treeToggle').onclick = () => {
    if (treeShown()) $('rowOrder').value = orderBeforeTree;
    else {
        if (val('rowOrder') !== 'Tree') orderBeforeTree = val('rowOrder');
        $('rowOrder').value = 'Tree'
    }
    showTreeButton();
    draw()
};
const showTreeButton = () => {
    const none = madeUp() ? NO_SEQUENCES : rows.length < 3 ? 'A tree needs three sequences or more.' : rowTree() ? '' : 'This alignment is too large for a tree here.';
    $('treeShow').textContent = treeShown() ? 'Hide the tree' : 'Show beside the alignment';
    $('treeToggle').setAttribute('aria-pressed', String(treeShown()));
    $('treeToggle').disabled = !!none;
    $('treeToggle').title = none;
    $('branchBack').disabled = !sounds.beforeBranch
};
$('rowOrder').addEventListener('change', showTreeButton);
$('newick').onclick = () => SS.download('rows.nwk', SS.newick(rowTree(), rows.map(r => r.name), shareOf));
$('supportGo').onclick = () => testBranches().catch(e => tell(e.message));
$('supportFade').addEventListener('change', () => draw());
// A branching point is a button too.
$('grid').addEventListener('click', e => {
    if (!treeRoom) return;
    const box = $('grid').getBoundingClientRect(),
        x = e.clientX - box.left,
        y = e.clientY - box.top;
    if (x >= treeRoom) return;
    const [spot] = treeSpots.filter(s => s.node !== treeNow).map(s => ({ ...s, d: Math.hypot(s.x - x, s.y - y) })).sort((a, b) => a.d - b.d);
    if (!spot || spot.d > 40) return;
    $('branch').value = String(branches.findIndex(b => b.node === spot.node));
    hearBranch('only')
});
const loadBeforeTree = load;
load = function(src, title) {
    loadBeforeTree(src, title);
    sounds.beforeBranch = null;
    fillBranches();
    showTreeButton()
};
const openBeforeTree = openProject;
openProject = function(x) {
    openBeforeTree(x);
    sounds.beforeBranch = safeMix(x.sounds?.beforeBranch);
    showTreeButton()
};
const refreshBeforeTree = refresh;
refresh = function() {
    refreshBeforeTree();
    showTreeButton()
};
