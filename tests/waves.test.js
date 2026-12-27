// The Waves view: one moving wave for each channel, and two sequences against each other. Also the Tree button above the alignment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

// The studio with a sound whose loudness the test sets: every meter reads `page.peak`.
const open = (url = '?lib=0', more = {}) => {
    const page = openStudio({ url, ...more }), made = [];
    page.peak = .25;
    page.made = made;
    page.give('AudioContext', class extends FakeAudio {
        constructor() { super(); made.push(this) }
        node(kind) {
            const n = super.node(kind);
            n.getFloatTimeDomainData = d => d.fill(-page.peak);
            return n
        }
    });
    page.pressed = id => page.$(id).getAttribute('aria-pressed') === 'true';
    return page
};
const mix = 'rows.map(({ mute, solo, pan }) => ({ mute, solo, pan }))';

test('the musician has a Waves button and the scientist none, and the musician finds the waves again', () => {
    const page = open(), { run, $ } = page;
    $('showWaves').click();
    assert.equal(run('document.body.dataset.show'), 'waves');
    assert.deepEqual([$('waves').hidden, $('notes').hidden, page.pressed('showWaves'), page.pressed('showMoving')], [false, true, true, false]);
    run("(setView('science'), 1)");
    assert.deepEqual([run('document.body.dataset.show'), $('waves').hidden], ['rows', true]);
    assert.equal(run("$('showWaves').classList.contains('music-only')"), true);
    // Even when asked, as by an older saved choice, the scientist gets the alignment.
    run("(showStage('waves'), 1)");
    assert.equal(run('document.body.dataset.show'), 'rows');
    run("(setView('music'), 1)");
    assert.equal(run('document.body.dataset.show'), 'waves');
    const later = openStudio({ url: '?lib=0&view=science', localStorage: page.localStorage });
    assert.equal(later.run('document.body.dataset.show'), 'rows')
});

test('there is a wave for every sequence, the chords, the bass, the drums and the mix', () => {
    const { run, $ } = open();
    $('showWaves').click();
    const names = () => run("$('waveRows').querySelectorAll('canvas').map(c => c.dataset.wave)");
    assert.deepEqual(names(), ['0', '1', '2', 'band0', 'band1', 'band2', 'master']);
    run("(load('>x\\nACGT\\n>y\\nACGA'), 1)");
    assert.deepEqual(names(), ['0', '1', 'band0', 'band1', 'band2', 'master']);
    // A name from a file is text and not HTML.
    run("(load('>a<img src=x onerror=alert(1)>\\nACGT\\n>y\\nACGA'), 1)");
    assert.equal(run("$('waveRows').querySelectorAll('img').length"), 0)
});

test('mute and solo beside a wave are the switches of the mixer', () => {
    const { run, $ } = open(),
        button = name => run(`document.querySelectorAll('[data-do]').findIndex(b => b.dataset.do === '${name}')`),
        press = name => run(`(document.querySelectorAll('[data-do]')[${button(name)}].click(), 1)`),
        on = name => run(`document.querySelectorAll('[data-do]')[${button(name)}].getAttribute('aria-pressed')`);
    $('showWaves').click();
    press('waveMute 1');
    assert.equal(run('rows[1].mute'), true);
    assert.equal(run("$('mixer').querySelectorAll('[data-edit]').find(e => e.dataset.edit === '1 mute').checked"), true);
    assert.equal(on('waveMute 1'), 'true');
    press('waveMute 1');
    press('waveSolo band1');
    assert.deepEqual([run('rows[1].mute'), $('bandSolo1').checked, on('waveSolo band1')], [false, true, 'true']);
    assert.deepEqual(run('[...new Set(events().map(e => e.src))]'), ['Bass']);
    // And the other way round.
    run('(rows[0].solo = true, mixer(), refresh(), 1)');
    assert.equal(on('waveSolo 0'), 'true')
});

test('the waves record how loud every channel was, only while they are in sight, and keep a few seconds', async () => {
    const page = open(), { run, $ } = page;
    await run('play().then(() => 1), 1');
    await new Promise(r => setImmediate(r));
    assert.equal(run('playing'), true);
    run('(recordWaves(.02), 1)');
    assert.equal(run('waveLog.length'), 0);
    $('showWaves').click();
    run("(stripIn(chain, 0), stripIn(chain, 'band1'), recordWaves(.02), 1)");
    assert.equal(run("waveLog.at(-1).peaks['0']"), .25);
    assert.equal(run('waveLog.at(-1).peaks.band1'), .25);
    assert.equal(run('waveLog.at(-1).peaks.master'), .25);
    run('(() => { for (let k = 0; k < 2000; k++) recordWaves(.02) })()');
    assert.ok(run('waveLog.at(-1).t - waveLog[0].t') < 8, 'old sound is let go');
    // A page that slept does not leave a hole.
    const before = run('waveClock');
    run('(recordWaves(60), 1)');
    assert.ok(run('waveClock') - before <= .25);
    // The picture stays after Pause, and goes with other sequences.
    run('(silence(), 1)');
    assert.ok(run('waveLog.length') > 0);
    run("(load('>x\\nACGT\\n>y\\nACGA'), 1)");
    assert.equal(run('waveLog.length'), 0)
});

