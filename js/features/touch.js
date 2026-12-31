'use strict';
// Small screens, touch and keyboard: the menu, where the focus goes when its control is gone, and swiping along the alignment.
function showMenu(open) {
    $('menu').classList.toggle('open', open);
    $('menuOpen').setAttribute('aria-expanded', String(open))
}
$('menuOpen').onclick = () => showMenu(!$('menu').classList.contains('open'));
// Any click outside the menu button closes it, also a click on a button in the menu. A menu of choices in it stays open while you choose.
document.addEventListener('click', e => {
    if (!e.target.closest?.('#menuOpen') && !e.target.closest?.('#menu label, #menu select')) showMenu(false)
});
// After a choice in one of them, the menu closes.
for (const pick of $('menu').querySelectorAll('select')) pick.addEventListener('change', () => showMenu(false));
window.addEventListener('keydown', e => {
    if (e.key === 'Escape') showMenu(false)
});

/* the focus */
// A button that hides, switches itself off or is written anew loses the focus, and the next Tab would start at the top of
// the page. The focus goes to the same button where it was written anew, or to what opened the part that closed. Any other
// button beside it is one the visitor did not choose, and the next Enter would press it. So there the focus rests on the
// place around it, where Enter does nothing and Tab goes on from. Space can only pause there, and Escape leaves it. A button
// that was off only while it worked gets the focus back. After a mouse click a lost focus stays lost until the next Tab, and
// Space stays with Play.
const PRESSABLE = 'button, a[href], select, summary, input[type=checkbox], input[type=range]',
    pointed = new WeakSet, // the controls that were reached with a pointer, until the keyboard reaches or presses them
    openers = new WeakMap; // for each window, what had the focus before it opened, and whether a pointer opened it
let focused = null, // the control last in focus, and its place in everything around it: [[parent, number], ...]
    letBe = false, // whether a lost focus is left alone
    tabbed = false, // whether the focus is moving because of the Tab key
    rest = null, // the place where the focus rests
    justMoved = false;
const inSight = e => e.isConnected && (e.checkVisibility?.() ?? e.getClientRects().length > 0),
    canPress = e => !!e && inSight(e) && !e.disabled,
    resting = () => !!rest && document.activeElement === rest;
// For code that moves the focus by itself. After a mouse click it should not, or the next Space would press what it gave the focus to.
function fromKeyboard() {
    return !letBe
}
// Where the keyboard is in use, Space is for the control that gets the focus, even if the mouse was there before.
function focusByKey(e) {
    pointed.delete(e);
    e.focus()
}

// A slider has no use for Space. A button or a tick box has, but not after a mouse click, which was all it was wanted for.
// That also holds when a window it opened, or that Play opened, gives the focus back. In the window Space is for its controls.
function spaceIsPlay(e) {
    return !e.closest('dialog, #explainBox') && (e.type === 'range' || pointed.has(e) && (['BUTTON', 'SUMMARY'].includes(e.tagName) || ['checkbox', 'radio'].includes(e.type)))
}
// Firefox presses a button when Space comes up, so a press that Play has had is stopped there too.
let spaceTaken = false;
window.addEventListener('keyup', e => {
    if (e.code !== 'Space') return;
    if (spaceTaken) e.preventDefault();
    spaceTaken = false
});

function isLost() {
    const now = document.activeElement;
    return !now || now === document.body || !inSight(now) || !!now.disabled
}

function noteFocus(e) {
    // Nor the loading page, which is gone when a window that opened over it closes.
    if (!e?.parentElement || e === document.body || e === rest || e.closest('#loading')) return;
    const around = [],
        home = e.closest('dialog');
    for (let at = e; at.parentElement; at = at.parentElement) around.push([at.parentElement, Array.from(at.parentElement.children).indexOf(at)]);
    if (home && focused && focused.e.closest('dialog') !== home) openers.set(home, { from: focused, letBe });
    focused = { e, around }
}

