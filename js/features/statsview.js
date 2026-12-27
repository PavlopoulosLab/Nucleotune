'use strict';
// The statistician's sections: two or three rows against each other, and the many rows of an alignment at once.
// Everything works on the selected range.
$('p30').insertAdjacentHTML('afterbegin', card('', '<p>Choose two rows, and a third if you like. The tests use the columns of the selected range where the rows have letters.</p>' +
    '<div class="fields"><label>Row A<select id="duoA"></select></label><label>Row B<select id="duoB"></select></label><label>Row C<select id="duoC"></select></label><label>Window<select id="duoWindow">' + opts(PLOT_WINDOWS) + '</select></label></div>' +
    '<div id="duoOut"></div><div class="row">' + button('duoPlot', 'See it in 3D') + button('duoTriangle', 'Triangle') + button('duoCsv', 'Results CSV') + '</div>' +
    '<details class="fold"><summary>How these are worked out</summary><p>Identity is the share of shared columns with the same letter, with the 95% interval of Wilson (1927). Whether the differences cluster is the index of dispersion test: the differing columns are counted in windows, and if they fell evenly at random the variance of the counts would be close to their mean, so the sum of squared deviations over the mean is compared with a chi-square with one less degree of freedom than there are windows. ' +
    'With three rows, the relative rate test of Tajima (1993, <a target="_blank" rel="noopener" href="https://doi.org/10.1093/genetics/135.2.599">doi:10.1093/genetics/135.2.599</a>) takes C as the outgroup and compares the columns where only A differs with those where only B differs. If A and B changed equally often since they parted, the two counts differ only by chance; the test is a chi-square with one degree of freedom. The odd-one-out test compares the three counts of a single row differing with an even split, with two degrees of freedom. Neither test corrects for several changes in one column, so with distant rows it understates the changes.</p></details>'));
$('duoWindow').value = '20';

$('p31').innerHTML = card('', '<p>All rows of the selected range at once.</p><div id="manyOut"></div>') +
    card('Rows in space', '<p id="manySpace"></p><div class="row">' + button('manyPca', 'Principal components in 3D') + button('manyMds', 'Distances in 3D') + '</div>') +
    card('Which rows fit the family', '<p>The site-independent energy of a row is minus the summed logarithm of how often the other rows use each of its letters. Low means letters the family uses; a z above 2 marks a row that fits badly. It is the Potts model without its couplings, so letters that only work in pairs escape it.</p><div id="energyTable" class="scroll"></div><div class="row">' + button('energyCsv', 'Energy CSV') + '</div>') +
    card('Columns that change together', '<p>Mutual information between two columns, with the average product correction of Dunn et al. (2008, <a target="_blank" rel="noopener" href="https://doi.org/10.1093/bioinformatics/btm604">doi:10.1093/bioinformatics/btm604</a>) that takes out what comes from shared history and variable columns. p comes from shuffling each column\'s letters among the rows and asks whether any pair reaches the value. With fewer than about a hundred varied rows few pairs can stand out, and that is what the test is for.</p><div class="row">' + button('coupledGo', 'Find coupled columns') + '</div><div id="coupledOut" class="scroll"></div>') +
    card('Conservation landscape', '<p id="landNote"></p><div class="row">' + button('landPlot', 'Landscape in 3D') + '</div>');

const rangeRows = () => rows.map(r => r.seq.slice(A, B + 1));
let duoResult = null;

function fillDuo() {
    for (const [id, k] of [['duoA', 0], ['duoB', 1], ['duoC', 2]]) {
        const keep = $(id).value,
            list = rows.map((r, j) => new Option(j + 1 + ' · ' + r.name, j));
        if (id === 'duoC') list.unshift(new Option('None', ''));
        $(id).replaceChildren(...list);
        $(id).value = keep !== '' && +keep < rows.length || id === 'duoC' && keep === '' && $(id).dataset.chosen ? keep : id === 'duoC' ? (rows.length > 2 ? '2' : '') : String(Math.min(k, rows.length - 1))
    }
}

// Two rows: identity with its interval, the most common changes, and whether the differences cluster.
function twoRows(a, b) {
    let both = 0, same = 0;
    const changes = new Map,
        differ = [];
    for (let i = 0; i < a.length; i++) {
        if (gap(a[i]) || gap(b[i])) continue;
        both++;
        if (a[i] === b[i]) same++;
        else {
            changes.set(a[i] + '→' + b[i], (changes.get(a[i] + '→' + b[i]) ?? 0) + 1);
            differ.push(i)
        }
    }
    const width = num('duoWindow'),
        counts = [];
    for (let s = 0; s + width <= a.length; s += width) counts.push(differ.filter(i => i >= s && i < s + width).length);
    const mean = counts.reduce((x, y) => x + y, 0) / (counts.length || 1),
        chi2 = mean ? counts.reduce((t, k) => t + (k - mean) ** 2 / mean, 0) : null;
    return {
        both, same, ci: SS.wilson(same, both),
        changes: [...changes].sort((p, q) => q[1] - p[1]).slice(0, 8),
        windows: counts.length, dispersion: mean ? counts.reduce((t, k) => t + (k - mean) ** 2, 0) / Math.max(1, counts.length - 1) / mean : null,
        chi2, p: chi2 !== null && counts.length > 1 ? SS.chiSquareP(chi2, counts.length - 1) : null
    }
}
const pText = p => p === null ? '' : p < .001 ? 'p < 0.001' : 'p = ' + p.toFixed(3);

