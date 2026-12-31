'use strict';
// What is the same in all four workspaces: the export menu, the search for tools and the menu of listening modes.

/* Export: a menu over the panel. The workspace stays, and so does the sound it plays, which is the sound that is saved. */
$('exportTop').onclick = () => {
    const open = !exporting || folded;
    // Opening the panel draws it again, which leaves Export.
    foldPanel(false);
    exporting = open;
    roomForPanel();
    showParts();
    foldSections();
    showExport();
    $('panes').scrollTop = 0
};
$('exportBack').onclick = () => $('exportTop').onclick();
function showExport() {
    $('paneTitle').textContent = exporting ? 'Export' : VIEW_NAMES[view];
    $('paneSays').textContent = exporting ? 'Save and share' : VIEW_SAYS[view];
    $('exportHead').hidden = !exporting;
    $('exportTop').setAttribute('aria-pressed', String(exporting));
    $('exportBack').textContent = 'Back to ' + VIEW_NAMES[view];
    if (exporting) $('exportSays').textContent = 'Sound, notes and tables are saved as you hear them in ' + VIEW_NAMES[view] + ': ' + listeningName() + ', columns ' + (A + 1) + ' to ' + (B + 1) + '.';
    // The rail is filled when the panel folds, too. While the page starts, its script may not be there yet.
    if (folded) globalThis.fillRail?.()
}
const showPartsBeforeExport = showParts;
showParts = function() {
    showPartsBeforeExport();
    showExport()
};

/* The session: saved, loaded and shared from the header and from the top of Export. Data keeps the rest, under Projects. */
$('saveTop').onclick = $('exportSession').onclick = () => $('project').onclick();
$('shareTop').onclick = $('exportShare').onclick = () => $('share').onclick();
$('loadTop').onchange = $('exportLoad').onchange = function() {
    return $('restore').onchange.call(this)
};
$('projectsTop').onclick = () => tab(32, true);
function showSession(open) {
    $('sessionMenu').hidden = !open;
    $('sessionOpen').setAttribute('aria-expanded', String(open))
}
$('sessionOpen').onclick = () => showSession($('sessionMenu').hidden);
document.addEventListener('click', e => {
    if (!e.target.closest?.('#sessionOpen, #sessionMenu label, #sessionMenu input')) showSession(false)
});
$('loadTop').addEventListener('change', () => showSession(false));
window.addEventListener('keydown', e => {
    if (e.key === 'Escape') showSession(false)
});

/* The listening modes, by what they are about. Each says when it can be used, and `why` when it cannot. */
const needsProtein = () => kind === 'Protein' ? '' : 'needs protein sequences',
    needsBases = () => kind === 'Protein' ? 'needs DNA or RNA' : '',
    needsRows = () => rows.length > 1 ? '' : 'needs two rows or more',
    // A profile is one row, but its columns hold many letters.
    needsColumns = () => profile ? '' : needsRows(),
    inScience = () => soundOf(view) === 'science' ? '' : 'in Biology and Analysis',
    needsShape = () => !shapes.some(Boolean) ? 'needs a protein structure' : inScience(),
    needsTree = () => rows.length > 2 ? '' : 'needs three rows or more',
    asMode = (mode, why = () => '') => ({ mode, why, on: () => val('mode') === mode }),
    asButton = (id, why, on) => ({ button: id, why, on }),
    direct = () => val('mode') === 'Direct',
    LISTENING = {
        Sequence: { Direct: asMode('Direct'), Consensus: asMode('Consensus', needsColumns), Differences: asMode('Differences', needsRows), Codons: asMode('Codons', needsBases), 'Helix stability': asMode('Helix stability', needsBases) },
        Conservation: { Entropy: asMode('Entropy', needsColumns), 'Sequence logo': asMode('Sequence logo', needsColumns), 'Alignment entropy': asMode(bioModes[3], needsColumns) },
        Properties: {
            Hydrophobicity: asMode(bioModes[0], needsProtein), 'Four groups': asMode(bioModes[1], needsProtein), 'Group timbres': asMode(bioModes[2], needsProtein), 'Simultaneous rows': asMode(bioModes[4], needsProtein),
            'Custom values': { go: () => tab(pages.indexOf('Your own values'), true), why: () => ownTracks.length ? '' : 'add them under Your own values', on: () => direct() && ownTracks.length > 0 && ['Pitch', 'Loud', 'Long', 'Voice', 'Pan', 'Rough'].some(ownChosen) }
        },
        Structure: {
            Exposure: asButton('hearExposure', needsShape, () => direct() && val('shapeLoud') === 'Exposure'),
            'Structural deviation': asButton('hearDistance', needsShape, () => direct() && val('shapeRough') === 'Distance from reference'),
            'B-factor': asButton('hearTrust', () => needsShape() || (shapes.some(s => s && !s.plddt) ? '' : 'needs a structure from an experiment'), () => direct() && val('shapeRough') === 'B-factor'),
            'Low pLDDT': asButton('hearModel', () => needsShape() || (shapes.some(s => s?.plddt) ? '' : 'needs a predicted model'), () => direct() && val('shapeRough') === 'Low pLDDT')
        },
        Evolution: { 'Imported SNVs': asMode('Imported SNVs', () => cols.some(c => c.v.length) ? '' : 'needs variants'), 'Tree, played once': asButton('treeHear', needsTree, () => false), 'Branch left, others right': asButton('branchSides', needsTree, () => false) },
        Music: { Arranged: asMode('Arranged') }
    },
    listenings = Object.values(LISTENING).flatMap(Object.entries),
    listeningNow = () => listenings.find(([, x]) => !x.mode && x.on()) ?? listenings.find(([, x]) => x.on()) ?? listenings[0];
