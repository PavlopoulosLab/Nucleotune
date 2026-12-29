// Motif melodies: motifs searched in the alignment by letters, pattern or matrix, how well the other rows keep each of
// them, and a short melody for each. The conservation follows MAFin (Patsakis et al. 2025, 10.1093/bioinformatics/btaf125).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const { run: core } = openStudio(),
    call = (name, ...args) => core(`SS.${name}(...${JSON.stringify(args)})`),
    rows = (...list) => list.map((seq, i) => ({ name: 'r' + i, seq }));

test('a list of motifs is read, one a line or with commas, and the commas of a pattern stay', () => {
    assert.deepEqual(call('readMotifList', 'NGS, C-x(2,4)-C\nsignal: KDEL', 'Protein'), [
        { name: 'NGS', text: 'NGS' }, { name: 'C-x(2,4)-C', text: 'C-x(2,4)-C' }, { name: 'signal', text: 'KDEL' }]);
    assert.throws(() => call('readMotifList', 'N-{P', 'Protein'), /N-\{P/);
    assert.deepEqual(call('readMotifList', '  ', 'Protein'), [])
});

test('several matrices are read, each with its name', () => {
    const jaspar = n => `>MA${n} NAME${n}\nA [10 0 0 0]\nC [0 10 0 0]\nG [0 0 10 0]\nT [0 0 0 10]`,
        list = call('readMotifList', jaspar(1) + '\n' + jaspar(2), 'DNA');
    assert.deepEqual(list.map(m => [m.name, m.positions.length]), [['MA1 NAME1', 4], ['MA2 NAME2', 4]]);
    assert.throws(() => call('readMotifList', jaspar(1), 'Protein'), /DNA/)
});

test('letters and patterns are found over gaps, in the reference or in every row', () => {
    const list = rows('AAN-GSAA', 'AANAGSNGS'.slice(0, 8)),
        one = call('motifHits', list, [{ name: 'NGS', text: 'NGS' }], 'Protein', { from: 0 });
    assert.deepEqual(one.map(h => [h.motif, h.row, h.columns, h.strand]), [[0, 0, [2, 4, 5], '+']]);
    const all = call('motifHits', rows('NGSA', 'NGSA'), [{ name: 'NGS', text: 'NGS' }], 'Protein', { from: null });
    assert.deepEqual(all.map(h => h.row), [0, 1])
});

test('the other strand of DNA is read when asked, and its letters run backwards', () => {
    const list = rows('TTTGACCAAA'),
        m = [{ name: 'TGGTC', text: 'TGGTC' }];
    assert.deepEqual(call('motifHits', list, m, 'DNA', { from: 0 }), []);
    const [h] = call('motifHits', list, m, 'DNA', { from: 0, both: true });
    assert.deepEqual([h.strand, h.columns], ['-', [3, 4, 5, 6, 7]])
});

test('a matrix finds what random letters reach once in 10,000 places, and says when it is too short for that', () => {
    const position = x => Object.fromEntries([...'ACGT'].map(l => [l, l === x ? 1 : 0])),
        m = word => ({ name: word, positions: [...word].map(position), sites: 20 }),
        list = rows('CCCCACGTGACACCCC');
    const [h, ...more] = call('motifHits', list, [m('ACGTGACA')], 'DNA', { from: 0 });
    assert.equal(more.length, 0);
    assert.deepEqual(h.columns, [4, 5, 6, 7, 8, 9, 10, 11]);
    assert.ok(h.p <= 1e-4 && h.p > 1e-5, String(h.p));
    assert.throws(() => call('motifHits', list, [m('ACG')], 'DNA', { from: 0 }), /too short/)
});

test('each row is scored letter by letter: 1 kept, 0 changed or lost, - where only that row has a letter', () => {
    const list = rows('AN-GSA', 'AN-GSA', 'ANAGTA', 'AN--SA'),
        f = call('motifFate', list, 0, [1, 3, 4], 'Protein');
    assert.deepEqual(f.rows, [{ row: 1, vector: '111', share: 1 }, { row: 2, vector: '1-10', share: .5 }, { row: 3, vector: '101', share: 2 / 3 }]);
    assert.ok(Math.abs(f.mean - (1 + .5 + 2 / 3) / 3) < 1e-9);
    assert.deepEqual(f.kept.map(x => +x.toFixed(3)), [1, .667, .667]);
    assert.equal(call('motifFate', rows('NGS'), 0, [0, 1, 2], 'Protein').mean, null)
});

test('U and T are the same letter, and a letter that was not read never counts as kept', () => {
    assert.equal(call('motifFate', rows('AUG', 'ATG'), 0, [0, 1, 2], 'RNA').rows[0].vector, '111');
    assert.equal(call('motifFate', rows('AXG', 'AXG'), 0, [0, 1, 2], 'Protein').rows[0].vector, '101')
});

test('every motif has a melody of its own that can be told apart within three notes', () => {
    const heads = Array.from({ length: 8 }, (_, k) => call('motifFigure', k, 3).join());
    assert.equal(new Set(heads).size, 8);
    assert.equal(call('motifFigure', 0, 11).length, 11)
});

/* on the page */
const FAMILY = '>a\nMKTNGSAAWLKDELRR\n>b\nMKTNGSAAWLKDELRR\n>c\nMKTNGTAAWLKDQLRR\n>d\nMRTNASAAWLKDELRR',
    open = () => {
        const page = openStudio({ url: '?lib=0' });
        page.run(`(load(${JSON.stringify(FAMILY)}, 'x'), 1)`);
        return page
    },
    find = ({ $ }, text) => {
        $('themeText').value = text;
        $('themeFind').click()
    };

test('the motifs of the alignment are found, scored and listed with their melodies', () => {
    const page = open(), { run, $ } = page;
    find(page, 'NGS\nKDEL');
    assert.match($('themeNote').textContent, /2 motifs in 2 places/);
    assert.deepEqual(run('themes.hits.map(h => h.columns[0])'), [3, 10]);
    assert.match($('themeList').textContent, /NGS/);
    assert.match($('themeList').textContent, /77\.8%/);
    assert.equal(run("Array.from($('themeList').querySelectorAll('button')).length > 0"), true)
});

test('a motif plays its melody where it occurs, louder at the letters that the other rows keep', () => {
    const page = open(), { run, $ } = page,
        played = () => run("events().filter(e => e.src === 'Motif').map(e => [e.i, e.p, e.v])");
    find(page, 'NGS');
    assert.deepEqual(played(), []);
    $('themePlay').checked = true;
    $('themePlay').onchange?.();
    run('(refresh(), 1)');
    const notes = played();
    assert.deepEqual(notes.map(n => n[0]), [3, 4, 5]);
    assert.ok(notes[0][2] > notes[1][2], 'all rows keep N');
    assert.equal(new Set(notes.map(n => n[1])).size, 3)
});

test('without the box nothing changes in the music', () => {
    const page = open(), { run } = page,
        before = run('JSON.stringify(events())');
    find(page, 'NGS');
    assert.equal(run('JSON.stringify(events())'), before)
});

test('one row is heard with a silence for every letter it changed', () => {
    const page = open(), { run } = page;
    find(page, 'NGS');
    assert.deepEqual(run('themeTune(0, 2).map(e => e.at > 0 ? 1 : 0)'), [0, 1]);
    assert.equal(run('themeTune(0, -1).length'), 3)
});

test('the table has one line for each place and row', () => {
    const page = open(), { $, downloads } = page;
    find(page, 'NGS');
    $('themeCsv').click();
    const lines = downloads.at(-1).text.trim().split(/\r?\n/);
    assert.equal(lines.length, 4);
    const plain = l => l.replaceAll('"', '');
    assert.match(plain(lines[0]), /motif,type,sequence,strand,first_column,last_column,first_letter,last_letter,match,p,compared_with,similarity,conservation/);
    assert.match(plain(lines[2]), /NGS,letters,a,\+,4,6,4,6,NGS,,c,1 1 0,0\.6667/)
});

test('a session and Undo keep the motifs, and other sequences are searched with the same list', () => {
    const page = open(), { run } = page;
    find(page, 'NGS');
    const saved = run('JSON.stringify(projectState())'), again = openStudio({ url: '?lib=0' });
    again.run(`(openProject(${saved}), 1)`);
    assert.equal(again.$('themeText').value, 'NGS');
    assert.deepEqual(again.run('themes.hits.map(h => h.columns[0])'), [3]);
    run("(load('>x\\nAANGSNGS\\n>y\\nAANGSNGS', 'y'), 1)");
    assert.deepEqual(run('themes.hits.map(h => h.columns[0])'), [2, 5])
});

test('a wrong pattern is explained, and a matrix instead of sequences is refused', () => {
    const page = open(), { run, $ } = page;
    find(page, 'N-{P');
    assert.match($('themeNote').textContent, /Write the motif/);
    run("(load('A 9 1 1 9\\nC 1 9 1 1\\nG 1 1 9 1\\nT 1 1 1 1', 'm'), 1)");
    find(page, 'ACG');
    assert.equal($('themeNote').textContent, run('NO_SEQUENCES'))
});

test('the motifs found for the chords can be taken over', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    $('themeTake').click();
    assert.ok($('themeText').value.length > 2, $('themeNote').textContent);
    assert.ok(run('themes.hits.length') > 0)
});

