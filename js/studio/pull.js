'use strict';
// Lines that are dragged: they move only while the main mouse button, a finger or a pen is down.
let restLine = null;

// The button is up, though its release never reached the page: it happened outside the window or under a menu.
const buttonUp = e => e.buttons === 0;

// `start` is called when the line is taken, and returns { move, end }. The line moves once a frame.
function onPull(line, start) {
    line.onpointerdown = e => {
        if (e.button) return;
        restLine?.();
        e.preventDefault();
        const { move, end } = start(e),
            mine = m => m.pointerId === e.pointerId;
        let last = null;
        const follow = () => {
                const m = last;
                last = null;
                if (m) move(m)
            },
            rest = () => {
                line.onpointermove = line.onpointerup = line.onpointercancel = line.onlostpointercapture = restLine = null;
                line.classList.remove('dragging');
                // The last place counts, even if there was no frame to draw it yet.
                follow();
                end?.()
            };
        restLine = rest;
        line.setPointerCapture?.(e.pointerId);
        line.classList.add('dragging');
        line.onpointermove = m => {
            if (!mine(m)) return;
            if (buttonUp(m)) return rest();
            if (!last) requestAnimationFrame(follow);
            last = m
        };
        line.onpointerup = line.onpointercancel = line.onlostpointercapture = m => mine(m) && rest()
    }
}
window.addEventListener('blur', () => restLine?.());
