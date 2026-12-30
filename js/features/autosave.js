'use strict';
// Work survives a refresh: it is kept in this tab and goes when the tab closes.
// Only if the visitor ticks the box is a copy left in the browser for later.
const WORK = 'ss-work',
    KEEP = 'ss-keep-work';

// Opened by another page through the API. That page can read what is open here, so this Studio starts empty: it neither
// finds nor replaces what the visitor's own Studio has kept.
const CONNECTED = new URLSearchParams(location.search).get('api') === '1';

// Browsers may block storage outright, so every use goes through here.
function storage(kind, action) {
    if (CONNECTED) return Error('A connected Studio keeps nothing.');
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
function parsed(text) {
    try {
        return JSON.parse(text)
    } catch {
        return null
    }
}

$('keepWork').checked = stored('localStorage', KEEP) !== null;

function keep(kind, text, stillGood = false) {
    const problem = storage(kind, s => void s.setItem(WORK, text));
    // A copy that could not be replaced must not come back later when the work in it is out of date.
    if (problem && !stillGood) storage(kind, s => s.removeItem(WORK));
    return problem
}

const workNow = () => ({ at: location.search + location.hash, project: projectState(), tab: page, pos: place(), source });

// The own work as this page last opened or kept it, in each view it was seen in, and the answers of the listening
// study that went into the copy for later, all as text. Volume, zoom and the like are not part of the work.
const texts = list => new Set(list.map(x => JSON.stringify(x))),
    lastKept = { projects: new Set(), log: new Set() },
    projectText = ({ settings, ...rest } = projectState()) => JSON.stringify([madeIn(settings), rest]);

// Opens what a link brings as one step, which Undo takes back. Returns whether there is own work under it.
function overWork(open) {
    remember();
    const before = touring ? touring.before : present,
        // Copied, because parts of it, such as the note map, are changed in place.
        under = before.under ?? { work: { ...touring ? touring.work : JSON.parse(JSON.stringify(workNow())), at: '' } };
    try {
        attempt(open, 'That link could not be opened, so nothing was changed.')
    } catch (e) {
        tell(e.message)
    }
    if (touring) return false;
    remember();
    if (same(present, before)) return false;
    present.under = under;
    return !!under.work
}

// The copy for later is replaced by what was changed on this page. What was not may be older than the work
// another tab has kept since, so that one stays. `stillGood` tells that the work in the present copy may stay in any case.
function forLater(own) {
    const copy = parsed(stored('localStorage', WORK)),
        there = isProject(copy?.project) ? copy : null,
        has = x => lastKept.projects.has(projectText(x.project)),
        stays = there && (own.fresh || has(own)) && !has(there);
    return { copy: { ...stays ? there : own, studyLog: there ? joinedLog(there.studyLog) : studyLog }, stillGood: stays || !!there && has(own) }
}
// Other tabs may have added answers to the kept ones, or cleared some. Only what was added or cleared here is changed.
const newAnswers = () => studyLog.filter(x => !lastKept.log.has(JSON.stringify(x)));
function joinedLog(log) {
    const kept = Array.isArray(log) ? log.filter(isTrial) : [],
        there = texts(kept),
        here = texts(studyLog);
    return [...kept.filter(x => here.has(JSON.stringify(x)) || !lastKept.log.has(JSON.stringify(x))), ...newAnswers().filter(x => !there.has(JSON.stringify(x)))]
}

function saveWork() {
    if (!rows.length) return;
    // While the page shows a tour, what is kept is the visitor's own work from before it, and what is
    // shown goes along for the Explorer.
    const now = workNow(),
        { under } = touring ? touring.before : here(),
        base = touring ? { ...touring.work, at: now.at } : now,
        own = { ...under?.work ?? base, studyLog, ...under && !under.work ? { fresh: true } : {} },
        // Over the own work, a refresh of the same address puts back what the link had opened.
        over = { tab: base.tab, pos: base.pos, source: base.source, ...touring ? { project: base.project } : {} },
        shown = under?.work ? { at: now.at, shown: now.project, over } : touring ? { shown: now.project } : {},
        keepLater = $('keepWork').checked = stored('localStorage', KEEP) !== null,
        put = (kind, x, stillGood) => keep(kind, JSON.stringify(x), stillGood);
    // Without room for both, the work goes first.
    let problem = put('sessionStorage', { ...own, ...shown }) && put('sessionStorage', own),
        unkept = false;
    // Written on its own, so that no older copy stays there. A refresh finds it when the tab has no room.
    if (keepLater) {
        const { copy, stillGood } = forLater(own);
        problem = put('localStorage', copy, stillGood);
        if (!problem) lastKept.log = texts(studyLog);
        else if (stillGood) {
            problem = null;
            unkept = newAnswers().length > 0
        }
    } else for (const key of [WORK, 'ss-kit']) storage('localStorage', s => s.removeItem(key));
    if (!lastKept.projects.has(projectText(own.project))) lastKept.projects = new Set([projectText(own.project)]);
    if (!keepLater) lastKept.log.clear();
    $('autosaveNote').textContent = CONNECTED ? 'A Studio opened by another page keeps none of your work. Use Save session before you leave.' : unkept ? 'There is no room to keep your new study results. Save them with Results CSV before you leave.' : problem ? (problem.name === 'QuotaExceededError' ? 'This work is too large to keep automatically.' : 'This browser does not allow work to be kept.') + ' Use Save session before you leave.' : keepLater ? 'A copy of your sequences and settings stays on this computer until you untick this.' : 'Your work survives a refresh and is forgotten when you close the tab.'
}

$('keepWork').onchange = () => {
    let refused;
    if ($('keepWork').checked) {
        refused = storage('localStorage', s => void s.setItem(KEEP, '1'));
        // Ticked here, so it is the work of this tab that is meant.
        lastKept.projects.clear()
    } else for (const key of [KEEP, WORK]) storage('localStorage', s => s.removeItem(key));
    saveWork();
    if (refused) $('autosaveNote').textContent = 'This browser has no room for a copy, or does not allow one. ' + $('autosaveNote').textContent
};

const isTrial = t => Array.isArray(t) && t.length === 12 && t.every(x => ['string', 'number'].includes(typeof x));

function openLog(work) {
    if (!Array.isArray(work.studyLog) || !work.studyLog.every(isTrial)) return;
    studyLog = work.studyLog;
    lastKept.log = texts(stored('localStorage', KEEP) === null ? [] : studyLog);
    results()
}
function openWork(work) {
    openProject(work.project);
    if (within(work.tab, pages)) tab(work.tab);
    if (work.pos >= A && work.pos <= B) seek(work.pos);
    source = safeSource(work.source);
    openLog(work)
}

// 'refresh' when it came back after a refresh of the same address, 'other' when it was found at another.
let cameBack = null;
const WORK_IS_BACK = 'Your work is back. Load other sequences to start over.';
// Returns whether earlier work was brought back. A link to an example or shared settings is opened over it, with
// `openLink`, unless this is a refresh of the page that link opened.
function restoreWork(openLink) {
    let damaged = false;
    for (const kind of ['sessionStorage', 'localStorage']) {
        const text = stored(kind, WORK);
        if (text === null) continue;
        try {
            const back = openKept(JSON.parse(text), openLink);
            if (back && damaged) tell($('notice').textContent + ' The copy in this tab was damaged, so your work comes from the one kept for later.');
            return back
        } catch {
            damaged = true;
            storage(kind, s => s.removeItem(WORK));
            setView('music');
            demo(0)
        }
    }
    if (damaged) tell('The copy of your work was damaged and could not be opened.');
    return false
}
function openKept(work, openLink) {
    const query = new URLSearchParams(location.search),
        linked = ['demo', 'lib', 'pair', 'method', 'style'].some(k => query.has(k)) || location.hash.startsWith('#s='),
        sameVisit = ['reload', 'back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type) && work.at === location.search + location.hash,
        explored = query.get('from') === 'explore',
        // What a link had opened over the work is still there after a refresh or a visit to the Explorer.
        over = (sameVisit || explored) && work.over;
    if (linked && !sameVisit && work.fresh) {
        openLog(work);
        return false
    }
    openWork(work);
    cameBack = sameVisit ? 'refresh' : 'other';
    if (!linked && !sameVisit && Object.hasOwn(VIEW_TABS, query.get('view'))) setView(query.get('view'));
    if (ARRIVING && !sameVisit) arrive();
    lastKept.projects.add(projectText());
    startUndo(work.fresh ? { work: null } : undefined);
    if (!over && (!linked || sameVisit)) {
        tell(WORK_IS_BACK);
        return true
    }
    $('notice').textContent = '';
    if (!overLink(over ? () => openWork({ ...over, project: over.project ?? work.shown }) : openLink, explored ? 'Explorer' : 'link') && !$('notice').textContent) tell(WORK_IS_BACK);
    return true
}

// The same, and says so after whatever the link itself had to say.
function overLink(open, from = 'link') {
    const over = overWork(open);
    if (over) tell([$('notice').textContent, 'Opened from the ' + from + '. Undo brings your earlier work back.'].filter(Boolean).join(' '));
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