test('MEME, TRANSFAC and HMMER3 texts with several matrices give all of them', () => {
    const line = w => [...w].map(x => [...'ACGT'].map(l => l === x ? '0.970000' : '0.010000').join(' ')).join('\n'),
        meme = 'MEME version 4\n\nALPHABET= ACGT\n\n' + [['one', 'ACGTACGT'], ['two', 'GGGGCCCC']].map(([n, w]) => `MOTIF ${n}\nletter-probability matrix: alength= 4 w= 8 nsites= 20\n${line(w)}\n`).join('\n'),
        counts = w => [...w].map((x, i) => String(i + 1).padStart(2, '0') + ' ' + [...'ACGT'].map(l => l === x ? 20 : 0).join(' ')).join('\n'),
        transfac = [['one', 'ACGTACGT'], ['two', 'GGGGCCCC']].map(([n, w]) => `ID ${n}\nP0 A C G T\n${counts(w)}\nXX\n//`).join('\n'),
        AA = 'ACDEFGHIKLMNPQRSTVWY',
        hmm = (n, w) => `HMMER3/f [3.3 | Nov 2019]\nNAME  ${n}\nLENG  ${w.length}\nALPH  amino\nHMM          ${[...AA].join('        ')}\n            m->m     m->i     m->d     i->m     i->i     d->m     d->d\n          ${[...AA].map(() => '2.99573').join('  ')}\n          0.01  4.6  5.3  0.6  0.7  0.00000  *\n` +
            [...w].map((x, i) => `      ${i + 1}   ${[...AA].map(l => l === x ? '0.05000' : '5.90000').join('  ')}      ${i + 1} ${x.toLowerCase()} - - -\n          ${[...AA].map(() => '2.99573').join('  ')}\n          0.01  4.6  5.3  0.6  0.7  0.4  0.9`).join('\n') + '\n//';
    for (const text of [meme, transfac, 'VV  a header\nXX\n//\n' + transfac]) {
        const list = call('readMotifList', text, 'DNA');
        assert.deepEqual(list.map(m => [m.name, m.positions.length]), [['one', 8], ['two', 8]])
    }
    assert.deepEqual(call('motifHits', rows('TTTACGTACGTTTTGGGGCCCCTTTT'), call('readMotifList', meme, 'DNA'), 'DNA', { from: 0 }).map(h => [h.motif, h.columns[0]]), [[0, 3], [1, 14]]);
    const profiles = call('readMotifList', hmm('P1', 'WCHK') + '\n' + hmm('P2', 'MFYP'), 'Protein');
    assert.deepEqual(profiles.map(m => [m.name, m.positions.length]), [['P1', 4], ['P2', 4]])
});