function showDuo() {
    if (!$('p30').isConnected || !rows.length) return;
    fillDuo();
    const seqs = rangeRows(),
        [a, b] = ['duoA', 'duoB'].map(num),
        c = val('duoC') === '' ? null : num('duoC');
    $('duoTriangle').disabled = c === null;
    if (rows.length < 2) return $('duoOut').innerHTML = '<p>Load two rows or more.</p>';
    if (a === b || c === a || c === b) return $('duoOut').innerHTML = '<p>Choose different rows.</p>';
    const two = twoRows(seqs[a], seqs[b]),
        [na, nb] = [a, b].map(j => esc(rows[j].name));
    let html = '<h4>' + na + ' and ' + nb + '</h4>';
    if (!two.both) html += '<p>They share no column with letters in the range.</p>';
    else {
        html += '<p>The same letter in ' + two.same + ' of ' + two.both + ' columns: ' + pct(two.same / two.both) + ' identity (95% interval ' + pct(two.ci[0]) + ' to ' + pct(two.ci[1]) + ').</p>';
        if (two.p !== null) html += '<p>' + (two.both - two.same) + ' differences in ' + two.windows + ' windows of ' + num('duoWindow') + ' columns, dispersion index ' + two.dispersion.toFixed(2) + ', ' + pText(two.p) + '. ' +
            (two.p < .05 ? 'The differences cluster in some stretches more than chance would put them.' : 'This is no more clustered than differences falling at random.') + '</p>';
        if (two.changes.length) html += table(['Change', 'Columns'], two.changes.map(([k, n]) => [esc(k), n]))
    }
    duoResult = { two, three: null, names: [rows[a].name, rows[b].name, c === null ? '' : rows[c].name] };
    if (c !== null) {
        const t = SS.threeRows(seqs[a], seqs[b], seqs[c], kind),
            nc = esc(rows[c].name);
        duoResult.three = t;
        html += '<h4>With ' + nc + ' as C</h4>' + table(['All the same', 'Only A differs', 'Only B differs', 'Only C differs', 'All differ'], [[t.same, t.aOnly, t.bOnly, t.cOnly, t.allDiffer]]);
        html += t.rate ? '<p>Relative rate, with C as the outgroup: ' + t.aOnly + ' changes on A against ' + t.bOnly + ' on B, chi-square ' + t.rate.chi2.toFixed(2) + ', ' + pText(t.rate.p) + '. ' +
            (t.rate.p < .05 ? (t.aOnly > t.bOnly ? na : nb) + ' changed more often since the two parted.' : 'No sign that A and B changed at different rates.') + '</p>' : '<p>No column where only A or only B differs, so the rates cannot be compared.</p>';
        if (t.odd) {
            const most = [t.aOnly, t.bOnly, t.cOnly].indexOf(Math.max(t.aOnly, t.bOnly, t.cOnly));
            html += '<p>Odd one out: ' + pText(t.odd.p) + '. ' + (t.odd.p < .05 ? [na, nb, nc][most] + ' stands out from the other two.' : 'None of the three stands out more than chance allows.') + '</p>'
        }
    }
    $('duoOut').innerHTML = html
}
for (const id of ['duoA', 'duoB', 'duoC', 'duoWindow']) $(id).onchange = () => {
    if (id === 'duoC') $('duoC').dataset.chosen = '1';
    showDuo()
};
$('duoPlot').onclick = () => {
    const c = val('duoC');
    $('plotWindow').value = val('duoWindow');
    c === '' ? showPlot('Every two rows along the alignment', [num('duoA'), num('duoB')]) : showPlot('Three rows, window by window', [num('duoA'), num('duoB'), +c])
};
$('duoTriangle').onclick = () => {
    $('plotWindow').value = val('duoWindow');
    showPlot('Three rows in a triangle', [num('duoA'), num('duoB'), num('duoC')])
};
$('duoCsv').onclick = () => {
    if (!duoResult) return;
    const { two, three, names } = duoResult,
        out = [['A', names[0]], ['B', names[1]], ['columns_compared', two.both], ['identical', two.same], ['identity', two.both ? (two.same / two.both).toFixed(4) : ''],
            ['ci_low', two.ci?.[0].toFixed(4) ?? ''], ['ci_high', two.ci?.[1].toFixed(4) ?? ''], ['dispersion_index', two.dispersion?.toFixed(4) ?? ''], ['dispersion_p', two.p?.toPrecision(4) ?? '']];
    if (three) out.push(['C', names[2]], ['all_same', three.same], ['only_A', three.aOnly], ['only_B', three.bOnly], ['only_C', three.cOnly], ['all_differ', three.allDiffer],
        ['relative_rate_chi2', three.rate?.chi2.toFixed(4) ?? ''], ['relative_rate_p', three.rate?.p.toPrecision(4) ?? ''], ['odd_one_out_p', three.odd?.p.toPrecision(4) ?? '']);
    csv('two-or-three-rows', ['measure', 'value'], out)
};

