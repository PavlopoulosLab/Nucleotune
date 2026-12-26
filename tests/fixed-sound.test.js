// Playing, recording and saving: the same notes at the same places, and nothing left sounding or running.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

// The studio with a clock and timers that the test moves by hand.
const open = (url = '?view=music&lib=0') => {
    const page = openStudio({ url }), made = [], timers = new Map();
    let ids = 0;
    page.give('AudioContext', class extends FakeAudio {
        constructor(...a) { super(...a); made.push(this) }
        node(kind) {
            const n = super.node(kind);
            n.start = t => { n.started = true; this.started.push([kind, t]) };
            n.stop = () => n.stopped = true;
            return n
        }
    });
    page.give('setTimeout', (f, ms = 0) => (timers.set(++ids, { f, ms }), ids));
    page.give('clearTimeout', id => timers.delete(id));
    page.give('setInterval', f => (page.tick = f, 1));
    page.made = made;
    page.clock = t => made[0].currentTime = t;
    page.settle = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)) };
    // Runs the timers that wait no longer than `ms`.
    page.pass = async ms => {
        for (const [id, t] of [...timers]) if (t.ms <= ms && timers.delete(id)) t.f();
        await page.settle()
    };
    // Keeps every note that is sent to the synth, with its time.
    page.run('globalThis.heard = []; { const s = sound; sound = (o, e, at) => (heard.push({ p: e.p, sound: e.sound, src: e.src, at }), s(o, e, at)) } light = () => {}; 1');
    // Plays from the clock's time to `end`, as the browser would.
    page.playTo = end => {
        for (let t = made[0].currentTime; t <= end; t += .028) {
            made[0].currentTime = t;
            page.tick()
        }
    };
    return page
};
const letter = (page, type, code, target = { tagName: 'BODY' }) => page.fire(type, { code, key: code.slice(3).toLowerCase(), target, preventDefault() {} });
const down = page => page.run('[...held.keys()]');

test('letters play the piano after ticking a box or moving a slider, but not while typing', async () => {
    const page = open(), { run } = page;
    run("$('takeFit').checked = false; 1");
    for (const type of ['checkbox', 'range', 'button', 'file', 'radio']) {
        letter(page, 'keydown', 'KeyD', { tagName: 'INPUT', type });
        assert.deepEqual(down(page), [64], type);
        letter(page, 'keyup', 'KeyD', { tagName: 'INPUT', type })
    }
    for (const target of [{ tagName: 'INPUT', type: 'text' }, { tagName: 'INPUT', type: 'number' }, { tagName: 'TEXTAREA' }, { tagName: 'SELECT' }]) {
        letter(page, 'keydown', 'KeyD', target);
        assert.deepEqual(down(page), [], target.type ?? target.tagName)
    }
    // Choosing an instrument or a count-in leaves its list in focus.
    letter(page, 'keydown', 'KeyD', page.$('takeSound'));
    assert.deepEqual(down(page), [64])
});

test('the score writes played notes at the column where they are heard', () => {
    const { run } = open();
    run("$('mode').value = 'Direct'; $('from').value = 1; $('to').value = 8; range(); (take = [[3.05, 60], [3.95, 64], [7.8, 67]].map(([at, p]) => ({ at, length: 1, p, v: .8, sound: 'Piano' })), refresh(), 1)");
    const at = run("scoreData().parts.find(p => p.name === 'You').notes.map(n => [n.at, n.p])");
    assert.deepEqual(at, [[3, 60], [4, 64], [7, 67]], 'the last one stays inside the piece');
    assert.deepEqual(run("(() => { const s = SS.scorePlan(scoreData()), out = []; s.parts.find(p => p.name === 'You').measures.forEach((m, b) => m.forEach(x => x.chord && !x.tieIn && out.push([(b * s.bar + x.from) / s.bar * s.perBar, x.chord.map(n => n.p)]))); return out })()"), [[3, [60]], [4, [64]], [7, [67]]])
});

