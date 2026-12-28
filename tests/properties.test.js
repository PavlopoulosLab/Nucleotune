// Property values are checked against facts about the published tables, not against copies of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const near = (a, b, tolerance) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);
const AMINO = 'ARNDCQEGHILKMFPSTWYV';
const TRANSITIONS = ['AG', 'CT'],
    TRANSVERSIONS = ['AC', 'AT', 'GC', 'GT'];
const loaded = (fasta, type) => {
    const studio = openStudio();
    studio.run(`(setView('science'), $('mode').value = 'Direct', $('mode').onchange(), $('type').value = '${type}', load(${JSON.stringify(fasta)}, 'x'), 1)`);
    return studio
};
const choose = (studio, id, value) => {
    studio.$(id).value = value;
    assert.equal(studio.$(id).value, value, `${id} offers ${value}`);
    studio.$('panes').dispatchEvent({ type: 'change', target: studio.$(id) })
};

test('BLOSUM62 is symmetric and has the published lambda of 0.3176', () => {
    const { run } = openStudio(),
        B = run(`Array.from('${AMINO}', a => Array.from('${AMINO}', b => SS.blosum62(a, b)))`);
    // Robinson and Robinson background frequencies, as used by BLAST.
    const f = [.07805, .05129, .04487, .05364, .01925, .04264, .06295, .07377, .02199, .05142, .09019, .05744, .02243, .03856, .05203, .0712, .05841, .0133, .03216, .06441];
    let low = .1, high = 1;
    for (let k = 0; k < 60; k++) {
        const mid = (low + high) / 2;
        let sum = 0;
        for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) sum += f[i] * f[j] * Math.exp(mid * B[i][j]);
        sum > 1 ? high = mid : low = mid
    }
    near(low, .3176, .0002);
    for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) assert.equal(B[i][j], B[j][i])
});

test('the default note map is unchanged, and fits evolution no better than chance', () => {
    const { run, $ } = openStudio();
    run('(pick(0), 1)');
    assert.equal($('mapBy').value, 'Alphabetical');
    assert.deepEqual([run('map.A'), run('map.R'), run('map.V')], [48, 50, 93]);
    const fit = run('noteFit()');
    near(fit.fit, .049, .001);
    assert.ok(fit.p > .1)
});

test('notes ordered by water affinity stay in the palette and fit far better than chance', () => {
    const studio = openStudio();
    studio.run('(pick(0), 1)');
    const before = studio.run(`Array.from('${AMINO}', x => map[x]).sort((a, b) => a - b)`);
    choose(studio, 'mapBy', 'Water affinity');
    assert.deepEqual(studio.run(`Array.from('${AMINO}', x => map[x]).sort((a, b) => a - b)`), before);
    const byPitch = studio.run(`Array.from('${AMINO}').sort((a, b) => map[a] - map[b]).join('')`);
    assert.equal(byPitch, studio.run('GESletters'));
    const fit = studio.run('noteFit()');
    near(fit.fit, .531, .001);
    assert.ok(fit.p <= .001)
});

test('the score ignores rests, and says nothing when every letter sounds the same', () => {
    const { run } = openStudio();
    run('(pick(0), 1)');
    assert.equal(run("(map.W = -1, noteFit().letters)"), 19);
    assert.equal(run('(Object.keys(map).forEach(x => map[x] = 60), noteFit())'), null)
});

test('hearing size as brightness improves the fit of the water affinity map', () => {
    const studio = openStudio();
    studio.run('(pick(0), 1)');
    choose(studio, 'mapBy', 'Water affinity');
    const pitchOnly = studio.run('noteFit().fit');
    choose(studio, 'bright', 'Residue size');
    assert.ok(studio.run('noteFit().fit') > pitchOnly + .05)
});

