// Surprise me, Compare and Explain, at the top of every tab.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

test('Surprise me makes another arrangement from any tab, and Undo takes it back', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science' });
    $('surprise').click();
    assert.deepEqual(run("[view, val('mode'), versions.list.length]"), ['music', 'Arranged', 2]);
    assert.notEqual(run("JSON.stringify(versions.list[0])"), run("JSON.stringify(versions.list[1])"))
});

test('Compare keeps one setting and lists what differs from another, each to be heard', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    $('compare').click();
    assert.equal($('compareBox').open, true);
    assert.match($('compareNote').textContent, /change something/i);
    run("$('tempo').value = 150; $('scale').value = 'Dorian'; remap(); refresh(); showCompare(); 1");
    const text = $('compareTable').innerHTML;
    assert.match(text, /Tempo/);
    assert.match(text, /150/);
    assert.match(text, /Dorian/);
    assert.match(text, /Smoothness score/);
    $('compareUseA').click();
    assert.notEqual(run("val('tempo')"), '150');
    $('compareUseB').click();
    assert.equal(run("val('tempo')"), '150');
    run("load('>a\\nACDEFGH', 'x'); 1");
    assert.equal(run('compared.A'), null)
});

test('Explain says how the letters under the cursor became the sound, in every tab', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=science&mode=Direct' });
    $('explainSound').click();
    const direct = $('explainSoundText').textContent;
    for (const word of [/sequences/i, /Direct/, /column 1\b/i, /hydro|water|order/i, /agree/i]) assert.match(direct, word);
    run("setView('music'); showExplanation(); 1");
    assert.match($('explainSoundText').textContent, /chord/i);
    run("setView('stats'); showExplanation(); 1");
    assert.match($('explainSoundText').textContent, /test/i)
});