test('a loud sound is drawn taller than a quiet one, and never out of its row', () => {
    const { run } = open();
    const [none, quiet, loud, most] = run('[0, .05, .4, 3].map(waveHeight)');
    assert.equal(none, 0);
    assert.ok(quiet > .1 && quiet < loud && loud < 1);
    assert.equal(most, 1)
});

test('comparing two sequences puts one in each ear, and leaving brings the mix back', () => {
    // Waves are for the musician; the musician's view is the one they open in.
    for (const view of ['music']) {
        const { run, $ } = open('?lib=0&view=' + view);
        run('(rows[2].mute = true, rows[0].pan = 12, mixer(), refresh(), 1)');
        $('showWaves').click();
        const before = run(mix), sound = run('takeSound()');
        $('waveTwo').click();
        assert.equal(run('playing'), false, 'nothing plays by itself');
        assert.deepEqual(run(mix), [{ mute: false, solo: false, pan: -100 }, { mute: false, solo: false, pan: 100 }, { mute: true, solo: false, pan: 0 }]);
        assert.equal(run("val('mode')"), 'Direct');
        assert.deepEqual([$('wavePair').hidden, $('waveRows').hidden, $('wavePick').hidden], [false, true, false]);
        $('waveAll').click();
        assert.deepEqual(run(mix), before, view);
        assert.deepEqual(run('takeSound()'), sound, view);
        assert.deepEqual([$('wavePair').hidden, $('waveRows').hidden], [true, false]);
        // The other ways out: another picture, the other view, other sequences.
        $('waveTwo').click();
        $('showRows').click();
        assert.deepEqual(run(mix), before, view);
        $('showWaves').click();
        $('waveTwo').click();
        run(`(setView('${view === 'music' ? 'science' : 'music'}'), 1)`);
        assert.deepEqual(run(mix), before, view);
        run(`(setView('${view}'), 1)`);
        assert.deepEqual(run('takeSound()'), sound, view);
        $('showWaves').click();
        $('waveTwo').click();
        run("(load('>x\\nACGT\\n>y\\nACGA'), 1)");
        assert.equal(run("val('mode')"), sound.mode);
        assert.equal($('waveRows').hidden, false)
    }
});

test('the two sequences can be chosen, are never the same one, and are the ones under Compare two sequences', () => {
    const { run, $ } = open();
    $('showWaves').click();
    $('waveTwo').click();
    $('waveB').value = '2';
    $('waveB').onchange();
    assert.deepEqual(run('rows.map(r => r.mute ? null : r.pan)'), [-100, null, 100]);
    assert.equal($('cmpB').value, '2');
    // Choosing the one that is there already swaps them.
    $('waveA').value = '2';
    $('waveA').onchange();
    assert.deepEqual([$('waveA').value, $('waveB').value], ['2', '0']);
    assert.deepEqual(run('rows.map(r => r.mute ? null : r.pan)'), [100, null, -100]);
    $('waveAll').click();
    assert.deepEqual(run('rows.map(r => r.mute)'), [false, false, false])
});

test('Undo goes back into a comparison and out of it', () => {
    const { run, $ } = open();
    $('showWaves').click();
    run('(remember(), 1)');
    const before = run(mix);
    $('waveTwo').click();
    $('waveB').value = '2';
    $('waveB').onchange();
    run('(remember(), 1)');
    $('showMoving').click();
    run('(remember(), undo(), 1)');
    // The musician has no other way to Restore mix, so the comparison is in sight.
    assert.deepEqual([run('document.body.dataset.show'), $('wavePair').hidden, $('waveB').value], ['waves', false, '2']);
    run('(undo(), 1)');
    assert.deepEqual(run(mix), before);
    assert.equal($('wavePair').hidden, true)
});

test('a single sequence has nothing to compare with', () => {
    const { run, $ } = open();
    $('showWaves').click();
    run("(load('>x\\nACGTACGT'), 1)");
    assert.equal($('waveTwo').disabled, true);
    run("(load('>x\\nACGT\\n>y\\nACGA'), 1)");
    assert.equal($('waveTwo').disabled, false)
});