test('larger amino acids sound brighter on every instrument, and nothing changes while it is off', () => {
    const studio = loaded('>a\nGAVFW', 'Protein');
    assert.deepEqual(studio.run('events().map(e => e.bright ?? null)'), [null, null, null, null, null]);
    choose(studio, 'bright', 'Residue size');
    const b = studio.run('events().map(e => e.bright)');
    assert.equal(b[0], 0);
    assert.equal(b[4], 1);
    assert.deepEqual([...b].sort((x, y) => x - y), b);
    const centres = studio.run(`Object.values(tones).map(t => [undefined, 0, .5, 1].map(b => {
        const h = overtones(t.slice(2), b);
        return h.reduce((s, x, i) => s + x * (i + 1), 0) / h.reduce((s, x) => s + x, 0)
    }))`);
    for (const [, dull, middle, bright] of centres) assert.ok(dull < middle && middle < bright);
    assert.deepEqual(studio.run('overtones([1, .5, .2])'), [1, .5, .2])
});

test('charged residues can be accented, and only those get louder', () => {
    const studio = loaded('>a\nDEKRA', 'Protein'),
        before = studio.run('events().map(e => e.v)');
    choose(studio, 'charge', 'Louder');
    const after = studio.run('events().map(e => e.v)');
    [0, 1, 2, 3].forEach(i => assert.ok(after[i] > before[i] * 1.2));
    assert.equal(after[4], before[4])
});

test('with purines and pyrimidines apart, every transition is a smaller step than any transversion, in every palette', () => {
    for (const [type, seq] of [['DNA', 'ACGT'], ['RNA', 'ACGU']]) {
        const studio = loaded('>a\n' + seq, type);
        choose(studio, 'mapBy', 'Purines and pyrimidines');
        for (const scale of studio.run('Object.keys(scales)')) {
            choose(studio, 'scale', scale);
            const step = ([a, b]) => studio.run(`Math.abs(map['${a}'] - map['${b.replace('T', type === 'RNA' ? 'U' : 'T')}'])`);
            assert.ok(Math.max(...TRANSITIONS.map(step)) < Math.min(...TRANSVERSIONS.map(step)), scale);
            assert.equal(studio.run('noteFit().right'), 8)
        }
    }
});

test('loading another kind of sequence returns to a mapping that suits it', () => {
    const studio = openStudio();
    studio.run('(pick(0), 1)');
    choose(studio, 'mapBy', 'Water affinity');
    studio.run('(pick(2), 1)');
    assert.equal(studio.$('mapBy').value, 'Alphabetical');
    assert.deepEqual(studio.run('map'), openStudio({ url: '?lib=2' }).run('map'))
});

test('codons translate with the standard code: the stored ACTB DNA gives the stored ACTB protein', () => {
    const { run } = openStudio(),
        [dna, protein] = run("[1, 0].map(mode => { openPair(ensCache[mode ? 'ACTB DNA' : 'ACTB protein'], mode, 'x'); return rows[0].seq.replace(/[-.*]/g, '') })"),
        aa = run(`SS.codons(${JSON.stringify(dna)}, 0).map(c => c.aa).join('')`);
    assert.equal(aa.replace(/\*$/, ''), protein);
    const all = run("Array.from('TCAG').flatMap(a => Array.from('TCAG').flatMap(b => Array.from('TCAG').map(c => SS.codons(a + b + c, 0)[0].aa)))");
    assert.equal(all.length, 64);
    assert.equal(all.filter(x => x === '*').length, 3);
    assert.equal(new Set(all).size, 21)
});

test('codons read through gaps, in the chosen frame, and unknown bases have no amino acid', () => {
    const { run } = openStudio();
    assert.deepEqual(run("SS.codons('A-TGNCCTGA', 0).map(c => [c.i, c.aa])"), [[0, 'M'], [4, null], [7, '*']]);
    assert.deepEqual(run("SS.codons('CAUGG', 1).map(c => [c.i, c.codon, c.aa])"), [[1, 'ATG', 'M']]);
    assert.deepEqual(run("SS.codons('AT', 0)"), [])
});

test('a silent mutation sounds the same as codons, a changed amino acid does not', () => {
    const studio = loaded('>ref\nCTTGAA\n>silent\nCTCGAA\n>changed\nCCTGAA', 'DNA');
    choose(studio, 'mode', 'Codons');
    const heard = studio.run('events().map(e => [e.i, e.p])');
    assert.equal(heard.length, 6);
    const at = i => heard.filter(n => n[0] === i).map(n => n[1]);
    assert.equal(at(0)[0], at(0)[1]);
    assert.notEqual(at(0)[0], at(0)[2]);
    assert.equal(new Set(at(3)).size, 1)
});

