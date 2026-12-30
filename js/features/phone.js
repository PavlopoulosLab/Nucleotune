'use strict';
// The Studio on a narrow screen. The header keeps what is pressed often, and the rest waits in its menu. The picture and
// the tools fold away under a heading each, and on a phone one of them is open at a time and has all the room. The play
// bar shows Play, Stop and the place, and opens for the rest. On a computer nothing of this shows.
const NARROW = matchMedia('(max-width: 860px)'),
    // Too small for the picture and the tools together, upright or on its side.
    PHONE = matchMedia('(max-width: 560px), (max-width: 860px) and (max-height: 500px)');

/* the header */
// Each waits for its way back at a mark in its own place.
const inHeader = ['exportTop', 'compare', 'explainSound', 'helpLaunch', 'aboutLink', 'sessionMenu'].map(id => {
    const mark = document.createElement('span');
    mark.hidden = true;
    $(id).before(mark);
    return [$(id), mark]
});
$('menu').insertAdjacentHTML('afterbegin', '<div id="menuTools"></div>');
function arrangeHeader() {
    for (const [e, mark] of inHeader) {
        if (NARROW.matches) $('menuTools').append(e);
        else mark.after(e)
    }
    $('menuOpen').setAttribute('aria-label', NARROW.matches ? 'Menu' : 'Settings');
    // The name of the tools is the button there.
    if (NARROW.matches) $('foldPanel').setAttribute('aria-labelledby', 'paneTitle');
    else $('foldPanel').removeAttribute('aria-labelledby')
}
// A click on a file button leaves the menu open until a file is chosen.
$('loadTop').addEventListener('change', () => showMenu(false));

/* the picture and the tools */
document.querySelector('main').insertAdjacentHTML('afterbegin', '<button id="pictureFold" aria-expanded="true" aria-controls="screen"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 8l5 5 5-5"/></svg><span>Picture</span></button>');
function foldPicture(on) {
    if (document.body.classList.contains('noPicture') === on) return;
    document.body.classList.toggle('noPicture', on);
    $('pictureFold').setAttribute('aria-expanded', String(!on));
    // It keeps the size it was drawn with while it is away.
    if (!on) redraw()
}
// Whatever opens the tools or closes them says here which of the two a phone shows.
const foldBeforePhone = foldPanel;
foldPanel = function(on) {
    if (!on) roomForPanel();
    foldBeforePhone(on);
    if (PHONE.matches) foldPicture(!on)
};
// Asking for a view shows it. Going to a tab, or Undo, leaves open what is open.
let settling = false;
const viewBeforePhone = setView,
    stageBeforePhone = showStage,
    pianoBeforePhone = showPiano;
setView = function(...args) {
    const was = settling;
    settling = true;
    try {
        viewBeforePhone(...args)
    } finally {
        settling = was
    }
};
showStage = function(what) {
    stageBeforePhone(what);
    if (!settling) reveal($('screen'))
};
// The piano takes the place of the tools, with the picture over it.
showPiano = function(on) {
    pianoBeforePhone(on);
    if (document.body.classList.contains('playing-along') || on && !settling && !$('piano').hidden) reveal($('screen'))
};
$('pictureFold').onclick = () => {
    const closed = document.body.classList.contains('noPicture');
    if (PHONE.matches) return foldPanel(closed);
    // One of the two is always open.
    if (!closed) foldPanel(false);
    foldPicture(!closed)
};
const closePanel = $('foldPanel').onclick;
$('foldPanel').onclick = () => {
    if (!NARROW.matches) return closePanel();
    if (!folded) foldPicture(false);
    foldPanel(!folded)
};
for (const b of document.querySelectorAll('[data-view-button]')) {
    const open = b.onclick;
    b.onclick = () => {
        open();
        // Data is there to bring something in. The others start with what there is to see.
        if (PHONE.matches) foldPanel(b.dataset.viewButton !== 'data')
    }
}
// A column that is asked for by its number is shown in the picture.
const showBeforePhone = ACTIONS.show;
ACTIONS.show = (...args) => {
    showBeforePhone(...args);
    reveal($('aligncard'))
};
// Opens whatever holds this element. A tour and Help point at things that may be folded away.
function reveal(e) {
    if (!NARROW.matches) return;
    if (e.closest('#panel')) foldPanel(false);
    else if (e.closest('#screen')) PHONE.matches ? foldPanel(true) : foldPicture(false);
    else if (e.closest('#listenRow, #listenBox, .dock')) openBar(true)
}

/* the play bar */
document.querySelector('.dock').insertAdjacentHTML('beforeend', '<button id="barMore" aria-expanded="false" aria-controls="bar">More</button>');
function openBar(on) {
    document.body.classList.toggle('barOpen', on);
    $('barMore').setAttribute('aria-expanded', String(on));
    $('barMore').textContent = on ? 'Less' : 'More';
    // The picture fits itself to the room that is left.
    redraw()
}
$('barMore').onclick = () => openBar($('barMore').getAttribute('aria-expanded') !== 'true');

/* the start, and a window that changes its width or a phone that is turned */
function startPhone() {
    arrangeHeader();
    if (touring) return reveal($(touring.steps[touring.at].at ?? 'aligncard'));
    if (PHONE.matches) foldPanel(view !== 'data' && !new URLSearchParams(location.search).has('tab'));
}
for (const size of [NARROW, PHONE]) size.addEventListener('change', () => {
    arrangeHeader();
    if (!NARROW.matches) openBar(false);
    // What is open stays open. A phone has no room for both.
    foldPicture(PHONE.matches && !folded && !['bigView', 'playing-along'].some(c => document.body.classList.contains(c)))
});
