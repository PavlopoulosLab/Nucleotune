// Repairs that needed several of the repaired parts together.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStudio, read } from './helpers/studio.js';

test('looking at a linked example in both views leaves the kept work alone', () => {
    const first = openStudio();
    first.run("$('type').value = 'DNA'; load('>mine\\nACGTACGGTT', 'My data'); refresh(); remember(); 1");
    first.$('keepWork').checked = true;
    first.$('keepWork').onchange();
    first.fire('pagehide');
    const linked = openStudio({ localStorage: first.localStorage, url: '?lib=0&style=3' });
    linked.run("setView('science'); remember(); setView('music'); remember(); saveWork(); 1");
    assert.match(linked.run('label'), /^Alpha globins/);
    assert.equal(openStudio({ localStorage: linked.localStorage }).run('label'), 'My data');
    // A change of the example itself is the visitor's work.
    linked.run("$('tempo').value = 151; refresh(); remember(); saveWork(); 1");
    assert.match(openStudio({ localStorage: linked.localStorage }).run('label'), /^Alpha globins/)
});

test('a column of unknown residues is neither loud nor scored', () => {
    const { run, $ } = openStudio();
    run("$('type').value = 'Protein'; load('>a\\nMX\\n>b\\nMX', 'x'); preset(13); $('consLoud').value = 'Conservation'; refresh(); 1");
    assert.deepEqual(run('cols.map(agreement).map(x => +x.toFixed(2))'), [1, .12]);
    run('seek(1); 1');
    assert.match($('info').textContent, /no conservation score/);
    run('seek(0); 1');
    assert.match($('info').textContent, /conservation \d+ of 11/)
});

test('every sound path is ended with its waves', () => {
    for (const file of ['js/features/tree.js', 'js/features/editor.js', 'js/studio/research.js'])
        assert.doesNotMatch(read(file), /vol\.disconnect/, file)
});

test('the musician\'s Mute built-in sound does not silence the scientist view', () => {
    assert.match(read('js/features/midi.js'), /view === 'music' && \$\('midiOnly'\)\.checked/)
});

test('letters under the columns outside the range stay readable', () => {
    assert.match(read('js/features/summary.js'), /legible\(P\.bg, P\.bg, READ\)/)
});

test('Help, tooltips and pages say where things are now', () => {
    const { SS_DOCS } = openStudio().run('({ SS_DOCS })'),
        manual = SS_DOCS.map(d => d.html).join('\n'),
        tips = read('js/data/tips.js'),
        page = read('help.html');
    for (const gone of ['Export panel then says', 'RNA JSON', 'downloaded HTML', 'Human and Swing', 'Under Find, choose', 'imported variants, low']) assert.doesNotMatch(manual, new RegExp(gone), gone);
    assert.doesNotMatch(tips, /turning points|set under Effects\./);
    assert.match(page, /Keep my work in this browser<\/b> in the Data tab, under Projects, in Sessions and sharing/);
    assert.doesNotMatch(page, /Open Compare and/);
    // The addresses the page may reach are the ones the README counts: four for sequences, two for structures, and
    // Arena3D, which receives the motif network.
    assert.match(read('README.md'), /the four sequence databases, two structure databases, Arena3D and the NCBI BLAST form/);
    assert.equal(read('studio.html').match(/connect-src ([^;]*)/)[1].match(/https:/g).length, 7)
});
