// Reading, reaching and moving around without a mouse, on a small screen, or in the light theme.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio, read } from './helpers/studio.js';
import { parse } from './helpers/dom.js';

const studioCss = read('css/studio.css'),
    themeCss = read('css/theme.css');

/* colors */
const block = (css, selector) => css.slice(css.indexOf(selector + ' {')).match(/\{([^}]*)\}/)[1],
    colorsIn = text => Object.fromEntries([...text.matchAll(/--([\w-]+): ([^;]+);/g)].map(m => [m[1], m[2]])),
    LIGHT = colorsIn(block(themeCss, ':root')),
    DARK = { ...LIGHT, ...colorsIn(block(themeCss, ':root[data-tone="dark"]')) },
    // Every theme, light or dark in tone, with the colors it changes.
    THEMES = { light: LIGHT, dark: DARK, contrast: { ...LIGHT, ...colorsIn(block(themeCss, ':root[data-theme="contrast"]')) }, colorblind: { ...LIGHT, ...colorsIn(block(themeCss, ':root[data-theme="colorblind"]')) }, 'colorblind-dark': { ...DARK, ...colorsIn(block(themeCss, ':root[data-theme="colorblind-dark"]')) } },
    luminance = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0),
    contrast = (a, b) => {
        const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
        return (x + .05) / (y + .05)
    };