test('Loop can be switched on and off during playback, and the fade out follows', async () => {
    const page = open(), { run, $ } = page;
    // How loud the fade leaves the music at a time.
    const level = t => {
        let was = { v: 1, t: 0 }, now = 1;
        for (const [how, v, at] of run('chain.fade.gain.steps').sort((a, b) => a[2] - b[2])) {
            if (at > t) return how === 'line' ? was.v + (v - was.v) * (t - was.t) / (at - was.t) : now;
            was = { v, t: at };
            now = v
        }
        return now
    };
    run("$('from').value = 1; $('to').value = 16; range(); $('loop').checked = false; $('fadeIn').value = 0; $('fadeOut').value = 1; refresh(); play(); 1");
    await page.settle();
    const t0 = run('start'), length = run('plan.length * timing().dt');
    const turn = on => { $('loop').checked = on; $('loop').onchange?.() };
    page.playTo(t0 + .5);
    turn(true);
    page.playTo(t0 + length + .5);
    assert.equal(run('playing'), true);
    assert.equal(level(t0 + length - .05), 1, 'no fade at the end of a pass that is followed by another');
    assert.equal(level(t0 + length + .5), 1, 'the second pass is heard');
    turn(false);
    assert.equal(level(t0 + length + 1), 1);
    assert.ok(Math.abs(level(t0 + 2 * length - .5) - .5) < .01, 'the last pass fades');
    assert.ok(level(t0 + 2 * length) < .001);
    // Switched on in the middle of the fade, it comes back without a jump.
    page.playTo(t0 + 2 * length - .5);
    turn(true);
    const now = page.made[0].currentTime;
    assert.ok(level(now + .001) < .7 && level(now + .1) === 1);
    page.playTo(t0 + 2 * length + .3);
    // The next pass is already on its way when Loop goes off just before the end, so that one fades and not this one.
    page.playTo(t0 + 3 * length - .05);
    turn(false);
    assert.equal(level(t0 + 3 * length + .5), 1);
    assert.ok(level(t0 + 4 * length) < .001);
    page.playTo(t0 + 4 * length + .4);
    turn(true);
    page.playTo(t0 + 4 * length + 1);
    assert.equal(run('playing'), true, 'it starts over while the end rings');
    assert.equal(level(t0 + 4 * length + 1), 1)
});

test('dragging the position restarts the sound a few times only, and always ends where the drag ends', async () => {
    const page = open(), { run } = page;
    run("globalThis.restarts = 0; { const r = routing; routing = (...a) => (restarts++, r(...a)) } play(); 1");
    await page.settle();
    page.clock(1);
    run('restarts = 0; seek(3); 1');
    await page.settle();
    assert.equal(run('restarts'), 1, 'one jump is heard at once');
    for (let i = 4; i < 30; i++) {
        run('seek(' + i + '); 1');
        await page.settle();
        assert.equal(run('pos'), i, 'the picture is there at once');
        assert.ok(Math.abs(run('soundingColumn()') - i) < 1, 'and so is the score');
        page.tick();
        assert.equal(run('pos'), i)
    }
    assert.equal(run('restarts'), 1);
    run('heard = []; 1');
    await page.pass(200);
    assert.equal(run('restarts'), 2);
    assert.equal(run('playing'), true);
    page.tick();
    assert.ok(run("heard.length && Math.min(...heard.map(e => e.at))") >= 1, 'the music goes on from the new place');
    assert.equal(run('pos'), 29);
    // Pause during a drag is a pause.
    await page.pass(200);
    run('seek(5); seek(6); silence(); 1');
    await page.settle();
    run('silence(); 1');
    await page.pass(200);
    assert.equal(run('playing'), false)
});

test('a sound path that is dropped leaves no meter at work', async () => {
    const page = open(), { run } = page;
    run('play(); 1');
    await page.settle();
    page.tick();
    assert.ok(run('[...chain.strips.values()].every(s => s.end.to.includes(s.an))'));
    run('globalThis.old = chain; seek(4); 1');
    await page.settle();
    assert.ok(run('old.strips.size > 0 && old !== chain'));
    assert.equal(run('[...old.strips.values()].some(s => s.end.to.length)'), false)
});

test('everything in the plan is heard in playback, also your notes and clicks on swung columns', async () => {
    const page = open(), { run } = page;
    run("$('mode').value = 'Direct'; $('meter').value = '4/4'; $('step').value = 'Quarter note'; $('tempo').value = 70; $('swing').value = 55; $('human').value = 0; $('from').value = 1; $('to').value = 8; range(); $('loop').checked = false; $('click').checked = true; (take = Array.from({ length: 8 }, (_, at) => ({ at, length: 1, p: 61 + at, v: .8, sound: 'Flute' })), refresh(), 1)");
    const dt = run('timing().dt');
    for (const from of [0, 3]) {
        run('silence(); pos = ' + from + '; heard = []; play(); 1');
        await page.settle();
        const t0 = run('start');
        page.playTo(t0 + 8 * dt + .2);
        const near = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < .03);
        const mine = run("heard.filter(e => e.src === 'You').map(e => [e.at, e.p])"),
            beats = Array.from({ length: 8 - from }, (_, k) => (from + k) * dt);
        assert.deepEqual(mine.map(x => x[1]), beats.map((_, k) => 61 + from + k));
        assert.ok(near(mine.map(x => x[0] - t0), beats), 'your notes, from column ' + (from + 1));
        assert.ok(near(run("heard.filter(e => e.p === 37 && !e.src).map(e => e.at)").map(t => t - t0), beats), 'the clicks, from column ' + (from + 1))
    }
});

