'use strict';
// The analysis report: one archive with a page to read, the alignment, the session and tables of the results.
const REPORT_ROWS = 40;
$('p28').insertAdjacentHTML('afterbegin', card('Analysis report', '<p>One ZIP file to keep or to deposit with a paper: a page that says what was done and what came out, the alignment, a session that opens again in Nucleotune, and tables of the results as CSV, with the tree in Newick format.</p>' +
    '<label><input type="checkbox" id="reportRun" checked> Run the tests that have not been run yet, except two groups of rows and Biology against sound</label><div class="row">' + button('reportGo', 'Save the report (ZIP)') + '</div><p id="reportNote" role="status"></p>' +
    '<p class="hint">It holds your sequences and their names. Nothing is sent.</p>'));

// The works that the methods rest on, by a short name.
const REPORT_WORKS = {
    wilson: ['Wilson EB. Probable inference, the law of succession, and statistical inference. J Am Stat Assoc. 1927;22:209–12.', '10.1080/01621459.1927.10502953'],
    benjamini: ['Benjamini Y, Hochberg Y. Controlling the false discovery rate: a practical and powerful approach to multiple testing. J R Stat Soc B. 1995;57:289–300.', '10.1111/j.2517-6161.1995.tb02031.x'],
    altschul: ['Altschul SF, Erickson BW. Significance of nucleotide sequence alignments: a method for random sequence permutation that preserves dinucleotide and codon usage. Mol Biol Evol. 1985;2:526–38.', '10.1093/oxfordjournals.molbev.a040370'],
    bernaola: ['Bernaola-Galván P, Román-Roldán R, Oliver JL. Compositional segmentation and long-range fractal correlations in DNA sequences. Phys Rev E. 1996;53:5181–9.', '10.1103/PhysRevE.53.5181'],
    holm: ['Holm S. A simple sequentially rejective multiple test procedure. Scand J Stat. 1979;6:65–70.'],
    cramer: ['Cramér H. Mathematical methods of statistics. Princeton: Princeton University Press; 1946.'],
    mantel: ['Mantel N. The detection of disease clustering and a generalized regression approach. Cancer Res. 1967;27:209–20.'],
    sakoe: ['Sakoe H, Chiba S. Dynamic programming algorithm optimization for spoken word recognition. IEEE Trans Acoust. 1978;26:43–9.', '10.1109/TASSP.1978.1163055'],
    saitou: ['Saitou N, Nei M. The neighbor-joining method: a new method for reconstructing phylogenetic trees. Mol Biol Evol. 1987;4:406–25.', '10.1093/oxfordjournals.molbev.a040454'],
    felsenstein: ['Felsenstein J. Confidence limits on phylogenies: an approach using the bootstrap. Evolution. 1985;39:783–91.', '10.1111/j.1558-5646.1985.tb00420.x'],
    fitch: ['Fitch WM. Toward defining the course of evolution: minimum change for a specific tree topology. Syst Zool. 1971;20:406–16.', '10.1093/sysbio/20.4.406'],
    besag: ['Besag J, Clifford P. Sequential Monte Carlo p-values. Biometrika. 1991;78:301–4.', '10.1093/biomet/78.2.301'],
    tajima: ['Tajima F. Simple methods for testing the molecular evolutionary clock hypothesis. Genetics. 1993;135:599–607.', '10.1093/genetics/135.2.599'],
    freeman: ['Freeman GH, Halton JH. Note on an exact treatment of contingency, goodness of fit and other problems of significance. Biometrika. 1951;38:141–9.', '10.1093/biomet/38.1-2.141'],
    shrake: ['Shrake A, Rupley JA. Environment and exposure to solvent of protein atoms. Lysozyme and insulin. J Mol Biol. 1973;79:351–71.', '10.1016/0022-2836(73)90011-9'],
    tien: ['Tien MZ, Meyer AG, Sydykova DK, Spielman SJ, Wilke CO. Maximum allowed solvent accessibilities of residues in proteins. PLoS One. 2013;8:e80635.', '10.1371/journal.pone.0080635'],
    uniprot: ['The UniProt Consortium. UniProt: the Universal Protein Knowledgebase in 2027. Nucleic Acids Res. 2026.', '10.1093/nar/gkag1225'],
    alphamissense: ['Cheng J, Novati G, Pan J, Bycroft C, Žemgulytė A, Applebaum T, et al. Accurate proteome-wide missense variant effect prediction with AlphaMissense. Science. 2023;381:eadg7492.', '10.1126/science.adg7492'],
    dunn: ['Dunn SD, Wahl LM, Gloor GB. Mutual information without the influence of phylogeny or entropy dramatically improves residue contact prediction. Bioinformatics. 2008;24:333–40.', '10.1093/bioinformatics/btm604']
};