test('the P values of a matrix are those of all words, and a long profile takes no time to speak of', () => {
    const { positions, sites } = { sites: 10, positions: [[7, 1, 1, 1], [0, 10, 0, 0], [2, 2, 5, 1], [0, 0, 0, 10], [9, 0, 1, 0], [1, 1, 8, 0]].map(c => Object.fromEntries([...'ACGT'].map((x, i) => [x, c[i]]))) };
    const wrong = core(`(m => { const s = SS.motifScores(m, 'DNA'), all = []; for (let n = 0; n < 4 ** 6; n++) { let t = 0; for (let k = 0, x = n; k < 6; k++, x = x >> 2) t += s.table[k]['ACGT'[x & 3]]; all.push(t) } return all.filter((t, i) => i % 37 === 0 && Math.abs(s.p(t) - all.filter(u => u >= t).length / all.length) > 1e-9).length })(${JSON.stringify({ positions, sites })})`);
    assert.equal(wrong, 0);
    const time = core(`(() => { const m = { sites: 50, positions: Array.from({ length: 300 }, (_, i) => Object.fromEntries([...'ACDEFGHIKLMNPQRSTVWY'].map((x, k) => [x, (i * 7 + k * k * 3) % 23]))) }, t = performance.now(); SS.motifScores(m, 'Protein'); const first = performance.now() - t; SS.motifScores(m, 'Protein'); return [first, performance.now() - t - first] })()`);
    assert.ok(time[0] < 5000, 'took ' + time[0]);
    assert.ok(time[1] < 5, 'kept, or it would take ' + time[1])
});

test('a pattern may end with the full stop of PROSITE, and < and > are named when they cannot be read', () => {
    assert.deepEqual(call('motifHits', rows('MKNGSA'), call('readMotifList', 'N-{P}-[ST]-{P}.', 'Protein'), 'Protein', { from: 0 }).map(h => h.columns), [[2, 3, 4, 5]]);
    assert.throws(() => call('readMotifList', '<M-x', 'Protein'), /< and >/)
});

