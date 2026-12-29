'use strict';
// Where parts of sections went when the menus were sorted. Each part keeps its controls, so moving it here moves
// everything it does. A section is built where its feature lives, and arranged here once all are built.

// A link or a saved session that names a section by its old number opens the one it is part of now.
// Every other wrapper of tab comes before this file, so each of them sees the number of today.
const tabBeforeMoves = tab;
tab = function(i, scroll) {
    return tabBeforeMoves(SECTION_NOW[i] ?? i, scroll)
};

// Statistics was tests and plain measurements together: the measurements have a section of their own.
$('p33').replaceChildren(...['regions', 'freqBox', 'near', 'columnsBox'].map(id => $(id).closest('section')));

// Periodicity and the test of note maps have sections of their own, in Signal processing and in Experiments.
$('p43').append($('fft').closest('section'));
$('p44').append($('likeMapsGo').closest('section'));
$('p44').insertAdjacentHTML('beforeend', '<div class="row compact seeAlso"><span class="hint">See also</span><button ' + act('open', 39) + '>Biology against sound</button><button ' + act('open', 20) + '>Find the best notes</button><button ' + act('open', 21) + '>What is left of a tune</button></div>');

// The piano stays at the bottom, and what it plays with is set here.
$('pianoFind').onclick = () => {
    if (view !== 'music') setView('music', false);
    showPiano(true)
};

// The two directions of the app, at the top of Import.
$('wayMusic').onclick = () => {
    setView('music', false);
    tab(LISTEN, true)
};
$('wayLetters').onclick = () => tab(21, true);

// The logo is drawn in the middle. Its section says where one comes from.
$('logoSee').onclick = () => {
    setView('science', false);
    showStage('logo')
};
$('logoOpen').onclick = () => {
    tab(15, true);
    openSource('library')
};
$('logoFetch').onclick = () => {
    tab(15, true);
    openSource('lookup');
    $('db').value = 'Pfam · profile';
    $('db').onchange()
};

// Hear two rows, at the end of Two or three rows, has the help topic of comparing rows.
$('cmpStats').closest('section').querySelector('h4').prepend(SS.helpButton(SS_DOCS.findIndex(d => d.selector === '#cmpA')));

// How the rows relate is one question: the tree joins the rows in space, and the conservation landscape the
// conserved stretches.
$('manySpace').closest('section').insertAdjacentHTML('afterend', '<section class="card" id="treeCard"></section>');
$('treeCard').append($('treeBox'), $('fewRows'));
$('glideBox').after($('landPlot').closest('section'));

// The four places that look for motifs point to one another.
const seeAlso = (...places) => '<div class="row compact seeAlso"><span class="hint">See also</span>' +
    places.map(i => '<button ' + act('open', i) + '>' + (i === 0 ? 'Chords from motifs' : i === 4 ? 'Could this be chance?' : i === 17 ? 'Find a motif' : pages[i]) + '</button>').join('') + '</div>';
$('motif').closest('.toolset').insertAdjacentHTML('beforeend', seeAlso(24, 0, 4));
$('p24').insertAdjacentHTML('beforeend', seeAlso(17, 0, 4));
$('p45').insertAdjacentHTML('beforeend', seeAlso(17, 0, 24));
// The musician finds the notes from properties of the letters in Biology.
$('p5').insertAdjacentHTML('beforeend', seeAlso(8));
$('motifChordList').insertAdjacentHTML('beforebegin', seeAlso(17, 24, 4));
$('chanceHow').closest('section').insertAdjacentHTML('beforeend', seeAlso(17, 24, 0));

// The motif network can be sent from Export too: the same buttons, which find the motifs first where needed.
$('p28').insertAdjacentHTML('beforeend', card('Motif network', '<p>The rows, the motifs found in them and the chords the motifs play, as a network. Look at it and save it here, or send it to another tool. Arena3D receives it on its server and keeps it for an hour. This sends the names of the rows that hold a motif, links to their records and the letters of the motifs. NORMA receives it in this browser.</p>' +
    '<div class="row compact"><button id="exportNet" class="primary">Show the network</button><button id="exportArena3D" class="toolBtn" aria-label="Open the motif network in Arena3D"><img class="only-light" src="assets/tools/arena3d-logo.png" alt=""><img class="only-dark" src="assets/tools/arena3d-logo-dark.png" alt=""></button>' +
    '<button id="exportNorma" class="toolBtn" aria-label="Open the motif network in NORMA"><img src="assets/tools/norma.svg" alt="">NORMA</button>' + '<button ' + act('open', 0) + '>Chords from motifs</button></div>' +
    '<p id="exportNetNote" class="hint" role="status"></p>'));
$('exportArena3D').onclick = function () { return $('toArena3D').onclick.call(this) };
$('exportNorma').onclick = () => $('toNorma').onclick();
