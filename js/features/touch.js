'use strict';
// Small screens, touch and keyboard: the menu, where the focus goes when its control is gone, and swiping along the alignment.
function showMenu(open) {
    $('menu').classList.toggle('open', open);
    $('menuOpen').setAttribute('aria-expanded', String(open))
}
$('menuOpen').onclick = () => showMenu(!$('menu').classList.contains('open'));
// Any click outside the menu button closes it, also a click on something in the menu. The tick box stays in sight with its note.
document.addEventListener('click', e => {
    if (!e.target.closest?.('#menuOpen') && !e.target.closest?.('#keepRow')) showMenu(false)
});
window.addEventListener('keydown', e => {
    if (e.key === 'Escape') showMenu(false)
});

/* the focus */
// A button that hides, switches itself off or is written anew loses the focus, and the next Tab would start at the top of
// the page. One rule for all of them: the focus goes to the same button where it was written anew, else to what opens
// the part that closed, else to the nearest control. Whoever uses a mouse has no need of it, and keeps Space for Play.
const PRESSABLE = 'button, a[href], select, summary, input[type=checkbox], input[type=range]',
    openers = new WeakMap; // for each window, what had the focus before it opened
let focused = null, // the control last in focus, and its place in everything around it: [[parent, number], ...]
    byPointer = false,
    justMoved = false;
const inSight = e => e.isConnected && (e.checkVisibility?.() ?? e.getClientRects().length > 0),
    canPress = e => !!e && inSight(e) && !e.disabled;

function noteFocus(e) {
    if (!e?.parentElement || e === document.body) return;
    const around = [],
        home = e.closest('dialog');
    for (let at = e; at.parentElement; at = at.parentElement) around.push([at.parentElement, Array.from(at.parentElement.children).indexOf(at)]);
    if (home && focused && focused.e.closest('dialog') !== home) openers.set(home, focused);
    focused = { e, around }
}

function standIn({ e, around }) {
    const shut = e.closest('dialog');
    if (shut && !shut.open) return openers.has(shut) ? standIn(openers.get(shut)) : null;
    if (canPress(e)) return e;
    if (!e.isConnected) {
        const same = x => x.id === e.id && x.dataset.do === e.dataset.do && x.dataset.edit === e.dataset.edit,
            twin = (e.id || e.dataset.do || e.dataset.edit) && Array.from(document.querySelectorAll(e.tagName)).find(same);
        if (canPress(twin)) return twin
    }
    // A section that closed leads to the heading of the one that opened.
    const part = around.find(([p]) => p.classList.contains('part'))?.[0];
    if (part && !inSight(part.children[1]) && canPress(tabButtons[page])) return tabButtons[page];
    for (const [p] of around) {
        const opener = p.id && !inSight(p) && Array.from(document.querySelectorAll('[aria-controls=' + p.id + ']')).find(canPress);
        if (opener) return opener
    }
    // Of two that are equally near, the one before it.
    for (const [p, place] of around) {
        if (!inSight(p)) continue;
        const children = Array.from(p.children),
            all = Array.from(p.querySelectorAll(PRESSABLE)).filter(canPress).map(x => ({ x, at: children.findIndex(c => c.contains(x)) })),
            far = Math.min(...all.map(({ at }) => Math.abs(at - place))),
            near = all.filter(({ at }) => Math.abs(at - place) === far),
            before = near.filter(({ at }) => at < place),
            list = (before.length ? before : near).map(({ x }) => x);
        if (list.length) return list.find(x => x.textContent === e.textContent) ?? list.at(before.length ? -1 : 0);
        if (p.tagName === 'DIALOG') break
    }
    return null
}

function keepFocus() {
    const now = document.activeElement;
    if (byPointer || !focused || now && now !== document.body && inSight(now) && !now.disabled) return;
    const next = standIn(focused);
    // Still there and only left, as after a click beside it.
    if (!next || next === focused.e) return;
    justMoved = true;
    next.focus()
}
window.addEventListener('focusin', e => noteFocus(e.target));
window.addEventListener('pointerdown', () => byPointer = true, true);
window.addEventListener('keydown', e => {
    byPointer = false;
    // Enter that is still held down was meant for the button before.
    if (e.repeat && justMoved && e.key === 'Enter') return e.preventDefault();
    justMoved = false;
    // What changed later than any of the checks below.
    if (e.key === 'Tab') keepFocus();
    // The list around it may have grown since.
    else if (focused?.e === e.target) noteFocus(e.target)
}, true);
// Some parts are written only when their sound or file is ready.
const checkFocus = () => [0, 400].forEach(ms => setTimeout(keepFocus, ms));
window.addEventListener('click', e => {
    // A keyboard or a screen reader sends a click without a pointer. One made by the page itself, as for a download, says nothing.
    if (!e.detail && e.isTrusted !== false) byPointer = false;
    checkFocus()
});
for (const type of ['keydown', 'change']) window.addEventListener(type, checkFocus);
window.addEventListener('close', checkFocus, true);

let swipe = null;
const swipeTo = x => {
    const target = clamp(swipe.pos - Math.round((x - swipe.x) / cell), A, B);
    if (target !== pos) seek(target)
};
$('grid').addEventListener('pointerdown', e => swipe = e.pointerType === 'mouse' ? null : { x: e.clientX, pos });
// While something plays, moving restarts the sound, so it waits for the finger to lift.
$('grid').addEventListener('pointermove', e => {
    if (swipe && !playing) swipeTo(e.clientX)
});
$('grid').addEventListener('pointerup', e => {
    if (swipe && Math.abs(e.clientX - swipe.x) > cell / 2) swipeTo(e.clientX);
    swipe = null
});
$('grid').addEventListener('pointercancel', () => swipe = null);