test('no motif is found across the stop of a protein, by either search', () => {
    const list = rows('MKTWNG*SAAWNPSNA*S');
    for (const m of ['NGS', 'N-{P}-[ST]', 'N-x-S']) {
        assert.deepEqual(call('motifHits', list, [{ name: m, text: m }], 'Protein', { from: 0 }).map(h => h.columns).filter(c => c.some((x, i) => i && x !== c[i - 1] + 1)), [], m);
        assert.deepEqual(call('findMotif', list, m, 'Protein').filter(h => h.to - h.from !== h.columns.length - 1), [], m)
    }
});

test('the motifs of the chords are taken over with names that hold commas', () => {
    const { run, $ } = openStudio({ url: '?lib=0' }),
        i = run("shelf.findIndex((s, i) => (pick(i), findMotifChords(motifRange()), motifFound.some(m => /,/.test(m.name) && m.kind === 'Known motif')))");
    assert.ok(i >= 0);
    $('themeTake').click();
    assert.equal(run('themes.motifs.length'), run('motifFound.length'));
    assert.equal(run("themes.motifs.some(m => m.name.includes(','))"), false)
});

test('with every sequence searched, each has the line under its own wave', () => {
    const page = open(), { run, $ } = page;
    $('themeWhere').value = 'Every sequence';
    find(page, 'NGS');
    const drawn = j => run(`(() => { let n = 0; const r = rect, t = text; rect = () => n++; text = () => 0; waveLog = [{ at: 3, t: 0 }, { at: 4, t: .1 }]; themeBands({}, 100, ${j}, 50); rect = r; text = t; return n })()`);
    assert.deepEqual([drawn(0), drawn(1), drawn(2)], [2, 2, 0])
});

test('the forecast, the parameters and the share window name the motif melodies', () => {
    const page = open(), { run, $ } = page;
    find(page, 'NGS');
    assert.equal(run('usedParameters()["Motif melodies"].Motifs'), undefined);
    assert.equal(run("soundAlgorithms().includes('themes')"), false);
    $('themeSound').value = 'Flute';
    $('themePlay').checked = true;
    run('(refresh(), 1)');
    assert.match(run('JSON.stringify(usedParameters()["Motif melodies"])'), /NGS.*Flute/);
    assert.equal(run("soundAlgorithms().includes('themes')"), true);
    $('share').click();
    assert.match($('shareCarries').textContent, /motif melodies are not in the link/);
    run("(rows.forEach(r => r.mute = true), $('mode').value = 'Direct', refresh(), 1)");
    assert.match($('forecastLine').textContent, /^Only the motif melodies play$/)
});

test('Undo leaves motifs that were typed and not searched yet', () => {
    const page = open(), { run, $ } = page;
    find(page, 'NGS');
    run('(remember(), 1)');
    $('themeText').value = 'NGS\nKDEL';
    run("($('tempo').value = 133, refresh(), remember(), undo(), 1)");
    assert.notEqual(run("num('tempo')"), 133);
    assert.equal($('themeText').value, 'NGS\nKDEL')
});

test('a motif of the full MEME output is named without the numbers of its heading', () => {
    const line = [...'ACGTACGT'].map(x => [...'ACGT'].map(l => l === x ? '0.970000' : '0.010000').join(' ')).join('\n'),
        text = `MEME version 5.5.0\n\nALPHABET= ACGT\n\nMOTIF ACGTACGT MEME-1\twidth =   8  sites =  17  llr = 189  E-value = 1.2e-005\n\nletter-probability matrix: alength= 4 w= 8 nsites= 17 E= 1.2e-005\n${line}\n`;
    assert.deepEqual(call('readMotifList', text, 'DNA').map(m => m.name), ['ACGTACGT MEME-1'])
});

test('the test against shuffled versions finds no motif across a stop either, and gives places as before', () => {
    const { run } = openStudio({ url: '?lib=0' });
    run("(load('>a\\nMKTWNG*SAANGSLKDELRR', 'x'), 1)");
    const { letters, columns, stops } = run('chanceLetters()'),
        hits = run(`motifCount(${JSON.stringify(letters)}, 'NGS', ${JSON.stringify(stops)})`);
    assert.deepEqual(stops, [6]);
    assert.deepEqual(hits.map(h => columns[h.from]), [10]);
    assert.equal(letters.slice(hits[0].from, hits[0].to + 1), 'NGS')
});

test('where two motifs overlap, the one that begins first has the columns they share and the other the rest', () => {
    const { run } = openStudio({ url: '?lib=0' });
    run("(load('>a\\nMKTWHLPDEGRVASQN', 'x'), 1)");
    const played = list => run(`($('themeText').value = ${JSON.stringify(list)}, $('themeFind').onclick(), Array.from({ length: 16 }, (_, i) => themesNow().at.get(i)?.h.motif ?? '.').join(''))`);
    assert.equal(played('HLPDE\nDEGRV'), '....00000111....');
    assert.equal(played('DEGRV\nHLPDE'), '....11111000....')
});
