// What the scientist view shows and says: colors for every letter, conservation, motifs, repeats,
// structures and the features that UniProt lists.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio, read } from './helpers/studio.js';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    AMINO = 'ACDEFGHIKLMNPQRSTVWY',
    show = (run, kind, rows) => run(`$('type').value = '${kind}'; load(${JSON.stringify(rows.map((s, j) => '>r' + (j + 1) + '\n' + s).join('\n'))}, 'Test'); 1`);

/* colors */
test('every palette and shading takes every letter, gap and stop, on the screen and in saved figures', () => {
    const { run, $ } = openStudio(),
        every = LETTERS + '-.*',
        many = [
            // Every letter against every kind of company: itself, a common residue, an uncertain letter, a gap.
            every + every + every + every,
            every + 'L'.repeat(29) + 'X'.repeat(29) + '-'.repeat(29),
            every + 'L'.repeat(29) + 'X'.repeat(29) + 'B'.repeat(29)
        ];
    run("setView('science'); $('logo').checked = $('summary').checked = true; 1");
    for (const kind of ['Protein', 'DNA', 'RNA'])
        for (const seqs of [[every], many]) {
            run("$('palette').value = 'Letters'; $('shade').value = 'Everywhere'; 1");
            show(run, kind, seqs);
            for (const palette of run('SS.palettesFor(kind)'))
                for (const shade of run('SS.SHADES')) {
                    const where = [kind, seqs.length, palette, shade].join(', ');
                    run(`$('palette').value = '${palette}'; $('shade').value = '${shade}'; 1`);
                    // The grid with letters and as blocks, with the logo, the rows below it and the overview.
                    for (const zoom of [24, 4]) assert.doesNotThrow(() => run(`$('zoom').value = ${zoom}; for (const p of [0, 40, L - 1]) { pos = Math.min(p, L - 1); draw() } 1`), where);
                    const colors = run('cols.flatMap((c, i) => rows.flatMap(r => [colorOf(r.seq[i], i), colorOf(r.seq[i], i, true), paletteColor(r.seq[i], i, true)]))');
                    assert.ok(colors.every(c => c === null || /^#[0-9a-f]{6}$/i.test(c)), where);
                    assert.match(run("SS.toSvg(figure('alignment'))"), /<svg/, where);
                    assert.doesNotThrow(() => run("SS.toPdf(figure('alignment')); 1"), where)
                }
        }
    assert.equal($('palette').value, 'None')
});

test('an alignment with uncertain letters opens and plays on while BLOSUM62 is chosen', () => {
    const { run, $ } = openStudio();
    run("setView('science'); 1");
    show(run, 'Protein', ['MKTAYIAKQR', 'MKTAYIAKQR', 'MKSAYLAKQR']);
    run("$('palette').value = 'BLOSUM62'; draw(); 1");
    show(run, 'Protein', ['MKTAYIAKQRGG', 'MKTAYIAKQRGG', 'MKTXYIBKURGG']);
    run('seek(3); 1');
    assert.equal($('position').textContent, '4 / 12');
    // The most common letter has its color and an unknown one has none.
    assert.deepEqual(run("[colorOf('A', 3), colorOf('X', 3)]"), ['#7f97ea', null]);
    assert.equal(run("SS.blosum62('X', 'A') ?? null"), null);
    assert.equal(run("SS.blosum62('A', 'X') ?? null"), null)
});

/* conservation */
test('a column without a known residue has no conservation score, wherever it is drawn or said', () => {
    const { run } = openStudio();
    run("setView('science'); 1");
    // Column 3 is one X among gaps, column 4 is X in every row, column 5 only gaps, column 6 an X beside known residues.
    show(run, 'Protein', ['MKXX-XL', ...Array(9).fill('MK-X-LL')]);
    const lane = i => run(`(l => [l.height(cols[${i}]), l.sign(cols[${i}])])(summaryLanes()[0])`);
    for (const i of [2, 3, 4]) {
        assert.deepEqual(lane(i), [0, ''], 'column ' + (i + 1));
        assert.match(run(`columnFacts(${i})`), /^No known residue, so no conservation score\. /);
        assert.deepEqual(run(`(({ score, always, never }) => ({ score, always, never }))(SS.conservation(cols[${i}], rows.length))`), { score: 0, always: [], never: [] });
        assert.equal(run(`SS.shadeOf('Stronger where conserved', 'X', cols[${i}], rows.length, kind)`), 0)
    }
    assert.match(run('columnFacts(3)'), /X in 10 of 10 rows\. No gaps\.$/);
    // Beside known residues an X still has every property, as in the published method.
    assert.deepEqual(lane(5), [2 / 11, '2']);
    assert.match(run('columnFacts(5)'), /^Conservation 2 of 11: always hydrophobic, aliphatic\./);
    assert.deepEqual(lane(6), [1, '*']);
    // Neither do bases that nobody knows look conserved.
    show(run, 'DNA', ['ANR', 'ANR', 'ANA']);
    assert.deepEqual(run("[0, 1, 2].map(i => SS.shadeOf('Stronger where conserved', cols[i].top, cols[i], rows.length, kind))"), [1, 0, 1 / 3])
});

/* motifs */
test('ambiguity letters mean the same inside brackets as outside them in DNA and RNA', () => {
    const { run } = openStudio(),
        // Where each one-letter motif matches.
        found = (seq, motif, kind = 'DNA') => run(`SS.findMotif([{ name: 'a', seq: '${seq}' }], '${motif}', '${kind}').map(h => h.from)`),
        seq = 'GGATCCATGC',
        at = letters => Array.from(seq).flatMap((x, i) => letters.includes(x) ? [i] : []),
        CODES = { R: 'AG', Y: 'CT', S: 'CG', W: 'AT', K: 'GT', M: 'AC', B: 'CGT', D: 'AGT', H: 'ACT', V: 'ACG', N: 'ACGT', X: 'ACGT', U: 'T', A: 'A' };
    for (const [code, letters] of Object.entries(CODES)) {
        assert.deepEqual(found(seq, code), at(letters), code);
        assert.deepEqual(found(seq, '[' + code + ']'), at(letters), '[' + code + ']');
        assert.deepEqual(found(seq, '{' + code + '}'), at(Array.from('ACGT').filter(x => !letters.includes(x)).join('')), '{' + code + '}');
        assert.deepEqual(found(seq.replaceAll('T', 'U'), '[' + code + ']', 'RNA'), at(letters), 'RNA [' + code + ']')
    }
    assert.deepEqual(found(seq, '[RY]'), at('ACGT'));
    assert.deepEqual(found(seq, '{RC}'), at('T'));
    assert.deepEqual(found(seq, '[RY](2)-{R}'), [1, 2, 3, 5, 7].filter(i => 'CT'.includes(seq[i + 2])));
    // In a protein the same letters are residues.
    assert.deepEqual(found('ARYN', '[RY]', 'Protein'), [1, 2]);
    assert.deepEqual(found('ARYN', '{N}', 'Protein'), [0, 1, 2])
});

/* repeats */
const repeats = (page, seq, size, copies, kind = 'DNA') => {
    show(page.run, kind, [seq]);
    return page.run(`$('regionType').selectedIndex = 0; $('minSpan').value = ${size}; $('copies').value = ${copies}; findRuns(); regionsList`)
};
test('a repeat is found at every minimum span, even when its unit holds a shorter run', () => {
    const page = openStudio(),
        seq = 'TACT' + 'GGGGCC'.repeat(12) + 'TAGA';
    for (const size of [2, 4, 6, 8, 48]) assert.deepEqual(repeats(page, seq, size, 3), [[4, 75, 'GGGGCC', 12]], 'span ' + size);
    assert.deepEqual(repeats(page, 'C' + 'AAAT'.repeat(10) + 'C', 3, 3), [[1, 40, 'AAAT', 10]]);
    // A run outside the repeat is still listed, and gaps are skipped.
    assert.deepEqual(repeats(page, 'CCCCC-T' + 'AG-G'.repeat(3), 3, 3), [[0, 4, 'C', 5], [7, 18, 'AGG', 3]])
});

// From the definition alone: a unit that is not itself a repeat, copied in full as often as it goes, that cannot begin
// one letter earlier, and that lies in no longer repeat.
function slowly(s, size, copies) {
    const all = [];
    for (let i = 0; i < s.length; i++)
        for (let k = 1; k <= 20 && i + k <= s.length; k++) {
            const unit = s.slice(i, i + k);
            let n = 1;
            while (s.slice(i, i + k * (n + 1)) === unit.repeat(n + 1)) n++;
            if (n < copies || n * k < size || i && s[i - 1] === s[i + k - 1]) continue;
            if (Array.from({ length: k - 1 }, (_, d) => d + 1).some(d => k % d === 0 && unit === unit.slice(0, d).repeat(k / d))) continue;
            all.push([i, i + n * k - 1, unit, n])
        }
    return all.filter(([a, b]) => !all.some(([c, d]) => c <= a && d >= b && d - c > b - a))
}
test('the list of exact repeats is the one a letter by letter search gives', () => {
    const page = openStudio();
    let seed = 7;
    const random = n => (seed = (seed * 1664525 + 1013904223) >>> 0) % n;
    let several = 0;
    for (let round = 0; round < 250; round++) {
        const letters = ['AC', 'ACG', 'ACGT'][round % 3],
            word = n => Array.from({ length: n }, () => letters[(random(1 << 20) >> 6) % letters.length]).join('');
        let s = '';
        while (s.length < 60) s += word(1 + random(9)).repeat(1 + random(6));
        const size = 2 + random(9),
            copies = 2 + random(3),
            want = slowly(s, size, copies);
        assert.deepEqual(repeats(page, s, size, copies), want, s + ' ' + size + ' ' + copies);
        several += want.length > 1
    }
    assert.ok(several > 50, 'the made-up sequences hold enough repeats to tell')
});

/* known biology */
test('features and variants of another isoform stay off the sequence that is shown', () => {
    const { run } = openStudio(),
        seq = 'MKTAYIAKQRQISFVKSHFSRQ',
        place = (at, sequence) => ({ start: { value: at }, end: { value: at }, ...sequence && { sequence } }),
        change = (from, to, at, sequence) => ({ type: 'Natural variant', location: place(at, sequence), description: 'in TD', alternativeSequence: { originalSequence: from, alternativeSequences: [to] } }),
        entry = {
            primaryAccession: 'P12345', sequence: { value: seq }, comments: [{ disease: { acronym: 'TD', diseaseId: 'Test disease' } }],
            features: [
                { type: 'Active site', location: place(5, 'P12345-2') }, { type: 'Active site', location: place(6) }, { type: 'Binding site', location: place(7, 'P12345') },
                { type: 'Disulfide bond', location: { start: { value: 2 }, end: { value: 9 }, sequence: 'P12345-3' } },
                change('W', 'C', 5, 'P12345-2'), change('Y', 'C', 5, 'P12345-2'), change('W', 'C', 5), change('Y', 'H', 5), change('I', 'T', 6, 'P12345')
            ]
        },
        fit = run(`SS.fitKnown(SS.readUniprot(${JSON.stringify(entry)}), null, '${seq}')`);
    assert.deepEqual(fit.features.map(f => [f.type, f.start]), [['Active site', 6], ['Binding site', 7]]);
    assert.deepEqual(fit.variants.map(v => v.from + v.start + v.to), ['Y5H', 'I6T'])
});

/* structures */
const NAMES = { A: 'ALA', G: 'GLY', S: 'SER', K: 'LYS', V: 'VAL', L: 'LEU', D: 'ASP', T: 'THR', P: 'PRO', N: 'ASN', H: 'HIS', F: 'PHE', E: 'GLU' };
// Alpha carbons along a helix that leans by `lean`, with a B-factor for each place.
const pdb = (seq, { chain = 'A', lean = 0, b = i => 10 + i } = {}) => Array.from(seq, (aa, i) => 'ATOM      1  CA  ' + NAMES[aa] + ' ' + chain + String(i + 1).padStart(4) + '    ' +
    [5 * Math.cos(i * 1.7) + lean * i, 5 * Math.sin(i * 1.7), 1.5 * i].map(v => v.toFixed(3).padStart(8)).join('') + '  1.00' + b(i).toFixed(2).padStart(6) + '           C').join('\n');
const WILD = 'GSKAVLDTPNHFEKLSAVGGKDLTPSANVLHEFKDSG',
    MUTANT = WILD.replace('LDT', 'LVT'),
    OTHER = 'HHHPLSAKDEFNNTGVVKASLPDHTEFGKLNASPVTGH',
    add = (run, ...files) => run(`addStructures(${JSON.stringify(files.map(([name, text]) => ({ name, text })))})`),
    used = run => run('shapes.map(s => s && s.name)'),
    message = page => page.$('shapeMsg').textContent;

test('the structure of a mutant that is added on purpose is used, and the page says what it replaced', () => {
    const page = openStudio(),
        { run } = page;
    show(run, 'Protein', [WILD, OTHER]);
    add(run, ['wild.pdb', pdb(WILD)], ['other.pdb', pdb(OTHER)]);
    assert.deepEqual(used(run), ['wild.pdb', 'other.pdb']);
    assert.equal(message(page).trim(), 'Structures for 2 of 2 rows.');
    assert.equal(add(run, ['mutant.pdb', pdb(MUTANT)]), 1);
    assert.deepEqual(used(run), ['mutant.pdb', 'other.pdb']);
    assert.match(message(page), /r1 now has mutant\.pdb in place of wild\.pdb\. Fewer letters agree, 97\.3% and not 100\.0%\. To go back, add wild\.pdb again\./);
    assert.equal(page.$('shapeLoad').hidden, true, 'it is not offered as a stranger');
    // And back again.
    add(run, ['wild.pdb', pdb(WILD)]);
    assert.deepEqual(used(run), ['wild.pdb', 'other.pdb']);
    assert.match(message(page), /r1 now has wild\.pdb in place of mutant\.pdb\.$/)
});

test('one mutated chain of a complex replaces its own row, not only the chains that are unchanged', () => {
    const page = openStudio(),
        { run } = page;
    show(run, 'Protein', [WILD, OTHER]);
    add(run, ['normal.pdb', pdb(WILD) + '\n' + pdb(OTHER, { chain: 'B' })]);
    add(run, ['sick.pdb', pdb(MUTANT) + '\n' + pdb(OTHER, { chain: 'B' }) + '\n' + pdb(MUTANT.slice(1), { chain: 'C' })]);
    assert.deepEqual(run('shapes.map(s => [s.name, s.chain])'), [['sick.pdb', 'A'], ['sick.pdb', 'B']]);
    assert.doesNotMatch(message(page), /also fits/, 'a second copy in the same file is nothing to report')
});

test('a mutant goes to its own row and leaves the normal protein its structure', () => {
    const { run } = openStudio();
    show(run, 'Protein', [WILD, MUTANT]);
    add(run, ['wild.pdb', pdb(WILD)]);
    assert.deepEqual(used(run), ['wild.pdb', 'wild.pdb']);
    add(run, ['mutant.pdb', pdb(MUTANT)]);
    assert.deepEqual(used(run), ['wild.pdb', 'mutant.pdb'])
});

test('a second conformation is used when it is added, and named when it has to wait', () => {
    const page = openStudio(),
        { run } = page;
    show(run, 'Protein', [WILD]);
    // Both at once: one row can hold one structure, so the page says how to use the other.
    add(run, ['open.pdb', pdb(WILD)], ['closed.pdb', pdb(WILD, { lean: 1 })]);
    assert.deepEqual(used(run), ['open.pdb']);
    assert.match(message(page), /closed\.pdb also fits r1\. A row holds one structure, so add this file on its own to use it\./);
    add(run, ['closed.pdb', pdb(WILD, { lean: 1 })]);
    assert.deepEqual(used(run), ['closed.pdb']);
    assert.match(message(page), /r1 now has closed\.pdb in place of open\.pdb\.$/);
    assert.equal(run('shapes[0].ca[30][0] > 20'), true, 'the new positions are the ones in use')
});

test('two conformations stay on the rows that are named after them', () => {
    const { run } = openStudio();
    run(`$('type').value = 'Protein'; load('>1ABC_A\\n${WILD}\\n>2DEF_A\\n${WILD}', 'Two'); 1`);
    add(run, ['1ABC.pdb', pdb(WILD)]);
    add(run, ['2DEF.pdb', pdb(WILD, { lean: 1 })]);
    assert.deepEqual(used(run), ['1ABC.pdb', '2DEF.pdb'])
});

test('the color key names what is colored, and only distances are in angstroms', () => {
    const { run, $ } = openStudio();
    show(run, 'Protein', [WILD, WILD]);
    add(run, ['one.pdb', pdb(WILD)]);
    const key = what => run(`$('shapeColor').value = '${what}'; shapeKey(); $('shapeKey').innerHTML`).match(/<span class="ramp"[^>]*>(.*?)<b><\/b>(.*?)<\/span>/)?.slice(1) ?? null;
    assert.equal(key('Rows'), null);
    assert.deepEqual(key('Exposure'), ['Buried', 'Exposed']);
    assert.deepEqual(key('Distance from reference'), ['0 Å', '3 Å or more']);
    assert.deepEqual(key('Uncertainty'), ['Certain', 'Uncertain']);
    // Every kind that can be chosen has its own pair, so a new one cannot fall back to angstroms.
    assert.deepEqual(run('SHAPE_KINDS.slice(1).filter(k => !SHAPE_ENDS[k])'), []);
    assert.ok($('shapeKey').textContent.includes('Certain'))
});

test('a structure with one B-factor for every residue is not taken for a certain one', () => {
    const page = openStudio(),
        { run, $ } = page;
    run("setView('science'); 1");
    show(run, 'Protein', [WILD, OTHER]);
    for (const [value, head] of [[0, 'EXPDTA    SOLUTION NMR\n'], [1, ''], [70, 'TITLE     ALPHAFOLD MODEL\n']]) {
        add(run, ['flat.pdb', head + pdb(WILD, { b: () => value })], ['other.pdb', pdb(OTHER)]);
        assert.deepEqual(run("[0, 5, 20].map(i => shapeValue('Uncertainty', 0, i))"), [null, null, null], 'all ' + value)
    }
    $('hearTrust').onclick();
    assert.ok(run("events().filter(e => e.src === 'Row 1').every(e => !e.rough)"));
    assert.ok(run("events().filter(e => e.src === 'Row 2').some(e => e.rough)"));
    assert.match($('shapeWorks').textContent, /The uncertainty is unknown for flat\.pdb, where the B-factors are missing or all the same\. Those notes are left as they are\./);
    assert.match($('shapeKey').textContent, /Gray: unknown/);
    run("$('shapeRough').value = 'Nothing'; $('shapeColor').value = 'Rows'; refresh(); 1");
    assert.doesNotMatch($('shapeWorks').textContent, /flat\.pdb/);
    assert.doesNotMatch($('shapeKey').textContent, /Gray/);
    // Work saved before this was repaired holds the same value everywhere.
    assert.deepEqual(run("SS.safeShape({ name: 'a', chain: 'A', identity: 1, exposure: [0, 0, 0], ca: [null, null, null], trust: [0, 0, null] }, 3).trust"), [null, null, null]);
    assert.deepEqual(run("SS.safeShape({ name: 'a', chain: 'A', identity: 1, exposure: [0, 0, 0], ca: [null, null, null], trust: [0, 4, null] }, 3).trust"), [0, 4, null])
});

test('the note about missing distances sends you to the menu that has the reference row', () => {
    const { run, $ } = openStudio();
    run("setView('science'); 1");
    show(run, 'Protein', [OTHER, WILD, MUTANT]);
    add(run, ['one.pdb', pdb(WILD)], ['two.pdb', pdb(MUTANT)]);
    run("$('shapeRough').value = 'Distance from reference'; refresh(); 1");
    const [, section] = /Choose another reference row under ([^.]+)\./.exec($('shapeWorks').textContent);
    // The section that really holds the menu.
    const holder = run("(() => { let n = $('ref'); while (!/^p\\d+$/.test(n.id)) n = n.parentElement; return pages[+n.id.slice(1)] })()");
    assert.equal(section, holder)
});

/* dialogs */
test('the listening experiment has a name for screen readers', () => {
    const { $ } = openStudio(),
        by = $('studyBox').getAttribute?.('aria-labelledby') ?? $('studyBox').attrs['aria-labelledby'];
    assert.equal(by, 'trialTitle');
    assert.equal($(by).tagName?.toLowerCase() ?? 'h2', 'h2')
});

test('the list of Find regions stays until the reference or the low complexity changes', () => {
    const { run, $ } = openStudio({ url: '?lib=12' });
    run("$('regionType').selectedIndex = 1; findRuns(); refresh(); 1");
    const listed = () => $('regionResults').innerHTML.length;
    assert.ok(run('regionsList.length') && listed() > 0);
    run("$('tempo').value = 77; refresh(); 1");
    assert.ok(listed() > 0);
    run("$('ref').value = '1'; $('ref').onchange(); 1");
    assert.equal(listed(), 0)
});

test('two quick presses on Begin start one trial', async () => {
    const { run, $ } = openStudio();
    run("$('volume').value = 50; let paths = 0; audio = () => Promise.resolve(); const path = routing; routing = () => (paths++, { hp: { frequency: {} }, lp: { frequency: {} } }); sound = () => {}; drop = () => {}; ctx = { currentTime: 0, sampleRate: 44100 }; $('beginStudy').onclick(); trialIndex = set.findIndex(x => x.mode === 'Audio'); trialIntro(); 1");
    run('(showTrial(), showTrial(), 1)');
    for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 1));
    assert.equal(run('paths'), 1);
    // A press followed by the end of the session starts none.
    run("(showTrial(), $('studyBox').close(), $('studyBox').onclose(), 1)");
    for (let i = 0; i < 5; i++) await new Promise(r => setTimeout(r, 1));
    assert.equal(run('paths'), 1)
});
