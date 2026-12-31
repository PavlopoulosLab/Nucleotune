'use strict';
// Undo and redo for everything that shapes the sound or the analysis.
const UNDO_LIMIT = 100,
    // Where the visitor is looking or listening, rather than what they made.
    NOT_UNDONE = ['volume', 'loop', 'click', 'countIn', 'takeSound', 'takeFit', 'takeGrid', 'zoom', 'jump', 'palette', 'shade', 'letters', 'rowOrder', 'logo', 'logoFix', 'logoHeight', 'summary', 'overviewAs', 'markRepeats', 'shapeColor', 'shapeCamera', 'db', 'accession', 'symbol', 'target', 'molecule', 'listPair', 'figKind', 'figFormat', 'figDpi', 'layoutAs', 'foldOn', 'shapeStyle', 'trialSeed', 'bioRef', 'editPart', 'editFit'];
let past = [],
    future = [],
    present = null,
    undoTimer;

// The settings that are the visitor's work.
const madeIn = settings => Object.fromEntries(Object.entries(settings).filter(([id]) => !NOT_UNDONE.includes(id)));

// Sequences are kept apart: they can be large, and steps that do not change them share one copy.
// The menu of alphabets goes along, but on its own it is no step: it is about the next sequences.
function snapshot() {
    // Results stay what they are, whatever is undone.
    const { raw, variantText, shapes, known, results: found, ...rest } = projectState();
    rest.settings = madeIn(rest.settings);
    return { raw, variantText, shapes, known, source, menu: val('type'), text: JSON.stringify(rest) }
}
// Structures and annotations are mostly the very same lists. Opening a project makes new ones with the same in them.
const alike = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b),
    same = (a, b) => a.text === b.text && a.raw === b.raw && a.variantText === b.variantText && alike(a.shapes, b.shapes) && alike(a.known, b.known);

// What changed between two steps, in the words used on screen.
function changed(a, b) {
    if (a.raw !== b.raw) return 'Sequence';
    const x = JSON.parse(a.text),
        y = JSON.parse(b.text);
    // The same letters read as another alphabet.
    if (x.settings.type !== y.settings.type) return 'Alphabet';
    if (a.variantText !== b.variantText) return 'Variants';
    if (!alike(a.shapes, b.shapes)) return 'Structures';
    if (!alike(a.known, b.known)) return 'Annotations';
    const differs = k => JSON.stringify(x[k]) !== JSON.stringify(y[k]),
        ids = Object.keys(y.settings).filter(id => x.settings[id] !== y.settings[id]);
    if (differs('view')) return 'View';
    if (ids.includes('style')) return 'Style';
    if (ids.includes('mode')) return 'Listening mode';
    if (ids.some(id => id.startsWith('band'))) return 'Mixer';
    if (ids.length) return PARAMETERS.find(p => p.id === ids[0])?.label ?? 'Settings';
    const kept = Object.keys(KEPT).find(differs);
    if (kept) return KEPT[kept].label;
    return differs('A') || differs('B') ? 'Range' : differs('rows') ? 'Mixer' : differs('map') || differs('lengths') ? 'Note map' : differs('tracks') ? 'Annotations' : differs('take') ? 'Your part' : differs('edits') ? 'Edited notes' : differs('marks') ? 'Bookmarks' : 'Settings'
}

function showUndo() {
    for (const [id, name, from, to] of [['undo', 'Undo', past.at(-1), present], ['redo', 'Redo', present, future.at(-1)]]) {
        $(id).disabled = !from || !to;
        $(id).title = from && to ? name + ': ' + changed(from, to) : name
    }
}

// What is open now, as a step. One in which nothing is the visitor's, such as an example opened by a link, carries
// `under`: { work } with the work to keep in its place, or null when they had none. Undo brings it back with the
// step. Every other step is their own work.
let seen = null;
function here() {
    const now = snapshot();
    return [present, seen].find(s => s && same(s, now)) ?? now
}
// Seeing the same thing in the other view changes nothing in it. `seen` is that, until it is a step.
const setViewBeforeUndo = setView;
setView = function(...args) {
    if (!present) return setViewBeforeUndo(...args);
    const { under } = here(),
        old = lastKept.projects.has(projectText());
    setViewBeforeUndo(...args);
    if (under) seen = { ...snapshot(), under };
    if (old) lastKept.projects.add(projectText())
};

function remember() {
    clearTimeout(undoTimer);
    if (!rows.length) return;
    const state = here();
    seen = null;
    if (state === present) return;
    if (present) {
        past.push(present);
        if (past.length > UNDO_LIMIT) past.shift();
        future = []
    }
    present = state;
    showUndo()
}

