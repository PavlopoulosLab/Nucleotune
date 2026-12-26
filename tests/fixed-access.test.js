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
    THEMES = { light: LIGHT, dark: { ...LIGHT, ...colorsIn(block(themeCss, ':root[data-theme="dark"]')) } },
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
    for (const id of ['#rail', '#bar']) assert.equal(lastValue(small, id, 'position'), 'static', id);
    // A phone on its side has the room, and keeps them at hand.
    const phone = rulesAt(740, 360);
    for (const id of ['#rail', '#bar']) assert.equal(lastValue(phone, id, 'position'), 'sticky', id)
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

/* the focus */
// What the small page of the tests leaves out: what is shown, what is still there, and time.
function withFocus() {
    const page = openStudio(),
        { $, run, give } = page,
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
    return { ...page, on, enter, settle, now: () => Node.focused, Node }
}
// Said by name, because a whole page is too much to print when they differ.
const nameOf = e => e ? e.id || e.dataset.do || e.textContent : 'nothing';
const LETTERS = "$('type').value = 'Protein'; load('>a\\nACDEFGHIKLMN\\n>b\\nACDEFGHIKLMN\\n>c\\nACDEFGHIKLWW', 'three'); 1";

test('the focus stays near a button that hides, switches itself off or is written anew', () => {
    const { $, run, enter, on, settle, now, fire, Node } = withFocus();
    run(LETTERS);
    // In the menu, which closes.
    $('menuOpen').click();
    assert.equal(nameOf(enter($('project'))), 'menuOpen');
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
    // The last step back switches Undo off. Redo stands beside it.
    run('startUndo(); $("tempo").value = 99; refresh(); remember(); 1');
    assert.equal($('undo').disabled, false);
    assert.equal(nameOf(enter($('undo'))), 'redo');
    // A button that opens another section leads to its heading.
    run('tab(1); 1');
    const rows = $('p1').querySelectorAll('button').find(b => b.dataset.do === 'rows');
    assert.equal(nameOf(enter(rows)), 'tab 16');
    // The last of a list that gets shorter leads to the one before it.
    run('marks = [2, 5]; setView("science"); tab(8); lab(); 1');
    const cross = $('pins').querySelectorAll('button').find(b => b.dataset.do === 'unmark 1');
    enter(cross);
    assert.equal(nameOf(now()), 'unmark 0');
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
    run('startUndo(); $("tempo").value = 99; refresh(); remember(); 1');
    assert.equal(nameOf(enter($('undo'))), 'redo');
    const press = repeat => {
        let stopped = false;
        fire('keydown', { type: 'keydown', key: 'Enter', repeat, target: $('redo'), preventDefault: () => stopped = true });
        return stopped
    };
    assert.equal(press(true), true);
    assert.equal(press(false), false);
    assert.equal(press(true), false)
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
    for (const id of ['overview', 'gridHead', 'grid', 'gridFoot', 'spectrum', 'wave', 'gram', 'fft']) {
        assert.equal($(id).getAttribute('role'), 'img', id);
        assert.ok($(id).getAttribute('aria-label')?.length > 10, id)
    }
    // All that are in the page itself.
    for (const c of parse(read('studio.html')).flatMap(n => n.all?.() ?? []).filter(n => n.tagName === 'CANVAS')) assert.ok(c.attrs['aria-label'], c.id)
});