// The control to go on from. Where it is only a neighbor there is a place to rest, and on which side of the old one it is.
function standIn({ e, around }) {
    const shut = e.closest('dialog');
    if (shut && !shut.open) return openers.has(shut) ? standIn(openers.get(shut).from) : null;
    if (canPress(e)) return { to: e };
    if (!e.isConnected) {
        // With another name it does the same to something else, as the next cross of a list does.
        const name = x => x.getAttribute('aria-label'),
            same = x => x.id === e.id && x.dataset.do === e.dataset.do && x.dataset.edit === e.dataset.edit && name(x) === name(e),
            twin = (e.id || e.dataset.do || e.dataset.edit) && Array.from(document.querySelectorAll(e.tagName)).find(same);
        if (canPress(twin)) return { to: twin }
    }
    // A section that closed leads to the heading of the one that opened.
    const part = around.find(([p]) => p.classList.contains('part'))?.[0];
    if (part && !inSight(part.children[1]) && canPress(tabButtons[page])) return { to: tabButtons[page], place: tabButtons[page].parentElement, side: 0 };
    for (const [p] of around) {
        const opener = p.id && !inSight(p) && Array.from(document.querySelectorAll('[aria-controls=' + p.id + ']')).find(canPress);
        if (opener) return { to: opener }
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
        if (list.length) {
            const to = list.find(x => x.textContent === e.textContent) ?? list.at(before.length ? -1 : 0);
            // The whole page is no place to rest, only the part of it with the neighbor.
            return { to, place: p === document.body ? children.find(c => c.contains(to)) : p, side: before.length ? -1 : 1 }
        }
        if (p.tagName === 'DIALOG') break
    }
    return null
}

function restAt(place) {
    rest = place;
    if (place.getAttribute('tabindex') === null) {
        place.setAttribute('tabindex', '-1');
        // Or a later click beside its buttons would bring the focus here.
        place.addEventListener('blur', () => place.removeAttribute('tabindex'), { once: true })
    }
    place.focus({ preventScroll: true });
    giveBack()
}
// To the button that was off, as soon as it is on again.
function giveBack() {
    if (!resting() || !focused.e.isConnected) return;
    if (!canPress(focused.e)) return setTimeout(giveBack, 250);
    justMoved = true;
    focused.e.focus()
}

// Back to the page as a whole, where Space is Play.
function leaveRest() {
    rest.blur();
    letBe = true
}

// `tab` is the press of the Tab key, which goes on from here by itself.
function keepFocus(tab = null) {
    if (!focused || !isLost() && !(tab && resting())) return;
    const shut = focused.e.closest('dialog');
    if (!tab && (letBe || shut && !shut.open && openers.get(shut)?.letBe)) return;
    const found = standIn(focused);
    // Still there and only left, as after a click beside it.
    if (!found || found.to === focused.e && !resting()) return;
    if (found.place && !tab) return restAt(found.place);
    justMoved = true;
    found.to.focus();
    // The neighbor on this side is the next stop itself.
    if (tab && (tab.shiftKey ? found.side < 0 : found.side > 0)) tab.preventDefault()
}
window.addEventListener('focusin', e => {
    if (tabbed) pointed.delete(e.target);
    noteFocus(e.target)
});
window.addEventListener('pointerdown', e => {
    letBe = true;
    tabbed = false;
    const control = e.target.closest?.(PRESSABLE) ?? e.target.closest?.('label')?.control;
    if (control) pointed.add(control);
    if (resting()) rest.blur()
}, true);
window.addEventListener('keydown', e => {
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    tabbed = e.key === 'Tab';
    // Its release may have gone to another window.
    if (!e.repeat) spaceTaken = false;
    const press = e.key === 'Enter' || e.key === ' ';
    // Enter that is still held down was meant for the button before.
    if (e.repeat && justMoved && press) return e.preventDefault();
    justMoved = false;
    // What changed later than any of the checks below.
    if (e.key === 'Tab') {
        letBe = false;
        return keepFocus(e)
    }
    if (resting()) {
        // The button that was pressed is off or gone, so a press does nothing. But Space may always pause the music.
        if (press && (e.key === 'Enter' || e.repeat || !playing)) {
            e.preventDefault();
            return e.stopImmediatePropagation()
        }
        if (e.ctrlKey || e.metaKey) return;
        // Escape may first close what is around the place, and then the focus goes to what opened that.
        if (e.key === 'Escape') return setTimeout(() => resting() && inSight(rest) && leaveRest());
        // Any other key is meant for the page, and so are those that follow.
        return leaveRest()
    }
    // A key that found no control was meant for the page.
    letBe = isLost();
    // The list around it may have grown since.
    if (!letBe && focused?.e === e.target) noteFocus(e.target)
}, true);
// Some parts are written only when their sound or file is ready.
const checkFocus = () => [0, 400].forEach(ms => setTimeout(() => keepFocus(), ms));
let labelPressed = null; // by a pointer
window.addEventListener('click', e => {
    // A keyboard or a screen reader sends a click without a pointer. So does the page itself, and a label for its control.
    const byLabel = !!labelPressed && labelPressed.control === e.target;
    labelPressed = e.detail ? e.target.closest?.('label') : null;
    if (!e.detail && e.isTrusted !== false && !byLabel) {
        letBe = false;
        pointed.delete(e.target)
    }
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
