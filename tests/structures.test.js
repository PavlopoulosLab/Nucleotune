// Protein structures in the Studio: loading, sound, sessions and the panel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const NAMES = { A: 'ALA', G: 'GLY', S: 'SER', K: 'LYS', V: 'VAL', L: 'LEU', D: 'ASP', T: 'THR', P: 'PRO', N: 'ASN', H: 'HIS', F: 'PHE', E: 'GLU' };
// Alpha carbons along a helix. `push` moves single residues away from it.
const pdb = (seq, chain = 'A', push = {}) => Array.from(seq).map((aa, i) => 'ATOM      1  CA  ' + NAMES[aa] + ' ' + chain + String(i + 1).padStart(4) + '    ' + [5 * Math.cos(i * 1.7) + (push[i] ?? 0), 5 * Math.sin(i * 1.7), 1.5 * i].map(v => v.toFixed(3).padStart(8)).join('') + '  1.00 10.00           C').join('\n');
const ONE = 'GSKAVLDTPNHFEKLSAVGGKDLTPSANVLHEFKDSG',
    TWO = ONE.replace('LDT', 'LET').replace('ANV', 'AEV').replace('GKD', 'GSD').replace('PNH', 'PSH'),
    align = `$('type').value = 'Protein'; load('>one\\n${ONE}\\n>two\\n${TWO}\\n>three\\n${'ACDEFGHIKLMNPQRSTVWYACDEFGHIKLMNPQRST'}'); preset(13); setView('science');`,
    add = (list = [['one.pdb', pdb(ONE)], ['two.pdb', pdb(TWO, 'B', { 20: 9 })]]) => `addStructures(${JSON.stringify(list.map(([name, text]) => ({ name, text })))});`;
const open = (extra = '') => {
    const page = openStudio({ url: '?demo=1' });
    page.run(align + add() + extra + ';1');
    return page
};

test('structures go to the rows they belong to, whatever the order of the files', () => {
    const { run, $ } = openStudio();
    run(align + add([['two.pdb', pdb(TWO, 'B')], ['one.pdb', pdb(ONE)]]) + '1');
    assert.deepEqual(run('shapes.map(s => s && [s.name, s.chain])'), [['one.pdb', 'A'], ['two.pdb', 'B'], null]);
    assert.match($('shapeMsg').textContent, /2 of 3 rows/)
});

test('a file that fits no row changes nothing and says so', () => {
    const { run, $ } = open();
    const before = run('shapes');
    run(add([['odd.pdb', pdb('HHHHPPPPHHHHPPPPHHHHPPPP')]]) + '1');
    assert.deepEqual(run('shapes'), before);
    assert.match($('shapeMsg').textContent, /odd\.pdb/);
    run("addStructures([{ name: 'bad.pdb', text: 'nothing here' }]); 1");
    assert.match($('shapeMsg').textContent, /bad\.pdb.*No protein coordinates/)
});

test('a structure with no alignment can bring its own sequence', () => {
    const { run, $ } = openStudio();
    run(add([['one.pdb', pdb(ONE)]]) + '1');
    assert.equal($('shapeLoad').hidden, false);
    run("$('shapeLoad').click(); 1");
    assert.deepEqual(run('[rows.length, rows[0].seq, shapes[0].name, kind]'), [1, ONE, 'one.pdb', 'Protein'])
});

test('exposure and distance change nothing until they are chosen', () => {
    const page = openStudio();
    page.run(align + '1');
    const before = page.run('events()');
    page.run(add() + 'refresh(); 1');
    assert.deepEqual(page.run('events()'), before)
});

test('distance is heard as roughness, in full from the chosen limit', () => {
    const { run } = open("$('shapeRough').value = 'Distance from reference'; $('shapeFar').value = 5; refresh()");
    const at = i => run(`plan[${i}].a.map(e => [e.src, e.rough ?? 0])`);
    assert.deepEqual(at(20).find(x => x[0] === 'Row 2'), ['Row 2', 1]);
    assert.equal(at(20).find(x => x[0] === 'Row 1')[1], 0);
    assert.ok(at(3).find(x => x[0] === 'Row 2')[1] < .3);
    assert.equal(at(20).find(x => x[0] === 'Row 3')[1], 0, 'a row without a structure stays plain')
});

test('exposure is heard as loudness: a buried residue is quieter, never silent', () => {
    const { run } = open();
    run("shapes = shapes.map((s, j) => j ? s : { ...s, exposure: s.exposure.map((x, i) => i === 4 ? 0 : i === 5 ? 1 : i === 6 ? null : x) }); refresh(); 1");
    const loud = () => run("[4, 5, 6].map(i => plan[i].a.find(e => e.src === 'Row 1').v)"),
        plain = loud();
    run("$('shapeLoud').value = 'Exposure'; refresh(); 1");
    const now = loud();
    assert.ok(now[0] > 0 && now[0] < plain[0] * .2);
    assert.equal(now[1], plain[1]);
    assert.equal(now[2], plain[2], 'a residue missing from the structure is left as it was')
});

