'use strict';
// What the tests found, kept over a session: every finished test leaves its result here with its range and settings, and
// it stays when the sequences or the choices change. The words and numbers are those of the section that ran the test.
const RESULTS_MOST = 200;
let foundResults = [], // { id, test, says, spots, from, to, rows, kind, label, key, settings, made, by }
    droppedResults = [];
const pickedResults = new Set();
$('resultStage').innerHTML = '<div class="row compact"><p id="resultCount" role="status"></p><label class="push"><input type="checkbox" id="resultAll"> Select all</label><button id="resultCsv">Save as CSV</button><button id="resultPage">Save as page</button><button id="resultDrop">Remove</button><button id="resultBack" hidden>Bring back</button></div><div id="resultList"></div>';

// The same rows give the same number, so that a result knows whether its sequences are open.
const rowsKey = () => {
    let h = 2166136261;
    for (const x of kind + (profile ? raw : rows.map(r => '>' + r.seq).join(''))) h = Math.imul(h ^ x.charCodeAt(0), 16777619);
    return (h >>> 0).toString(36)
};
const testWords = () => shuffles().toLocaleString('en') + ' shuffled versions, start number ' + testSeed() + ', correction ' + val('testCorrect'),
    borderWords = () => shuffles().toLocaleString('en') + ' shuffled versions, or ' + moreShuffles().toLocaleString('en') + ' near the limit, start number ' + testSeed() + ', not corrected',
    groupWords = tree => 'exact test' + (tree ? ', and up to ' + moreShuffles().toLocaleString('en') + ' simulated columns on the tree, start number ' + testSeed() : '') + ', correction ' + val('testCorrect');

// The release, the build date and the version of the algorithm that made a result. It stays with the result, also when
// a session is opened in a later build. Results of sessions from before these were kept have none.
const madeBy = test => ({ version: SS.BUILD.version, date: SS.BUILD.date, algorithm: Object.values(SS.ALGORITHMS).find(a => a.name === test)?.version ?? 0 }),
    safeBy = x => /^\d+(\.\d+){1,3}$/.test(x?.version) && /^\d{4}-(0[1-9]|1[0-2])-\d\d$/.test(x.date) && Number.isInteger(x.algorithm) && x.algorithm >= 0 ? { by: { version: x.version, date: x.date, algorithm: x.algorithm } } : {},
    byWords = ({ test, by }) => by ? 'Nucleotune ' + by.version + ', built ' + SS.dayWords(by.date) + '. ' + test + ': algorithm version ' + by.algorithm : 'Made by an earlier build, version not recorded';

