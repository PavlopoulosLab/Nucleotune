'use strict';
// Start the studio, then bring back earlier work or apply a sample link (?lib=0&style=3&view=science) or share link (#s=...).
tab(LISTEN);
demo(0);
setView('music');
// What a link starts from, whatever was open before.
const CLEAN = snapshot();

const ADDRESS = new URLSearchParams(location.search),
    // A number in the address, or null when it is missing or stands for nothing here.
    fromAddress = (name, list) => {
        const i = ADDRESS.get(name) ? Number(ADDRESS.get(name)) : -1;
        return within(i, list) ? i : null
    },
    // An address that asks for nothing opens where the sequences come in.
    ARRIVING = !location.hash.startsWith('#s=') && !['demo', 'lib', 'pair', 'style', 'method', 'mode', 'tab', 'view', 'tune', 'tour', 'from', 'api'].some(k => ADDRESS.has(k)),
    arrive = () => tab(IMPORT);

function openSampleLink() {
    let i;
    if ((i = fromAddress('demo', demos)) !== null) demo(i);
    if ((i = fromAddress('lib', shelf)) !== null) pick(i);
    if ((i = fromAddress('style', styles)) !== null) preset(i);
    const pair = ADDRESS.get('pair');
    if (pair && Object.hasOwn(ensCache, pair)) openPair(ensCache[pair], pair.includes('DNA') ? 1 : pair.includes('RNA') ? 2 : 0, pair);
    if (Object.hasOwn(VIEW_TABS, ADDRESS.get('view'))) setView(ADDRESS.get('view'));
    // The tab first: each view has a sound of its own, and the mode and the mapping belong to the one that opens.
    if ((i = fromAddress('tab', pages)) !== null) tab(i);
    const mode = ADDRESS.get('mode');
    if (mode && Array.from($('mode').options).some(o => o.value === mode)) {
        $('mode').value = mode;
        $('mode').onchange()
    }
    if ((i = fromAddress('method', bioModes)) !== null) chooseBio(i);
    if (ADDRESS.get('tune') === '1') exampleTune()
}

// Returns false when there was a link and it could not be read.
function openShareLink() {
    if (!location.hash.startsWith('#s=')) return true;
    let opened = false;
    try {
        const state = SS.decodeSettings(location.hash.slice(3));
        opened = applyState(state);
        // Made from own sequences, which never leave the browser of the person who sent it.
        if (opened && !state.s) tell('This link brings settings only. Load the sequences they were made for to hear them as the sender did.')
    } catch (e) {
        console.error(e)
    }
    if (!opened) tell('That share link is damaged, so the current settings are kept.');
    return opened
}

// An example sounds as it does in an empty studio. Settings alone are put on the work that is open.
function openLinkOverWork() {
    if (fromAddress('demo', demos) !== null || fromAddress('lib', shelf) !== null || Object.hasOwn(ensCache, ADDRESS.get('pair')) || SS.decodeSettings(location.hash.slice(3))?.s) {
        bringBack(CLEAN);
        tab(LISTEN)
    }
    openSampleLink();
    if (!openShareLink()) throw Error($('notice').textContent)
}

// Whatever fails to open from here on leaves the work as it was.
const orAsBefore = f => (...a) => attempt(() => f(...a));
load = orAsBefore(load);
demo = orAsBefore(demo);
pick = orAsBefore(pick);
openPair = orAsBefore(openPair);
applyState = orAsBefore(applyState);

if (!restoreWork(openLinkOverWork)) {
    openSampleLink();
    openShareLink();
    if (ARRIVING) arrive();
    startUndo({ work: null })
}
{
    const tour = Number(ADDRESS.get('tour') ?? 0);
    // Not after a refresh: the visitor has already moved on. Earlier work comes back when the tour ends.
    if (within(tour - 1, TOURS) && performance.getEntriesByType('navigation')[0]?.type !== 'reload') startTour(tour - 1)
}
window.addEventListener('hashchange', () => {
    $('notice').textContent = '';
    overLink(openShareLink)
});
