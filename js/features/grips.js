'use strict';
// A handle under the main box of each view in the middle: drag it, or use the arrow keys on it, to make the box
// taller or shorter. What lies below moves down and the middle scrolls. Double-click fits the box again.
// Each view keeps its own height in this browser.
const GRIPS = { score: 'notes', sheet: 'sheetScroll', waves: 'waves', piano: 'pianoStage', rows: 'aligncard', structure: 'structure', maps: 'maps', plots: 'plots' },
    GRIP_NAMES = { score: 'score', sheet: 'sheet music', waves: 'waves', piano: 'piano', rows: 'alignment', structure: 'structure', maps: 'maps', plots: 'plots' },
    gripKey = show => 'ss-height-' + show,
    // Pictures drawn to the size of their box follow it.
    regrip = () => {
        globalThis.dispatchEvent?.(new Event('resize'));
        if (cols.length) draw()
    };

function gripHeight(show, px) {
    const box = $(GRIPS[show]),
        grip = $('grip-' + show);
    if (px == null) {
        box.classList.remove('sized');
        box.style.removeProperty('--sized-h');
        grip.removeAttribute('aria-valuenow');
        storage('localStorage', s => s.removeItem(gripKey(show)));
        return
    }
    px = clamp(Math.round(px), 140, Math.max(200, (globalThis.innerHeight || 900) * 2));
    box.classList.add('sized');
    box.style.setProperty('--sized-h', px + 'px');
    grip.setAttribute('aria-valuenow', String(px));
    storage('localStorage', s => s.setItem(gripKey(show), String(px)))
}
// The name the sheet music had for it first.
const sheetHeight = px => gripHeight('sheet', px);

for (const [show, id] of Object.entries(GRIPS)) {
    $(id).insertAdjacentHTML('afterend', '<div class="viewGrip" data-tip="viewGrip" id="grip-' + show + '" data-for="' + show + '" role="separator" aria-orientation="horizontal" aria-valuemin="140" aria-label="Height of the ' + GRIP_NAMES[show] + '" tabindex="0"></div>');
    const grip = $('grip-' + show),
        kept = Number(stored('localStorage', gripKey(show)));
    if (kept > 0) gripHeight(show, kept);
    grip.onpointerdown = e => {
        e.preventDefault();
        const top = $(id).getBoundingClientRect().top;
        grip.setPointerCapture?.(e.pointerId);
        grip.classList.add('dragging');
        grip.onpointermove = m => (gripHeight(show, m.clientY - top), regrip());
        grip.onpointerup = grip.onpointercancel = () => {
            grip.onpointermove = grip.onpointerup = grip.onpointercancel = null;
            grip.classList.remove('dragging')
        }
    };
    grip.ondblclick = () => (gripHeight(show, null), regrip());
    grip.onkeydown = e => {
        const step = e.shiftKey ? 80 : 20,
            now = $(id).getBoundingClientRect().height;
        if (e.key === 'ArrowDown') gripHeight(show, now + step);
        else if (e.key === 'ArrowUp') gripHeight(show, now - step);
        else if (e.key === 'Home' || e.key === 'Escape') gripHeight(show, null);
        else return;
        regrip();
        e.preventDefault();
        e.stopPropagation()
    }
}