// The rules of studio.css that hold in a window of this size, in order. Only plain sizes are read, which is all this page uses.
function rulesAt(width, height) {
    const css = studioCss.replace(/\/\*[\s\S]*?\*\//g, ''),
        out = [];
    let at = 0;
    const read = (text, on) => {
        for (const [, head, body] of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (on) out.push([head.trim(), body.trim()])
    };
    for (const m of css.matchAll(/@media ([^{]+)\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)) {
        read(css.slice(at, m.index), true);
        at = m.index + m[0].length;
        read(m[2], m[1].split(',').some(q => [...q.matchAll(/\(([^)]*)\)/g)].every(([, x]) => {
            const [, side, name, size] = /(max|min)-(width|height): (\d+)px/.exec(x) ?? [];
            return side && (side === 'max' ? (name === 'width' ? width : height) <= +size : (name === 'width' ? width : height) >= +size)
        })))
    }
    read(css.slice(at), true);
    return out
}
const lastValue = (rules, name, property) => rules.filter(([head]) => head.split(',').some(s => s.trim() === name)).flatMap(([, body]) => [...body.matchAll(/([\w-]+): ([^;]+)/g)]).filter(m => m[1] === property).at(-1)?.[2];

test('Undo and Redo stay in the top bar at every width', () => {
    for (const width of [320, 360, 390, 768, 860, 1300]) {
        const rules = rulesAt(width, 800);
        for (const id of ['#undo', '#redo']) assert.notEqual(lastValue(rules, id, 'display'), 'none', id + ' at ' + width)
    }
});

test('a page magnified four times scrolls as a whole, with no bars in the way', () => {
    const small = rulesAt(320, 256);
    assert.equal(lastValue(small, '#bar', 'position'), 'static');
    // A phone on its side has the room, and keeps the play bar at hand.
    assert.equal(lastValue(rulesAt(740, 360), '#bar', 'position'), 'sticky')
});

test('the ring around what has the focus stands out in both themes', () => {
    for (const selector of [':focus-visible', '.file:focus-within', '.explained']) {
        const name = /outline: 3px solid var\(--([\w-]+)\)/.exec(block(themeCss, '\n' + selector))[1];
        for (const [theme, colors] of Object.entries(THEMES))
            for (const behind of ['bg', 'surface', 'raised', 'accent-soft'])
                assert.ok(contrast(colors[name], colors[behind]) >= 3, selector + ' on ' + behind + ', ' + theme + ': ' + contrast(colors[name], colors[behind]).toFixed(2))
    }
});

test('the skip link is out of sight however many lines it takes', () => {
    // A move by its own height hides all of it. A fixed number of pixels hides only so many lines.
    assert.match(block(themeCss, '.skip'), /top: 0; transform: translateY\(-1\d\d%\)/);
    assert.match(block(themeCss, '.skip:focus'), /transform: none/)
});

/* the Explorer */
function openExplorer() {
    const page = openStudio({ file: 'explore.html' }),
        key = (k, shiftKey = false) => page.$('position').listeners.keydown.forEach(f => f({ key: k, shiftKey, preventDefault() {} }));
    page.run("open({ text: '>a\\n' + 'ACDEFGHIKL'.repeat(16) + '\\n>b\\n' + 'ACDEFGHIKL'.repeat(16), title: 'Two', type: 'Protein' }); 1");
    // Saves columns `from` to `to`, counted from 1, with a note.
    const mark = (from, to, note) => {
        page.run(`move(${from - 1}); ${to > from ? 'mark(); move(' + (to - 1) + ');' : ''} save(); findings.at(-1).note = '${note}'; listFindings(); 1`)
    };
    return { ...page, key, mark, said: () => page.$('say').textContent }
}

test('F calls a finding by the number it has in the list', () => {
    const asked = [],
        { $, run, key, mark, said, give } = openExplorer();
    mark(142, 142, 'late');
    mark(3, 3, 'early');
    mark(50, 60, 'rng');
    run('move(0); 1');
    const heard = [];
    for (let i = 0; i < 3; i++) {
        key('f');
        heard.push(said())
    }
    assert.deepEqual(heard, ['Finding 2 of 3. Column 3. early', 'Finding 3 of 3. Range, columns 50 to 60. rng', 'Finding 1 of 3. Column 142. late']);
    give('confirm', text => (asked.push(text), false));
    const remove = [...$('findings').querySelectorAll('button')].find(b => b.textContent === 'Remove finding 1');
    remove.click();
    assert.match(asked[0], /finding 1\b.*column 142\b/i, 'the question names the place');
});

test('F reaches every finding, also those that start at the same column', () => {
    const { run, key, mark, said } = openExplorer();
    mark(2, 12, 'range');
    mark(2, 2, 'point');
    mark(142, 142, 'late');
    mark(1, 1, 'first');
    run('move(0); 1');
    const notes = back => {
        const list = [];
        for (let i = 0; i < 5; i++) {
            key('f', back);
            list.push(said().split(' ').at(-1))
        }
        return list
    };
    const forth = notes(false);
    assert.deepEqual(forth.slice(0, 4), ['first', 'point', 'range', 'late']);
    assert.match(said(), /^No later finding/);
    const back = notes(true);
    assert.deepEqual(back.slice(0, 3), ['range', 'point', 'first']);
    assert.match(said(), /^No earlier finding/);
    // One that was removed does not hold the place.
    run('move(0); 1');
    key('f');
    run('findings.splice(3, 1); listFindings(); 1');
    key('f');
    assert.match(said(), /point$/)
});

test('F goes on from where a saved range left the position', () => {
    const { run, key, mark, said } = openExplorer();
    mark(5, 5, 'early');
    mark(2, 12, 'range');
    run('move(11); reached = findings[1]; 1');
    key('f');
    assert.match(said(), /^No later finding/);
    assert.equal(run('pos'), 11);
    key('f', true);
    assert.match(said(), /^Finding 1 of 2\. .*early/);
    key('f', true);
    assert.match(said(), /range$/)
});

/* the focus */
// What the small page of the tests leaves out: what is shown, what is still there, and time.
function withFocus() {
    const page = openStudio(),
        { $, run, give } = page,
        // A button in the menu that does its work and nothing else, as Help and the rest do around a window.
        _ = run("($('menu').append(Object.assign(document.createElement('button'), { id: 'menuTry', textContent: 'Try' })), 1)"),
        Node = $('undo').constructor,
        later = [];
    Object.defineProperty(Node.prototype, 'isConnected', { configurable: true, get() {
        for (let e = this; e; e = e.parentElement) {
            if (e.tagName === 'DOCUMENT') return true;
            if (!e.parentElement?.childNodes.includes(e)) return false
        }
        return false
    } });
    Node.prototype.checkVisibility = function() {
        for (let e = this; e; e = e.parentElement) if (e.hidden || e.id === 'menu' && !e.classList.contains('open') || e.tagName === 'DIALOG' && !e.open) return false;
        return this.isConnected
    };
    Node.prototype.blur = function() { if (Node.focused === this) Node.focused = null };
    give('setTimeout', f => later.push(f));
    // As a browser does it: what cannot have the focus any longer loses it.
    const settle = () => {
        const e = Node.focused;
        if (e && (!e.isConnected || !e.checkVisibility() || e.disabled)) Node.focused = null;
        for (const f of later.splice(0)) f()
    };
    const on = e => {
        e.focus();
        page.fire('focusin', { type: 'focusin', target: e })
    };
    // Enter on a button. The listeners of the page hear it as in a browser.
    const enter = e => {
        on(e);
        page.fire('keydown', { type: 'keydown', key: 'Enter', target: e, preventDefault() {} });
        e.click();
        page.fire('click', { type: 'click', detail: 0, target: e });
        settle();
        return Node.focused
    };
    // Any key, on whatever has the focus, with what the browser and the page then do. Returns the button it pressed.
    const key = (name, more = {}) => {
        const target = Node.focused ?? $('undo').top().body,
            event = { type: 'keydown', key: name, code: name === ' ' ? 'Space' : name, target, detail: 0, preventDefault() { this.defaultPrevented = true }, stopImmediatePropagation() { this.stopped = true }, ...more };
        let pressed = null;
        page.fire('keydown', event);
        give('heard', event);
        if (!event.stopped) run('onkeydown(heard); 1');
        if (!event.defaultPrevented && target.tagName === 'BUTTON' && ['Enter', ' '].includes(name)) {
            pressed = target;
            target.click();
            page.fire('click', { type: 'click', detail: 0, target })
        }
        settle();
        return pressed
    };
    const mouse = e => {
        page.fire('pointerdown', { type: 'pointerdown', target: e });
        on(e);
        e.click();
        page.fire('click', { type: 'click', detail: 1, target: e });
        settle()
    };
    return { ...page, on, enter, settle, key, mouse, now: () => Node.focused, Node }
}
// Said by name, because a whole page is too much to print when they differ.
const nameOf = e => e ? e.id || e.dataset.do || e.textContent : 'nothing';
const LETTERS = "$('type').value = 'Protein'; load('>a\\nACDEFGHIKLMN\\n>b\\nACDEFGHIKLMN\\n>c\\nACDEFGHIKLWW', 'three'); 1";

test('the focus stays near a button that hides, switches itself off or is written anew', () => {
    const { $, run, enter, on, settle, now, fire, key, Node } = withFocus();
    run(LETTERS);
    // In the menu, which closes.
    $('menuOpen').click();
    assert.equal(nameOf(enter($('menuTry'))), 'menuOpen');
    // A window opened from the menu gives the focus back to the menu.
    $('menuOpen').click();
    on($('helpLaunch'));
    $('helpLaunch').click();
    settle();
    on($('manualClose'));
    $('manual').close();
    fire('close', { type: 'close', target: $('manual') });
    settle();
    assert.equal(nameOf(now()), 'menuOpen');
    // A button of a row that is written anew at every press.
    run('tab(2); refresh(); 1');
    const beat = $('pattern').children[1];
    enter(beat);
    assert.equal(beat.isConnected, false);
    assert.ok(now() === $('pattern').children[1], nameOf(now()));
    // The last step back switches Undo off. The focus rests on the place around it, and Redo is the next stop.
    run('startUndo(); $("tempo").value = 99; refresh(); remember(); 1');
    assert.equal($('undo').disabled, false);
    enter($('undo'));
    assert.ok(now() === $('undo').parentElement, nameOf(now()));
    key('Tab');
    assert.equal(nameOf(now()), 'redo');
    // A button that opens another section leads to its heading.
    run('tab(1); 1');
    const rows = $('p1').querySelectorAll('button').find(b => b.dataset.do === 'rows');
    enter(rows);
    assert.ok(now() === $('p16').parentElement.children[0], nameOf(now()));
    // The last of a list that gets shorter leads to the list.
    run('marks = [2, 5]; setView("science"); tab(8); lab(); 1');
    const cross = $('pins').querySelectorAll('button').find(b => b.dataset.do === 'unmark 1');
    enter(cross);
    assert.equal(nameOf(now()), 'pins');
    // Whoever uses a mouse keeps Space for Play, so nothing is moved.
    fire('pointerdown', { type: 'pointerdown', target: $('pins') });
    const last = $('pins').querySelectorAll('button').find(b => b.dataset.do === 'unmark 0');
    on(last);
    last.click();
    fire('click', { type: 'click', detail: 1, target: last });
    settle();
    assert.equal(nameOf(now()), 'nothing');
    Node.focused = null
});

test('Enter that is held down does not press what gets the focus next', () => {
    const { $, run, enter, fire } = withFocus();
    run(LETTERS);
    $('menuOpen').click();
    assert.equal(nameOf(enter($('menuTry'))), 'menuOpen');
    const press = repeat => {
        let stopped = false;
        fire('keydown', { type: 'keydown', key: 'Enter', repeat, target: $('menuOpen'), preventDefault: () => stopped = true });
        return stopped
    };
    assert.equal(press(true), true);
    assert.equal(press(false), false);
    assert.equal(press(true), false)
});

test('Space plays and pauses after a mouse click, whatever became of the button', () => {
    const { $, run, key, mouse, now } = withFocus();
    run(LETTERS);
    run('startUndo(); var plays = 0; $("play").onclick = () => plays++; 1');
    const spaces = (what, state) => {
        const before = state(),
            from = run('plays');
        for (let i = 0; i < 3; i++) assert.equal(nameOf(key(' ')), 'nothing', what);
        assert.equal(run('plays'), from + 3, what);
        assert.deepEqual(state(), before, what)
    };
    // Written anew.
    run('tab(2); refresh(); 1');
    mouse($('pattern').children[2]);
    spaces('a beat', () => run('val("custom")'));
    // One of a list that gets shorter.
    run('setView("science"); marks = [2, 5, 9]; tab(8); 1');
    mouse($('pins').querySelectorAll('button').find(b => b.dataset.do === 'unmark 1'));
    spaces('a bookmark', () => run('marks'));
    assert.deepEqual(run('marks'), [2, 9]);
    // Switched off.
    run('remember(); $("tempo").value = 99; refresh(); remember(); 1');
    while (!$('undo').disabled) mouse($('undo'));
    spaces('Undo', () => [run('val("tempo")'), $('redo').disabled]);
    // Hidden with the menu.
    mouse($('menuOpen'));
    mouse($('menuTry'));
    spaces('Save session', () => $('menu').classList.contains('open'));
    // Another key in between changes nothing, and Tab still goes on from there.
    mouse($('menuOpen'));
    mouse($('menuTry'));
    key('Shift');
    key('ArrowRight');
    assert.equal(nameOf(key(' ')), 'nothing');
    key('Tab');
    assert.equal(nameOf(now()), 'menuOpen')
});

test('Space plays after a mouse click on a button, tick box or slider that stays', () => {
    const { $, run, key, mouse, on, enter, now, fire } = withFocus();
    run(LETTERS);
    run('var plays = 0; $("play").onclick = () => plays++; setView("music"); showPiano(true); 1');
    const space = (e, more) => {
        let stopped = 0;
        const from = run('plays'),
            pressed = key(' ', { preventDefault() { this.defaultPrevented = true; stopped++ }, ...more });
        return { plays: run('plays') - from, pressed: nameOf(pressed), stopped: !!stopped }
    }, plays = { plays: 1, pressed: 'nothing', stopped: true };
    const octave = $('octaveUp'), box = $('loop'), slider = $('seek');
    for (const e of [octave, box, slider]) {
        mouse(e);
        assert.ok(now() === e, e.id + ' keeps the focus');
        const before = [run('typedOctave'), box.checked, slider.value];
        for (let i = 0; i < 3; i++) assert.deepEqual(space(), plays, e.id);
        // Also after keys that belong to the page, such as the letters of the piano.
        key('a');
        key('ArrowRight');
        assert.deepEqual(space(), plays, e.id + ' after other keys');
        // Held down it plays once.
        assert.deepEqual(space(e, { repeat: true }), { ...plays, plays: 0 }, e.id);
        assert.deepEqual([run('typedOctave'), box.checked, slider.value], before);
        assert.ok(now() === e)
    }
    // Firefox presses a button when the key comes up.
    let stopped = 0;
    const up = () => (stopped = 0, fire('keyup', { type: 'keyup', key: ' ', code: 'Space', target: now(), preventDefault: () => stopped++ }), stopped);
    space();
    assert.equal(up(), 1);
    assert.equal(up(), 0);
    // Whoever comes by keyboard presses the control itself.
    mouse(octave);
    key('Tab');
    on(octave);
    assert.deepEqual(space(), { plays: 0, pressed: 'octaveUp', stopped: false });
    assert.equal(up(), 0);
    enter(box);
    assert.equal(space().plays, 0);
    // Only on a slider it has nothing else to do.
    on(slider);
    assert.deepEqual(space(), plays);
    // Text and menus keep it.
    run('setView("science"); tab(17); 1');
    for (const id of ['motif', 'jump']) {
        const e = $(id);
        mouse(e);
        assert.ok(now() === e, e.id + ' keeps the focus');
        assert.deepEqual(space(), { plays: 0, pressed: 'nothing', stopped: false }, e.id)
    }
});

test('a control that a mouse reached leaves Space to Play also after a window was opened and closed by key', () => {
    const { $, run, key, mouse, on, now, settle } = withFocus();
    run(LETTERS);
    run('var plays = 0, real = $("play").onclick; playing = false; $("play").onclick = () => plays++; setView("music"); showPiano(true); 1');
    const loop = $('loop'), box = $('playBox'), octave = $('octaveUp'),
        // The browser gives the focus back to what had it.
        visit = (inside, opener) => { box.open = true; inside(); box.open = false; on(opener); settle() };
    for (const inside of [() => { on($('playNow')); $('playNow').onclick = () => {}; key('Enter') }, () => { on($('playNow')); key('Tab'); on($('playNot')); key('Escape') }, () => mouse($('playNot'))])
        for (const e of [loop, octave]) {
            run('moveOctave(-typedOctave); 1');
            mouse(e);
            visit(inside, e);
            const from = run('plays'), state = [loop.checked, run('typedOctave')];
            key(' ');
            assert.equal(run('plays'), from + 1, e.id);
            assert.deepEqual([loop.checked, run('typedOctave')], state);
            assert.ok(now() === e)
        }
    // One that the Tab key reached is pressed, also if the mouse was there before.
    key('Tab');
    on(octave);
    const from = run('plays');
    assert.equal(nameOf(key(' ')), 'octaveUp');
    assert.equal(run('plays'), from)
});

test('Space closes What is this? on its button, however it was opened', () => {
    const { $, run, key, mouse, on, fire, settle } = withFocus();
    run(LETTERS);
    run('var plays = 0; $("play").onclick = () => plays++; 1');
    const done = $('explainBox').querySelector('button');
    for (let i = 0; i < 2; i++) {
        mouse($('menuOpen'));
        fire('pointerdown', { type: 'pointerdown', target: $('explain') });
        $('explain').click();
        on(done);
        // Pressed with the mouse the first time, with the key the second time.
        if (i) assert.ok(key(' ') === done);
        else {
            fire('pointerdown', { type: 'pointerdown', target: done });
            done.click()
        }
        settle();
        assert.equal($('explainBox').hidden, true)
    }
    assert.equal(run('plays'), 0)
});

test('a button that the keyboard comes back to is pressed by Space, also if the mouse was there before', () => {
    const { $, run, key, mouse, on, now } = withFocus();
    run(LETTERS);
    run('var plays = 0; $("play").onclick = () => plays++; 1');
    mouse($('tabs').querySelector('[data-view-button=music]'));
    key('Tab');
    on($('foldPanel'));
    key('Enter');
    assert.ok(now() === $('unfold'));
    key(' ');
    assert.equal(run('plays'), 0)
});

test('a release of Space that went elsewhere does not swallow the next press', () => {
    const { $, run, key, on, now, fire } = withFocus();
    run(LETTERS);
    run('$("play").onclick = () => {}; setView("music"); showPiano(true); 1');
    key(' ');
    key('Tab');
    on($('octaveUp'));
    assert.equal(nameOf(key(' ')), 'octaveUp');
    let stopped = 0;
    fire('keyup', { type: 'keyup', key: ' ', code: 'Space', target: now(), preventDefault: () => stopped++ });
    assert.equal(stopped, 0)
});

test('Space stays with the buttons of an open window', () => {
    const { $, run, key, on, fire } = withFocus();
    run(LETTERS);
    run('var plays = 0; $("play").onclick = () => plays++; 1');
    const button = $('studyBox').querySelectorAll('button')[0];
    $('studyBox').open = true;
    fire('pointerdown', { type: 'pointerdown', target: button });
    on(button);
    assert.ok(key(' ') === button);
    assert.equal(run('plays'), 0)
});

test('a window that a mouse opened leaves Space to Play when a key closes it', () => {
    const { $, run, key, mouse, on, now, settle, fire } = withFocus();
    run(LETTERS);
    mouse($('menuOpen'));
    mouse($('helpLaunch'));
    on($('manualClose'));
    key('Escape');
    $('manual').close();
    fire('close', { type: 'close', target: $('manual') });
    settle();
    assert.equal(nameOf(now()), 'nothing');
    key('Tab');
    assert.equal(nameOf(now()), 'menuOpen')
});

test('a second Enter or Space never presses a button beside the one that is gone', () => {
    const { $, run, enter, key, now } = withFocus();
    run(LETTERS);
    run('startUndo(); var plays = 0; $("play").onclick = () => plays++; $("tempo").value = 99; refresh(); remember(); 1');
    enter($('undo'));
    const tempo = run('val("tempo")');
    for (const k of ['Enter', ' ', 'Enter']) assert.equal(nameOf(key(k)), 'nothing');
    assert.equal(run('val("tempo")'), tempo);
    assert.equal(run('plays'), 0);
    // The next bookmark has the number of the one before it.
    run('setView("science"); marks = [2, 5, 9]; tab(8); 1');
    enter($('pins').querySelectorAll('button').find(b => b.dataset.do === 'unmark 1'));
    key('Enter');
    assert.deepEqual(run('marks'), [2, 9]);
    // Tab stops at what took its place.
    key('Tab');
    assert.equal(nameOf(now()), 'unmark 1');
    // A letter group.
    run('tab(22); showGroups(); 1');
    const many = run('letterGroups().length');
    enter($('groupRows').querySelectorAll('button')[1]);
    assert.equal(run('letterGroups().length'), many - 1);
    assert.equal(nameOf(key('Enter')), 'nothing');
    assert.equal(run('letterGroups().length'), many - 1);
    // A bar over the page that goes away leaves the focus on the part beside it, not on the page.
    $('videoBar').hidden = false;
    $('videoStop').onclick = () => $('videoBar').hidden = true;
    enter($('videoStop'));
    assert.equal(now()?.parentElement?.tagName, 'BODY');
    assert.equal(nameOf(key(' ')), 'nothing');
    assert.equal(run('plays'), 0);
    // Any other key is for the page, and Space is Play again.
    key('ArrowRight');
    key(' ');
    assert.equal(run('plays'), 1)
});

test('Space pauses the music and Escape leaves the place where the focus rests', () => {
    const { $, run, enter, key, now } = withFocus();
    run(LETTERS);
    run('startUndo(); var plays = 0; $("play").onclick = () => { plays++; playing = !playing }; 1');
    const lastUndo = () => {
        run('$("tempo").value = 99; refresh(); remember(); 1');
        while (!$('undo').disabled) enter($('undo'));
        assert.ok(now() === $('undo').parentElement, nameOf(now()))
    };
    // Pausing changes nothing in the work, and the Space after it is for Play too.
    lastUndo();
    run('playing = true; 1');
    const heard = [' ', ' ', ' '].map(k => (key(k), run('playing')));
    assert.deepEqual(heard, [false, true, false]);
    // In silence only Escape gives Space back, and Enter presses nothing either way.
    lastUndo();
    key(' ');
    assert.equal(run('playing'), false);
    run('playing = true; 1');
    key('Enter');
    assert.equal(run('playing'), true);
    run('playing = false; 1');
    key('Escape');
    assert.equal(nameOf(now()), 'nothing');
    key('Enter');
    assert.equal(run('playing'), false);
    key(' ');
    assert.equal(run('playing'), true);
    // Tab still goes on from there.
    key('Tab');
    assert.equal(nameOf(now()), 'redo')
});

test('a button that is off while it works has the focus again when it is on', () => {
    const { $, run, enter, key, settle, now } = withFocus();
    run(LETTERS);
    run('tab(6); var made = [], done; $("wav").onclick = function() { made.push("wav"); this.disabled = true; done = () => this.disabled = false }; $("stems").onclick = () => made.push("stems"); 1');
    enter($('wav'));
    key('Enter');
    assert.notEqual(nameOf(now()), 'stems');
    settle();
    run('done(); 1');
    settle();
    assert.equal(nameOf(now()), 'wav');
    key('Enter');
    assert.deepEqual(run('made'), ['wav', 'wav']);
    // Whoever went on in the meantime is not called back.
    key('Tab');
    run('done(); 1');
    assert.equal(nameOf(now()), 'stems');
    settle();
    assert.equal(nameOf(now()), 'stems')
});

/* conserved columns */
test('columns that nobody knows are conserved nowhere, in the Studio or in the Explorer', () => {
    const { run } = openStudio(),
        page = openStudio({ file: 'explore.html' }),
        open = (type, seqs) => {
            const text = seqs.map((s, i) => '>s' + i + '\\n' + s).join('\\n');
            run(`$('type').value = '${type}'; load('${text}', 'x'); setView('science'); $('regionType').selectedIndex = 1; $('minSpan').value = 8; findRuns(); 1`);
            page.run(`open({ text: '${text}', title: 'x', type: '${type}' }); 1`)
        },
        shares = () => {
            const own = run('cols.map(c => SS.agreeing(c, rows.length, kind))');
            assert.deepEqual(page.run('al.columns.map(c => SS.conservation(al, c))'), own);
            return own
        },
        regions = (share, min) => page.run(`SS.conservedRegions(al, { share: ${share}, min: ${min} }).map(r => [r.from, r.to])`);
    open('DNA', ['ACGNNNNNNNNNNTTA', 'ACTNNNNNNNNNNTTA', 'AGGNNNNNNNNNNTTC']);
    const columns = [0, 13, 14];
    assert.deepEqual(run('cols.filter(c => c.conserved).map(c => c.index)'), columns);
    assert.deepEqual(page.run('al.columns.filter(c => c.conserved).map(c => c.index)'), columns);
    assert.deepEqual(run("cols.filter(c => test(c, 'Conserved')).map(c => c.index)"), columns);
    assert.match(run("$('stats').textContent"), /Conserved\D*3|3\D*Conserved/);
    assert.deepEqual(run('regionsList'), []);
    assert.deepEqual(run('conservedRuns()'), []);
    assert.equal(run('heardShares()[5]'), 0);
    run('rows[2].mute = true; 1');
    assert.equal(run('heardShares()[5]'), 0, 'with some rows heard');
    run('rows[2].mute = false; 1');
    assert.deepEqual(regions(.9, 5), []);
    assert.equal(shares()[5], 0);
    const summary = page.run('SS.summary(al, rule())').join(' ');
    assert.match(summary, /^3 DNA sequences, 16 columns\. 3 columns, 19%, have the same letter in every sequence\. 10 columns have only uncertain letters, such as N or X, and do not count as conserved\./);
    assert.equal(page.run('SS.describe(al, 5, true)'), 'Column 6. N in all 3. Reference position 6. No known residue, so no conservation.');
    assert.match(page.run("SS.finding(al, { from: 0, to: 15, what: 'Range' }).evidence"), /^3 of 16 columns have .* 10 columns have only uncertain letters/);
    // One row that knows does not make the others agree.
    open('Protein', [...Array(9).fill('MKLVXXXXXXXXXXMKLV'), 'MKLVACDEFGHIKLMKLV']);
    assert.deepEqual(run('regionsList'), []);
    assert.deepEqual(regions(.9, 5), []);
    assert.equal(shares()[6], .1);
    // Selenocysteine is a residue like the others.
    open('Protein', Array(3).fill('MKLVUUUUMKLV'));
    assert.deepEqual(run('regionsList.map(r => r.slice(0, 2))'), [[0, 11]]);
    assert.deepEqual(regions(1, 5), [[0, 11]]);
    assert.equal(run('SS.conservation(cols[4], rows.length).score'), 11);
    // An unknown stretch is not the place where the sequences differ most.
    open('DNA', ['ACGTACGTACNNNNNNNNNNNNNNNACGTACGTAC', 'ACGTACGTACNNNNNNNNNNNNNNNACGAACGTAC']);
    assert.match(page.run('SS.summary(al, rule())').join(' '), /least conserved 10 columns in a row are 26 to 35/)
});

/* the note map */
test('the scientist has the menus that make the note map beside it, and they are those of the musician', () => {
    const { $, run } = openStudio(),
        change = (id, value) => run(`$('${id}').value = '${value}'; $('panes').dispatchEvent({ type: 'change', target: $('${id}') }); 1`),
        home = id => $(id).closest('[role]') ?? ['p0', 'p5'].find(p => $(p).contains($(id)));
    run("$('type').value = 'DNA'; load('>a\\nATGGCATGTGAT\\n>b\\nATGGCATGTGAT', 'x'); 1");
    assert.deepEqual(['key', 'scale'].map(home), ['p0', 'p0']);
    const fresh = run('({ map, settings: Object.keys(projectState().settings) })');
    run("setView('science'); $('mode').value = 'Codons'; $('mode').onchange(); 1");
    assert.deepEqual(['key', 'scale'].map(home), ['p5', 'p5']);
    assert.equal(run("document.querySelectorAll('#key').length + document.querySelectorAll('#scale').length"), 2);
    const notes = () => run('events().map(e => e.p)'),
        before = notes();
    // A style of the musician changes both, and the scientist can take it back.
    run("setView('music'); preset(2); setView('science'); 1");
    assert.equal(run("val('key') + val('scale')"), 'FDorian');
    assert.notDeepEqual(notes(), before);
    change('key', 'C');
    change('scale', 'Major pentatonic');
    assert.deepEqual(notes(), before);
    assert.deepEqual(run('map'), fresh.map);
    run('setView("music"); 1');
    assert.deepEqual(['key', 'scale'].map(home), ['p0', 'p0']);
    assert.equal(run("val('key')"), 'C');
    // A session keeps the order of its settings, or Undo would see a change where there is none.
    assert.deepEqual(run('Object.keys(projectState().settings)'), fresh.settings)
});

test('Reset notes keeps the order of letters that a musician chose, and says so', () => {
    const { $, run } = openStudio(),
        said = () => $('orderNote').hidden ? '' : $('orderNote').textContent;
    run(LETTERS);
    const plain = run('map');
    // The table under Find the best notes.
    run("tab(5); usePalette('mapBy', 'Water affinity'); 1");
    const chosen = run('map');
    assert.notDeepEqual(chosen, plain);
    run("map.A = 77; $('remap').onclick(); 1");
    assert.deepEqual(run('map'), chosen);
    assert.match(said(), /Water affinity.*Find the best notes/);
    // An order from the scientist is named in the same way, and the table leads back to the plain one.
    run("usePalette('mapBy', 'Alphabetical'); 1");
    assert.deepEqual(run('map'), plain);
    assert.equal(said(), '')
});

/* the alignment */
// The Studio with the real colors of a theme. It notes every tile and letter of the alignment as they are drawn.
const pages = {};
function drawn(theme, setUp) {
    const page = pages[theme] ??= openStudio(),
        { run, give } = page,
        log = [];
    give('getComputedStyle', () => ({ getPropertyValue: name => THEMES[theme][name.slice(2)] ?? '' }));
    run('paint(); 1');
    run(LETTERS);
    run("setView('science'); $('palette').value = 'Letters'; $('logo').checked = false; 1");
    setUp(run);
    give('note', (...a) => log.push(a));
    run(`{
        const before = [rect, text, surface];
        rect = (g, color, x, y, w, h) => g.id === 'grid' && note('tile', color, x, y, w, h, g.globalAlpha);
        text = (g, s, x, y, color = P.text) => ['grid', 'gridHead'].includes(g.id) && note('text', color, x, y, s, g.globalAlpha);
        surface = id => [{ id, globalAlpha: 1, save() {}, restore() {}, translate() {}, scale() {}, strokeRect() {}, drawImage() {}, measureText: () => ({ width: 14 }) }, 800];
        drawGrid(surface()[0], 800);
        [rect, text, surface] = before
    } 1`);
    return log
}
const LETTER = /^[A-Z]$/;

test('dimmed letters can be read in every palette and both themes, and still look dimmed', () => {
    const palettes = openStudio().run("SS.palettesFor('Protein')"),
        ways = {
            range: run => run('A = 3; B = 6; 1'),
            motif: run => run("$('motif').value = 'WW'; $('find').onclick(); 1"),
            silent: run => run('rows[1].v = 0; rows[1].mute = true; rows[0].mute = true; 1')
        };
    for (const theme of ['light', 'dark'])
        for (const palette of palettes)
            for (const [why, dim] of Object.entries(ways)) {
                const log = drawn(theme, run => {
                    run(`$('palette').value = ${JSON.stringify(palette)}; 1`);
                    dim(run)
                });
                let faded = 0;
                log.forEach(([what, color, x, y, letter, alpha], k) => {
                    if (what !== 'text' || !LETTER.test(letter)) return;
                    assert.equal(alpha, 1, 'letters are never see-through');
                    const under = log.slice(0, k).findLast(t => t[0] === 'tile' && t[2] <= x && t[3] <= y && t[4] > 15 && t[5] === 21 && t[2] + t[4] > x && t[3] + t[5] > y),
                        behind = under ? under[1] : THEMES[theme]['cv-bg'];
                    if (under) assert.equal(under[6], 1);
                    const ratio = contrast(color, behind);
                    if (palette !== 'None' && under && contrast(behind, THEMES[theme]['cv-bg']) < 1.9) faded++;
                    // Black on a color is as good as that color allows. The dimmed ones are drawn to a rule.
                    assert.ok(ratio >= 4.5, [theme, palette, why, letter, color, 'on', behind, ratio.toFixed(2)].join(' '))
                });
                if (!['None', 'Clustal X', 'BLOSUM62', 'Percent identity'].includes(palette)) assert.ok(faded > 5, [theme, palette, why, faded].join(' '))
            }
});

test('the names of silent rows can be read, and look different from the others', () => {
    for (const theme of ['light', 'dark']) {
        const log = drawn(theme, run => run('rows[1].mute = true; rows[0].mute = true; 1')),
            names = Object.fromEntries(log.filter(([what, , , , s]) => what === 'text' && /^(◆ )?[abc]$/.test(s)).map(([, color, , , s, alpha]) => [s, [color, alpha]]));
        assert.deepEqual(Object.keys(names).sort(), ['b', 'c', '◆ a'].sort());
        for (const [name, [color, alpha]] of Object.entries(names)) {
            assert.equal(alpha, 1, name);
            assert.ok(contrast(color, THEMES[theme]['cv-bg']) >= 4.5, theme + ' ' + name)
        }
        assert.ok(contrast(names.c[0], THEMES[theme]['cv-bg']) > 1.5 * contrast(names.b[0], THEMES[theme]['cv-bg']), theme)
    }
});

test('notes, names and logo letters show in the light theme too, and saved figures keep their colors', () => {
    for (const [theme, colors] of Object.entries(THEMES)) {
        for (const name of ['cv-a', 'cv-c', 'cv-g', 'cv-t', 'cv-snv']) {
            assert.ok(contrast(colors[name], colors['cv-bg']) >= 3, name + ', ' + theme + ': ' + contrast(colors[name], colors['cv-bg']).toFixed(2));
            // The first four also carry dark letters, in the alignment and on the front page.
            if (name !== 'cv-snv') assert.ok(contrast(colors[name], colors['cv-celltext']) >= 4.5, 'letters on ' + name + ', ' + theme)
        }
        const name = drawn(theme, () => {}).find(([what, , , , s]) => what === 'text' && s === '◆ a');
        assert.ok(contrast(name[1], colors['cv-bg']) >= 4.5, 'reference, ' + theme);
        for (const palette of ['Letters', 'Zappo', 'Taylor', 'Hydrophobicity', 'Color-blind safe']) {
            const logo = drawn(theme, run => run(`$('palette').value = '${palette}'; $('logo').checked = true; 1`)).filter(([what, , x, y, s]) => what === 'text' && x === 0 && y === 0 && LETTER.test(s));
            assert.ok(logo.length > 5, 'the logo is drawn');
            for (const [, color, , , s] of logo) assert.ok(contrast(color, colors['cv-bg']) >= 3, [theme, palette, s, color].join(' '))
        }
    }
    const figure = theme => {
        let saved;
        drawn(theme, run => saved = run("SS.toSvg(figure('alignment'))"));
        return saved
    };
    assert.equal(figure('light'), figure('dark'));
    assert.match(figure('light'), /#14a595/)
});

/* names for screen readers */
test('every slider is named by its label, and its value is not read twice', () => {
    const { $ } = openStudio();
    let made = 0;
    for (const slider of $('panes').querySelectorAll('input').filter(x => x.type === 'range')) {
        const label = slider.closest('label'),
            inside = label?.querySelectorAll('output') ?? [];
        if (!inside.length) continue;
        made++;
        // <output> can be labeled too, so without this the label would belong to it.
        assert.equal(label.getAttribute('for'), slider.id);
        for (const o of inside) assert.equal(o.getAttribute('aria-hidden'), 'true', slider.id)
    }
    assert.ok(made > 25, 'found ' + made)
});

test('the drawings of the Studio say what they show', () => {
    const { $ } = openStudio();
    for (const id of ['overview', 'gridHead', 'grid', 'gridFoot', 'spectrum', 'wave', 'gram', 'fft', 'roll', 'profile']) {
        assert.equal($(id).getAttribute('role'), 'img', id);
        assert.ok($(id).getAttribute('aria-label')?.length > 10, id)
    }
    // All that are in the page itself.
    for (const c of parse(read('studio.html')).flatMap(n => n.all?.() ?? []).filter(n => n.tagName === 'CANVAS')) assert.ok(c.attrs['aria-label'], c.id)
});
