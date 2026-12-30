'use strict';
// The loading page, with the dancing logo. It covers the Studio while it starts, and comes back when a database or a
// large file takes its time. Something quick never shows it.
const LOADING_AFTER = 400, // milliseconds before it shows
    LOADING_LINGERS = 200, // so that two requests in a row are one wait
    loadingNow = []; // what is awaited, the last one named
let loadingTimer = 0,
    loadingAway = false, // the visitor went on working meanwhile
    loadingFrom = null, // what had the focus before
    loadingCovers = []; // what cannot be reached under it
const loadingOn = () => $('loading').classList.contains('on');
function showLoading(on) {
    clearTimeout(loadingTimer);
    if (on) $('loadingSays').textContent = String(loadingNow.at(-1));
    else loadingAway = false;
    if (loadingOn() === on) return;
    $('loading').classList.toggle('on', on);
    const asking = document.querySelector('dialog[open]');
    if (on) {
        loadingFrom = document.activeElement;
        loadingCovers = Array.from(document.body.children).filter(e => e.id !== 'loading' && !['SCRIPT', 'DIALOG'].includes(e.tagName) && !e.inert);
        for (const e of loadingCovers) e.inert = true;
        if (!asking) $('loadingHide').focus({ preventScroll: true })
    } else {
        for (const e of loadingCovers) e.inert = false;
        if (!asking && loadingFrom?.isConnected && !loadingFrom.disabled) loadingFrom.focus({ preventScroll: true });
        loadingFrom = null
    }
}
const loadingOver = mine => loadingNow.splice(loadingNow.indexOf(mine), 1);
// Waits for `work` and answers with what it brings.
async function whileLoading(says, work) {
    const mine = Object(says); // two waits may have the same words
    loadingNow.push(mine);
    if (loadingOn()) showLoading(true);
    else if (loadingNow.length === 1) {
        clearTimeout(loadingTimer);
        loadingTimer = setTimeout(() => loadingNow.length && !loadingAway && showLoading(true), LOADING_AFTER)
    }
    try {
        return await work
    } finally {
        loadingOver(mine);
        if (loadingNow.length) $('loadingSays').textContent = String(loadingNow.at(-1));
        else {
            clearTimeout(loadingTimer);
            loadingTimer = setTimeout(() => loadingNow.length || showLoading(false), LOADING_LINGERS)
        }
    }
}
// Shows it before work that leaves the page no time to draw. The answer hides it again.
async function loadingFirst(says) {
    const mine = Object(says);
    loadingNow.push(mine);
    showLoading(true);
    await new Promise(done => setTimeout(done, 60));
    return () => {
        loadingOver(mine);
        if (!loadingNow.length) showLoading(false)
    }
}
$('loadingHide').onclick = () => {
    showLoading(false);
    // Until all of this wait is over.
    loadingAway = loadingNow.length > 0
};
// The keys of the Studio rest while it is covered. Escape goes back to work.
window.addEventListener('keydown', e => {
    if (!loadingOn() || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') {
        e.preventDefault();
        $('loadingHide').onclick()
    } else if (e.ctrlKey || e.metaKey) return;
    e.stopImmediatePropagation()
}, true);