// The table that a CSV button would save.
function tableBehind(press) {
    const kept = csv;
    let got = null;
    csv = (name, header, array) => got = { name, header, array };
    try {
        press()
    } finally {
        csv = kept
    }
    return got
}

// Runs what has not been run for these rows, this range and these choices. False when they changed on the way.
async function runForReport(say, same) {
    const jobs = [
        ['the patterns of one sequence', () => !findings.length && testChance()],
        ['the borders in one sequence', () => bordersFor !== changeKey() && findBorders()],
        ['the branches of the tree', () => !supportOf() && testBranches(false)]
    ];
    for (const [k, [name, work]] of jobs.entries()) {
        say('Step ' + (k + 1) + ' of ' + jobs.length + ': testing ' + name);
        await work();
        if (!same()) return false
    }
    if (rows.length > 2 && coupledFor !== coupledKey()) findCoupled();
    return true
}

const several = (n, one, many) => n.toLocaleString('en') + ' ' + (n === 1 ? one : many);
// What UniProt and AlphaMissense say about every row that has an entry.
function knownTable() {
    return { name: 'annotations', header: ['row', 'accession', 'kind', 'from', 'to', 'column', 'description', 'change', 'disease', 'predicted_effect'], array: known.flatMap((entry, j) => {
        if (!entry) return [];
        const columns = Array.from(rows[j].seq).flatMap((x, i) => gap(x) ? [] : [i + 1]),
            effect = v => entry.effects?.[v.at]?.[SS.RESIDUES.indexOf(v.to)] ?? null;
        return [
            ...entry.features.map(f => [rows[j].name, entry.accession, f.type, entry.numbers[f.from], entry.numbers[f.to], columns[f.from], f.text, '', '', '']),
            ...entry.variants.map(v => [rows[j].name, entry.accession, 'Disease variant', v.start, v.start, columns[v.at], v.text, v.from + v.start + v.to, v.disease, effect(v) === null ? '' : effect(v) / 1000])
        ]
    }) }
}

