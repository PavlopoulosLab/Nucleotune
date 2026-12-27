'use strict';
// Loads microRNAs by name. The names come with the app, so nothing is sent anywhere.
const MIRNA_MOST = 64;
let mirnaFound = [];

const mirbase = () => SS.MIRBASE ? Promise.resolve() : new Promise((done, failed) => {
    const script = document.createElement('script');
    script.src = 'js/data/mirbase.js';
    script.onload = done;
    script.onerror = () => failed(Error('The microRNA list could not be loaded. Try again.'));
    document.head.append(script)
});

function loadMirnas(list, note = '') {
    const some = list.slice(0, MIRNA_MOST),
        // All of one species: its name tells more than a number.
        kinds = new Set(some.map(x => x.species)),
        title = some.length === 1 ? some[0].name + ' · ' + some[0].species + ' · ' + some[0].id : some.length + ' microRNAs · ' + (kinds.size === 1 ? some[0].species : kinds.size + ' species');
    $('type').value = 'RNA';
    load(some.map(x => '>' + x.name + ' ' + x.id + '\n' + x.seq).join('\n'), 'miRBase · ' + title);
    preset(0);
    $('remote').textContent = 'Loaded ' + (some.length === 1 ? some[0].name : some.length + ' microRNAs, lined up at the 5′ end') + '.' + (list.length > some.length ? ' These are the first ' + some.length + ' of ' + list.length + '.' : '') + note;
    tell('Loaded · Press Play')
}

async function getMirna(text) {
    const previous = rows;
    $('remote').textContent = 'Looking…';
    try {
        await mirbase()
    } catch (e) {
        return $('remote').textContent = e.message
    }
    if (rows !== previous) return $('remote').textContent = 'Another example is active.';
    const { found, missing } = SS.findMirna(text, SS.MIRBASE),
        note = missing.length ? ' No microRNA has the name ' + missing.slice(0, 5).join(', ').slice(0, 120) + '.' : '';
    if (!found.length) return $('remote').textContent = (note.trim() || 'Type a name.') + ' Examples: hsa-miR-21-5p, hsa-let-7, miR-155-5p or MIMAT0000076.';
    // The two arms of a hairpin are different molecules. Lined up together, their columns would mean nothing.
    const arms = Map.groupBy(found, x => SS.mirnaArm(x.name)),
        named = found.length <= text.split(/[\s,;]+/).filter(Boolean).length;
    if (named && found.length === 1) return loadMirnas(found, note);
    mirnaFound = found;
    // More than one: a window to choose from. The largest arm is ticked, since the two arms are different molecules.
    const largest = [...arms].sort((a, b) => b[1].length - a[1].length)[0][0];
    $('remote').textContent = 'Found ' + found.length + '. Choose which to import.' + note;
    const answer = await pickFrom({
        title: 'microRNAs found in miRBase',
        intro: found.length + ' match "' + text.trim().slice(0, 60) + '". Choose the ones to import.' + (found.length > MIRNA_MOST ? ' At most ' + MIRNA_MOST + ' are imported.' : ''),
        note: arms.size > 1 ? 'The 5p and 3p arms of a microRNA are different sequences: lined up together, their columns mean little.' : '',
        columns: ['Name', 'Accession', 'Species', 'Arm', 'Letters'],
        items: found.map(x => [x.name, x.id, x.species, SS.mirnaArm(x.name) || '·', x.seq.length]),
        checked: found.flatMap((x, i) => named || SS.mirnaArm(x.name) === largest ? [i] : []),
        actions: [{ label: 'Import and play', value: 'play', primary: true }, { label: 'Import', value: 'load' }]
    });
    if (!answer?.picked.length) return void ($('remote').textContent = 'Nothing imported.');
    if (rows !== previous) return void ($('remote').textContent = 'Another example is active.');
    loadMirnas(answer.picked.map(i => found[i]), note);
    if (answer.action === 'play') play()
}

function mirnaArm(arm) {
    loadMirnas(mirnaFound.filter(x => (SS.mirnaArm(x.name) || 'none') === arm))
}
ACTIONS.mirnaArm = mirnaArm;
