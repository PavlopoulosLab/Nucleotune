'use strict';
// Work survives a refresh: it is kept in this tab and goes when the tab closes.
// Only if the visitor ticks the box is a copy left in the browser for later.
const WORK = 'ss-work',
    KEEP = 'ss-keep-work';

// Browsers may block storage outright, so every use goes through here.
function storage(kind, action) {
    try {
        return action(window[kind])
    } catch (e) {
        return e
    }
}
const stored = (kind, key) => {
    const text = storage(kind, s => s.getItem(key));
    return typeof text === 'string' ? text : null
};

$('keepWork').checked = stored('localStorage', KEEP) !== null;

function keep(kind, text) {
    const problem = storage(kind, s => void s.setItem(WORK, text));
    // A copy that could not be replaced is out of date, so it must not come back later.
    if (problem) storage(kind, s => s.removeItem(WORK));
    return problem
}

const workNow = () => ({ at: location.search + location.hash, project: projectState(), tab: page, pos: place(), source });

// What a link brought, for as long as the visitor changes nothing in it, is not their work. The work they had is
// `underLink`: { work, states }, with the states that are still no reason to replace the copy of that work.
let underLink = null,
    // How the page opened, when nothing in it was the visitor's. Such a page has nothing to protect.
    untouched = null;
const isUntouched = state => !!untouched && same(state, untouched) && !studyLog.length,
    isLinked = state => !!underLink && underLink.states.slice(1).some(s => same(s, state));

// Seeing the same thing in the other view changes nothing in it.
const setViewBeforeKeeping = setView;
setView = function(...args) {
    const before = (underLink || untouched) && !touring && rows.length ? snapshot() : null,
        linked = before && isLinked(before),
        fresh = before && isUntouched(before);
    setViewBeforeKeeping(...args);
    if (linked) underLink.states.push(snapshot());
    if (fresh) untouched = snapshot()
};

// Undo and Redo go back and forth between the own work and the link. Anything else is new work.
function forgetUnder(state) {
    if (underLink && !touring && !underLink.states.some(s => same(s, state))) underLink = null
}

// Opens what a link brings as one step, which Undo takes back. Returns whether there is own work under it.
function overWork(open) {
    remember();
    const own = touring ? touring.before : present,
        linked = isLinked(own),
        work = linked ? underLink.work : { ...touring ? touring.work : workNow(), at: '' },
        states = linked ? underLink.states : [own];
    try {
        attempt(open, 'That link could not be opened, so nothing was changed.')
    } catch (e) {
        tell(e.message)
    }
    remember();
    // One example in place of another. The new one is no more the visitor's than the last.
    if (isUntouched(own)) untouched = present;
    if (untouched === present || same(present, own)) return false;
    underLink = { work, states: [...states, present] };
    return true
}

function saveWork() {
    if (!rows.length) return;
    // While the page shows a tour, what is kept is the visitor's own work from before it, and what is
    // shown goes along for the Explorer.
    const now = workNow(),
        state = touring ? touring.before : snapshot(),
        linked = isLinked(state),
        base = touring ? { ...touring.work, at: now.at } : now,
        fresh = isUntouched(state),
        own = { ...linked ? underLink.work : base, studyLog, ...fresh ? { fresh } : {} },
        // Over the own work, a refresh of the same address puts back what the link had opened.
        over = { tab: base.tab, pos: base.pos, source: base.source, ...touring ? { project: base.project } : {} },
        shown = linked ? { at: now.at, shown: now.project, over } : touring ? { shown: now.project } : {},
        keepLater = $('keepWork').checked = stored('localStorage', KEEP) !== null,
        // A page with nothing new in it leaves the copy for later alone.
        spare = (linked || fresh) && stored('localStorage', WORK) !== null,
        write = x => {
            const text = JSON.stringify(x),
                here = keep('sessionStorage', text);
            // Written on its own, so that no older copy stays there. A refresh finds it when the tab has no room.
            return keepLater && !spare ? keep('localStorage', text) : here
        },
        // Without room for both, the work goes first.
        problem = write({ ...own, ...shown }) && write(own);
    if (!keepLater) for (const key of [WORK, 'ss-kit']) storage('localStorage', s => s.removeItem(key));
    $('autosaveNote').textContent = problem ? (problem.name === 'QuotaExceededError' ? 'This work is too large to keep automatically.' : 'This browser does not allow work to be kept.') + ' Use Save session before you leave.' : keepLater ? 'A copy of your sequences and settings stays on this computer until you untick this.' : 'Your work survives a refresh and is forgotten when you close the tab.'
}

$('keepWork').onchange = () => {
    if ($('keepWork').checked) storage('localStorage', s => s.setItem(KEEP, '1'));
    else for (const key of [KEEP, WORK]) storage('localStorage', s => s.removeItem(key));
    saveWork()
};

const isTrial = t => Array.isArray(t) && t.length === 12 && t.every(x => ['string', 'number'].includes(typeof x));

function openWork(work) {
    openProject(work.project);
    if (within(work.tab, pages)) tab(work.tab);
    if (work.pos >= A && work.pos <= B) seek(work.pos);
    source = safeSource(work.source);
    if (Array.isArray(work.studyLog) && work.studyLog.every(isTrial)) {
        studyLog = work.studyLog;
        results()
    }
}

// Returns whether earlier work was brought back. A link to an example or shared settings is opened over it, with
// `openLink`, unless this is a refresh of the page that link opened.
// 'refresh' when it came back after a refresh of the same address, 'other' when it was found at another.
let cameBack = null;
const WORK_IS_BACK = 'Your work is back. Load an example to start over.';
function restoreWork(openLink) {
    const text = stored('sessionStorage', WORK) ?? stored('localStorage', WORK);
    if (text === null) return false;
    try {
        const work = JSON.parse(text),
            query = new URLSearchParams(location.search),
            linked = ['demo', 'lib', 'pair', 'method', 'style'].some(k => query.has(k)) || location.hash.startsWith('#s='),
            sameVisit = ['reload', 'back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type) && work.at === location.search + location.hash;
        if (linked && !sameVisit && work.fresh) return false;
        openWork(work);
        cameBack = sameVisit ? 'refresh' : 'other';
        if (linked && (!sameVisit || work.over)) {
            startUndo();
            const asked = sameVisit ? () => openWork({ ...work.over, project: work.over.project ?? work.shown }) : openLink;
            $('notice').textContent = '';
            if (!overLink(asked) && !$('notice').textContent) tell(WORK_IS_BACK);
            return true
        }
        if (!sameVisit && Object.hasOwn(VIEW_TABS, query.get('view'))) setView(query.get('view'));
        startUndo();
        if (work.fresh) untouched = present;
        tell(WORK_IS_BACK);
        return true
    } catch {
        for (const kind of ['sessionStorage', 'localStorage']) storage(kind, s => s.removeItem(WORK));
        setView('music');
        demo(0);
        return false
    }
}

// The same, and says so after whatever the link itself had to say.
function overLink(open) {
    const over = overWork(open);
    if (over) tell([$('notice').textContent, 'Opened from the link. Undo brings your earlier work back.'].filter(Boolean).join(' '));
    return over
}

let saveTimer;
const refreshAndSave = refresh;
refresh = function() {
    refreshAndSave();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveWork, 800)
};
window.addEventListener('pagehide', saveWork);
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveWork()
});