test('the plan and the sound of the piece agree note by note in every pass of a loop', async () => {
    const page = open(), { run } = page;
    run("$('from').value = 1; $('to').value = 8; range(); $('loop').checked = true; (take = [{ at: 5.9, length: 1, p: 61, v: .8, sound: 'Flute' }], refresh(), heard = [], play(), 1)");
    await page.settle();
    const t0 = run('start'), length = run('plan.length * timing().dt');
    page.playTo(t0 + 2 * length - .2);
    assert.equal(run("heard.filter(e => e.p === 61 && e.src === 'You').length"), 2);
    assert.equal(run('heard.length'), 2 * run('events().length'))
});

/* a connected instrument */
const connect = page => {
    page.run("globalThis.sent = []; midiPort = { id: 'x', name: 'Synth', send: b => sent.push([...b]) }; $('midiOnly').checked = true; $('takeFit').checked = false; 1");
    // Notes that began on the instrument and did not end.
    const hanging = () => {
        const on = {};
        for (const [status, p, v] of page.run('sent')) {
            if ((status & 0xf0) === 0x90 && v) on[p] = 1;
            if ((status & 0xf0) === 0x80 || (status & 0xf0) === 0x90 && !v) delete on[p]
        }
        return Object.keys(on).map(Number)
    };
    return { hanging, began: () => page.run('sent.filter(b => (b[0] & 0xf0) === 0x90 && b[2]).map(b => b[1])'), clear: () => page.run('sent = []; heard = []; 1') }
};

test('every way of playing a key sounds in the app and on the connected instrument, also with the built-in sound muted', async () => {
    const page = open(), { run, $ } = page, { hanging, began, clear } = connect(page),
        key = $('keys').children.find(k => k.dataset.note === '64');
    const ways = {
        mouse: [() => $('keys').dispatchEvent({ type: 'pointerdown', pointerId: 1, target: key }), () => page.fire('pointerup', { pointerId: 1 })],
        letter: [() => letter(page, 'keydown', 'KeyD'), () => letter(page, 'keyup', 'KeyD')],
        'MIDI keyboard': [() => run("hearMidi({ data: [0x90, 64, 100] }, { id: 'k', name: 'Keys' }); 1"), () => run("hearMidi({ data: [0x80, 64, 0] }, { id: 'k', name: 'Keys' }); 1")],
        'Enter on the key': [() => key.onclick({ detail: 0 }), () => page.pass(1000)]
    };
    for (const [name, [press, release]] of Object.entries(ways)) {
        clear();
        press();
        await page.settle();
        assert.deepEqual(run('heard.map(e => e.p)'), [64], name + ' in the app');
        assert.deepEqual(began(), [64], name + ' on the instrument');
        assert.deepEqual(hanging(), [64], name + ' is held');
        await release();
        await page.settle();
        assert.deepEqual(hanging(), [], name + ' ends');
        assert.deepEqual(down(page), [], name)
    }
});

test('no played key goes on sounding on the instrument', async () => {
    const page = open(), { run } = page, { hanging, began, clear } = connect(page);
    // Up and down again before the browser has let sound start.
    run('holdKey(60); letKey(60); holdKey(60); 1');
    await page.settle();
    assert.equal(run('[...held.values()].length'), 1);
    run('letKey(60); 1');
    assert.deepEqual(hanging(), []);
    // The window loses the focus while a key is down.
    clear();
    letter(page, 'keydown', 'KeyD');
    await page.settle();
    page.fire('blur');
    assert.deepEqual([began(), hanging()], [[64], []]);
    // The instrument is pulled out while a key is down.
    letter(page, 'keydown', 'KeyD');
    await page.settle();
    run('loseMidi(); 1');
    letter(page, 'keyup', 'KeyD');
    assert.deepEqual(down(page), [])
});

test('a port that returns what it gets, and a keyboard that is also the instrument, play each key once', async () => {
    const page = open(), { run } = page, { hanging, began, clear } = connect(page);
    // Programs are often driven through a port whose output is also an input.
    run("midiPort.send = b => { sent.push([...b]); if (sent.length < 50) Promise.resolve().then(() => hearMidi({ data: b }, { id: 'loop', name: 'Bus' })) }; 1");
    letter(page, 'keydown', 'KeyD');
    await page.settle();
    assert.deepEqual([began(), run('heard.length')], [[64], 1]);
    assert.deepEqual(down(page), [64], 'still held');
    letter(page, 'keyup', 'KeyD');
    await page.settle();
    assert.deepEqual([hanging(), down(page)], [[], []]);
    clear();
    run("midiPort.send = b => sent.push([...b]); hearMidi({ data: [0x90, 64, 100] }, { id: 'k', name: 'Synth' }); 1");
    await page.settle();
    assert.deepEqual([began(), run('heard.length')], [[], 1], 'the instrument already plays what is pressed on it');
    run("hearMidi({ data: [0x80, 64, 0] }, { id: 'k', name: 'Synth' }); 1");
    assert.deepEqual(down(page), [])
});

