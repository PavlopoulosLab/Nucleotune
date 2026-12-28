// The API: the same calls and the same live state inside the Studio and from another page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { openStudio, read } from './helpers/studio.js';
import { Storage } from './helpers/dom.js';
import { FakeAudio } from './helpers/audio.js';

const FASTA = '>one\nMKVLAA\n>two\nMKILAG',
    // Runs calls in the page and gives back what the last one ends with.
    ask = (studio, code) => studio.wait(`(async () => { ${code} })()`).then(x => x === undefined ? x : JSON.parse(JSON.stringify(x))),
    soon = () => new Promise(done => setTimeout(done, 20)),
    loaded = async () => {
        const studio = openStudio();
        await ask(studio, `await Nucleotune.load(${JSON.stringify(FASTA)}, { title: 'Mine', alphabet: 'Protein' })`);
        return studio
    };
// Sound that starts at once, or one that waits for a click that never comes.
const speakers = running => `play = async () => { ${running ? 'playing = true; draw()' : 'await new Promise(() => {})'} }`;

test('sequences are loaded and the state tells what is open', async () => {
    const studio = await loaded(),
        state = studio.run('Nucleotune.state');
    assert.equal(state.title, 'Mine');
    assert.equal(state.alphabet, 'Protein');
    assert.equal(state.columns, 6);
    assert.deepEqual(state.range, { from: 1, to: 6 });
    assert.equal(state.column, 1);
    assert.equal(state.playing, false);
    assert.deepEqual(state.rows.map(r => r.name), ['one', 'two']);
    assert.deepEqual(await ask(studio, 'return Nucleotune.sequences()'), [{ name: 'one', letters: 'MKVLAA' }, { name: 'two', letters: 'MKILAG' }])
});

test('a reference row and the number of its first residue can come with the sequences', async () => {
    const studio = openStudio(),
        state = await ask(studio, `return Nucleotune.load(${JSON.stringify(FASTA)}, { reference: 2, first: 40 })`);
    assert.deepEqual(state.reference, { row: 2, first: 40 });
    const columns = await ask(studio, 'return Nucleotune.columns()');
    assert.equal(columns.length, 6);
    assert.equal(columns[0].position, 40);
    assert.equal(columns[2].reference, 'I');
    assert.equal(columns[0].conserved, true);
    assert.equal(columns[2].variable, true)
});

test('sequences that cannot be read are refused and what was open stays', async () => {
    const studio = await loaded(),
        before = studio.run('Nucleotune.state');
    await assert.rejects(ask(studio, "return Nucleotune.load('>x\\n12345')"), /FASTA/);
    await assert.rejects(ask(studio, 'return Nucleotune.load(42)'), /text/);
    await assert.rejects(ask(studio, `return Nucleotune.load('MKV', { alphabet: 'Klingon' })`), /alphabet.*Auto.*Protein/i);
    await assert.rejects(ask(studio, `return Nucleotune.load('MKV\\nMKV', { reference: 3 })`), /reference/i);
    await assert.rejects(ask(studio, `return Nucleotune.load('MKV', { titel: 'x' })`), /titel/);
    assert.deepEqual(studio.run('Nucleotune.state'), before)
});

test('every example has one name and opens by it', async () => {
    const studio = openStudio(),
        all = await ask(studio, 'return Nucleotune.examples()');
    assert.equal(new Set(all.map(x => x.name)).size, all.length);
    assert.ok(all.some(x => x.name === 'Alpha globins'));
    const state = await ask(studio, "return Nucleotune.example('Alpha globins')");
    assert.match(state.title, /^Alpha globins/);
    assert.match((await ask(studio, "return Nucleotune.example('Variant walk')")).title, /^Variant walk/);
    await assert.rejects(ask(studio, "return Nucleotune.example('Nothing like it')"), /examples\(\)/)
});