function startUndo(under) {
    past = [];
    future = [];
    standAt({ under })
}
// After a step was brought back. The page may write a value back in its own way, so it is read again.
function standAt(state) {
    clearTimeout(undoTimer);
    seen = null;
    present = { ...snapshot(), under: state.under };
    showUndo()
}

// Dragging a slider makes many small changes. They count as one step once it rests.
function rememberSoon() {
    clearTimeout(undoTimer);
    undoTimer = setTimeout(remember, 400)
}

function bringBack(state) {
    const wasPlaying = playing && !ringing,
        at = place(),
        shut = $('p' + page).hidden,
        front = view,
        group = shownGroup[view],
        draft = val('input') === raw ? null : val('input'),
        table = val('variants') === variantText ? null : val('variants'),
        motifs = val('themeText').trim() === themeAsked ? null : val('themeText'),
        project = JSON.parse(state.text),
        still = state.raw === raw && project.settings.type === kind,
        found = still && motifAsked ? [motifAsked, motifHits, $('motifInfo').textContent] : null,
        listed = state.raw === raw && $('regionResults').innerHTML,
        menu = draft !== null || still ? val('type') : state.menu;
    sameLetters = still;
    try {
        openProject({ ...project, raw: state.raw, variantText: state.variantText, shapes: state.shapes, known: state.known })
    } finally {
        sameLetters = false
    }
    // Tests that were about another range or other settings go now. On the way here the range was the whole alignment.
    if (still) analysis();
    if (shut) foldSections();
    if (view === front) {
        shownGroup[view] = group;
        showParts()
    }
    // Steps are told apart by these very lists, and opening a project makes new ones.
    ({ shapes, known, source } = state);
    $('type').value = menu;
    if (draft !== null) $('input').value = draft;
    if (table !== null) $('variants').value = table;
    if (motifs !== null) $('themeText').value = motifs;
    // The same letters, so what was found in them still holds.
    if (found) {
        showMotif(found[1]);
        motifAsked = found[0];
        $('motifInfo').textContent = found[2]
    }
    if (listed) findRuns();
    seek(clamp(at, A, B));
    if (wasPlaying) play().catch(e => tell(e.message))
}

// Does something that replaces the work. When it stops halfway, the work from before is put back, with what was
// typed and not yet loaded, and the error goes on. `why` is said in place of an error nobody expected.
let attempting = false;
function attempt(f, why = 'This could not be opened, so nothing was changed.') {
    if (attempting || !rows.length) return f();
    const before = snapshot(),
        toured = touring,
        typed = { input: val('input') === raw ? null : val('input'), variants: val('variants') === variantText ? null : val('variants') };
    attempting = true;
    try {
        return f()
    } catch (e) {
        // Whoever left a tour on the way is back at their own work, not at the tour.
        const back = toured && !touring ? present : before;
        try {
            if (!same(snapshot(), back)) {
                // The setting that caused the trouble goes first, or it would stop the way back as well.
                const { settings } = JSON.parse(back.text);
                for (const e of controls()) if (settings[e.id] != null) putControl(e, settings[e.id]);
                bringBack(back)
            }
            $('type').value = back.menu
        } catch (e) {
            console.error(e)
        }
        for (const id in typed)
            if (typed[id] !== null) $(id).value = typed[id];
        throw e.name === 'Error' ? e : Error(why, { cause: e })
    } finally {
        attempting = false
    }
}

function step(from, to, word) {
    // A recording ends first, so that what was played is a step of its own.
    if (recording) silence();
    keepTake();
    remember();
    if (!from().length || document.querySelector('dialog[open]')) return;
    const state = from().at(-1),
        was = present,
        what = word === 'Undone' ? changed(state, present) : changed(present, state);
    try {
        attempt(() => bringBack(state))
    } catch {
        clearTimeout(undoTimer);
        return tell('That step could not be brought back, so nothing was changed.')
    }
    from().pop();
    to().push(was);
    standAt(state);
    tell(word + ': ' + what)
}
const undo = () => step(() => past, () => future, 'Undone'),
    redo = () => step(() => future, () => past, 'Redone');
$('undo').onclick = undo;
$('redo').onclick = redo;

const refreshAndRemember = refresh;
refresh = function() {
    refreshAndRemember();
    rememberSoon()
};
for (const type of ['click', 'change']) document.addEventListener(type, rememberSoon);

window.addEventListener('keydown', e => {
    const key = e.key.toLowerCase(),
        t = e.target,
        typing = t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' && !['range', 'checkbox', 'button', 'file'].includes(t.type);
    if (!(e.metaKey || e.ctrlKey) || e.altKey || typing || document.querySelector('dialog[open]')) return;
    if (key === 'z') e.shiftKey ? redo() : undo();
    else if (key === 'y' && e.ctrlKey) redo();
    else return;
    e.preventDefault()
});