test('a note held over the loop point is kept as long as it was held', async () => {
    const page = open(), { run, $ } = page;
    run("$('from').value = 1; $('to').value = 8; range(); $('loop').checked = true; $('takeFit').checked = false; $('takeGrid').value = 'As played'; 1");
    $('takeRecord').click();
    await page.settle();
    const t0 = run('start'), dt = run('timing().dt');
    page.playTo(t0 + 6 * dt);
    const pressed = page.made[0].currentTime;
    run('holdKey(61); 1');
    await page.settle();
    page.playTo(t0 + 10 * dt);
    const held = (page.made[0].currentTime - pressed) / dt;
    run('letKey(61); 1');
    run('stop(); 1');
    await page.settle();
    const [note] = run('take');
    assert.ok(Math.abs(note.at - (pressed - t0) / dt) < 1e-6);
    assert.ok(Math.abs(note.length - held) < 1e-6 && note.length > 3.8, 'length ' + note.length)
});

test('sequences stay apart in separate tracks and in the score in Codons and Helix stability', () => {
    const { run, $ } = open('?view=science');
    run("$('type').value = 'DNA'; load('>one\\nATGGCTTGGTAAATGGCTTGG\\n>two\\nATGGCCTGGTGAATGCCCTGG', 'two'); rows.forEach(r => r.sound = 'Piano'); 1");
    for (const mode of ['Codons', 'Helix stability']) {
        $('mode').value = mode;
        run('refresh(); 1');
        assert.deepEqual(run('[...new Set(events().map(scorePart))].sort()'), ['Row 1', 'Row 2'], mode);
        assert.ok(run('events().every(e => scorePart(e) === "Row " + (e.ch + 1))'));
        assert.deepEqual(run("scoreData().parts.filter(p => !p.drums).map(p => p.name)"), ['1 one', '2 two'], mode)
    }
    // Three frames with three instruments are three staves of the same sequence.
    run("$('mode').value = 'Codons'; $('frame').value = 'All three'; $('frameVoices').value = 'Piano, guitar and organ'; refresh(); 1");
    assert.deepEqual(run("[...new Set(scoreData().parts.filter(p => p.name.startsWith('1 one') && !p.drums).map(p => p.instrument))].sort()"), ['Guitar', 'Organ', 'Piano']);
    const names = run('scoreData().parts.map(p => p.name)');
    assert.equal(new Set(names).size, names.length, names.join());
    // One line made from all rows is not the part of the first row.
    run("$('mode').value = 'Consensus'; refresh(); 1");
    assert.deepEqual(run('[...new Set(events().map(scorePart))]'), ['Piano'])
});

test('a video starts with the music, without the count-in', async () => {
    const page = open('?view=music&lib=7&style=0'), { run, $ } = page;
    page.give('MediaStream', class { getTracks() { return [] } });
    page.give('MediaRecorder', class {
        static isTypeSupported() { return true }
        start() { this.state = 'recording' }
        stop() { this.state = 'inactive' }
    });
    page.give('captureTest', () => ({ getVideoTracks: () => [] }));
    run("{ const el = document.createElement.bind(document); document.createElement = n => { const e = el(n); if (n === 'canvas') e.captureStream = captureTest; return e } } soundAwake = async () => true; $('countIn').value = '2 bars'; 1");
    $('videoStart').click();
    await page.settle();
    assert.equal(run('playing'), true);
    assert.ok(run('start - ctx.currentTime') < .1, 'the music starts at once');
    assert.equal(run('heard.filter(e => !e.src).length'), 0, 'no clicks');
    // The count-in is back for the next Play.
    run('stop(); play(); 1');
    await page.settle();
    assert.ok(run('start - ctx.currentTime') > 1)
});

test('nothing goes on running after the sound has stopped, with every effect on', async () => {
    const page = open(), { run, $ } = page;
    run("for (const id of FX) $(id).value = 10; $('swing').value = 0; refresh(); 1");
    const left = () => page.made[0].nodes.filter(n => n.started && !n.stopped).length;
    run('play(); 1');
    await page.settle();
    page.tick();
    assert.equal(left(), 2, 'the two waves of the chorus');
    run('seek(4); 1');
    await page.settle();
    assert.equal(left(), 2);
    run('silence(); 1');
    assert.equal(left(), 0);
    // Keys, by hand and by Enter, and a letter of the note map.
    run('holdKey(60); 1');
    await page.settle();
    run('letKey(60); 1');
    $('keys').children[0].onclick({ detail: 0 });
    await page.settle();
    run("audition('A'); 1");
    await page.settle();
    assert.ok(left() > 0);
    for (let k = 0; k < 3; k++) await page.pass(9000);
    assert.equal(left(), 0)
});