function keepResult(test, says, { spots = [], settings = testWords(), from = A, to = B } = {}) {
    says = [says].flat().filter(Boolean).map(s => String(s).trim());
    if (!says.length) return;
    const made = { id: '', test, says, spots: [...new Set(spots)].slice(0, 60), from, to, rows: rows.length, kind, label, key: rowsKey(), settings, made: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC', by: madeBy(test) },
        same = r => ['test', 'from', 'to', 'key', 'settings'].every(k => r[k] === made[k]) && r.says.join() === says.join() && r.by?.algorithm === made.by.algorithm;
    // A test done again with the same outcome is the same result, unless its algorithm has changed.
    if (foundResults.some(same)) return;
    made.id = String(1 + Math.max(0, ...foundResults.map(r => +r.id || 0), ...droppedResults.map(r => +r.id || 0)));
    foundResults = [...foundResults, made].slice(-RESULTS_MOST);
    showResults()
}

const resultHere = r => rows.length > 0 && r.key === rowsKey();
function showResults() {
    const n = foundResults.length;
    $('showResults').innerHTML = $('showResults').innerHTML.replace(/Results( \(\d+\))?/, 'Results' + (n ? ' (' + n + ')' : ''));
    if (document.body.dataset.show !== 'results') return;
    for (const id of pickedResults) if (!foundResults.some(r => r.id === id)) pickedResults.delete(id);
    const now = rows.length ? rowsKey() : '';
    $('resultCount').textContent = !n ? 'No results yet.' : n + (n === 1 ? ' result' : ' results') + (pickedResults.size ? ', ' + pickedResults.size + ' selected' : '');
    $('resultAll').checked = n > 0 && pickedResults.size === n;
    $('resultAll').disabled = $('resultCsv').disabled = $('resultPage').disabled = !n;
    $('resultDrop').disabled = !pickedResults.size;
    $('resultBack').hidden = !droppedResults.length;
    $('resultList').innerHTML = n ? foundResults.map(r => {
        const here = r.key === now;
        return '<article class="result"><input type="checkbox" data-result="' + esc(r.id) + '" data-tip="pickResult" aria-label="Select: ' + esc(r.test) + ', ' + esc(r.label) + '"' + (pickedResults.has(r.id) ? ' checked' : '') + '><div><h3>' + esc(r.test) + '</h3><p class="small">' + esc(r.label) + ', ' + r.rows + (r.rows === 1 ? ' row' : ' rows') + ', columns ' + (r.from + 1) + ' to ' + (r.to + 1) + '</p>' +
            r.says.map(s => '<p>' + esc(s) + '</p>').join('') +
            (here ? '<div class="row compact"><button ' + act('hearResult', r.id) + '>Hear these columns</button>' + (r.spots.length ? '<span>At ' + r.spots.slice(0, 12).map(i => '<button ' + act('showResult', r.id, i) + '>' + (i + 1) + '</button>').join(' ') + (r.spots.length > 12 ? ' and ' + (r.spots.length - 12) + ' more' : '') + '</span>' : '') + '</div>' : '<p class="small">From other sequences than those that are open.</p>') +
            '<p class="small">' + esc(r.settings) + '. ' + esc(r.made) + '</p></div></article>'
    }).join('') : '<p>These leave their results here: patterns, borders, groups of rows, branches of the tree, columns that change together and biology against sound.</p><div class="row"><button ' + act('open', 4) + '>Open Tests</button><button ' + act('open', 39) + '>Open Biology against sound</button></div>'
}
function pickResult(id, on) {
    if (on) pickedResults.add(id);
    else pickedResults.delete(id);
    showResults()
}
$('resultList').onchange = e => {
    const id = e.target.dataset?.result;
    if (id) pickResult(id, e.target.checked)
};
$('resultAll').onchange = () => {
    pickedResults.clear();
    if ($('resultAll').checked) for (const r of foundResults) pickedResults.add(r.id);
    showResults()
};
function hearResult(id) {
    const r = foundResults.find(r => r.id === String(id));
    if (r && resultHere(r)) listenAt(r.from, r.to)
}
ACTIONS.hearResult = hearResult;
// The plots have no letters, so a place is shown in the alignment.
ACTIONS.showResult = (id, i) => {
    const r = foundResults.find(r => r.id === String(id));
    if (!r || !resultHere(r)) return;
    if (i < A || i > B) {
        $('from').value = r.from + 1;
        $('to').value = r.to + 1;
        range()
    }
    setView('science');
    showStage('rows');
    seek(i)
};

const chosenResults = () => pickedResults.size ? foundResults.filter(r => pickedResults.has(r.id)) : foundResults;
$('resultCsv').onclick = () => csv('results', ['test', 'data', 'molecule', 'rows', 'first_column', 'last_column', 'result', 'places', 'settings', 'made', 'app_version', 'build_date', 'algorithm_version'],
    chosenResults().flatMap(r => r.says.map(s => [r.test, r.label, r.kind, r.rows, r.from + 1, r.to + 1, s, r.spots.map(i => i + 1).join(' '), r.settings, r.made, r.by?.version ?? '', r.by?.date ?? '', r.by?.algorithm ?? ''])));
$('resultPage').onclick = () => SS.download('results.html', '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Results</title><style>body{font:16px/1.5 Arial,Helvetica,sans-serif;color:#111;background:#fff;max-width:46rem;margin:2rem auto;padding:0 1rem}h2{font-size:1.2rem;margin:1.6rem 0 .2rem}p{margin:.3rem 0}.small{color:#555;font-size:.9rem}</style></head><body><h1>Results</h1>' +
    chosenResults().map(r => '<h2>' + esc(r.test) + '</h2><p class="small">' + esc(r.label) + ', ' + r.rows + (r.rows === 1 ? ' row' : ' rows') + ', columns ' + (r.from + 1) + ' to ' + (r.to + 1) + '</p>' + r.says.map(s => '<p>' + esc(s) + '</p>').join('') + (r.spots.length ? '<p>Columns: ' + r.spots.map(i => i + 1).join(', ') + '</p>' : '') + '<p class="small">' + esc(r.settings) + '. ' + esc(r.made) + '. ' + esc(byWords(r)) + '.</p>').join('') +
    '<p class="small">Saved with Nucleotune ' + SS.BUILD.version + ', built ' + SS.buildDay() + '. The p values are approximate, and nothing corrects for the tests together.</p></body></html>\n', 'text/html');
$('resultDrop').onclick = () => {
    droppedResults = foundResults.filter(r => pickedResults.has(r.id));
    foundResults = foundResults.filter(r => !pickedResults.has(r.id));
    pickedResults.clear();
    showResults();
    tell('Removed. Bring back restores them.')
};
const bareResult = r => JSON.stringify({ ...r, id: '' });
function undropResults() {
    // A session that was opened since may have brought the same result, or another one under the same number.
    for (const d of droppedResults) if (!foundResults.some(r => bareResult(r) === bareResult(d))) foundResults = [...foundResults, foundResults.some(r => r.id === d.id) ? { ...d, id: String(1 + Math.max(...foundResults.map(r => +r.id))) } : d];
    foundResults = foundResults.sort((a, b) => a.id - b.id);
    droppedResults = [];
    showResults()
}
$('resultBack').onclick = undropResults;

// They go along with a session, and a session that is opened adds its own.
KEPT.results = {
    label: 'Results',
    get: () => foundResults,
    set: list => {
        const text = x => typeof x === 'string' && x.length < 5000,
            whole = x => Number.isInteger(x) && x >= 0,
            fine = (Array.isArray(list) ? list : []).filter(r => r && ['id', 'test', 'kind', 'label', 'key', 'settings', 'made'].every(k => text(r[k])) && ['from', 'to', 'rows'].every(k => whole(r[k])) && Array.isArray(r.says) && r.says.every(text) && Array.isArray(r.spots) && r.spots.every(whole));
        for (const given of fine) {
            const r = { ...Object.fromEntries(['id', 'test', 'says', 'spots', 'from', 'to', 'rows', 'kind', 'label', 'key', 'settings', 'made'].map(k => [k, given[k]])), ...safeBy(given.by) };
            if (!foundResults.some(x => bareResult(x) === bareResult(r))) foundResults.push({ ...r, id: foundResults.some(x => x.id === r.id) || !/^\d+$/.test(r.id) ? String(1 + Math.max(0, ...foundResults.map(x => +x.id))) : r.id })
        }
        foundResults = foundResults.slice(-RESULTS_MOST);
        showResults()
    },
    clear() {}
};

const stageBeforeResults = showStage;
showStage = function(what) {
    stageBeforeResults(what);
    if (document.body.dataset.show === 'results') showResults()
};
const refreshBeforeResults = refresh;
refresh = function() {
    refreshBeforeResults();
    if (document.body.dataset.show === 'results') showResults()
};

/* the tests */
const chanceBeforeResults = testChance;
testChance = async function(...args) {
    await chanceBeforeResults(...args);
    if (findings.length) keepResult('Patterns in one sequence', findings.map(f => sentenceOf(f) + ' ' + (isSure(f) ? 'Unlikely to be chance' : 'Could be chance') + ', p = ' + showP(f.corrected) + '.'),
        { spots: findings.flatMap(f => (f.places ?? []).map(i => f.columns[i])), settings: rows[findings[0].row].name + ', ' + testWords() + ', shuffles keep ' + val('chanceKeep').toLowerCase() })
};
const bordersBeforeResults = findBorders;
findBorders = async function(...args) {
    await bordersBeforeResults(...args);
    if (bordersFor === changeKey() && $('changeNote').textContent) keepResult('Borders in one sequence', [$('changeNote').textContent, ...parts.slice(0, -1).map((p, k) => 'Border after column ' + (p.to + 1) + (parts[k].p === undefined ? '' : ', p = ' + showP(parts[k].p)) + '.')],
        { spots: parts.slice(0, -1).map(p => p.to), settings: rows[num('changeRow')].name + ', looking at ' + val('changeBy').toLowerCase() + ', ' + borderWords() })
};
const groupsBeforeResults = compareGroups;
compareGroups = async function(...args) {
    await groupsBeforeResults(...args);
    if (split?.key === splitKey()) keepResult('Two groups of rows', [$('splitNote').textContent, 'First group: ' + rows.filter((_, j) => firstGroup.has(j)).map(r => r.name).join('; ') + '.'],
        { spots: (split.tree ? split.beyond : split.clear).map(c => c.i), settings: groupWords(split.tree) })
};
const coupledBeforeResults = findCoupled;
findCoupled = function() {
    coupledBeforeResults();
    if (coupledFound) keepResult('Columns that change together', [$('coupledNote').textContent, ...coupledFound.pairs.slice(0, 5).map(q => 'Columns ' + (A + q.a + 1) + ' and ' + (A + q.b + 1) + ': corrected mutual information ' + q.score.toFixed(3) + '.'), 'A description of this alignment, without a test.'],
        { spots: coupledFound.pairs.slice(0, 5).flatMap(q => [A + q.a, A + q.b]), settings: 'average product correction, no test' })
};
const branchesBeforeResults = testBranches;
testBranches = async function(...args) {
    await branchesBeforeResults(...args);
    if (supportOf()) keepResult('Branches of the tree', $('supportNote').textContent, { from: 0, to: L - 1, settings: supportOf().rounds + ' redrawn alignments, start number ' + testSeed() })
};
const likenessBeforeResults = compareLikeness;
compareLikeness = async function(...args) {
    await likenessBeforeResults(...args);
    if (likeness?.key === likeKey()) keepResult('Biology against sound', likeness.cells.filter(c => c.p !== null).map(c => c.bio + ' against ' + c.sound + ': correlation ' + likeText(c.r) + ', p = ' + showP(c.corrected) + '.'))
};