test('settings are listed with what they accept', async () => {
    const list = await ask(openStudio(), 'return Nucleotune.settings()'),
        of = name => list.find(x => x.name === name);
    assert.deepEqual({ ...of('tempo'), value: 0 }, { name: 'tempo', label: 'Tempo', type: 'number', value: 0, min: 40, max: 320, step: 1 });
    assert.ok(of('mode').options.includes('Direct'));
    assert.equal(of('loop').type, 'boolean');
    assert.equal(of('stops').type, 'text');
    // Rows and files have calls of their own, and what the visitor typed elsewhere is not a setting.
    for (const name of ['ref', 'origin', 'type', 'accession', 'keepWork']) assert.equal(of(name), undefined, name)
});

test('settings change the way the controls change them', async () => {
    const studio = await loaded(),
        state = await ask(studio, "return Nucleotune.set({ tempo: 143, key: 'D', scale: 'Dorian', loop: true, mode: 'Direct' })");
    assert.equal(state.settings.tempo, 143);
    assert.equal(state.settings.loop, true);
    assert.equal(state.settings.mode, 'Direct');
    // A new home note moves the note map with it.
    assert.equal(state.mapping.A, 50);
    assert.equal(studio.$('tempo').value, '143')
});

test('a style comes before the settings that go with it', async () => {
    const state = await ask(await loaded(), "return Nucleotune.set({ tempo: 143, style: 'Quiet orbit' })");
    assert.equal(state.settings.style, 'Quiet orbit');
    assert.equal(state.settings.tempo, 143)
});