// Every part: { by, title, says, how, table }. `by` names its algorithms in SS.ALGORITHMS. A name in braces in `how` is a work to cite, `table` is { name, header, array }.
function reportParts() {
    const out = [],
        missing = [],
        part = (by, title, says, how, table = null) => out.push({ by: [by].flat().filter(Boolean), title, says: [says].flat().filter(Boolean), how, table }),
        n = rows.length,
        // Most tests look at the range, and the tree at everything.
        inRange = 'Columns ' + (A + 1) + ' to ' + (B + 1) + '.';
    const alike = cols.filter(c => c.conserved).length,
        runs = n > 1 ? conservedRuns() : [];
    if (profile) part(['columns', 'logo'], 'Profile', ['A ' + profile.format + ' with ' + L + ' positions' + (profile.sites ? ', counted in ' + profile.sites.toLocaleString('en') + ' sites' : '') + '. ' + NO_SEQUENCES,
        'Mean information ' + (cols.reduce((s, c) => s + SS.logo(c, kind, 1).reduce((t, x) => t + x.bits, 0), 0) / L).toFixed(2) + ' bits out of ' + SS.logoTop(kind).toFixed(2) + ', not corrected for the number of sites.'],
        'The probabilities of the file are used as they are. The file has the most probable letter of every position, its share, the chance of a gap and the Shannon entropy.', tableBehind($('colcsv').onclick));
    else if (n > 1) {
        part('columns', 'Columns', [alike + ' of ' + L + ' columns have the same letter in every row, and ' + several(cols.filter(c => c.variable).length, 'has', 'have') + ' two letters or more.',
            runs.length ? runs.length + (runs.length === 1 ? ' stretch' : ' stretches') + ' of ' + keptLeast() + ' or more columns where at least ' + num('fraction') + '% of the rows agree. The longest: columns ' + runs.slice(0, 8).map(([a, b]) => a + 1 + ' to ' + (b + 1)).join(', ') + '.' : 'No stretch of ' + keptLeast() + ' or more columns where at least ' + num('fraction') + '% of the rows agree.'],
            'Whole alignment. The file has the consensus letter, its share, the missing letters, the Shannon entropy and the variants of every column.', tableBehind($('colcsv').onclick))
    } else part('columns', 'Letters', 'One sequence, so there are no columns to compare.', 'The file has the letters one by one, with the entropy of the window around each.', tableBehind($('colcsv').onclick));

    if (findings.length) part('patterns', 'Patterns in one sequence', [rows[findings[0].row].name + ', columns ' + (A + 1) + ' to ' + (B + 1) + '.', ...findings.map(f => sentenceOf(f) + ' p = ' + showP(f.corrected) + '. ' + (isSure(f) ? 'Unlikely to be chance.' : 'Could be chance.'))],
        'The strongest rhythm, the longest repeat and the motif, if one was given, are compared with ' + shuffles().toLocaleString('en') + ' shuffled versions of the same letters, which keep ' + (val('chanceKeep') === 'Pairs of letters' ? 'the pairs of neighboring letters {altschul}' : 'how often each letter occurs') + '. p is the share of all versions, the real one included, that do as well, corrected for the findings tested together ' + correctedWords() + '. The distance from the mean of the shuffled versions is in their standard deviations.', tableBehind($('chanceCsv').onclick));
    else missing.push('Patterns in one sequence against shuffled versions. ' + $('chanceNote').textContent);

    if (bordersFor === changeKey() && $('changeNote').textContent) part('borders', 'Borders in one sequence', [rows[num('changeRow')].name + ', columns ' + (A + 1) + ' to ' + (B + 1) + ', looking at ' + val('changeBy') + '.', $('changeNote').textContent.split('. ')[0].replace(/\.?$/, '.'), ...parts.map((p, k) => 'Part ' + (k + 1) + ', columns ' + (p.from + 1) + ' to ' + (p.to + 1) + ': ' + p.says + '.' + (p.p ? ' p of the border after it: ' + p.p.toFixed(4) + '.' : ''))],
        'The sequence is cut where the two sides differ most, and each side again {bernaola}. A border stays when fewer than ' + BORDER_SURE * 100 + '% of ' + shuffles().toLocaleString('en') + ' shuffled versions of the stretch have one as strong; near that limit there are ' + moreShuffles().toLocaleString('en') + ' versions. This limit holds for each cut, not for all together.', parts.length ? tableBehind($('changeCsv').onclick) : null);
    else missing.push('Borders in one sequence. ' + (partsFor === changeKey() ? 'The search had not ended.' : $('changeNote').textContent));

    const tree = rowTree();
    if (tree) {
        const sure = supportOf();
        part(['tree', sure && 'branches'], 'Tree of the rows', [n + ' rows joined by neighbor joining, from all ' + L + ' columns.', $('supportNote').textContent || 'The branches were not tested.'],
            'Neighbor joining {saitou} on the share of differing letters between every two rows, not corrected for repeated changes.' + (sure ? ' The support of a branch is the share of ' + sure.rounds + ' trees, each from columns drawn anew, that have it too {felsenstein}.' : '') + ' The tree is a sketch of who resembles whom, not a phylogeny to publish on its own.', null);
        out.at(-1).file = 'rows.nwk'
    } else missing.push('The tree of the rows. ' + (madeUp() ? NO_SEQUENCES : n < 3 ? 'It takes three rows.' : 'The alignment is too large for it here.'));

    if (split?.key === splitKey() && split.tested.length) part(['groups', split.tree && 'tree'], 'Two groups of rows', [inRange, 'First group: ' + rows.filter((_, j) => firstGroup.has(j)).map(r => r.name).join('; ') + '.', 'Second group: ' + rows.filter((_, j) => !firstGroup.has(j)).map(r => r.name).join('; ') + '.', $('splitNote').textContent, isOneBranch() ? 'One group is a single branch of the tree, so one change could set it apart.' : ''],
        'For every column, the letters of the two groups are compared by an exact test {freeman} that takes the rows as independent.' + (split.tree ? ' Because related rows are not independent, a second test counts the changes on the tree {fitch}, places as many at random on its branches, each to any letter of the alphabet, and asks how often these tell the groups apart as well as the real letters do. It stops early where the answer is clear {besag}, after ' + moreShuffles().toLocaleString('en') + ' versions at most. Its p is approximate, because the tree is an estimate.' : '') + ' Both are corrected for the number of columns ' + correctedWords() + '. Cramér\'s V {cramer} says how strongly the letters go with the group, from 0 to 1.', tableBehind($('splitCsv').onclick));
    else missing.push('Two groups of rows. The report never picks the groups, because groups found in the same data would differ in any case. Choose them under Tests and compare them first.');

    if (duoResult) {
        const { two, three, names } = duoResult;
        part('rows', three ? 'Three rows' : 'Two rows', [inRange, 'A: ' + names[0] + '. B: ' + names[1] + '.' + (three ? ' C: ' + names[2] + '.' : ''),
            two.both ? 'A and B have the same letter in ' + two.same + ' of ' + two.both + ' columns, ' + pct(two.same / two.both) + ' (95% interval ' + pct(two.ci[0]) + ' to ' + pct(two.ci[1]) + ').' : 'A and B share no column with letters.',
            two.p !== null && 'Whether the differences cluster: dispersion index ' + two.dispersion.toFixed(2) + ', ' + pText(two.p) + '.',
            three?.rate && 'Relative rate with C as the outgroup: ' + three.aOnly + ' changes on A and ' + three.bOnly + ' on B, ' + exactText(three.rate) + '.',
            three?.odd && 'Odd one out: ' + exactText(three.odd) + '.'],
            (two.both ? 'The interval is that of Wilson {wilson}. ' : '') + (two.p !== null ? 'The dispersion index comes from a chi-square test over windows of ' + num('duoWindow') + ' columns' + (two.exact ? ', and its p from 9,999 random placements of as many differences' : '') + '. ' : '') + (three?.rate ? 'The relative rate test is that of Tajima {tajima}. ' : '') + (three?.rate || three?.odd ? 'With fewer than 25 changes the exact probabilities are used. ' : '') + 'p values here are not corrected for the number of rows one could have chosen.', tableBehind($('duoCsv').onclick))
    } else missing.push('Two or three rows against each other. ' + (madeUp() ? NO_SEQUENCES : n < 2 ? 'It takes two rows.' : 'Choose different rows.'));

    if (n > 2 && !madeUp()) part('family', 'Which rows fit the family', [inRange, energies.some(e => e.perSite !== null) ? 'Highest energy per letter: ' + energies.filter(e => e.perSite !== null).slice(0, 3).map(e => rows[e.j].name + ' (' + e.perSite.toFixed(3) + ')').join('; ') + '.' : 'No column of this range has letters in two rows, so no energy can be given.'],
        'The energy of a row is minus the summed logarithm of how often the other rows use each of its letters, for each letter it has. It ranks the rows. No limit says from where on a row does not belong to the family.', tableBehind($('energyCsv').onclick));

    if (coupledFor && coupledFor === coupledKey() && coupledFound) {
        const { columns, vary, pairs } = coupledFound;
        part('coupled', 'Columns that change together', [inRange, (vary > columns ? 'Only the first ' + columns + ' from the left of the ' + vary.toLocaleString('en') + ' columns that vary were paired. The others were not looked at. ' : several(columns, 'column that varies was', 'columns that vary were') + ' paired. ') + 'The table lists the ' + pairs.length + ' with the highest values.'],
            'Mutual information with the average product correction {dunn}. The values describe the alignment and were not tested. Related rows change together because of their common descent, so a high value is no evidence of a contact or of a shared function.',
            { name: 'coupled-columns', header: ['first_column', 'second_column', 'corrected_mutual_information', 'mutual_information'], array: pairs.map(q => [A + q.a + 1, A + q.b + 1, q.score.toFixed(4), q.mi.toFixed(4)]) })
    } else missing.push('Columns that change together. ' + (madeUp() ? NO_SEQUENCES : n < 3 ? 'It takes three rows.' : $('coupledNote').textContent));

    if (motifFor && !motifsStale() && motifFound.length) part('motifs', 'Motifs that give chords', (motifFound.length === MOTIF_MOST ? 'The ' + MOTIF_MOST + ' most surprising motifs' : several(motifFound.length, 'motif', 'motifs')) + ' in columns ' + (motifFor[1] + 1) + ' to ' + (motifFor[2] + 1) + '.',
        'Three searches: published patterns, words that come back in a row, and blocks of ' + MOTIF_WIDTH + ' conserved columns. The table says how often a pattern or word was found, and how often the letters of the same rows alone would give it. It has no p values: letters depend on their neighbors, most of all in repetitive sequences, and related rows are not independent. The most surprising come first. That order comes from a model of independent letters (Poisson) for patterns and words, and from 199 shuffles of the columns for blocks. Words and blocks are listed only where it is below 0.05, which is a limit for the list and not a test. Blocks have no expected number. One is kept when most of its places are new, and at most ' + MOTIF_MOST + ' are.',
        { name: 'motifs', header: ['kind', 'motif', 'pattern', 'found', 'expected_from_letters', 'places'], array: motifFound.map(m => [m.kind, m.name, m.text, m.count, m.expected?.toPrecision(3) ?? '', m.places.map(x => rows[x.row].name + ' ' + (Math.min(...x.columns) + 1) + '-' + (Math.max(...x.columns) + 1)).join('; ')]) });
    if (known.some(Boolean)) part('known', 'Known biology', 'Rows with an entry: ' + known.flatMap((k, j) => k ? [rows[j].name + ' (' + k.accession + ')'] : []).join('; ') + '.', 'Domains, sites and disease variants are from UniProt {uniprot}.' + (known.some(k => k?.effects) ? ' Predicted effects are from AlphaMissense {alphamissense}.' : ''), knownTable());
    if (likeness && likeness.key === likeKey()) part('likeness', 'Biology against sound', [inRange, likeness.cells.filter(c => c.corrected < SURE).length + ' of ' + likeness.cells.filter(c => c.p !== null).length + ' pairs of measures have p below 0.05.', $('likeSays').textContent, ...likeness.maps ? [$('likeMaps').textContent] : []],
        'Distances between the rows by their letters and by their melodies are compared by the correlation of their ranks. The p values are from the test of Mantel {mantel} with ' + shuffles().toLocaleString('en') + ' shuffled orders of the rows, corrected for the number of pairs of measures ' + correctedWords() + '. Dynamic time warping is after Sakoe and Chiba {sakoe}. The rows are related by descent, which this test does not take out.',
        { name: 'biology-and-sound', header: ['biology', 'sound', 'mantel_r', 'p', 'p_corrected'], array: likeness.cells.map(c => [c.bio, c.sound, c.r?.toFixed(4) ?? '', c.p ?? '', c.corrected ?? '']) });
    else missing.push('Biology against sound. ' + (madeUp() ? NO_SEQUENCES : n < LIKE_LEAST ? 'It takes four rows.' : likeNone === likeKey() ? $('likeNote').textContent : 'The report does not run it. Compare there first.'));
    if (ownTracks.length) part(null, 'Your own values', ownTracks.map(t => t.name + (t.row < 0 ? ', for the columns' : ', for ' + rows[t.row].name) + ': ' + t.values.filter(v => v !== null).length + ' values').join('. ') + '.', 'Read from a table and placed by position.',
        { name: 'own-values', header: ['column', ...ownTracks.map(t => t.name)], array: cols.map((_, i) => [i + 1, ...ownTracks.map(t => t.values[i] ?? '')]) });
    if (tracks.length) part(null, 'Your own tracks', several(tracks.length, 'feature', 'features') + ' on ' + new Set(tracks.map(t => t.row)).size + ' of ' + several(n, 'row', 'rows') + '.', 'Read from a GFF file and placed by the names of the rows.',
        { name: 'own-tracks', header: ['row', 'type', 'name', 'strand', 'first_letter', 'last_letter', 'first_column', 'last_column'], array: tracks.map(t => [rows[t.row].name, t.type, t.text, t.strand, t.from + 1, t.to + 1, ...ownColumns(t).map(i => i + 1)]) });
    if (shapes.some(Boolean)) part('structures', 'Structures', shapes.flatMap((s, j) => s ? [rows[j].name + ': ' + s.name + ', chain ' + s.chain + ', ' + pct(s.identity) + ' of the letters agree'] : []).join('. ') + '.', 'Placed on the rows by their sequences. Exposure is the area that a ball of 1.4 Å can touch, rolled over the chain alone {shrake}, as a share of the largest area possible for the residue {tien}.' + (shapes.filter(Boolean).length > 1 ? ' Distances are between alpha carbons, after the structures were superposed by least squares.' : ''), tableBehind($('shapeCsv').onclick));
    return { out, missing }
}

