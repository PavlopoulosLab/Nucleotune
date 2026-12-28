// The Piano roll in the middle of the Music workspace, with its controls in the panel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

const home = run => run("(() => { for (let e = $('editor'); e; e = e.parentElement) if (['rollStage', 'p14'].includes(e.id)) return e.id })()");

test('the Piano roll view holds the notes, and the Note editor beside it their controls', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    assert.equal(home(run), 'p14');
    $('showRoll').click();
    assert.deepEqual([run('document.body.dataset.show'), $('rollStage').hidden, home(run), run('page'), $('p14').hidden], ['roll', false, 'rollStage', 14, false]);
    // A note chosen there is edited from the panel.
    run("chooseNote(editable()[0].tag, false); editNote('up'); 1");
    assert.equal(run('edits.changed.length'), 1);
    $('showMoving').click();
    assert.deepEqual([$('rollStage').hidden, home(run)], [true, 'p14'])
});

test('opening the Note editor shows the Piano roll, and another view chosen after that stays', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    run('tab(14); 1');
    assert.equal(run('document.body.dataset.show'), 'roll');
    $('showSheet').click();
    run('tab(page); 1');
    assert.equal(run('document.body.dataset.show'), 'sheet')
});

test('the notes go along into the large window, and their height follows the view', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    $('showRoll').click();
    run("partOf(14).querySelector('.grow').onclick(); 1");
    assert.equal(home(run), 'p14');
    $('bigPartClose').click();
    assert.equal(home(run), 'rollStage');
    run("$('rollPlace').clientHeight = 600; drawEditor(); 1");
    assert.ok(run('editHeight()') > 320);
    // A click still finds the note that is drawn there.
    assert.equal(run('(() => { const x = editable()[0], b = noteBox(x.e); return SS.sameNote(placeAt(b.x + 2, b.y + b.h / 2).tag, x.tag) })()'), true)
});
