import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

// Pulls a line with the mouse. The browser draws once a frame, here when `frame` is called.
function pulling(id, url = '?view=play') {
    const page = openStudio({ url }),
        frames = [],
        line = page.$(id),
        mouse = (more = {}) => ({ pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: 0, clientY: 0, preventDefault() {}, ...more });
    page.give('requestAnimationFrame', f => frames.push(f));
    return {
        ...page, line,
        // Pressed at the lower edge of the box, so that the place of the mouse is the height.
        down: more => line.onpointerdown?.(mouse({ clientY: page.run("$(GRIPS.score).getBoundingClientRect().height"), ...more })),
        move: (y, more) => line.onpointermove?.(mouse({ clientY: y, ...more })),
        up: more => line.onpointerup?.(mouse({ buttons: 0, ...more })),
        frame: () => { for (const f of frames.splice(0)) f() },
        height: () => page.run("$(GRIPS.score).style.getPropertyValue('--sized-h')")
    }
}

test('a line follows the mouse while its button is down, and rests when it is let go', () => {
    const { down, move, up, frame, height, line, run } = pulling('grip-score');
    const tall = run("$(GRIPS.score).getBoundingClientRect().height");
    down({ clientY: tall + 22 });
    assert.equal(line.classList.contains('dragging'), true);
    move(tall + 72);
    frame();
    assert.equal(height(), Math.max(140, tall + 50) + 'px', 'it moves as far as the mouse, from where that took it');
    move(320 + 22);
    up();
    assert.equal(height(), '320px', 'the last place counts, even if it was not drawn yet');
    assert.equal(line.classList.contains('dragging'), false);
    move(500);
    frame();
    assert.equal(height(), '320px')
});

test('a line rests when the release was missed, such as outside the window or under a menu', () => {
    const { down, move, frame, height, line } = pulling('grip-score');
    down();
    move(300);
    frame();
    // The mouse comes back with no button down.
    move(500, { buttons: 0 });
    frame();
    assert.equal(height(), '300px');
    assert.equal(line.classList.contains('dragging'), false);
    move(600);
    frame();
    assert.equal(height(), '300px')
});

test('a line rests when the pointer is taken away or the window loses the keyboard', () => {
    for (const end of [p => p.line.onlostpointercapture({ pointerId: 1 }), p => p.line.onpointercancel({ pointerId: 1 }), p => p.fire('blur')]) {
        const p = pulling('grip-score');
        p.down();
        p.move(300);
        p.frame();
        end(p);
        p.move(500);
        p.frame();
        assert.equal(p.height(), '300px')
    }
});

test('only the main button pulls a line, and only the pointer that took it', () => {
    const { down, move, frame, height, line } = pulling('grip-score');
    down({ button: 2, buttons: 2 });
    assert.equal(line.classList.contains('dragging'), false);
    down();
    move(300);
    move(700, { pointerId: 2 });
    frame();
    assert.equal(height(), '300px')
});

test('the edge of the panel and the line over the rows of a plot follow the same rule', () => {
    for (const [id, url, now] of [['panelEdge', '?view=play', 'kept.width'], ['plotAlignGrip', '?view=stats', 'alignH']]) {
        const { down, move, frame, run, line } = pulling(id, url);
        down({ clientX: 400, clientY: 400 });
        move(350, { clientX: 450 });
        frame();
        const at = run(now);
        assert.ok(at > 0, id);
        move(100, { clientX: 600, buttons: 0 });
        frame();
        assert.equal(run(now), at, id);
        assert.equal(line.classList.contains('dragging'), false, id)
    }
});

test('the other things that are pulled let go too when the release was missed', () => {
    const { run, $ } = pulling('plotCanvas', '?view=stats'),
        at = (x, buttons) => ({ pointerId: 1, pointerType: 'mouse', button: 0, buttons, clientX: x, clientY: 10, target: { setPointerCapture() {} } });
    $('plotCanvas').onpointerdown(at(10, 1));
    $('plotCanvas').onpointermove(at(60, 1));
    const yaw = run('plotTurn.yaw');
    $('plotCanvas').onpointermove(at(200, 0));
    $('plotCanvas').onpointermove(at(300, 0));
    assert.equal(run('plotTurn.yaw'), yaw);
    $('spectrum').onpointerdown(at(10, 1));
    $('spectrum').onpointermove(at(60, 0));
    assert.equal(run('drag'), null);
    $('shape3d').onpointerdown(at(10, 1));
    $('shape3d').onpointermove(at(60, 0));
    assert.equal(run('grip'), null);
    run("(dragged = { note: {}, frame: {}, x: 0, y: 0 }, drawEditor = () => {}, 1)");
    $('editor').onpointermove(at(60, 0));
    assert.equal(run('dragged'), null)
});
