// The Piano view of the Musician tab: the piano of the drawer, larger, and a line of the notes played.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

test('the Piano view comes after the waves, holds the one piano, and gives it back to its drawer', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=music' });
    assert.deepEqual(run("Array.from($('stageButtons').querySelectorAll('.music-only'), b => b.textContent)"), ['Score', 'Sheet music', 'Waves', 'Piano']);
    $('showPianoView').click();
    assert.equal(run("$('piano').parentElement.id"), 'pianoStage');
    assert.equal($('piano').hidden, false);
    assert.equal($('pianoStage').hidden, false);
    assert.equal(run("$('pianoStage').querySelectorAll('#keys').length"), 1, 'one piano, not two');
    assert.deepEqual([$('pianoOpen').disabled, $('pianoOpen').getAttribute('aria-expanded')], [true, 'true'], 'the button of the drawer has nothing to do');
    $('showMoving').click();
    assert.equal(run("$('piano').parentElement.id === 'pianoStage'"), false);
    assert.equal($('piano').hidden, true, 'the drawer stays as it was left: closed');
    assert.deepEqual([$('pianoOpen').disabled, $('pianoOpen').getAttribute('aria-expanded')], [false, 'false']);
    // The Piano view is remembered like the other views.
    $('showPianoView').click();
    assert.equal(run("JSON.parse(localStorage.getItem('ss-frame')).music"), 'piano')
});

test('on a phone the Piano view does not take the place of the panel, as the drawer does', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=music' }),
        away = () => run("document.body.classList.contains('playing-along')");
    $('pianoOpen').click();
    assert.equal(away(), true);
    $('showPianoView').click();
    assert.equal(away(), false);
    $('showMoving').click();
    assert.equal(away(), true)
});

test('every note played is written down, and keys held together make one chord with its name', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=music' });
    $('showPianoView').click();
    run("audio = () => new Promise(() => {}); $('takeFit').checked = false; held.set(60, { note: 60 }); playedNotes = [{ at: performance.now(), notes: [60] }]; holdKey(64); held.set(64, { note: 64 }); holdKey(67); 1");
    assert.deepEqual(run('playedNotes.map(x => x.notes)'), [[60, 64, 67]]);
    assert.match($('played').textContent, /C4 E4 G4 C/);
    // A key pressed after the others were let go is a note of its own.
    run("held.clear(); playedNotes.at(-1).at -= 1000; holdKey(69); 1");
    assert.deepEqual(run('playedNotes.map(x => x.notes)'), [[60, 64, 67], [69]]);
    run("chordNameOf([57, 60, 64]) === 'Am' || (() => { throw Error('A minor') })(); 1");
    $('playedClear').click();
    assert.equal($('played').textContent, '')
});

test('every key shows its note, and the octave buttons move the piano with the letter keys', () => {
    const { run, $ } = openStudio({ url: '?view=music' });
    const names = () => run("Array.from($('keys').children, k => k.named.textContent)"),
        letters = () => run("Array.from($('keys').children).filter(k => k.typed.textContent).map(k => k.typed.textContent + pitch(+k.dataset.note)).join(' ')");
    assert.equal(names().length, 37, 'C3 to C6');
    assert.deepEqual(names().slice(0, 13), ['C3', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B', 'C4']);
    assert.match(letters(), /^AC4 WC#4 .* KC5$/);
    $('octaveUp').click();
    assert.match(letters(), /^AC5 .* KC6$/);
    assert.equal(names()[0], 'C4', 'the piano moved up with the letters');
    $('octaveUp').click();
    assert.match(letters(), /^AC6 .* KC7$/);
    assert.equal($('octaveUp').disabled, true);
    for (let k = 0; k < 4; k++) $('octaveDown').click();
    assert.match(letters(), /^AC2 .* KC3$/);
    assert.deepEqual([names()[0], names().at(-1)], ['C1', 'C4']);
    assert.equal($('octaveDown').disabled, true);
    assert.equal($('typedRange').textContent, 'C2 to C3')
});

test('the Musician tab opens on the Score, whatever was shown there last time', () => {
    const first = openStudio({ url: '?lib=0&view=science' });
    first.$('showMaps').click();
    first.run("setView('music'); 1");
    first.$('showPianoView').click();
    const { run } = openStudio({ url: '?lib=0&view=music', localStorage: first.localStorage });
    assert.equal(run('document.body.dataset.show'), 'score');
    run("setView('science'); 1");
    assert.equal(run('document.body.dataset.show'), 'maps', 'the other tabs open on what was left')
});

test('where the keys do not fit, the Piano view starts at middle C and then stays where it was moved', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=music' });
    $('keysBox').scrollWidth = 810;
    $('showPianoView').click();
    assert.equal($('keysBox').scrollLeft, 270);
    $('keysBox').scrollLeft = 0;
    run("showStage('piano')");
    assert.equal($('keysBox').scrollLeft, 0)
});