test('one wrong setting changes none of them', async () => {
    const studio = await loaded(),
        before = studio.run('Nucleotune.state');
    for (const [wrong, says] of [
        ["{ tempo: 90, tempoo: 1 }", /tempoo.*settings\(\)/],
        ["{ tempo: 5000 }", /tempo.*40.*320/],
        ["{ tempo: 'fast' }", /tempo.*number/],
        ["{ key: 'H' }", /key.*C#/],
        ["{ loop: 'yes' }", /loop.*true or false/],
        ["{ stops: '<b>' }", /stops/],
        ["{ shapeLoud: 'Exposure' }", /workspace/],
        ["{ __proto__: null, constructor: 1 }", /constructor/],
        ["null", /object/]
    ]) await assert.rejects(ask(studio, `return Nucleotune.set(${wrong})`), says, wrong);
    assert.deepEqual(studio.run('Nucleotune.state'), before)
});

test('range and position count columns from one', async () => {
    const studio = await loaded();
    assert.deepEqual((await ask(studio, 'return Nucleotune.range(2, 4)')).range, { from: 2, to: 4 });
    assert.equal((await ask(studio, 'return Nucleotune.seek(3)')).column, 3);
    assert.deepEqual((await ask(studio, 'return Nucleotune.range()')).range, { from: 1, to: 6 });
    for (const wrong of ['range(4, 2)', 'range(0, 2)', 'range(1, 7)', 'range(1.5, 3)', 'seek(0)', 'seek(7)', "seek('2')"])
        await assert.rejects(ask(studio, 'return Nucleotune.' + wrong), /column/i, wrong)
});

test('letters get notes, rests included', async () => {
    const studio = await loaded(),
        state = await ask(studio, 'return Nucleotune.mapping({ M: 72, K: null })');
    assert.equal(state.mapping.M, 72);
    assert.equal(state.mapping.K, null);
    for (const wrong of ['{ M: 200 }', '{ M: 60.5 }', '{ 7: 60 }', "{ M: 'C4' }"]) await assert.rejects(ask(studio, `return Nucleotune.mapping(${wrong})`), /24.*119|letter/, wrong);
    assert.equal(studio.run('map.M'), 72)
});

test('a row of the mixer changes, and only as far as the desk allows', async () => {
    const studio = await loaded(),
        state = await ask(studio, "return Nucleotune.mixer(2, { instrument: 'Violin', level: 80, mute: true, echo: 20 })"),
        { instrument, level, mute, echo } = state.rows[1];
    assert.deepEqual([instrument, level, mute, echo], ['Violin', 80, true, 20]);
    for (const wrong of ["3, { level: 1 }", "1, { level: 101 }", "1, { instrument: 'Kazoo' }", "1, { name: 'x' }", "1, { mute: 1 }"])
        await assert.rejects(ask(studio, `return Nucleotune.mixer(${wrong})`), /./, wrong);
    assert.deepEqual(studio.run('Nucleotune.state'), state)
});

test('workspaces have the names on the screen', async () => {
    const studio = await loaded();
    assert.equal((await ask(studio, "return Nucleotune.workspace('biology')")).workspace, 'biology');
    assert.equal(studio.run('view'), 'science');
    await assert.rejects(ask(studio, "return Nucleotune.workspace('science')"), /data, music, biology, analysis/)
});

test('the notes and the agreement with biology can be read', async () => {
    const studio = await loaded(),
        [note] = await ask(studio, "await Nucleotune.set({ mode: 'Direct' }); return Nucleotune.notes()");
    assert.deepEqual(Object.keys(note).sort(), ['column', 'hz', 'instrument', 'midi', 'pan', 'seconds', 'source', 'start', 'volume']);
    assert.equal(note.column, 1);
    const found = await ask(studio, 'return Nucleotune.agreement()');
    assert.equal(found.compared, 'BLOSUM62');
    assert.ok(found.score >= -1 && found.score <= 1)
});

test('a session leaves and comes back, also in another Studio', async () => {
    const studio = await loaded(),
        session = await ask(studio, 'await Nucleotune.set({ tempo: 143 }); return Nucleotune.session()'),
        other = openStudio(),
        state = await ask(other, `return Nucleotune.open(${JSON.stringify(session)})`);
    assert.equal(state.title, 'Mine');
    assert.equal(state.settings.tempo, 143);
    await assert.rejects(ask(other, 'return Nucleotune.open({ version: 1 })'), /session/i);
    assert.equal(other.run('Nucleotune.state.title'), 'Mine')
});

test('MIDI, MusicXML and a link are made', async () => {
    const studio = await loaded();
    assert.deepEqual(await ask(studio, 'return Array.from((await Nucleotune.midi()).slice(0, 4))'), [77, 84, 104, 100]);
    assert.match(await ask(studio, 'return Nucleotune.musicxml()'), /score-partwise/);
    assert.match(await ask(studio, 'return Nucleotune.link()'), /#s=/)
});

test('a call is one step of Undo', async () => {
    const studio = await loaded(),
        tempo = studio.run('Nucleotune.state.settings.tempo');
    await ask(studio, "await Nucleotune.set({ tempo: 143, swing: 20 })");
    const state = await ask(studio, 'return Nucleotune.undo()');
    assert.deepEqual([state.settings.tempo, state.title], [tempo, 'Mine']);
    assert.equal((await ask(studio, 'return Nucleotune.redo()')).settings.tempo, 143)
});

test('play starts, pause keeps the place and stop goes back', async () => {
    const studio = await loaded();
    studio.run(speakers(true) + ', 1');
    assert.equal((await ask(studio, 'await Nucleotune.seek(3); return Nucleotune.play()')).playing, true);
    const paused = await ask(studio, 'return Nucleotune.pause()');
    assert.deepEqual([paused.playing, paused.column], [false, 3]);
    assert.equal((await ask(studio, 'return Nucleotune.stop()')).column, 1)
});

test('play says so when the browser waits for a click', async () => {
    const studio = await loaded();
    studio.give('setTimeout', f => (queueMicrotask(f), 1));
    studio.run(speakers(false) + ', 1');
    await assert.rejects(ask(studio, 'return Nucleotune.play()'), /click/)
});

test('watch tells the value now and whenever it changes, and nothing else', async () => {
    const studio = await loaded(),
        seen = await ask(studio, `
            const seen = [],
                end = Nucleotune.watch('settings.tempo', (now, before) => seen.push([now, before]));
            seen.push('first');
            await Nucleotune.set({ tempo: 143 });
            await Nucleotune.set({ swing: 20 });
            end();
            await Nucleotune.set({ tempo: 90 });
            return seen`);
    assert.equal(seen[1], 'first');
    assert.deepEqual(seen[2], [143, seen[0][0]]);
    assert.equal(seen.length, 3)
});

test('watch follows a visitor who uses the controls', async () => {
    const studio = await loaded();
    studio.run("(globalThis.heardNews = [], Nucleotune.watch(s => s.settings.tempo + ' ' + s.range.from, x => heardNews.push(x)), 1)");
    studio.run("($('tempo').value = 143, $('tempo').dispatchEvent(new Event('change', { bubbles: true })), $('from').value = 2, range(), 1)");
    await soon();
    // Both happened in one go, so they are told once.
    assert.equal(studio.run("heardNews").length, 2);
    assert.equal(studio.run("heardNews")[1], '143 2')
});

test('the notes that sound come with the column', async () => {
    const studio = await loaded();
    studio.run("(globalThis.heardNews = [], Nucleotune.watch('sounding', x => heardNews.push(x.length)), playing = true, draw(), 1)");
    await soon();
    assert.equal(studio.run("heardNews")[0], 0);
    assert.ok(studio.run("heardNews")[1] > 0)
});

test('an observed value can be read, followed and set', async () => {
    const seen = await ask(await loaded(), `
        const tempo = Nucleotune.observe('settings.tempo'), seen = [];
        const end = tempo.subscribe(x => seen.push(x));
        await tempo.set(143);
        end();
        seen.push(tempo.value);
        await Nucleotune.observe('range').set({ from: 2, to: 3 });
        await Nucleotune.observe('column').set(3);
        seen.push(Nucleotune.state.range, Nucleotune.state.column);
        return seen`);
    assert.deepEqual(seen.slice(1), [143, 143, { from: 2, to: 3 }, 3]);
    await assert.rejects(ask(openStudio(), "return Nucleotune.observe('title').set('x')"), /cannot be set/)
});

test('the state cannot be changed by hand, and one bad listener does not stop the others', async () => {
    const studio = await loaded();
    studio.give('console', { ...console, error() {} });
    assert.deepEqual(await ask(studio, `
        const seen = [];
        try { 'use strict'; Nucleotune.state.settings.tempo = 1 } catch { }
        Nucleotune.subscribe(() => { throw Error('mine') });
        Nucleotune.subscribe(s => seen.push(s.settings.tempo));
        await Nucleotune.set({ tempo: 143 });
        return seen`), [143])
});

test('nothing is worked out while nobody listens', async () => {
    const studio = await loaded();
    studio.run('(globalThis.times = 0, globalThis.was = readState, readState = () => (times++, was()), refresh(), draw(), 1)');
    await soon();
    assert.equal(studio.run('times'), 0)
});

/* from another page */
// A page that has loaded only the client, with a Studio in a frame. `studioOrigin` is where that Studio is.
function connected({ kept = {}, origin = 'https://lab.example', has = {} } = {}) {
    const local = new Storage(),
        session = new Storage();
    for (const [k, v] of Object.entries(kept)) (local.setItem(k, v), session.setItem(k, v));
    const heard = [], posted = [],
        host = vm.createContext({ console, MessageChannel, setTimeout, clearTimeout, URL, structuredClone, location: { href: origin + '/page.html' }, addEventListener: (t, f) => t === 'message' && heard.push(f), removeEventListener: (t, f) => t === 'message' && heard.splice(heard.indexOf(f), 1) });
    host.window = host;
    vm.runInContext(read('js/nucleotune-client.js'), host);
    const parent = { postMessage: (data, to) => posted.push({ data, to }) },
        studio = openStudio({ url: '?api=1', localStorage: local, sessionStorage: session, has: { parent, ...has } }),
        frame = { closed: false, postMessage: (data, to, ports) => studio.fire('message', { data, origin, source: parent, ports, to }) };
    return { studio, host, frame, parent, posted, local, session, heard,
        // The frame says that it is ready, as it does when it has loaded.
        ready: (from = 'http://localhost', source = frame) => heard.slice().forEach(f => f({ data: posted[0].data, origin: from, source })),
        start: () => {
            host.frame = frame;
            return vm.runInContext("Nucleotune.connect(frame, 'http://localhost')", host)
        } }
}
const plain = x => JSON.parse(JSON.stringify(x));
// Ports would keep the tests from ending.
const linkedUp = async (t, options) => {
    const page = connected(options),
        link = page.start();
    page.ready();
    page.api = await link;
    t.after(() => page.api.close());
    return page
};

test('another page has the same calls and the same state', async t => {
    const { api, studio } = await linkedUp(t);
    assert.deepEqual(plain(api.state), studio.run('Nucleotune.state'));
    const state = await api.load(FASTA, { title: 'From outside' });
    assert.equal(state.title, 'From outside');
    assert.equal(studio.run('label'), 'From outside');
    assert.equal((await api.set({ tempo: 143 })).settings.tempo, 143);
    assert.deepEqual(Array.from((await api.midi()).slice(0, 4)), [77, 84, 104, 100]);
    await assert.rejects(api.set({ tempo: 5000 }), /tempo.*320/)
});

test('another page follows what the visitor does', async t => {
    const { api, studio } = await linkedUp(t),
        seen = [];
    api.watch('settings.tempo', x => seen.push(x));
    studio.run("($('tempo').value = 143, $('tempo').dispatchEvent(new Event('change', { bubbles: true })), 1)");
    await soon();
    assert.equal(seen.at(-1), 143);
    assert.equal(seen.length, 2)
});

test('the client and the Studio know the same calls', async t => {
    const { host, studio } = await linkedUp(t);
    assert.deepEqual(plain(vm.runInContext('Nucleotune.calls', host)).sort(), studio.run('Object.keys(API_CALLS)').sort())
});

test('a Studio without api=1 answers no page', () => {
    const said = [],
        parent = { postMessage: x => said.push(x) },
        studio = openStudio({ has: { parent } }),
        { port1, port2 } = new MessageChannel();
    studio.fire('message', { data: { nucleotune: 'hello' }, origin: 'https://lab.example', source: parent, ports: [port2] });
    port1.close();
    assert.equal(said.length, 0);
    assert.equal(studio.run('!!document.getElementById("linked")'), false)
});

test('only the page that opened the Studio can connect, and only once', async t => {
    const { studio, parent } = connected(),
        hello = source => {
            const { port1, port2 } = new MessageChannel(),
                got = [];
            port1.on('message', x => got.push(x));
            t.after(() => port1.close());
            studio.fire('message', { data: { nucleotune: 'hello' }, origin: 'https://other.example', source, ports: [port2] });
            return got
        };
    const stranger = hello({}), first = hello(parent), second = hello(parent);
    await soon();
    assert.deepEqual([stranger.length, first.length > 0, second.length], [0, true, 0])
});

test('the client trusts only the Studio it opened', async t => {
    const page = connected(),
        link = page.start();
    let done = false;
    link.then(() => done = true);
    page.ready('https://evil.example');
    page.ready('http://localhost', {});
    await soon();
    assert.equal(done, false);
    page.ready();
    const api = await link;
    t.after(() => api.close());
    assert.ok(api.state.title)
});

test('a connected Studio neither shows nor replaces the work of the visitor', async t => {
    const mine = openStudio();
    await ask(mine, `await Nucleotune.load('>secret\\nMKVWWW', { title: 'Secret' })`);
    mine.run('(saveWork(), 1)');
    const work = mine.sessionStorage.getItem('ss-work'),
        kept = { 'ss-work': work, 'ss-keep-work': '1', 'ss-from-explore': JSON.stringify({ text: '>secret\nMKVWWW', title: 'Secret', type: 'Protein', findings: [] }) };
    assert.ok(work.includes('MKVWWW'));
    const { api, studio, local, session } = await linkedUp(t, { kept });
    assert.ok(!JSON.stringify([api.state, await api.sequences()]).includes('ecret'));
    await api.load(FASTA);
    studio.run('(saveWork(), 1)');
    for (const place of [local, session]) for (const [k, v] of Object.entries(kept)) assert.equal(place.getItem(k), v, k)
});

test('only what the API offers can be called', async t => {
    const { studio, parent } = connected(),
        { port1, port2 } = new MessageChannel(),
        got = new Map();
    port1.on('message', x => x.id && got.set(x.id, x));
    t.after(() => port1.close());
    studio.fire('message', { data: { nucleotune: 'hello' }, origin: 'https://lab.example', source: parent, ports: [port2] });
    const wrong = [{ id: 1, name: 'eval', args: ['1'] }, { id: 2, name: 'constructor', args: [] }, { id: 3, name: '__proto__', args: [] }, { id: 4, name: 'load' }, { id: 5, name: 'set', args: 'x' }, null, 'x', { name: 'stop' }];
    for (const x of wrong) port1.postMessage(x);
    port1.postMessage({ id: 9, name: 'about', args: [] });
    await soon();
    for (const id of [1, 2, 3, 4, 5]) assert.ok(got.get(id).error, String(id));
    assert.equal(got.get(9).value.api, 1)
});

test('the visitor sees which page is connected and can end it', async t => {
    const { api, studio } = await linkedUp(t);
    assert.match(studio.$('linked').textContent, /https:\/\/lab\.example/);
    studio.$('unlink').click();
    await soon();
    assert.equal(api.closed, true);
    await assert.rejects(api.stop(), /disconnected|closed/i);
    assert.equal(studio.$('linked').hidden, true)
});

/* what a review found */
// Real enough sound: the player starts one turn later, as in a browser.
const withSound = async () => {
    const studio = openStudio({ has: { AudioContext: class { constructor() { return new FakeAudio() } } } });
    await ask(studio, `await Nucleotune.load(${JSON.stringify(FASTA)}, { title: 'Mine', alphabet: 'Protein' })`);
    return studio
};

test('pause also ends a start that still waits for the sound', async () => {
    const studio = await withSound();
    assert.equal(await ask(studio, 'const p = Nucleotune.play(), q = await Nucleotune.pause(); await p; return [q.playing, Nucleotune.state.playing]').then(String), 'false,false');
    await ask(studio, 'await Nucleotune.play()');
    assert.equal(studio.run('Nucleotune.state.playing'), true);
    await ask(studio, 'Nucleotune.set({ tempo: 143 }); await Nucleotune.pause()');
    await soon();
    assert.equal(studio.run('Nucleotune.state.playing'), false)
});

test('a change while music plays does not say that it stopped', async () => {
    const studio = await withSound();
    await ask(studio, "globalThis.heardPlaying = []; Nucleotune.watch('playing', x => heardPlaying.push(x)); await Nucleotune.play()");
    assert.equal(await ask(studio, 'return (await Nucleotune.mixer(1, { level: 3 })).playing'), true);
    assert.equal(await ask(studio, 'return (await Nucleotune.set({ tempo: 143 })).playing'), true);
    await soon();
    assert.deepEqual(studio.run('heardPlaying'), [false, true]);
    assert.equal(await ask(studio, 'return (await Nucleotune.stop()).playing'), false)
});

test('settings given together all hold, in whatever order they come', async () => {
    const studio = await loaded(),
        set = values => ask(studio, `return (await Nucleotune.set(${JSON.stringify(values)})).settings`);
    await set({ lo: 5000, hi: 9000 });
    for (const values of [{ hi: 800, lo: 100 }, { bypass: true, lo: 200 }, { mask: 'Every column', custom: 'x.!' }, { prog: 'Reflective', ownChords: 'Am F' }, { ownChords: 'C F', key: 'D' }]) {
        const now = await set(values);
        for (const [id, x] of Object.entries(values)) assert.equal(now[id], x, JSON.stringify(values) + ' ' + id)
    }
    await assert.rejects(set({ lo: 500, hi: 100 }), /cannot be/)
});

test('the settings of the state can be given back as they are', async () => {
    const studio = await loaded();
    const kept = await ask(studio, "await Nucleotune.set({ bypass: true, lo: 100, custom: 'x.!', mask: 'Every column' }); return Nucleotune.state.settings");
    await ask(studio, "await Nucleotune.set({ lo: 300, mode: 'Direct', tempo: 200, bypass: false })");
    assert.deepEqual((await ask(studio, `return Nucleotune.set(${JSON.stringify(kept)})`)).settings, kept)
});

test('numbers go to the nearest step of their control', async () => {
    const studio = await loaded(),
        steps = await ask(studio, "return (await Nucleotune.settings()).filter(x => x.type === 'number').map(x => x.step)");
    assert.ok(steps.every(x => x > 0));
    assert.equal((await ask(studio, 'return Nucleotune.set({ swing: 10.4 })')).settings.swing, 10)
});

test('a refused call changes neither the look, nor the place, nor whether music plays', async () => {
    const studio = await withSound();
    await ask(studio, "await Nucleotune.set({ palette: 'Zappo' }); await Nucleotune.seek(5); await Nucleotune.play()");
    const before = studio.run('Nucleotune.state'),
        broken = await ask(studio, 'const s = await Nucleotune.session(); s.rows.pop(); return s');
    for (const call of [`load('ACGT\\nACGA', { alphabet: 'DNA', reference: 9 })`, `load('MKV', { first: 0 })`, `set({ tempo: 90, mode: 'Codons' })`, `open(${JSON.stringify(broken)})`]) {
        await assert.rejects(ask(studio, 'return Nucleotune.' + call), undefined, call);
        await soon();
        assert.deepEqual(studio.run('Nucleotune.state'), before, call)
    }
});

test('a mode for the other alphabet is refused with the reason', async () => {
    const studio = await loaded();
    studio.run("(tell('Session saved.'), 1)");
    await assert.rejects(ask(studio, "return Nucleotune.set({ mode: 'Codons' })"), e => /DNA or RNA/.test(e.message) && !/Session saved/.test(e.message));
    await ask(studio, "await Nucleotune.load('ACGT', { alphabet: 'DNA' })");
    await assert.rejects(ask(studio, "return Nucleotune.set({ mode: 'I · Hydrophobicity' })"), /protein/i)
});

test('a watcher that was ended hears nothing more, also in the same round', async () => {
    const studio = await loaded();
    await ask(studio, "globalThis.late = []; let end; Nucleotune.watch('settings.tempo', () => end?.()); end = Nucleotune.watch('settings.tempo', x => late.push(x)); await Nucleotune.set({ tempo: 143 })");
    assert.equal(studio.run('late.length'), 1)
});

test('whoever opened the Studio must connect at once, and until then a line says that it may', async t => {
    const timers = [],
        page = connected({ has: { setTimeout: f => timers.push(f) } });
    assert.equal(page.studio.$('linked').hidden, false);
    assert.match(page.studio.$('linked').textContent, /may connect/);
    for (const f of timers) f();
    assert.equal(page.studio.$('linked').hidden, true);
    const { port1, port2 } = new MessageChannel(),
        got = [];
    port1.on('message', x => got.push(x));
    t.after(() => port1.close());
    page.studio.fire('message', { data: { nucleotune: 'hello' }, origin: 'https://evil.example', source: page.parent, ports: [port2] });
    await soon();
    assert.equal(got.length, 0)
});

test('Disconnect also refuses a page that has not connected yet', async t => {
    const page = connected(),
        { port1, port2 } = new MessageChannel(),
        got = [];
    page.studio.$('unlink').click();
    port1.on('message', x => got.push(x));
    t.after(() => port1.close());
    page.studio.fire('message', { data: { nucleotune: 'hello' }, origin: 'https://lab.example', source: page.parent, ports: [port2] });
    await soon();
    assert.deepEqual([got.length, page.studio.$('linked').hidden], [0, true])
});

test('a connected Studio leaves the place of the large window alone and hands nothing to the Explorer', async t => {
    const place = '{"x":1,"y":2,"w":900,"h":600}',
        { studio, local } = await linkedUp(t, { kept: { 'ss-big-part': place } });
    studio.run('(keepBigPart({ x: 300, y: 300, w: 400, h: 300 }), 1)');
    assert.equal(local.getItem('ss-big-part'), place);
    assert.deepEqual(studio.run("Array.from(document.querySelectorAll('a')).filter(a => /from=studio/.test(a.getAttribute('href'))).length"), 0)
});

test('a Studio without a web address is refused at once', async () => {
    const { host } = connected();
    await assert.rejects(vm.runInContext("Nucleotune.open({ in: {}, url: 'file:///tmp/studio.html' })", host), /web server/)
});

/* what a second review found */
test('music can start again after a load, a stop or an undo that came during a restart', async () => {
    const studio = await withSound(),
        plays = code => ask(studio, code);
    await plays("await Nucleotune.play(); await Nucleotune.set({ tempo: 143 }); await Nucleotune.load('MKVAAA'); await Nucleotune.play()");
    await soon();
    assert.equal(studio.run('Nucleotune.state.playing'), true, 'after a load');
    await plays("await Nucleotune.set({ tempo: 120 }); $('stop').click()");
    assert.equal(studio.run('Nucleotune.state.playing'), false, 'after the Stop button');
    await plays('await Nucleotune.play()');
    await soon();
    assert.equal(studio.run('Nucleotune.state.playing'), true);
    await plays("await Nucleotune.set({ tempo: 110 }); await Nucleotune.open('{\"no\": 1}').catch(() => 0)");
    await soon();
    assert.equal(studio.run('Nucleotune.state.playing'), true, 'after a refused session')
});

test('undo and redo while music plays do not say that it stopped, and it plays on', async () => {
    const studio = await withSound();
    await ask(studio, "await Nucleotune.play(); await Nucleotune.set({ tempo: 143 })");
    assert.equal(await ask(studio, 'return (await Nucleotune.undo()).playing'), true);
    await soon();
    assert.equal(studio.run('playing'), true);
    assert.equal(await ask(studio, 'return (await Nucleotune.redo()).playing'), true);
    await soon();
    assert.deepEqual(studio.run('[playing, Nucleotune.state.settings.tempo]'), [true, 143])
});

test('alignment entropy plays with every alphabet, and what the page itself holds is always taken back', async () => {
    const studio = openStudio();
    await ask(studio, "await Nucleotune.load('ACGTAC\\nACGTTC\\nACCTAC', { alphabet: 'DNA' })");
    const mode = studio.run('bioModes[3]');
    assert.equal((await ask(studio, `return Nucleotune.set({ mode: ${JSON.stringify(mode)} })`)).settings.mode, mode);
    studio.run("$('stops').value = '4; 8'; $('stops').onchange?.(); 1");
    assert.equal(await ask(studio, "return (await Nucleotune.set({ ...Nucleotune.state.settings, tempo: 99 })).settings.stops"), '4; 8')
});

test('a large window can be moved in a connected Studio, though nothing is stored', () => {
    const { studio } = connected({});
    studio.run('innerWidth = 1200; innerHeight = 900; keepBigPart({ x: 124, y: 60, w: 732, h: 500 }); 1');
    assert.deepEqual(studio.run('(({ x, y, w, h }) => [x, y, w, h])(bigPartPlace(1200, 900))'), [124, 60, 732, 500])
});
