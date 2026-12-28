// Every section of the panel opens in a large window of its own, with the play bar still at hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const inside = (run, box, id) => run(`(() => { for (let e = $('${id}'); e; e = e.parentElement) if (e.id === '${box}') return true; return false })()`),
    grow = (run, i) => run(`partOf(${i}).querySelector('.grow').onclick(); 1`);

test('every section has a button that enlarges it, and says so', () => {
    const { run } = openStudio({ url: '?lib=0' });
    assert.deepEqual(run("tabButtons.map((b, i) => partOf(i).querySelector('.grow')?.getAttribute('aria-label')).filter((x, i) => x !== 'Enlarge ' + pages[i])"), [])
});

test('a section moves into the window with everything in it, works there, and comes back', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    grow(run, 1);
    assert.deepEqual([$('bigPart').hidden, inside(run, 'bigPart', 'mixer'), $('p1').hidden, run('page')], [false, true, false, 1]);
    assert.match($('bigPartTitle').textContent, /Mixer/);
    // A change there is a change of the piece.
    run("rows[0].level = 10; mixer(); refresh(); 1");
    assert.equal(inside(run, 'bigPart', 'mixer'), true);
    assert.equal(run("document.querySelector('dialog[open]')"), null, 'the keys of the player go on working');
    $('bigPartClose').click();
    assert.deepEqual([$('bigPart').hidden, inside(run, 'panes', 'mixer'), $('p1').hidden], [true, true, false]);
    assert.equal(run('partOf(1).children[1].id'), 'p1')
});

test('while the window is open, another section opens in it, from its menu, a link or the panel', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    grow(run, 1);
    run('tab(3); 1');
    assert.deepEqual([inside(run, 'panes', 'mixer'), inside(run, 'bigPart', 'fxRoom')], [true, true]);
    assert.ok(run("Array.from($('bigPartWhich').options).length") > 10);
    $('bigPartWhich').value = '0';
    $('bigPartWhich').onchange();
    assert.deepEqual([run('page'), inside(run, 'bigPart', 'key')], [0, true]);
    assert.equal(run("$('panes').querySelectorAll('.away').length"), 1)
});

test('the window closes with Escape, with another workspace, and with the sections', () => {
    const page = openStudio({ url: '?lib=0' }), { run, $, fire } = page;
    for (const end of [() => fire('keydown', { key: 'Escape', target: $('p1') }), () => run("setView('science'); 1"), () => run('foldSections(); 1'), () => $('exportTop').click()]) {
        run("setView('music'); 1");
        if (run('exporting')) $('exportTop').click();
        grow(run, 1);
        assert.equal($('bigPart').hidden, false);
        end();
        assert.equal($('bigPart').hidden, true, String(end));
        assert.equal(inside(run, 'panes', 'mixer'), true)
    }
});

test('its size and place are remembered, and stay on the screen', () => {
    const page = openStudio({ url: '?lib=0' }), { run } = page;
    grow(run, 1);
    run("keepBigPart({ x: 40, y: 50, w: 700, h: 400 }); 1");
    const again = openStudio({ url: '?lib=0', localStorage: page.localStorage });
    assert.deepEqual(again.run('({ ...bigPartPlace(1400, 900) })'), { x: 40, y: 50, w: 700, h: 400 });
    const small = again.run('({ ...bigPartPlace(500, 420) })');
    assert.ok(small.x >= 0 && small.x + small.w <= 500 && small.y >= 0 && small.y + small.h <= 420)
});
