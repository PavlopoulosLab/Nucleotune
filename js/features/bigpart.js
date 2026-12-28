'use strict';
// Every section of the panel can be enlarged: it moves, with all its controls, into a large window over the page. The
// play bar stays free, so that a change can be heard at once. While the window is open, any section that is opened comes
// into it.
$('panel').insertAdjacentHTML('afterend', '<section id="bigPart" role="dialog" aria-labelledby="bigPartTitle" hidden><header id="bigPartHead"><h2 id="bigPartTitle" tabindex="-1"></h2><label class="push">Section <select id="bigPartWhich"></select></label><button id="bigPartClose">Back to the panel</button></header><div id="bigPartBody"><div class="part"></div></div><div id="bigPartCorner" aria-hidden="true"></div></section>');
const BIG_PART = 'ss-big-part';
let bigAt = -1,
    bigStands = null; // where it stands, also where nothing can be stored
tabButtons.forEach((b, i) => {
    const grow = document.createElement('button');
    grow.className = 'grow';
    grow.innerHTML = GROW_ICON + '<span>Enlarge</span>';
    grow.setAttribute('aria-label', 'Enlarge ' + pages[i]);
    grow.dataset.tip = 'growSection';
    grow.onclick = () => {
        if (page !== i || $('p' + i).hidden) tab(i);
        enlargePart(i)
    };
    b.after(grow)
});

// Where the window stands: as it was left, but never off the screen or over the play bar.
function bigPartPlace(wide, high) {
    const kept = bigStands ?? parsed(stored('localStorage', BIG_PART)),
        own = kept && ['x', 'y', 'w', 'h'].every(k => Number.isFinite(kept[k])),
        w = Math.min(wide, own ? clamp(kept.w, 320, 4000) : Math.min(1120, Math.round(wide * .86))),
        h = Math.min(high, own ? clamp(kept.h, 220, 4000) : Math.round(high * .86));
    return { x: clamp(own ? kept.x : Math.round((wide - w) / 2), 0, wide - w), y: clamp(own ? kept.y : Math.round((high - h) / 2), 0, high - h), w, h }
}
const bigPartRoom = () => [globalThis.innerWidth || 1200, (globalThis.innerHeight || 800) - ($('bar').getBoundingClientRect?.().height || 0)];
function keepBigPart(place) {
    bigStands = place;
    storage('localStorage', s => s.setItem(BIG_PART, JSON.stringify(place)));
    placeBigPart()
}
function placeBigPart() {
    const { x, y, w, h } = bigPartPlace(...bigPartRoom());
    for (const [k, v] of [['left', x], ['top', y], ['width', w], ['height', h]]) $('bigPart').style[k] = v + 'px';
    return { x, y, w, h }
}
// The section goes back to its place, where a line said that it was away.
function returnPart() {
    if (bigAt < 0) return;
    const away = partOf(bigAt).querySelector('.away');
    away.replaceWith($('p' + bigAt));
    partOf(bigAt).classList.remove('isAway');
    bigAt = -1
}
function enlargePart(i) {
    if (i === bigAt) return;
    returnPart();
    const away = document.createElement('div'),
        body = $('p' + i),
        back = document.createElement('button');
    away.className = 'away';
    back.textContent = 'Bring it back';
    back.dataset.tip = 'returnSection';
    back.onclick = () => closeBigPart();
    away.append('Open in the large window. ', back);
    body.replaceWith(away);
    partOf(i).classList.add('isAway');
    const home = $('bigPartBody').children[0];
    home.dataset.group = partOf(i).dataset.group;
    home.replaceChildren(body);
    bigAt = i;
    const fresh = $('bigPart').hidden;
    $('bigPart').hidden = false;
    $('bigPartTitle').textContent = pages[i];
    const groups = exporting ? [EXPORT] : VIEW_GROUPS[view];
    $('bigPartWhich').innerHTML = groups.map(k => '<optgroup label="' + MENU[k][0] + '">' + MENU[k][2].filter(j => !partOf(j).classList.contains('none')).map(j => '<option value="' + j + '">' + esc(pages[j]) + '</option>').join('') + '</optgroup>').join('');
    $('bigPartWhich').value = String(i);
    $('bigPartBody').scrollTop = 0;
    placeBigPart();
    if (fresh && fromKeyboard()) focusByKey($('bigPartTitle'));
    redrawPart()
}
// Pictures drawn to the width of their box are drawn again.
function redrawPart() {
    if (!cols.length) return;
    globalThis.dispatchEvent?.(new Event('resize'));
    refresh()
}
function closeBigPart() {
    if (bigAt < 0) return;
    const i = bigAt;
    returnPart();
    $('bigPart').hidden = true;
    if (fromKeyboard()) focusByKey(tabButtons[i]);
    redrawPart()
}
$('bigPartWhich').onchange = () => tab(+val('bigPartWhich'));
window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && bigAt >= 0 && !document.querySelector('dialog[open]')) closeBigPart()
});
window.addEventListener('resize', () => {
    if (bigAt >= 0) placeBigPart()
});
const tabBeforeBig = tab;
tab = function(i, scroll = false) {
    if (bigAt < 0) return tabBeforeBig(i, scroll);
    tabBeforeBig(i);
    enlargePart(i)
};
// A second press on the heading of the section that is away brings it back.
const pressHeading = ACTIONS.tab;
ACTIONS.tab = (i, ...rest) => i === bigAt ? closeBigPart() : pressHeading(i, ...rest);
const foldBeforeBig = foldSections;
foldSections = function() {
    foldBeforeBig();
    closeBigPart()
};
// Another workspace has other sections.
const viewBeforeBig = setView;
setView = function(...args) {
    const was = view;
    viewBeforeBig(...args);
    if (bigAt >= 0 && (view !== was || partOf(bigAt).hidden)) closeBigPart()
};
// The heading moves the window and the corner changes its size.
for (const [id, move] of [['bigPartHead', (p, dx, dy) => ({ ...p, x: p.x + dx, y: p.y + dy })], ['bigPartCorner', (p, dx, dy) => ({ ...p, w: p.w + dx, h: p.h + dy })]]) $(id).onpointerdown = e => {
    if (e.target.closest?.('button, select, label')) return;
    e.preventDefault();
    const box = $(id),
        from = placeBigPart(),
        { clientX, clientY } = e;
    box.setPointerCapture?.(e.pointerId);
    box.onpointermove = m => keepBigPart(move(from, m.clientX - clientX, m.clientY - clientY));
    box.onpointerup = box.onpointercancel = () => {
        box.onpointermove = box.onpointerup = box.onpointercancel = null;
        if (id === 'bigPartCorner') redrawPart()
    }
};
