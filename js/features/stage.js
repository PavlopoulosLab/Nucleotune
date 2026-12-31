'use strict';
// What the middle of the Studio shows, how wide the panel is, and the drawer with the piano. All of it is remembered in this browser.
const FRAME = 'ss-frame',
    STAGES = { showMoving: 'score', showSheet: 'sheet', showRows: 'rows', showStructure: 'structure', showLogo: 'logo', showMaps: 'maps', showWaves: 'waves', showRoll: 'roll', showPianoView: 'piano', showNetwork: 'network', showPlots: 'plots', showResults: 'results' },
    // What each tab can show in the middle. The first is where it starts. The musician has the letters under every picture.
    VIEW_STAGES = { data: ['rows'], music: ['score', 'sheet', 'roll', 'piano', 'waves', 'network'], science: ['rows', 'structure', 'logo', 'maps', 'network'], stats: ['plots', 'results'] },
    kept = { data: 'rows', music: 'score', science: 'rows', stats: 'plots', piano: false, width: 0 };
try {
    const before = JSON.parse(stored('localStorage', FRAME));
    // The Music tab always opens on the Score. The other tabs open on what was left.
    for (const name of Object.keys(VIEW_STAGES)) if (name !== 'music' && VIEW_STAGES[name].includes(before?.[name])) kept[name] = before[name];
    kept.piano = before?.piano === true;
    if (Number.isFinite(before?.width)) kept.width = before.width
} catch {}
const keepFrame = () => storage('localStorage', s => s.setItem(FRAME, JSON.stringify(kept)));

// The letters stay in sight under the score and the sheet music. The waves need the room for themselves.
// Score and sheet music show the tune and not the data, so only the musician has them. The structure and the maps are for the scientist.
function showStage(what) {
    if (!VIEW_STAGES[view].includes(what)) what = VIEW_STAGES[view][0];
    kept[view] = what;
    // A comparison belongs to the waves, so its mix goes with them.
    if (document.body.dataset.show === 'waves' && what !== 'waves') endPair();
    // The moving score has no button that would lead back.
    if (document.body.dataset.show !== what) enlarge(false);
    sheetShown = what === 'sheet';
    document.body.dataset.show = what;
    for (const [id, name] of Object.entries(STAGES)) $(id).setAttribute('aria-pressed', String(name === what));
    $('notes').hidden = !['score', 'sheet'].includes(what);
    $('waves').hidden = what !== 'waves';
    $('pianoStage').hidden = what !== 'piano';
    $('structure').hidden = what !== 'structure';
    $('logoStage').hidden = what !== 'logo';
    $('maps').hidden = what !== 'maps';
    $('plots').hidden = what !== 'plots';
    $('rollStage').hidden = what !== 'roll';
    $('netStage').hidden = what !== 'network';
    $('resultStage').hidden = what !== 'results';
    $('score').hidden = what !== 'score';
    $('sheetView').hidden = what !== 'sheet';
    showWaves();
    draw();
    drawScore();
    if (playing) animateWaves()
}
for (const [id, what] of Object.entries(STAGES)) $(id).onclick = () => {
    showStage(what);
    keepFrame()
};
// On a phone there is room for the panel or the piano, not for both. Says whether the piano had to go.
function roomForPanel() {
    if (innerWidth > 860 || $('piano').hidden) return false;
    showPiano(false);
    return true
}
const setViewBeforeStage = setView;
setView = function(name, showPanel) {
    // Mute and pan are the same in both views, so a comparison does not go along to the other one.
    if (name !== view) endPair();
    setViewBeforeStage(name, showPanel);
    showStage(kept[view]);
    showPiano(kept.piano);
    $('lookOpen').setAttribute('aria-label', name === 'science' ? 'Zoom and colors' : 'Zoom');
    if (name === 'science') fetchLater()
};

$('lookOpen').onclick = () => {
    $('lookBox').hidden = !$('lookBox').hidden;
    $('lookOpen').setAttribute('aria-expanded', String(!$('lookBox').hidden))
};

// A canvas keeps the width it was drawn with, so everything in sight is drawn again.
function redraw() {
    window.onresize();
    drawScore();
    if (!$('p' + page).hidden) tab(page)
}
// The panel is as wide as its right edge was dragged, between 300 pixels and 60% of the window. 0 is the usual width.
const panelLimits = () => [300, Math.max(300, Math.min(900, innerWidth * .6))];
function panelRange() {
    const [low, high] = panelLimits(),
        now = $('panel').getBoundingClientRect().width || kept.width || low;
    for (const [name, value] of [['min', low], ['max', high], ['now', clamp(now, low, high)]]) $('panelEdge').setAttribute('aria-value' + name, String(Math.round(value)))
}
// The window may have changed since.
$('panelEdge').onfocus = panelRange;
function panelWidth(px) {
    const [low, high] = panelLimits();
    kept.width = px ? Math.round(Math.min(high, Math.max(low, px))) : 0;
    document.body.style.setProperty('--panel-w', kept.width ? kept.width + 'px' : null);
    if (!kept.width) document.body.style.removeProperty('--panel-w');
    panelRange()
}
onPull($('panelEdge'), () => ({
    move: m => {
        panelWidth(m.clientX - $('panel').getBoundingClientRect().left);
        window.onresize()
    },
    end: () => {
        keepFrame();
        redraw()
    }
}));
// The arrows widen and narrow it in steps, and a double click or Home gives back the usual width.
$('panelEdge').onkeydown = e => {
    const now = $('panel').getBoundingClientRect().width || 400,
        to = { ArrowRight: now + 40, ArrowLeft: now - 40, Home: 0 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    // The arrow keys of the page move the place in the music.
    e.stopPropagation();
    panelWidth(to);
    keepFrame();
    redraw()
};
$('panelEdge').ondblclick = () => {
    panelWidth(0);
    keepFrame();
    redraw()
};
panelWidth(kept.width);

function showPiano(on) {
    kept.piano = on;
    // Only the musician has a piano. It is found again as it was left.
    const shown = on && view === 'music';
    $('piano').hidden = !shown;
    document.body.classList.toggle('playing-along', shown);
    $('pianoOpen').setAttribute('aria-expanded', String(on));
    // The score fits itself to the room that is left.
    drawScore();
    // The piano is wider than a phone. It starts at middle C.
    if (shown) $('keysBox').scrollLeft = $('keysBox').scrollWidth / 3
}
$('pianoOpen').onclick = () => {
    showPiano(!kept.piano);
    keepFrame()
};
showPiano(kept.piano);

// Lists the folds that were left open. They start closed.
const FOLDED = 'ss-folded';
for (const id of ['freqBox', 'columnsBox']) {
    const open = () => (stored('localStorage', FOLDED) ?? '').split(' ').filter(Boolean);
    $(id).open = open().includes(id);
    $(id).ontoggle = () => {
        const rest = open().filter(x => x !== id);
        storage('localStorage', s => s.setItem(FOLDED, ($(id).open ? [...rest, id] : rest).join(' ')))
    }
}