test('when roughness follows the structure, uncertain letters do not add their own', () => {
    const { run } = openStudio();
    run(`$('type').value = 'Protein'; load('>one\\n${ONE.replace('KAV', 'KXV')}'); preset(13); setView('science');` + add([['one.pdb', pdb(ONE)]]) + '1');
    assert.ok(run('plan[3].a[0].rough') > 0);
    run("$('shapeRough').value = 'Distance from reference'; refresh(); 1");
    assert.equal(run('plan[3].a[0].rough ?? 0'), 0)
});

test('choosing another reference measures the distances again', () => {
    const { run } = open();
    assert.equal(run('shapeData().distance[0][20]'), 0);
    run("$('ref').value = 1; $('ref').onchange(); 1");
    assert.ok(run('shapeData().distance[0][20]') > 5);
    assert.equal(run('shapeData().distance[1][20]'), 0);
    run("$('ref').value = 2; $('ref').onchange(); 1");
    assert.equal(run('shapeData().distance[0][20]'), null)
});

test('sessions and undo keep structures, new sequences drop them, and links never carry them', () => {
    const { run } = open("$('shapeLoud').value = 'Exposure'; refresh(); remember()");
    const kept = run('shapes'),
        text = run('sessionText()');
    assert.doesNotMatch(run('JSON.stringify(collectState())'), /one\.pdb/);
    run('pick(0); remember(); 1');
    assert.deepEqual(run('shapes.filter(Boolean)'), []);
    run('undo(); 1');
    assert.deepEqual(run('shapes'), kept);
    const other = openStudio();
    other.run('openSession(' + JSON.stringify(text) + ')');
    assert.deepEqual(other.run('shapes'), kept);
    assert.equal(other.run("val('shapeLoud')"), 'Exposure');
    const broken = JSON.parse(text);
    broken.shapes[0].ca[0] = ['<b>', 1, 2];
    other.run('openSession(' + JSON.stringify(JSON.stringify(broken)) + ')');
    assert.equal(other.run('shapes[0]'), null)
});

test('the panel names structures safely and lists what was measured', () => {
    const { run, $ } = openStudio();
    run(align + add([['<img src=x>.pdb', pdb(ONE)], ['two.pdb', pdb(TWO, 'B', { 20: 9 })]]) + 'showStructure();tab(10);1');
    assert.equal(run("document.querySelectorAll('img').filter(i => i.attrs.src === 'x').length"), 0);
    assert.match($('shapeTable').textContent, /two\.pdb/);
    assert.match($('shapeTable').textContent, /21/);
    run('seek(20); 1');
    assert.match($('shapeNow').textContent, /Column 21/);
    assert.match($('shapeNow').textContent, /two/)
});

test('the ready-made ways to listen choose Direct mode and one mapping', () => {
    const { run } = open('tab(10)');
    run("$('hearDistance').click(); 1");
    assert.deepEqual(run("[val('mode'), val('shapeLoud'), val('shapeRough'), val('shapeColor')]"), ['Direct', 'Nothing', 'Distance from reference', 'Distance from reference']);
    run("$('hearExposure').click(); 1");
    assert.deepEqual(run("[val('mode'), val('shapeLoud'), val('shapeRough'), val('shapeColor')]"), ['Direct', 'Exposure', 'Nothing', 'Exposure']);
    assert.equal(run("usedParameters().Notes['Loudness follows']"), 'Exposure')
});

test('structure values can be saved as a table', () => {
    const { run, downloads } = open('tab(10)');
    run("$('shapeCsv').click(); 1");
    const lines = downloads.at(-1).text.split('\r\n');
    assert.match(lines[0], /exposure.*distance/);
    assert.equal(lines.filter(l => l.includes('two')).length, TWO.length)
});

test('codes are told apart before anything is requested', () => {
    const { run } = openStudio();
    assert.deepEqual(run("structureCodes('1a3n, 3HRW;P69905 1a3n')"), ['1A3N', '3HRW', 'P69905']);
    assert.throws(() => run("structureCodes('../etc')"));
    assert.throws(() => run("structureCodes('" + Array.from({ length: 13 }, (_, i) => '1AA' + 'ABCDEFGHIJKLM'[i]).join(' ') + "')"))
});

