'use strict';
// The Piano roll of the Note editor stands in the middle in its own view, with the buttons that change a note beside it
// in the panel. In every other view it is in the panel, so that it can always be reached.
function placeRoll() {
    const home = document.body.dataset.show === 'roll' && bigAt !== EDITOR ? $('rollStage') : $('rollHome');
    if ($('rollBox').parentElement !== home) home.append($('rollBox'))
}
const stageBeforeRoll = showStage;
showStage = function(what) {
    stageBeforeRoll(what);
    placeRoll();
    if (document.body.dataset.show === 'roll' && cols.length) showEditor()
};
$('showRoll').onclick = () => {
    showStage('roll');
    keepFrame();
    if (innerWidth > 860 && !document.body.classList.contains('folded') && (page !== EDITOR || $('p' + EDITOR).hidden)) tab(EDITOR)
};
// Choosing the section shows its notes in the middle. A view that is chosen after that stays.
const tabBeforeRoll = tab;
tab = function(i, scroll) {
    const fresh = i === EDITOR && page !== EDITOR;
    tabBeforeRoll(i, scroll);
    if (fresh && bigAt < 0 && view === 'music' && innerWidth > 860 && document.body.dataset.show !== 'roll') showStage('roll')
};
const enlargeBeforeRoll = enlargePart;
enlargePart = function(i) {
    enlargeBeforeRoll(i);
    placeRoll();
    if (i === EDITOR) showEditor()
};
const closeBeforeRoll = closeBigPart;
closeBigPart = function() {
    closeBeforeRoll();
    placeRoll();
    if (editorShown() && cols.length) showEditor()
};
$('bigPartClose').onclick = () => closeBigPart();