test('the letters under the two waves say where the sequences differ', () => {
    const { run, $ } = open();
    run("($('type').value = 'DNA', load('>x\\nAC-T\\n>y\\nAGGT'), 1)");
    assert.deepEqual(run('[0, 1, 2, 3].map(i => pairLetters(i)).map(x => [x.a.letter, x.b.letter, x.differ])'), [
        ['A', 'A', false], ['C', 'G', true], ['-', 'G', false], ['T', 'T', false]]);
    // The note beside a letter is the one that sounds. A gap has none.
    $('showWaves').click();
    $('waveTwo').click();
    const [same, other, none] = run('[0, 1, 2].map(i => pairLetters(i))');
    assert.match(same.a.note, /^[A-G]♯?#?\d$/);
    assert.equal(same.a.note, same.b.note);
    assert.notEqual(other.a.note, other.b.note);
    assert.equal(none.a.note, '')
});

test('what is chosen in the Waves view is no setting of the work', () => {
    const { run } = open();
    assert.equal(run("controls().some(e => ['waveA', 'waveB'].includes(e.id))"), false)
});

test('a button above the alignment shows and hides the tree', () => {
    const page = open('?lib=0&view=science'), { run, $ } = page;
    assert.equal(page.pressed('treeToggle'), false);
    $('treeToggle').click();
    assert.deepEqual([run('treeShown()'), page.pressed('treeToggle'), $('rowOrder').value, $('treeShow').textContent], [true, true, 'Tree', 'Hide the tree']);
    $('treeShow').click();
    assert.deepEqual([run('treeShown()'), page.pressed('treeToggle')], [false, false]);
    // The order of the rows from before comes back.
    run("($('rowOrder').value = 'Name', $('rowOrder').dispatchEvent({ type: 'change' }), 1)");
    $('treeToggle').click();
    $('treeToggle').click();
    assert.equal($('rowOrder').value, 'Name');
    // It belongs to the biology, as the tree does, and needs three rows.
    assert.ok($('treeToggle').classList.contains('science-only'));
    run("(load('>x\\nACGT\\n>y\\nACGA'), 1)");
    assert.equal($('treeToggle').disabled, true);
    assert.match($('treeToggle').title, /three/)
});

test('the waves are saved as a table of loudness under the names beside them, and the spectrogram from the same menu', async () => {
    const { $, run, downloads } = openStudio({ url: '?lib=0&view=music' });
    $('showWaves').click();
    $('waveFormat').value = 'Wave data as CSV';
    $('waveSave').onclick();
    assert.equal(downloads.length, 0, 'nothing before Play');
    run("waveLog = [{ t: .5, at: 3, peaks: { master: .25, 0: .5 } }, { t: .6, at: -1, peaks: { master: .125, 0: 0 } }]; 1");
    $('waveSave').onclick();
    const table = String(downloads[0].text ?? downloads[0].parts?.join(""));
    assert.match(table.split('\n')[0], new RegExp('"time_s","column","1 ' + run('rows[0].name').split(' ')[0] + '[^"]*","Mix"'));
    assert.match(table.split('\n')[1], /"0\.500","4","0\.5000","0\.2500"/);
    // The spectrogram is the one saved under Figures, in the format chosen here.
    run("var asked = []; $('gramSave').onclick = () => asked.push(val('gramFormat')); 1");
    $('waveFormat').value = 'Spectrogram as SVG';
    $('waveSave').onclick();
    assert.deepEqual(run('asked'), ['SVG'])
});

test('your own part rests while two sequences are compared or another part has Solo', () => {
    const { run, $ } = open(),
        sources = () => run('[...new Set(events().map(e => e.src))]');
    run("(take = safeTake([{ at: 0, length: 1, p: 60, v: .8, sound: 'Piano' }]), refresh(), 1)");
    assert.ok(sources().includes('You') && run("partList().includes('You')"));
    $('showWaves').click();
    $('waveTwo').click();
    assert.deepEqual(sources().sort(), ['Row 1', 'Row 2']);
    run('(openProject(projectState()), 1)');
    assert.deepEqual(sources().sort(), ['Row 1', 'Row 2'], 'also in a session that is opened');
    assert.ok(!Array.from($('editPart').options).some(o => o.value === 'You'), 'nor does the Note editor offer it');
    $('waveAll').click();
    assert.ok(sources().includes('You'));
    for (const [on, off] of [['rows[0].solo = true', 'rows[0].solo = false'], ["$('bandSolo1').checked = true", "$('bandSolo1').checked = false"]]) {
        run(`(${on}, refresh(), 1)`);
        assert.ok(!sources().includes('You') && !run("partList().includes('You')"), on);
        run(`(${off}, refresh(), 1)`);
        assert.ok(sources().includes('You'))
    }
});

test('the picture of the waves has every channel, also those scrolled out of sight', () => {
    const { run, $ } = open('?lib=44');
    $('showWaves').click();
    run('var drawn = []; drawWave = (g, w, ch) => drawn.push(ch); var saved = wavePicture(); 1');
    assert.deepEqual(run('drawn'), [...run('rows.map((r, i) => String(i))'), 'band0', 'band1', 'band2', 'master']);
    assert.equal(run('saved.height'), 6 + run('drawn.length') * 46)
});

test('a spectrogram saved from Waves leaves the menus under Figures as its format needs them', () => {
    const { run, $ } = open();
    run("$('gramSave').onclick = () => 1; 1");
    for (const [format, off] of [['Spectrogram data as CSV', true], ['Spectrogram as PNG', false]]) {
        $('waveFormat').value = format;
        $('waveSave').onclick();
        assert.deepEqual([$('gramDpi').disabled, $('gramColors').disabled], [off, off], format)
    }
});