/* the Structure tab */
const inTab = (extra = '') => {
    const page = openStudio({ url: '?view=science' });
    // A helix of twenty residues, and the same one shifted.
    page.run("(helix = d => ({ name: 'x', chain: 'A', identity: 1, exposure: Array(20).fill(.5), ca: Array.from({ length: 20 }, (_, i) => [2.3 * Math.cos(i * 1.745) + d * (i > 12), 2.3 * Math.sin(i * 1.745), 1.5 * i]), trust: Array(20).fill(20), plddt: false, atoms: '' }), $('type').value = 'Protein', load('>one\\nMKTAYIAKQRQISFVKSHFS\\n>two\\nMKTAYLAKQRQISFVRSHFS\\n>three\\nMQTAYIAKERQISFVKSHFS'), 1)");
    page.run("(shapes = [helix(0), helix(3), null], refresh(), $('showStructure').onclick(), 1)");
    page.run(extra + ';1');
    return page
};

test('the structure has a tab of its own, for the scientist only', () => {
    const { $, run } = inTab();
    assert.deepEqual([$('structure').hidden, $('shapeStage').hidden, run('shapesShown()')], [false, false, true]);
    run("(setView('music'), 1)");
    assert.equal($('structure').hidden, true);
    run("(setView('science'), 1)");
    assert.equal($('structure').hidden, false)
});

test('files and codes are asked for in the tab, and the section under Analyze leads there', () => {
    const { $, run } = openStudio({ url: '?lib=0&view=science' });
    run('(tab(10), 1)');
    assert.equal($('shapeNeeds').hidden, false);
    $('shapeGo').click();
    assert.equal(run('document.body.dataset.show'), 'structure');
    assert.equal($('shapeAdd').open, true);
    for (const id of ['shapeFiles', 'shapeIds', 'shapeGet']) assert.ok(run(`$('structure').contains($('${id}'))`), id)
});

test('one structure or all of them can be shown, and a row without one is not offered', () => {
    const { $, run } = inTab();
    assert.deepEqual(run("Array.from($('shapeWhich').options, o => o.value)"), ['all', '0', '1']);
    assert.deepEqual(run('drawnChains().map(c => c.j)'), [0, 1]);
    run("($('shapeWhich').value = '1', 1)");
    assert.deepEqual(run('drawnChains().map(c => c.j)'), [1]);
    // It is a matter of this alignment, so it does not go into shared settings.
    assert.equal(run("'shapeWhich' in controls()"), false)
});

test('every way of coloring gives each residue a color', () => {
    const { run } = inTab();
    for (const color of run('SHAPE_COLORS')) {
        const colors = run(`($('shapeColor').value = ${JSON.stringify(color)}, residueColors(1))`);
        assert.equal(colors.length, 20, color);
        for (const c of colors) assert.ok(c.length === 3 && c.every(v => v >= 0 && v <= 255), color)
    }
    // Column 6 differs between the rows, column 5 does not.
    const colors = run("($('shapeColor').value = 'Conservation', residueColors(0))");
    assert.notDeepEqual(colors[5], colors[4]);
    assert.deepEqual(colors[4], colors[3])
});

test('putty is thicker where the structures part, and with one structure where it is less sure', () => {
    const { run } = inTab("$('shapeFit').value = 'As in the files'; $('shapeFit').onchange?.()");
    const thick = run('puttyOf(0)');
    assert.equal(thick.length, 20);
    assert.ok(Math.min(...thick.slice(13)) > Math.max(...thick.slice(0, 12)), thick.join());
    const alone = run('(shapes = [helix(0), null, null], shapes[0].trust[3] = 60, refresh(), puttyOf(0))');
    assert.ok(alone[3] > alone[4])
});

test('a project saved before atoms were kept still draws every style', () => {
    const { run } = inTab();
    for (const style of ['Ribbon', 'Tube', 'Balls and sticks', 'Atoms', 'Surface']) assert.ok(run(`solidOf(shapes[0], '${style}').index.length`) > 0, style);
    assert.equal(run("solidOf(shapes[0], 'spots').length"), 20)
});

test('the picture moves with the hand while the camera waits', () => {
    const { $, run } = inTab();
    const key = (key, shiftKey = false) => $('shape3d').onkeydown({ key, shiftKey, preventDefault() {}, stopPropagation() {} });
    const before = run('JSON.stringify(turned)');
    key('ArrowLeft');
    assert.notEqual(run('JSON.stringify(turned)'), before);
    key('ArrowRight', true);
    assert.notDeepEqual(run('slid'), [0, 0]);
    key('+');
    assert.ok(run('zoomed') > 1);
    assert.ok(run('waitUntil') > 0);
    $('shapeReset').click();
    assert.deepEqual([run('slid'), run('zoomed')], [[0, 0], 1])
});
