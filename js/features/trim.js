'use strict';
// The box on the timeline: pull its ends to choose the part that plays, or its middle to move the part along.
let pulling = null; // { what, from, a, b }: what is held, the column where that began, and the part as it then was
let trimmed = null; // the part while it is being changed, before it plays

const partShown = () => trimmed ?? [A, B],
    // The column edge under a place on the screen, from 0 before the first column to L after the last.
    edgeAt = x => {
        const box = $('trim').getBoundingClientRect();
        return clamp((x - box.left) / box.width, 0, 1) * L
    };

function showTrim() {
    if (!cols.length) return;
    const [a, b] = partShown(),
        left = a / L * 100,
        right = (b + 1) / L * 100;
    $('trimBox').style.left = $('trimStart').style.left = left + '%';
    $('trimBox').style.width = right - left + '%';
    $('trimEnd').style.left = right + '%';
    for (const [id, value, least, most] of [['trimStart', a, 0, b], ['trimEnd', b, a, L - 1]]) {
        $(id).setAttribute('aria-valuemin', String(least + 1));
        $(id).setAttribute('aria-valuemax', String(most + 1));
        $(id).setAttribute('aria-valuenow', String(value + 1));
        $(id).setAttribute('aria-valuetext', 'Column ' + (value + 1) + ' of ' + L)
    }
    $('trimAll').hidden = A === 0 && B === L - 1;
    $('trimNow').hidden = !trimmed;
    // In the middle of the box, but never past the ends of the timeline.
    $('trimNow').style.left = clamp((left + right) / 2, 12, 88) + '%';
    $('trimNow').textContent = b > a ? 'Columns ' + (a + 1) + ' to ' + (b + 1) : 'Column ' + (a + 1)
}
// What a pull on the box makes of the part. One column always stays.
function pulled({ what, from, a, b }, edge) {
    if (what === 'trimStart') return [clamp(Math.round(edge), 0, b), b];
    if (what === 'trimEnd') return [a, clamp(Math.round(edge) - 1, a, L - 1)];
    const by = clamp(Math.round(edge - from), -a, L - 1 - b);
    return [a + by, b + by]
}
// While the box is pulled, the alignment and the other pictures show the part at once, at most once a frame.
// Only the drawing follows: what plays is worked out when the box is let go.
let pullFrame = 0;
function followPull() {
    if (pullFrame) return;
    pullFrame = (window.requestAnimationFrame ?? (f => setTimeout(f, 16)))(() => {
        pullFrame = 0;
        if (!trimmed || !pulling) return;
        [A, B] = trimmed;
        draw()
    })
}
function playPart(a, b) {
    if (a === A && b === B) return;
    $('from').value = a + 1;
    $('to').value = b + 1;
    range()
}

for (const id of ['trimBox', 'trimStart', 'trimEnd']) {
    const e = $(id);
    e.addEventListener('pointerdown', p => {
        if (p.button || pulling) return;
        e.setPointerCapture?.(p.pointerId);
        pulling = { what: id, from: edgeAt(p.clientX), a: A, b: B };
        trimmed = [A, B];
        showTrim()
    });
    const letGo = keep => () => {
        if (pulling?.what !== id) return;
        const part = trimmed;
        // The pictures followed the pull; the music and everything worked out from the range follow now, once.
        [A, B] = [pulling.a, pulling.b];
        pos = clamp(pos, A, B);
        pulling = trimmed = null;
        if (keep) playPart(...part);
        if (!keep || part[0] === A && part[1] === B) draw();
        showTrim()
    };
    e.addEventListener('pointermove', p => {
        if (pulling?.what !== id) return;
        if (buttonUp(p)) return letGo(true)();
        trimmed = pulled(pulling, edgeAt(p.clientX));
        showTrim();
        followPull()
    });
    e.addEventListener('pointerup', letGo(true));
    for (const type of ['pointercancel', 'lostpointercapture']) e.addEventListener(type, letGo(false))
}
for (const id of ['trimStart', 'trimEnd']) $(id).addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const start = id === 'trimStart',
        by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10, Home: -L, End: L }[e.key];
    if (!by) return;
    // These keys move the position elsewhere on the page.
    e.preventDefault();
    e.stopPropagation();
    playPart(start ? clamp(A + by, 0, B) : A, start ? B : clamp(B + by, A, L - 1))
});
$('trimAll').onclick = () => {
    playPart(0, L - 1);
    // The button is gone now, and the keyboard goes on from the box.
    $('trimStart').focus()
};

const drawBeforeTrim = draw;
draw = function() {
    drawBeforeTrim();
    showTrim()
};
