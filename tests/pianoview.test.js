// The Piano view of the Music tab: the piano of the drawer, larger, and a line of the notes played.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';

test('the Piano view stands between the Piano roll and the waves, holds the pianos, and gives them back to their drawer', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=music' });
    assert.deepEqual(run("Array.from($('stageButtons').querySelectorAll('.music-only'), b => b.textContent)"), ['Score', 'Sheet music', 'Piano roll', 'Piano', 'Waves']);
    $('showPianoView').click();
    assert.equal(run("$('piano').parentElement.id"), 'pianoStage');
    assert.equal($('piano').hidden, false);
    assert.equal($('pianoStage').hidden, false);
    assert.deepEqual(run("Array.from($('keysBox').querySelectorAll('.pianoKeys'), e => e.id)"), ['hearKeys', 'keys'], 'one to watch, over one to play');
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

test('the Music tab opens on the Score, whatever was shown there last time', () => {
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

const lit = (run, id) => run(`Array.from($('${id}').children, (k, n) => k.classList.contains('lit') ? n + KEY_LOW : null).filter(n => n !== null)`);

test('the upper piano shows what the sequence plays, and the lower one never does', () => {
    const page = openStudio({ url: '?lib=0&view=music' }), { run, $ } = page,
        later = [];
    page.give('setTimeout', (f, ms) => later.push([ms, f]));
    $('showPianoView').click();
    run("ctx = { currentTime: 0 }; for (const f of noteListeners) f({ p: 64, l: 1, sound: 'Piano' }, 0); 1");
    for (const [ms, f] of later.splice(0)) if (ms === 0) f();
    assert.deepEqual(lit(run, 'hearKeys'), [64]);
    assert.deepEqual(lit(run, 'keys'), []);
    // When the music stops, the upper piano goes dark and a key that is held stays lit.
    run("audio = () => new Promise(() => {}); $('takeFit').checked = false; holdKey(67); for (const f of silenceListeners) f(); 1");
    assert.deepEqual([lit(run, 'hearKeys'), lit(run, 'keys')], [[], [67]])
});

test('the lower piano lights the keys that are held, for as long as they are', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=music' });
    $('showPianoView').click();
    run("audio = () => new Promise(() => {}); $('takeFit').checked = false; holdKey(60); holdKey(64); 1");
    assert.deepEqual(lit(run, 'keys'), [60, 64]);
    assert.deepEqual(lit(run, 'hearKeys'), []);
    run('letKey(60); 1');
    assert.deepEqual(lit(run, 'keys'), [64]);
    run('letKey(64); 1');
    assert.deepEqual(lit(run, 'keys'), []);
    // Kept in key, two keys can sound one note. It is lit until both are up.
    run("$('takeFit').checked = true; fitKey = () => 62; holdKey(61); holdKey(63); letKey(61); 1");
    assert.deepEqual(lit(run, 'keys'), [62]);
    run('letKey(63); 1');
    assert.deepEqual(lit(run, 'keys'), [])
});

test('the upper piano cannot be played, and moves with the lower one', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=music' });
    assert.equal($('hearKeys').children.length, 37);
    assert.equal($('hearKeys').querySelectorAll('button, [data-note], [tabindex]').length, 0, 'nothing to press');
    assert.equal($('hearKeys').getAttribute('role'), 'img');
    $('octaveUp').click();
    assert.deepEqual([$('hearKeys').children[0].textContent, run("$('keys').children[0].named.textContent")], ['C4', 'C4'])
});

test('the piano plays every key, unless only the notes of the key are asked for', () => {
    const { run, $ } = openStudio({ url: '?lib=0&view=music' });
    run("audio = () => new Promise(() => {}); $('key').value = 'C'; $('scale').value = 'Major pentatonic'; refresh(); 1");
    const play = p => run(`held.clear(); holdKey(${p}); held.get(${p}).note`),
        off = () => run("Array.from($('keys').children).filter(k => k.classList.contains('outside')).length"),
        pressed = () => ['playAll', 'playInKey'].map(id => $(id).getAttribute('aria-pressed'));
    assert.deepEqual([play(61), play(65), off(), pressed()], [61, 65, 0, ['true', 'false']]);
    $('playInKey').click();
    assert.deepEqual([play(61), play(64), pressed()], [60, 64, ['false', 'true']]);
    assert.equal(off(), 21, 'of 37 keys, 16 are in C major pentatonic');
    // Another key or palette has other notes.
    run("$('scale').value = 'Chromatic'; refresh(); 1");
    assert.equal(off(), 0);
    $('playAll').click();
    assert.equal(play(61), 61);
    // A session keeps the choice.
    $('playInKey').click();
    const kept = run('sessionText()');
    $('playAll').click();
    run(`openProject(JSON.parse(${JSON.stringify(kept)})); 1`);
    assert.deepEqual(pressed(), ['false', 'true'])
});
