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

test('every way of playing a key sounds in the app, and all but a MIDI keyboard on the connected instrument, also with the built-in sound muted', async () => {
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
        // What comes in by MIDI is not sent on, because it could come back for ever.
        const there = name === 'MIDI keyboard' ? [] : [64];
        assert.deepEqual(began(), there, name + ' on the instrument');
        assert.deepEqual(hanging(), there, name + ' is held');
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

test('nothing that a port returns is sent on, so no name of a port and no program behind it can make a loop', async () => {
    const page = open(), { run } = page, { began, hanging, clear } = connect(page), bus = { id: 'b', name: 'Bus B' };
    page.give('bus', bus);
    run("midiAccess = { inputs: new Map([['b', bus]]), outputs: new Map() }; listMidiInputs(); $('midiOnly').checked = false; $('mode').value = 'Direct'; $('from').value = 1; $('to').value = 4; range(); $('loop').checked = false; refresh(); 1");
    const back = {
        'as it was': d => d,
        'on another channel': ([s, ...rest]) => [s | 5, ...rest],
        'an octave higher and softer': ([s, p, v]) => [s, p + 12, v >> 1]
    };
    for (const [how, change] of Object.entries(back)) {
        let returned = 0;
        page.give('comesBack', b => ++returned < 3000 && Promise.resolve().then(() => bus.onmidimessage({ data: Uint8Array.from(change(b)) })));
        run('midiPort.send = b => { sent.push([...b]); if (b[0] >> 4 === 8 || b[0] >> 4 === 9) comesBack(b) }; 1');
        clear();
        run('play(); 1');
        await page.settle();
        for (let k = 0; k < 40; k++) {
            page.playTo(page.made[0].currentTime + .1);
            await page.settle()
        }
        assert.equal(run('playing'), false);
        assert.equal(began().length, run('events().length'), 'the piece, returned ' + how);
        if (how === 'as it was') assert.equal(run('heard.length'), run('events().length'), 'and what comes back is not played along with it');
        run('[...held.keys()].forEach(letKey); midiHeld.clear(); 1');
        clear();
        letter(page, 'keydown', 'KeyD');
        await page.settle();
        letter(page, 'keyup', 'KeyD');
        await page.settle();
        assert.deepEqual([began(), hanging()], [[64], []], 'a key, returned ' + how);
        run('[...held.keys()].forEach(letKey); midiHeld.clear(); 1')
    }
});

test('a MIDI keyboard can play the same notes as the piece at the same time', async () => {
    const page = open(), { run } = page, { clear } = connect(page);
    run("play(); 1");
    await page.settle();
    const [status, p, v] = run('sent.find(b => b[0] >> 4 === 9)');
    clear();
    page.give('keyDown', [status, p, v + 1]);
    run("hearMidi({ data: keyDown }, { id: 'k', name: 'Keys' }); 1");
    await page.settle();
    assert.deepEqual(run('heard.map(e => e.p)'), [p])
});

test('after a jump during a video the music goes on in every pass of the loop', async () => {
    const page = open('?view=music&lib=0'), { run, $ } = page;
    page.give('MediaStream', class { getTracks() { return [] } });
    // A browser tells the end of a recording a little later.
    page.give('MediaRecorder', class {
        static isTypeSupported() { return true }
        constructor() { page.recorder = this }
        start() { this.state = 'recording' }
        stop() { this.state = 'inactive' }
        end() { this.ondataavailable({ data: { size: 9 } }); this.onstop() }
    });
    page.give('captureTest', () => ({ getVideoTracks: () => [] }));
    run("{ const el = document.createElement.bind(document); document.createElement = n => { const e = el(n); if (n === 'canvas') e.captureStream = captureTest; return e } } soundAwake = async () => true; $('from').value = 1; $('to').value = 16; range(); $('fadeIn').value = 0; $('fadeOut').value = 1; $('loop').checked = true; refresh(); 1");
    $('videoStart').click();
    await page.settle();
    page.clock(1);
    run('seek(5); 1');
    await page.settle();
    page.recorder.end();
    assert.equal($('loop').checked, true);
    const length = run('plan.length * timing().dt'), end = run('start') + length;
    page.playTo(end + 1);
    assert.equal(run('playing'), true);
    // Nothing that is still planned for the fade makes the music quiet.
    const steps = run('chain.fade.gain.steps').sort((a, b) => a[2] - b[2]);
    assert.equal(steps.at(-1)[1], 1, JSON.stringify(steps))
});

test('a note played early for the first column of the next pass is kept there on the beat grid', async () => {
    const recorded = async (at, loop, grid = 'On the beat grid') => {
        const page = open(), { run, $ } = page;
        run("$('mode').value = 'Direct'; $('meter').value = '4/4'; $('step').value = 'Quarter note'; $('tempo').value = 120; $('from').value = 1; $('to').value = 8; range(); $('loop').checked = " + loop + "; $('takeFit').checked = false; $('takeGrid').value = '" + grid + "'; 1");
        $('takeRecord').click();
        await page.settle();
        const t0 = run('start'), dt = run('timing().dt');
        page.playTo(t0 + (at - .3) * dt);
        page.clock(t0 + at * dt);
        run('holdKey(61); 1');
        await page.settle();
        page.clock(t0 + (at + .1) * dt);
        run('letKey(61); stop(); 1');
        await page.settle();
        return run('take.map(n => n.at)')
    };
    for (const at of [7.6, 7.7, 7.85]) assert.deepEqual(await recorded(at, true), [0], 'Loop on, ' + at);
    assert.deepEqual(await recorded(6.85, true), [7]);
    assert.deepEqual(await recorded(7.7, false), [7], 'without Loop it stays in the last column');
    assert.deepEqual(await recorded(8.2, false), [], 'after the end there is no column');
    // The player notices the new pass a moment after it has begun.
    const [late] = await recorded(8.02, true, 'As played');
    assert.ok(Math.abs(late - .02) < 1e-6, 'kept at ' + late);
    assert.deepEqual(await recorded(-.05, false), [0])
});

test('a key played more than half a column before the first beat means the first beat, on the grid as well', () => {
    const { run } = open();
    for (const grid of ['As played', 'On the beat grid']) {
        run("$('takeGrid').value = '" + grid + "'; fresh = []; keepNote(60, .8, -.7, 1); keepNote(62, .8, -1.2, 1); 1");
        assert.deepEqual(run('fresh.map(n => n.at - A)'), [0], grid)
    }
});

// What is sent to the instrument, with the time it is meant for. Without one it goes out at once.
const timedPort = page => page.run("globalThis.sent = []; midiPort.send = (b, when) => { const now = performance.now(); sent.push({ status: b[0] >> 4, on: b[0] >> 4 === 9 && b[2] > 0, key: (b[0] & 15) + ' ' + b[1], p: b[1], now, when: when ?? now }) }; 1");

test('a held piano key sounds on without a break on the instrument when the music starts, jumps, stops or changes', async () => {
    const page = open(), { run } = page;
    connect(page);
    timedPort(page);
    letter(page, 'keydown', 'KeyD');
    await page.settle();
    const [{ key }] = run('sent.filter(m => m.on)');
    for (const step of ['play()', 'seek(5)', 'refresh()', 'silence()', 'play()', 'stop()']) {
        run('sent = []; ' + step + '; 1');
        await page.settle();
        page.tick();
        assert.deepEqual(run('sent.filter(m => m.status === 11)'), [], step + ' silences the whole instrument');
        assert.deepEqual(run('sent').filter(m => m.key === key && !m.on && m.when <= m.now), [], step + ' ends the key')
    }
    run('sent = []; 1');
    letter(page, 'keyup', 'KeyD');
    assert.deepEqual(run('sent.map(m => [m.status, m.key])'), [[8, key]])
});

test('choosing another instrument leaves nothing sounding on the one before', async () => {
    const page = open(), { run, $ } = page, port = (id, name) => ({ id, name, sent: [], send(b) { this.sent.push([...b]) } }),
        one = port('1', 'One'), two = port('2', 'Two');
    page.give('access', { inputs: new Map(), outputs: new Map([['1', one], ['2', two]]) });
    run("midiAccess = access; $('takeFit').checked = false; listMidiPorts(); 1");
    letter(page, 'keydown', 'KeyD');
    await page.settle();
    one.sent = [];
    // Something else was plugged in. The instrument is the same.
    run('listMidiPorts(); 1');
    assert.deepEqual(one.sent, []);
    $('midiOut').value = '2';
    $('midiOut').onchange();
    assert.equal(one.sent.filter(b => b[1] === 123).length, 16)
});

test('after Stop and after a jump no note that was sent ahead goes on sounding on the instrument', async () => {
    const page = open(), { run } = page;
    connect(page);
    run("$('mode').value = 'Direct'; $('tempo').value = 200; refresh(); 1");
    for (const step of ['stop()', 'seek(20)']) {
        timedPort(page);
        run('play(); 1');
        await page.settle();
        page.playTo(page.made[0].currentTime + 1);
        const before = run('sent.length'), at = run('performance.now()'), ahead = run('sent').filter(m => m.on && m.when > at);
        assert.ok(ahead.length, 'some notes are on their way');
        run(step + '; 1');
        await page.settle();
        const offs = run('sent').slice(before).filter(m => m.status === 8);
        for (const m of ahead) assert.ok(offs.some(o => o.key === m.key && o.when > m.when && o.when < Math.max(m.when, o.now) + 10), step + ' ends ' + m.key);
        // Those that sound already end at once.
        const sounding = run('sent').slice(0, before).filter(m => m.on && m.when <= at && run('sent').slice(0, before).some(o => !o.on && o.key === m.key && o.when > at + 50));
        for (const m of sounding) assert.ok(offs.some(o => o.key === m.key && o.when < o.now + 10), step + ' ends the sounding ' + m.key);
        run('stop(); 1')
    }
});

// One clock for the sound, the page and its timers, and a simple instrument with one voice for each channel and pitch.
const instrument = page => {
    const { run } = page, timers = [];
    let now = 0;
    page.give('performance', { now: () => now, getEntriesByType: () => [] });
    page.give('setTimeout', (f, ms = 0) => timers.push({ f, at: now + ms }));
    page.give('clearTimeout', id => { if (timers[id - 1]) timers[id - 1].f = null });
    run("$('midiOnly').checked = $('takeFit').checked = false; globalThis.wanted = []; noteListeners.unshift((e, at) => { wanted.push({ e, when: performance.now() + (at - ctx.currentTime) * 1000 }) }); globalThis.sent = []; midiPort = { id: 'x', name: 'Synth', send: (b, when) => sent.push({ b: [...b], when: Math.max(when ?? 0, performance.now()) }) }; 1");
    return {
        now: () => now,
        // Lets time pass in small steps, as a browser does.
        async until(end) {
            while (now < end) {
                now += 4;
                if (page.made[0]) page.clock(now / 1000);
                for (const t of timers) if (t.f && t.at <= now) { const { f } = t; t.f = null; f() }
                if (page.tick && Math.round(now) % 28 === 0) page.tick();
                await Promise.resolve()
            }
            await page.settle()
        },
        // What sounds, from when to when. One that never ends has no end.
        voices() {
            const on = {}, all = [];
            for (const { b, when } of run('sent').map((m, i) => ({ ...m, i })).sort((a, b) => a.when - b.when || a.i - b.i)) {
                const kind = b[0] >> 4, key = (b[0] & 15) + ' ' + b[1];
                if (kind !== 8 && kind !== 9) continue;
                if (on[key]) on[key].end = when;
                delete on[key];
                if (kind === 9) all.push(on[key] = { key, start: when, end: Infinity })
            }
            return all
        }
    }
};

test('after a jump, a pause or a change every new note sounds for its length on the instrument', async () => {
    for (const step of ['seek(pos + 1)', 'seek(pos)', 'silence(); play()', 'refresh()'])
        // Before and after the first notes of a column begin.
        for (const lead of [110, 60, 20, -60, -200, -330]) {
            const page = open(), { run } = page, synth = instrument(page);
            run("$('mode').value = 'Direct'; $('tempo').value = 70; refresh(); play(); 1");
            await page.settle();
            await synth.until(1000);
            const next = run('start + plan[pos - A + 1].t') * 1000;
            await synth.until(next - lead);
            const from = run('wanted.length'), at = synth.now();
            run(step + '; 1');
            await page.settle();
            await synth.until(at + 160);
            const fresh = run('wanted').slice(from);
            await synth.until(at + 230);
            run('stop(); 1');
            await synth.until(at + 1000);
            const voices = synth.voices();
            assert.ok(fresh.length);
            for (const { e, when } of fresh) {
                const key = run('Object.fromEntries(midiChannels)')[e.sound] + ' ' + e.p,
                    // It goes on until Stop, or until it is over.
                    end = Math.min(when + e.l * 1000, at + 230);
                assert.ok(voices.some(v => v.key === key && v.start > when - 1 && v.start < when + 75 && v.end > end - 6), `${step}, ${lead} ms before: ${key}`)
            }
            assert.deepEqual(voices.filter(v => v.end > at + 300), [], 'nothing sounds after Stop')
        }
});

test('a note that is struck again while it sounds is not cut by the end of the one before', async () => {
    const page = open(), { run } = page, synth = instrument(page);
    run("$('type').value = 'DNA'; load('>a\\nAACCGGTTAAACAAAA', 'x'); $('mode').value = 'Direct'; $('tempo').value = 120; $('sustain').value = 155; refresh(); play(); 1");
    await page.settle();
    await synth.until(6000);
    const voices = synth.voices(), wanted = run('wanted').filter(({ e }) => e.src === 'Row 1');
    assert.ok(wanted.length >= 16);
    for (const [k, { e, when }] of wanted.entries()) {
        const again = wanted[k + 1]?.e.p === e.p ? wanted[k + 1].when : Infinity,
            voice = voices.find(v => v.key.endsWith(' ' + e.p) && Math.abs(v.start - when) < 1);
        assert.ok(voice && voice.end > Math.min(when + e.l * 1000, again) - 6, 'note ' + (k + 1) + ' lasts')
    }
    assert.equal(run('sent').filter(m => m.b[0] >> 4 === 8).length, wanted.length, 'one end for each note')
});

test('notes of one pitch that are sent in another order than they sound keep their own lengths', async () => {
    // [begins, lasts] in ms, as they are sent, and what sounds.
    for (const [notes, heard] of [
        [[[300, 200], [100, 50]], [[100, 150], [300, 500]]],
        [[[300, 200], [100, 250]], [[100, 299], [300, 500]]],
        [[[300, 200], [100, 700]], [[100, 299], [300, 800]]],
        [[[100, 50], [300, 200]], [[100, 150], [300, 500]]]
    ]) {
        const page = open(), { run } = page, synth = instrument(page);
        run('ctx = new AudioContext(); 1');
        for (const [at, l] of notes) run(`sendMidi({ sound: 'Piano', p: 60, v: .5, l: ${l / 1000} }, ctx.currentTime + ${at / 1000}); 1`);
        await synth.until(1200);
        assert.deepEqual(synth.voices().map(v => [Math.round(v.start), Math.round(v.end)]), heard);
        assert.equal(run('sent').filter(m => m.b[0] >> 4 === 8).length, 2)
    }
});

test('a key that is held or pressed at Stop sounds until it is up, also when its note was on its way', async () => {
    for (const pressed of ['before', 'after']) {
        const page = open(), { run } = page, synth = instrument(page);
        run("$('mode').value = 'Direct'; $('takeSound').value = 'Piano'; rows.forEach(r => r.sound = 'Piano'); refresh(); play(); 1");
        await page.settle();
        await synth.until(700);
        while (!run('sent').some(m => m.b[0] >> 4 === 9 && m.when > synth.now() + 60)) await synth.until(synth.now() + 4);
        const p = run('sent').find(m => m.b[0] >> 4 === 9 && m.when > synth.now() + 60).b[1], stopped = synth.now();
        if (pressed === 'before') run('holdKey(' + p + '); 1');
        await page.settle();
        run('stop(); 1');
        if (pressed === 'after') run('holdKey(' + p + '); 1');
        await synth.until(stopped + 600);
        const key = '0 ' + p, last = () => synth.voices().filter(v => v.key === key).at(-1);
        assert.equal(last().end, Infinity, 'pressed ' + pressed + ' Stop');
        run('letKey(' + p + '); 1');
        await synth.until(stopped + 700);
        assert.ok(last().end < stopped + 610);
        // Up again at once, before the note that is on its way has begun.
        run('play(); 1');
        await page.settle();
        while (!run('sent').some(m => m.b[0] >> 4 === 9 && m.when > synth.now() + 40)) await synth.until(synth.now() + 4);
        const q = run('sent').find(m => m.b[0] >> 4 === 9 && m.when > synth.now() + 40).b[1];
        run('holdKey(' + q + '); 1');
        await page.settle();
        run('stop(); letKey(' + q + '); 1');
        await synth.until(synth.now() + 1000);
        assert.deepEqual(synth.voices().filter(v => v.end === Infinity), [])
    }
});

test('leaving the page while the music plays leaves nothing sounding on the instrument', async () => {
    const page = open(), { run } = page, synth = instrument(page);
    run("$('mode').value = 'Direct'; play(); 1");
    await page.settle();
    await synth.until(600);
    page.fire('pagehide', {});
    assert.deepEqual(synth.voices().filter(v => v.end > synth.now() + 200), [])
});

test('with a sound output that lags behind, a note is kept where the listener heard it, in every pass of the loop', async () => {
    const recorded = async (at, loop, grid, lag = .18) => {
        const page = open(), { run, $ } = page;
        run("$('mode').value = 'Direct'; $('meter').value = '4/4'; $('step').value = 'Sixteenth note'; $('tempo').value = 150; $('from').value = 1; $('to').value = 16; range(); $('loop').checked = " + loop + "; $('takeFit').checked = false; $('takeGrid').value = '" + grid + "'; 1");
        $('takeRecord').click();
        await page.settle();
        run('Object.defineProperty(ctx, "outputLatency", { value: ' + lag + ' }); 1');
        const t0 = run('start'), dt = run('timing().dt'), heard = t0 + at * dt + lag;
        page.playTo(heard - .03);
        page.clock(heard);
        page.tick();
        run('holdKey(61); 1');
        await page.settle();
        page.clock(heard + .05);
        run('letKey(61); stop(); 1');
        await page.settle();
        return run('take.map(n => Math.round(n.at * 100) / 100)')
    };
    for (const lag of [.18, .02, 0]) {
        for (const pass of [0, 16, 32]) {
            assert.deepEqual(await recorded(pass + 14.9, true, 'As played', lag), [14.9], `pass ${pass / 16}, ${lag} s`);
            assert.deepEqual(await recorded(pass + 15.7, true, 'As played', lag), [15.7], `pass ${pass / 16}, ${lag} s`);
            assert.deepEqual(await recorded(pass + 14.9, true, 'On the beat grid', lag), [15], `pass ${pass / 16}, ${lag} s`);
            assert.deepEqual(await recorded(pass + 15.7, true, 'On the beat grid', lag), [0], `pass ${pass / 16}, ${lag} s`);
            assert.deepEqual(await recorded(pass + 2.2, true, 'As played', lag), [2.2], `pass ${pass / 16}, ${lag} s`)
        }
        assert.deepEqual(await recorded(-.4, true, 'As played', lag), [0], 'just before the first note');
        assert.deepEqual(await recorded(-1.4, true, 'As played', lag), [], 'before the piece');
        assert.deepEqual(await recorded(15.7, false, 'As played', lag), [15.7]);
        assert.deepEqual(await recorded(16.3, false, 'As played', lag), [], 'after the end')
    }
});

// Every note-on that went out, with the instrument its channel had by then.
const programs = page => {
    const now = {}, out = [];
    for (const { b, when } of page.run('sent').map((m, i) => ({ ...m, i })).sort((a, b) => a.when - b.when || a.i - b.i)) {
        const kind = b[0] >> 4, channel = b[0] & 15;
        if (kind === 12) now[channel] = b[1];
        if (kind === 9) out.push({ p: b[1], when, channel, program: now[channel] })
    }
    return out
};

test('a connected instrument goes on getting every part however often the style changes', async () => {
    const page = open(), { run } = page, synth = instrument(page), used = new Set();
    let heard = 0;
    run("$('mode').value = 'Arranged'; $('form').value = 'Full ensemble'; $('takeSound').value = 'Harp'; 1");
    // A key that is held through all of it.
    run('holdKey(61); 1');
    await page.settle();
    const key = programs(page).find(n => n.p === 61);
    for (let i = 0; i < run('styles.length'); i++) {
        const from = run('wanted.length');
        run('preset(' + i + "); $('form').value = 'Full ensemble'; refresh(); play(); 1");
        await page.settle();
        await synth.until(synth.now() + 700);
        const sent = programs(page), fresh = run('wanted.map(({ e, when }) => ({ sound: e.sound, p: midiNote(e), when }))').slice(from), voices = run('voices');
        // Spot differences is silent where the rows agree.
        if (fresh.length) heard++;
        for (const { sound, p, when } of fresh) {
            used.add(sound);
            assert.ok(sent.some(n => n.p === p && Math.abs(n.when - when) < 75 && (sound === 'Drums' ? n.channel === 9 : n.program === voices[sound])), 'style ' + i + ': ' + sound)
        }
        run('stop(); 1');
        await synth.until(synth.now() + 300)
    }
    assert.ok(heard > 20, heard + ' styles were heard');
    assert.ok(used.size > 17, 'more instruments than channels: ' + used.size);
    // Its channel was given to no other, and it sounds until it is up.
    assert.deepEqual(run('sent').filter(m => m.b[0] === 0xc0 + key.channel).map(m => m.b[1]), [key.program]);
    assert.ok(synth.voices().some(v => v.key === key.channel + ' 61' && v.end === Infinity));
    run('letKey(61); stop(); 1');
    await synth.until(synth.now() + 1000);
    assert.deepEqual(synth.voices().filter(v => v.end === Infinity), [])
});

test('with more than fifteen instruments at the same time the page says that some are missing', async () => {
    const page = open(), { run, $ } = page, synth = instrument(page);
    run('sayMidi(); 1');
    const plain = $('midiStatus').textContent,
        together = count => run(`instruments.filter(x => x !== 'Drums').slice(0, ${count}).forEach(sound => sendMidi({ sound, p: 60, v: .5, l: 1 }, 0)); 1`);
    run('ctx = { currentTime: 0 }; 1');
    together(15);
    assert.equal($('midiStatus').textContent, plain);
    together(16);
    assert.match($('midiStatus').textContent, /15 instruments/);
    // It is said until the music starts anew.
    run('midiQuiet(); 1');
    assert.equal($('midiStatus').textContent, plain)
});

test('a port that reports a change stays as it is: held keys keep their channel and the music its notes', async () => {
    const page = open(), { run } = page, port = { id: '1', name: 'One', sent: [], send(b) { this.sent.push([...b]); if (this.sent.length === 1) run('listMidiPorts(); 1') } };
    page.give('access', { inputs: new Map(), outputs: new Map([['1', port]]) });
    // The first message opens the port, and that is a change of its own.
    run("midiAccess = access; $('takeFit').checked = false; $('takeSound').value = 'Violin'; listMidiPorts(); holdKey(61); 1");
    await page.settle();
    const channel = port.sent.find(b => b[0] >> 4 === 9)[0] & 15;
    run("listMidiPorts(); $('takeSound').value = 'Flute'; holdKey(64); 1");
    await page.settle();
    assert.equal(port.sent.filter(b => b[0] === 0xc0 + channel).length, 1);
    assert.notEqual(port.sent.filter(b => b[0] >> 4 === 9).at(-1)[0] & 15, channel);
    // Notes of the piece that are under way are not cut either.
    port.sent = [];
    run("play(); 1");
    await page.settle();
    const count = run('midiSounding.length');
    assert.ok(count);
    run('listMidiPorts(); 1');
    assert.equal(run('midiSounding.length'), count)
});

test('a note that finds no channel stays silent when only the instrument is to be heard, and the notice goes with the port', () => {
    const page = open(), { run, $ } = page;
    instrument(page);
    run("ctx = { currentTime: 0 }; setView('music'); 1");
    const answers = only => run(`$('midiOnly').checked = ${only}; instruments.filter(x => x !== 'Drums').slice(0, 16).map(sound => sendMidi({ sound, p: 60, v: .5, l: 1 }, 0) ?? null)`);
    assert.deepEqual(answers(true), Array(16).fill(false));
    assert.equal(answers(false).at(-1), null);
    assert.match($('midiStatus').textContent, /15 instruments/);
    run("loseMidi(); midiPort = { id: 'x', name: 'Synth', send() {} }; sayMidi(); 1");
    assert.doesNotMatch($('midiStatus').textContent, /15 instruments/)
});

test('Play pressed while a recording is about to start neither asks nor ends it', async () => {
    const page = open(), { run, $ } = page;
    let ready;
    page.give('wait', new Promise(r => ready = r));
    run('{ const a = audio; audio = async x => { await wait; return a(x) } } askFirst(true); 1');
    $('takeRecord').click();
    $('play').click();
    assert.equal($('playBox').open, false);
    ready();
    await page.settle();
    assert.equal(run('playing && recording'), true);
    // A sound that cannot start leaves nothing half begun.
    run("stop(); audio = async () => { throw Error('No sound') }; 1");
    $('takeRecord').click();
    await page.settle();
    assert.equal(run('recording'), false);
    assert.equal($('takeRecord').getAttribute('aria-pressed'), 'false')
});

test('a recording that cannot start leaves Play free, and one that waits for its sound can be stopped', async () => {
    const page = open(), { run, $ } = page;
    run('askFirst(false); var wasPlan = plan; plan = []; 1');
    $('takeRecord').click();
    await page.settle();
    assert.equal(run('recording'), false);
    run('plan = wasPlan; 1');
    $('play').click();
    await page.settle();
    assert.equal(run('playing'), true);
    run('stop(); 1');
    // Stopped by its own button, or by the Stop button, before the sound is there.
    let ready;
    run('var plain = audio; 1');
    for (const by of ['takeRecord', 'stop']) {
        page.give('wait', new Promise(r => ready = r));
        run('audio = async x => { await wait; return plain(x) }; 1');
        $('takeRecord').click();
        $(by).click();
        ready();
        await page.settle();
        assert.deepEqual([run('playing'), run('recording'), $('takeRecord').getAttribute('aria-pressed')], [false, false, 'false'], by)
    }
    $('takeRecord').click();
    await page.settle();
    assert.equal(run('playing && recording'), true)
});