// What an option is called where something is changed about it.
function listeningName() {
    return listeningNow()[0]
}
let listenSeen = '';
function showListening() {
    const now = cols.length ? listenings.map(([, x]) => x.why()) : listenings.map(() => ''),
        seen = now.join('|');
    if (seen !== listenSeen || !$('listenAs').options.length) {
        listenSeen = seen;
        let k = 0;
        $('listenAs').innerHTML = Object.entries(LISTENING).map(([group, list]) => '<optgroup label="' + group + '">' + Object.keys(list).map(name => {
            const why = now[k++];
            return '<option value="' + esc(name) + '"' + (why ? ' disabled' : '') + '>' + esc(name + (why ? ' (' + why + ')' : '')) + '</option>'
        }).join('') + '</optgroup>').join('')
    }
    $('listenAs').value = listeningName();
    const arranged = val('mode') === 'Arranged',
        altered = !arranged && settingsAltered();
    $('listenKind').textContent = arranged ? 'Musical arrangement' : 'Analytical sonification' + (altered ? ', with musical settings' : '');
    $('listenKind').dataset.kind = arranged ? 'music' : 'science';
    $('listenHome').textContent = 'More under ' + pages[listeningHome()];
    if (exporting) showExport()
}
$('listenAs').onchange = () => {
    const x = listenings.find(([name]) => name === val('listenAs'))[1];
    if (x.why()) return showListening();
    if (x.go) x.go();
    else if (x.button) $(x.button).onclick();
    else {
        // The settings of a structure or an annotation belong to the choice that is left.
        if (soundOf(view) === 'science') putSound(only(SCIENCE_ONLY, SCIENCE_REST));
        $('mode').value = x.mode;
        $('mode').onchange()
    }
    showListening();
    if (!$('codonSettings').hidden || !$('logoSound').hidden) showListenBox(true)
};
function showListenBox(on) {
    $('listenBox').hidden = !on;
    $('listenMore').setAttribute('aria-expanded', String(on));
    drawScore()
}
$('listenMore').onclick = () => showListenBox($('listenBox').hidden);
$('listenBox').append($('soundNote'), $('codonSettings'), $('logoSound'), $('mapFollow'));
$('listenBox').insertAdjacentHTML('beforeend', '<p id="soundWhy" class="hint">Each tab has a sound of its own. Music and Data play the full arrangement, and Biology and Analysis play plain notes from the data. What you choose here stays with this kind of tab.</p><div class="row compact"><button id="listenHome"></button></div>');
// The section that holds the rest of the settings of the mode in use.
const listeningHome = () => val('mode') === 'Arranged' ? 11 : bioID() >= 0 ? 8 : inLogo() ? 42 : ['Exposure', 'Structural deviation', 'B-factor', 'Low pLDDT'].includes(listeningName()) ? 10 : listeningName() === 'Custom values' ? 37 : 5;
$('listenHome').onclick = () => tab(listeningHome(), true);
const refreshBeforeListening = refresh;
refresh = function() {
    refreshBeforeListening();
    showListening()
};
const viewBeforeListening = setView;
setView = function(...args) {
    viewBeforeListening(...args);
    showListening()
};

/* Advanced options: the controls that are rarely needed wait in a fold at the end of their card. */
function advanced(...ids) {
    const boxes = ids.map(id => $(id).closest('label')),
        home = boxes[0].closest('section') ?? boxes[0].closest('.part').children[1],
        fold = document.createElement('details'),
        name = document.createElement('summary'),
        inner = document.createElement('div');
    fold.className = 'advanced';
    name.textContent = 'Advanced options';
    inner.className = 'fields';
    inner.append(...boxes);
    fold.append(name, inner);
    home.append(fold)
}
advanced('density', 'seed', 'form');
advanced('human', 'phrase', 'breath', 'drop', 'random', 'mask', 'custom');
advanced('fxRoom', 'fxEchoTime', 'fxRepeats', 'fxChorus');