test('all three reading frames can sound at once, left, center and right, and a stop codon clicks', () => {
    const studio = loaded('>a\nATGTAACCC', 'DNA');
    choose(studio, 'mode', 'Codons');
    assert.deepEqual(studio.run("events().map(e => [e.i, e.sound === 'Drums', e.src])"), [[0, false, 'Codon M'], [3, true, 'Stop codon'], [6, false, 'Codon P']]);
    choose(studio, 'frame', 'All three');
    const pans = studio.run('events().map(e => [e.i % 3, e.pan])');
    assert.equal(pans.length, 7);
    for (const [frame, pan] of pans) near(pan, [-.8, 0, .8][frame], 1e-9)
});

test('helix stability: strand-symmetric, GC steps strongest, and higher notes mean stronger steps', () => {
    const { run } = openStudio(),
        comp = { A: 'T', C: 'G', G: 'C', T: 'A' };
    for (const type of ['DNA', 'RNA']) {
        const e = Object.fromEntries('ACGT'.split('').flatMap(a => 'ACGT'.split('').map(b => [a + b, run(`SS.stackEnergy('${a}${b}', '${type}')`)])));
        for (const [pair, v] of Object.entries(e)) {
            assert.ok(v < 0);
            assert.equal(e[comp[pair[1]] + comp[pair[0]]], v)
        }
        assert.equal(Math.min(...Object.values(e)), e.GC);
        assert.ok(['AA', 'AT', 'TA'].every(p => ['GG', 'GC', 'CG'].every(q => e[q] < e[p])))
    }
    const studio = loaded('>a\nTA-GC', 'DNA');
    choose(studio, 'mode', 'Helix stability');
    const notes = studio.run('events().map(e => [e.i, e.p])');
    assert.deepEqual(notes.map(n => n[0]), [0, 1, 3]);
    assert.equal(notes[0][1], 48);
    assert.equal(notes[2][1], 72)
});

test('nucleotide modes give way to Direct when a protein is loaded', () => {
    const studio = loaded('>a\nATGTAA', 'DNA');
    choose(studio, 'mode', 'Codons');
    studio.run("($('type').value = 'Protein', load('>p\\nMKV', 'p'), 1)");
    assert.equal(studio.$('mode').value, 'Direct');
    assert.equal(studio.run('events().length'), 3)
});

test('the mapping choice travels in share links', () => {
    const studio = openStudio();
    studio.run("(pick(0), setView('science'), 1)");
    choose(studio, 'mapBy', 'Water affinity');
    choose(studio, 'bright', 'Residue size');
    const link = studio.run('SS.encodeSettings(collectState())'),
        other = openStudio({ url: '#s=' + link });
    assert.deepEqual(other.run("[val('mapBy'), val('bright'), map]"), studio.run("[val('mapBy'), val('bright'), map]"))
});

test('the other scoring schemes hold the published values', () => {
    const { run } = openStudio(),
        like = (scheme, pair) => run(`SS.alikeness('${scheme}', '${pair[0]}', '${pair[1]}')`),
        names = run('Object.keys(SS.FIT_SCHEMES)');
    assert.equal(names[0], 'BLOSUM62');
    assert.ok(names.length >= 10);
    for (const name of names)
        for (const a of AMINO) for (const b of AMINO) if (a !== b) {
            const x = like(name, a + b);
            assert.ok(Number.isFinite(x), name + a + b);
            assert.equal(x, like(name, b + a))
        }
    assert.deepEqual([like('BLOSUM45', 'WY'), like('BLOSUM80', 'IV'), like('PAM250', 'FY'), like('PAM250', 'WC'), like('PAM30', 'WG')], [3, 4, 7, -8, -15]);
    // Distances count the other way. Grantham set the mean of all pairs to 100.
    assert.deepEqual([like('Grantham distance', 'IL'), like('Grantham distance', 'CW')], [-5, -215]);
    let sum = 0;
    for (let i = 0; i < 20; i++) for (let j = 0; j < i; j++) sum -= like('Grantham distance', AMINO[i] + AMINO[j]);
    near(sum / 190, 100, .6);
    near(like('Miyata distance', 'IL'), -.14, 1e-9);
    near(like('Water affinity', 'IR'), -9, 1e-9);
    near(like('Residue size', 'GW'), -(227.8 - 60.1), 1e-9);
    // M (ATG) to I (ATT) is one base, M to Y (TAT) three.
    assert.deepEqual([like('Genetic code', 'MI'), like('Genetic code', 'MY'), like('Genetic code', 'WM')], [-1, -3, -2])
});