/* many rows */

let energies = [];
function showMany() {
    if (!$('p31').isConnected || !rows.length) return;
    const seqs = rangeRows(),
        n = seqs.length;
    $('manyOut').innerHTML = '<p>' + n + ' rows, columns ' + (A + 1) + ' to ' + (B + 1) + '.</p>';
    if (n < 3) {
        $('manySpace').textContent = 'Three rows or more are needed to place rows in space.';
        $('energyTable').innerHTML = '';
        $('manyPca').disabled = $('manyMds').disabled = $('coupledGo').disabled = true;
        return
    }
    $('manyPca').disabled = $('manyMds').disabled = $('coupledGo').disabled = false;
    const { explained } = SS.pca(seqs, 3);
    $('manySpace').textContent = 'The first three principal components hold ' + explained.map(pct).join(', ') + ' of the variation between rows, ' + pct(explained.reduce((x, y) => x + y, 0)) + ' together. ' +
        (explained[0] > .5 ? 'One direction dominates: the rows mostly part into two groups, or along one gradient.' : 'The variation spreads over several directions.');
    energies = SS.siteEnergy(seqs, kind).map((e, j) => ({ ...e, j })).sort((p, q) => (q.perSite ?? -1) - (p.perSite ?? -1));
    $('energyTable').innerHTML = table(['Row', 'Energy per letter', 'z', ''], energies.map(e => [esc(rows[e.j].name), e.perSite === null ? '' : e.perSite.toFixed(3), e.z === null ? '' : e.z.toFixed(2), e.z !== null && e.z > 2 ? 'Fits badly' : '']));
}
// The conservation landscape, under Conserved stretches.
function showLandscape() {
    if (!rows.length) return;
    const seqs = rangeRows(),
        n = seqs.length;
    $('landPlot').disabled = n < 3;
    if (n < 3) return void ($('landNote').textContent = 'Three rows or more are needed for a landscape.');
    const land = SS.landscape(seqs, kind, { most: 160 }),
        mean = land.depth[0].map((_, x) => land.depth.reduce((t, r) => t + r[x], 0) / n),
        deepest = mean.indexOf(Math.min(...mean));
    $('landNote').textContent = 'Conserved letters pull the plane down into wells. The deepest lies around column ' + (A + deepest * land.bin + 1) + (land.bin > 1 ? ' (every ' + land.bin + ' columns summed)' : '') + '. It is a picture of conservation, not a physical energy.'
}
$('manyPca').onclick = () => showPlot('Rows by principal components');
$('manyMds').onclick = () => showPlot('Rows by distance');
$('landPlot').onclick = () => showPlot('Conservation landscape');
$('energyCsv').onclick = () => csv('site-energy', ['row', 'name', 'energy', 'letters', 'energy_per_letter', 'z'], energies.map(e => [e.j + 1, rows[e.j].name, e.energy.toFixed(4), e.sites, e.perSite?.toFixed(4) ?? '', e.z?.toFixed(4) ?? '']));
$('coupledGo').onclick = () => {
    const seqs = rangeRows(),
        found = SS.coupledColumns(seqs, kind, { random: SS.dice(1), rounds: seqs[0].length > 300 ? 49 : 99, most: 15 });
    if (!found.pairs.length) return $('coupledOut').innerHTML = '<p>Fewer than two columns vary, so there is nothing to pair.</p>';
    $('coupledOut').innerHTML = '<p>' + found.columns + ' varying columns were paired.</p>' + table(['Column', 'Column', 'Corrected MI', 'p'],
        found.pairs.map(q => [jumpLink(A + q.a), jumpLink(A + q.b), q.score.toFixed(3), q.p.toFixed(3)]))
};

const drawBeforeStatsView = draw;
draw = function() {
    drawBeforeStatsView();
    if (page === 30) showDuo();
    if (page === 31) showMany();
    if (page === 18) showLandscape()
};
const tabBeforeStatsView = tab;
tab = function(i, scroll) {
    tabBeforeStatsView(i, scroll);
    if (page === 30) showDuo();
    if (page === 31) showMany();
    if (page === 18) showLandscape()
};