/* Search tools: the sections by their names, by what is in them, and by other words people use. */
const OTHER_WORDS = {
        15: 'open load fasta clustal stockholm upload example database uniprot ncbi ensembl pfam mirbase hmm profile matrix pwm jaspar meme transfac', 38: 'align aligner muscle progressive relatives uniref gaps', 16: 'metadata order selection reference mute',
        17: 'filter jump prosite pattern', 32: 'project share link restore recent autosave', 11: 'genre speed bpm', 0: 'harmony chord progression arpeggiator arpeggio motif network', 5: 'mapping pitch gap', 20: 'optimize optimization pareto forecast trade-off',
        14: 'piano roll edit notes', 21: 'music to sequence import midi musicxml melody convert', 34: 'arrangement intro ending chorus verse', 2: 'swing groove', 35: 'variation compare', 41: 'keyboard sustain pedal metronome count-in record live overdub', 36: 'recording overdub take',
        1: 'volume balance pan instruments equalizer solo mute master', 3: 'reverb delay echo chorus equalizer filter', 18: 'conservation entropy landscape consensus', 12: 'domains sites secondary structure gff annotation alphamissense', 19: 'vcf snv mutation', 24: 'motif low complexity repeats',
        42: 'hmm profile information content residue frequencies matrix pwm bits jaspar', 8: 'hydrophobicity charge volume physicochemical', 37: 'custom track numbers table csv', 10: 'pdb mmcif alphafold 3d b factor plddt contact solvent accessibility distance', 4: 'hypothesis permutation segmentation p value null model shuffle',
        40: 'confidence interval bootstrap correction holm fdr seed', 33: 'entropy descriptive abundance codon mutual information', 43: 'fft fourier spectrum frequency', 13: 'wavelet self similarity dynamic time warping chroma spectral entropy recurrence', 30: 'pairwise identity two sequences',
        31: 'pca mds distance matrix clustering tree phylogeny coupling', 39: 'mantel correlation', 25: 'experiment participants listening', 44: 'sensitivity null mapping evaluation randomization', 45: 'mafin leitmotif theme kmer k-mer regular expression prosite pwm jaspar meme conservation both strands', 6: 'wav audio video stems', 26: 'midi musicxml pdf score', 27: 'svg pdf png tiff spectrogram', 28: 'csv fasta report table'
    },
    // What is not in a section: the views in the middle and the listening modes.
    OTHER_PLACES = () => [
        ...Object.entries(STAGES).filter(([id]) => $(id)).map(([id, what]) => {
            const v = Object.keys(VIEW_STAGES).find(v => VIEW_STAGES[v].includes(what));
            return [$(id).textContent + ' view', VIEW_NAMES[v], () => {
                setView(v);
                showStage(what)
            }]
        }),
        ...listenings.map(([name]) => [name, 'Listening mode', () => {
            reveal($('listenAs'));
            $('listenAs').focus()
        }])
    ],
    sectionPlace = i => MENU[menuOf(i)][0] === 'Export' ? 'Export' : VIEW_NAMES[Object.keys(VIEW_TABS).find(v => VIEW_TABS[v].includes(i))] + ', ' + MENU[menuOf(i)][0];
let toolWords = null;
const wordsIn = i => Array.from($('p' + i).querySelectorAll('h4, summary, label, button')).map(e => e.tagName === 'LABEL' ? e.querySelector('span')?.textContent ?? e.textContent.slice(0, 60) : e.textContent.slice(0, 60)).join(' ').toLowerCase();
function findTools(text) {
    const words = text.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    toolWords ??= tabButtons.map((_, i) => [i, pages[i].toLowerCase(), (OTHER_WORDS[i] ?? '').toLowerCase(), wordsIn(i)]);
    const rank = (...fields) => fields.findIndex(f => words.every(w => f.includes(w))),
        found = toolWords.filter(([i]) => !partOf(i).classList.contains('none')).map(([i, name, other, all]) => [rank(name, other, other + ' ' + name, all, name + ' ' + other + ' ' + all), pages[i], sectionPlace(i), () => tab(i, true)]),
        places = OTHER_PLACES().map(([name, where, go]) => [rank(name.toLowerCase(), (name + ' ' + where).toLowerCase()), name, where, go]);
    return [...found, ...places].filter(x => x[0] >= 0).sort((a, b) => a[0] - b[0]).slice(0, 9)
}
let toolsFound = [];
const clearFind = () => {
    $('toolFind').value = '';
    $('toolFind').oninput()
};
$('toolFind').oninput = () => {
    toolsFound = findTools(val('toolFind'));
    $('toolList').hidden = !val('toolFind').trim();
    $('toolList').innerHTML = toolsFound.map(([, name, where], k) => '<button data-tool="' + k + '"><b>' + esc(name) + '</b> <span>' + esc(where) + '</span></button>').join('');
    $('toolSaid').textContent = !val('toolFind').trim() ? '' : toolsFound.length ? toolsFound.length + (toolsFound.length === 1 ? ' result' : ' results') : 'Nothing by that name. Try one word, such as entropy or MIDI.';
    Array.from($('toolList').querySelectorAll('button')).forEach((b, k) => b.onclick = () => {
        const go = toolsFound[k][3];
        clearFind();
        go()
    })
};
$('toolFind').onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Enter') $('toolList').querySelectorAll('button')[0]?.click();
    if (e.key === 'Escape') clearFind()
};
showParts();
showListening();