test('the fit score follows the scheme, the distance and the kind of correlation', () => {
    const { run } = openStudio();
    run('(pick(0), 1)');
    const fit = options => run(`SS.proteinFit(notesFor(SS.NOTE_ORDERS.Protein['Water affinity']), { shuffles: 99, ...${JSON.stringify(options)} })`);
    near(fit({}).fit, .531, .001);
    assert.deepEqual(fit({ scheme: 'BLOSUM62' }), fit({}));
    // Notes in the order of water affinity fit water affinity best of all.
    const all = run("Object.keys(SS.FIT_SCHEMES)").map(scheme => [scheme, fit({ scheme }).fit]).sort((a, b) => b[1] - a[1]);
    assert.equal(all[0][0], 'Water affinity');
    assert.ok(all[0][1] > .8);
    // An octave up changes the pitch, but not the name of the note.
    const lift = options => run(`(m => SS.proteinFit({ ...m, A: m.A + 12, K: m.K + 24 }, { shuffles: 0, ...${JSON.stringify(options)} }).fit)(notesFor(SS.NOTE_ORDERS.Protein['Water affinity']))`);
    assert.equal(lift({ sound: 'name' }), fit({ sound: 'name' }).fit);
    assert.notEqual(lift({}), fit({}).fit);
    assert.equal(fit({ sound: 'fifths' }).fit, run("SS.proteinFit(notesFor(SS.NOTE_ORDERS.Protein['Water affinity']), { shuffles: 0, circle: true }).fit"));
    assert.notEqual(fit({ linear: true }).fit, fit({}).fit);
    // Letters that sit exactly on a scheme score 1.
    near(run("SS.proteinFit(Object.fromEntries(Array.from('IVLFCMAGTSWYPHEKR', x => [x, 60 + SS.hydropathy(x)])), { shuffles: 0, scheme: 'Water affinity', linear: true }).fit"), 1, 1e-9)
});

test('for bases the score can go by mutation, by pairing or by amino and keto', () => {
    const { run } = openStudio(),
        right = scheme => run(`SS.nucleotideFit({ A: 60, G: 61, C: 70, T: 71 }, ${JSON.stringify(scheme)}).right`);
    assert.deepEqual(run('Object.keys(SS.BASE_SCHEMES)'), ['Transitions and transversions', 'Base pairs', 'Amino and keto']);
    assert.equal(right('Transitions and transversions'), 8);
    assert.equal(right(undefined), 8);
    assert.equal(right('Base pairs'), 2)
});

test('the choice of scheme is in the note map section, stays with the session and guides the search for notes', () => {
    const { run, $ } = openStudio();
    run("(pick(0), setView('music'), tab(5), 1)");
    assert.match($('fit').innerHTML, /BLOSUM62/);
    run("($('fitBy').value = 'Grantham distance', refresh(), 1)");
    assert.match($('fit').textContent, /Grantham/);
    assert.equal(run('noteFit().fit'), run("SS.proteinFit(map, { scheme: 'Grantham distance', size: sizeHeard() }).fit"));
    assert.equal(run('pitchFit(map)'), run("SS.proteinFit(map, { scheme: 'Grantham distance', shuffles: 0 }).fit"));
    assert.equal(JSON.parse(run('sessionText()')).settings.fitBy, 'Grantham distance');
    assert.equal($('fitBases').parentElement.hidden, true);
    run("($('type').value = 'DNA', load('>a\\nACGTACGT'), 1)");
    assert.deepEqual([$('fitBy').parentElement.hidden, $('fitBases').parentElement.hidden], [true, false]);
    run("($('fitBases').value = 'Base pairs', refresh(), 1)");
    assert.match($('fit').textContent, /of 8/)
});
