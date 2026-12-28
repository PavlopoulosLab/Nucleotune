'use strict';
// The frame of the Studio: the tabs at the top, and on the left the panel with the sections of the tab in front.
let folded = false;
// Without the panel the picture has its room. Every visit starts with the panel open.
function foldPanel(on) {
    if (!on) enlarge(false);
    if (folded === on) return;
    folded = on;
    document.body.classList.toggle('folded', on);
    $('unfoldName').textContent = 'Open ' + VIEW_NAMES[view];
    $('foldPanel').setAttribute('aria-expanded', String(!on));
    redraw()
}
// The way back: a strip at the left edge.
document.querySelector('main').insertAdjacentHTML('beforeend', '<nav id="sideRail" aria-label="Sections"><button id="unfold" aria-controls="panel"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 5l5 5-5 5"/></svg><span id="unfoldName">Open the panel</span></button><div id="railList"></div></nav>');
$('unfold').onclick = () => {
    foldPanel(false);
    if (fromKeyboard()) focusByKey($('foldPanel'))
};
$('foldPanel').onclick = () => {
    foldPanel(true);
    if (fromKeyboard()) focusByKey($('unfold'))
};

// Brings the open section to the top of the panel. Nothing else on the page moves.
function reachPanel() {
    foldPanel(false);
    partOf(page).scrollIntoView({ block: 'start' })
}

const GUIDE = 7;
const showPlainTab = tab;
tab = function(i, scroll) {
    // Older links and saved work can still ask for the Guide, which is now part of Help.
    if (i === GUIDE) {
        i = LISTEN;
        $('helpLaunch').click()
    }
    showPlainTab(i, scroll);
    if (!exporting) lastPanel[view] = i;
    $('paneTitle').textContent = VIEW_NAMES[view];
    $('paneSays').textContent = VIEW_SAYS[view];
    $('unfoldName').textContent = 'Open ' + VIEW_NAMES[view];
    $('panel').dataset.group = MENU[menuOf(i)][1]
};