const sha256 = async text => {
    try {
        return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), b => b.toString(16).padStart(2, '0')).join('')
    } catch {
        // Browsers offer it on secure pages only.
        return 'not available on this page'
    }
};

function reportHtml({ out, missing }, files, sum, made) {
    const order = [],
        cite = s => esc(s).replace(/\{(\w+)\}/g, (_, k) => {
            if (!order.includes(k)) order.push(k);
            return '[' + (order.indexOf(k) + 1) + ']'
        }),
        fill = (header, list) => '<div class="wide"><table><thead><tr>' + header.map(h => '<th>' + esc(String(h).replaceAll('_', ' ')) + '</th>').join('') + '</tr></thead><tbody>' + list.map(r => '<tr>' + r.map(x => '<td>' + esc(String(x ?? '')) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>',
        { identity, gaps } = madeUp() ? { identity: null, gaps: 1 - total / (profile ? L : L * rows.length) } : SS.alignmentFigures(rows.map(r => r.seq), kind),
        facts = [['Data', label], ['Molecule', kind], ['Sequences', profile ? 'None, a profile' : rows.length === 1 ? 'One sequence' : rows.length + ' rows'], ['Columns', L + (A || B < L - 1 ? ', of which ' + (A + 1) + ' to ' + (B + 1) + ' were tested' : '')],
            ...identity === null ? [] : [['Identity', pct(identity) + ', averaged over all pairs of rows']], ['Gaps', pct(gaps) + ' of all places'], ['Reference row', rows[num('ref')].name],
            ['SHA-256 of alignment.fasta', sum], ['Made', made], ['With', 'Nucleotune ' + SS.BUILD.version + ', https://nucleotune.org, source code at https://github.com/PavlopoulosLab/Nucleotune'], ['Build date', SS.buildDay()]],
        body = out.map(p => {
            const shown = p.table && p.table.name !== 'columns' ? p.table.array.slice(0, REPORT_ROWS) : [],
                file = p.file ?? (p.table && p.table.name + '.csv');
            return '<h2>' + esc(p.title) + '</h2>' + p.says.map(s => '<p>' + esc(s) + '</p>').join('') + (shown.length ? fill(p.table.header, shown) + (p.table.array.length > shown.length ? '<p class="small">First ' + shown.length + ' of ' + p.table.array.length + ' lines.</p>' : '') : '') +
                '<p class="small"><b>How:</b> ' + cite(p.how) + (file ? ' All values: ' + esc(file) + '.' : '') + '</p>'
        }).join('');
    return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Analysis report, ' + esc(label) + '</title><style>body{font:16px/1.5 Arial,Helvetica,sans-serif;color:#111;background:#fff;max-width:900px;margin:32px auto;padding:0 20px}h1{font-size:28px}h2{font-size:20px;margin:32px 0 8px;border-top:1px solid #ccc;padding-top:16px}table{border-collapse:collapse;font-size:14px;margin:10px 0}th,td{text-align:left;padding:4px 12px 4px 0;border-bottom:1px solid #ddd;vertical-align:top;overflow-wrap:anywhere}.wide{overflow-x:auto}.wide td{overflow-wrap:normal}.small{font-size:14px;color:#444}@media print{body{margin:0;max-width:none}}</style></head><body>' +
        '<h1>Analysis report</h1><table><tbody>' + facts.map(([k, v]) => '<tr><th>' + esc(k) + '</th><td>' + esc(String(v)) + '</td></tr>').join('') + '</tbody></table>' + body +
        (missing.length ? '<h2>Not in this report</h2><ul>' + missing.map(s => '<li>' + esc(s.trim()) + '</li>').join('') + '</ul>' : '') +
        '<h2>How to read the p values</h2><p>Each part corrects for the tests made inside it, where it says so. Nothing corrects for the parts together, so a single p a little below 0.05 among many parts is weak evidence. Shuffles start from fixed seeds, so the same data and choices give the same numbers again. A result that is unlikely to be chance is not yet a function.</p>' +
        '<h2>Test settings</h2>' + fill(['Setting', 'Value'], [['Shuffled versions', shuffles()], ['Most versions near a limit and for single columns', moreShuffles()], ['Redrawn columns for trees and intervals, at most', draws()], ['Start of the random numbers', testSeed()], ['Correction for many tests', val('testCorrect')]]) +
        '<h2>Sound settings</h2>' + Object.entries(usedParameters()).filter(([k]) => k !== 'Sequence').map(([group, list]) => '<h3>' + esc(group) + '</h3>' + fill(['Setting', 'Value'], Object.entries(list))).join('') +
        '<h2>Versions</h2><p>Nucleotune ' + SS.BUILD.version + ', built ' + SS.buildDay() + '. The number of an algorithm rises when the same data and settings give another result than before.</p>' +
        fill(['Algorithm used here', 'Version', 'What it does'], [...new Set([...out.flatMap(p => p.by), ...soundAlgorithms()])].map(id => SS.ALGORITHMS[id]).map(a => [a.name, a.version, a.about])) +
        '<p class="small">These are the algorithms of the build that made this report. An alignment, a note map, a structure or annotations that came with an older session are used as they were saved.</p>' +
        '<h2>Files</h2><ul>' + files.map(([name, about]) => '<li>' + esc(name) + ': ' + esc(about) + '</li>').join('') + '</ul>' +
        (order.length ? '<h2>References</h2><ol>' + order.map(k => '<li>' + esc(REPORT_WORKS[k][0]) + (!REPORT_WORKS[k][1] ? '' : ' <a href="https://doi.org/' + REPORT_WORKS[k][1] + '">https://doi.org/' + REPORT_WORKS[k][1] + '</a>') + '</li>').join('') + '</ol>' : '') + '</body></html>\n'
}

// The files of the archive as [{ name, text }], or null when the work changed while they were made.
async function reportFiles(run = true, say = () => {}) {
    const key = () => [kind, A, B, label, rows.map(r => r.name + r.seq).join()].join('|'),
        asked = key(),
        same = () => key() === asked;
    // Fills the menus and results of sections that have not been opened.
    analysis();
    if (run && !await runForReport(say, same)) return null;
    say('Writing the files');
    showDuo();
    showMany();
    const parts = reportParts(),
        fasta = rows.map(r => '>' + r.name + '\n' + r.seq).join('\n') + '\n',
        saved = sessionText(),
        sum = await sha256(fasta);
    if (!same()) return null;
    const files = [
        ['alignment.fasta', profile ? 'the consensus of the profile, which is no real sequence' : 'the rows as they were analyzed, with their gaps', fasta],
        ...profile ? [['profile.txt', 'the matrix or profile as it was opened', raw]] : [],
        ['session.json', bytesOf(saved) > SESSION_MOST ? 'larger than 20 MB, so Load session will not open it. Remove some annotations, structures or variants for one that opens' : 'opens in Nucleotune with Load session: data, settings, sound and annotations', saved],
        ...parts.out.flatMap(p => p.table ? [[p.table.name + '.csv', p.title.toLowerCase(), SS.csv([p.table.header, ...p.table.array])]] : []),
        ...rowTree() ? [['rows.nwk', 'the tree in Newick format' + (supportOf() ? ', with the support of its branches' : ''), SS.newick(rowTree(), rows.map(r => r.name), shareOf)]] : [],
        ...variantText.trim() ? [['variants.txt', 'the variants as they were loaded', variantText]] : [],
        ...plan.some(x => x.a.length) ? [(t => [t.name + '.csv', 'every note that sounds, with its time and pitch', SS.csv([t.header, ...t.array])])(tableBehind($('events').onclick))] : []
    ];
    return [{ name: 'report.html', text: reportHtml(parts, files, sum, new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC') }, ...files.map(([name, , text]) => ({ name, text }))]
}

$('reportGo').onclick = async () => {
    const say = s => $('reportNote').textContent = s;
    $('reportGo').disabled = true;
    try {
        const files = await reportFiles($('reportRun').checked, say);
        if (!files) return say('The sequences or the range changed while the report was made, so it was not saved. Try again.');
        const name = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40),
            encode = new TextEncoder();
        SS.download('nucleotune-report' + (name ? '-' + name : '') + '.zip', new Blob(SS.zip(files.map(f => ({ name: f.name, data: encode.encode(f.text) }))), { type: 'application/zip' }), 'application/zip');
        say('Report saved, with ' + files.length + ' files. Open report.html first.')
    } catch (e) {
        console.error(e);
        say('The report could not be made. ' + e.message)
    } finally {
        $('reportGo').disabled = false
    }
};
