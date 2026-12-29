// The instruments, drum kits and styles that came later (js/data/instruments.js, js/data/rhythms.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { openStudio, read } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

const FIRST = 'Piano,Rhodes,Guitar,Clean guitar,Harp,Bass,Deep bass,Violin,Cello,Flute,Clarinet,Brass,Sax,Marimba,Xylophone,Kalimba,Music box,Bells,Organ,Choir,Pad,Synth,Steel pan,Vibraphone'.split(','),
    // The General MIDI program of each, counted from 0.
    NEW = { Harpsichord: 6, 'Church organ': 19, Celesta: 8, Accordion: 21, Harmonica: 22, Trumpet: 56, 'French horn': 60, Oboe: 68, 'Pan flute': 75, 'Pizzicato strings': 45, Bouzouki: 25, Banjo: 105, Sitar: 104, Koto: 107, 'Electric guitar': 29, '8-bit lead': 80 },
    KITS = ['Rock kit', '808 kit', '8-bit kit', 'Latin percussion'],
    DRUMS = [36, 37, 38, 40, 42, 45, 46, 49, 52, 53],
    GENRES = ['Rock', 'Funk', 'Disco', 'Techno', 'Hip-hop', 'Chiptune', 'Salsa', 'Samba', 'Tango', 'Country', 'Cinematic', 'Zeibekiko', 'Arabic maqsum', 'Oriental tsifteteli', 'Kalamatianos', 'Balkan brass', 'Cumbia', 'Japanese', 'Chinese', 'Indian'],
    GROUPS = ['Keys', 'Plucked', 'Strings', 'Winds', 'Bells and mallets', 'Voices and pads', 'Electronic', 'Drums'];

// Remembers what was started and stopped.
class Listening extends FakeAudio {
    node(kind) {
        const n = super.node(kind);
        n.playbackRate = { value: 1 };
        n.start = t => { this.started.push([kind, t]); n.from = t };
        n.stop = t => n.until = t;
        const cut = n.disconnect;
        n.disconnect = () => { n.gone = true; cut() };
        return n
    }
}
const open = (url = '?lib=0', more = {}) => {
    const page = openStudio({ url, ...more });
    page.give('AudioContext', Listening);
    page.run('globalThis.c = new AudioContext(); 1');
    page.play = e => page.run(`(() => { globalThis.o = routing(c); const from = c.nodes.length; globalThis.gainNow = sound(o, ${JSON.stringify({ pan: 0, v: 1, l: .5, p: 60, ...e })}, 1); globalThis.nodesNow = c.nodes.slice(from); return nodesNow.length })()`);
    return page
};
const menus = run => run("document.querySelectorAll('select').filter(e => e.options.some(o => o.value === 'Harpsichord')).map(e => ({ id: e.id || e.dataset.edit || e.dataset.tip, groups: e.children.filter(x => x.tagName === 'OPTGROUP').map(x => [x.attrs.label, x.options.map(o => o.value)]), loose: e.children.filter(x => x.tagName === 'OPTION').map(o => o.value) }))");

test('sixteen instruments follow the first ones, each with its General MIDI program', () => {
    const { run } = open();
    assert.deepEqual(run('instruments'), [...FIRST, ...Object.keys(NEW), 'Drums']);
    for (const [name, program] of Object.entries(NEW)) assert.equal(run(`voices[${JSON.stringify(name)}]`), program, name)
});

test('every menu of instruments is grouped and offers each instrument once', () => {
    const { run } = open('?lib=0&view=science&tab=22');
    run('(showGroups(), 1)');
    const found = menus(run),
        ids = found.map(m => m.id);
    for (const id of ['0 sound', 'sound0', 'sound1', 'takeSound', 'groupSound', 'gapSound', 'unsureSound']) assert.ok(ids.includes(id), id + ' in ' + ids);
    for (const { id, groups, loose } of found) {
        const names = groups.map(g => g[0]),
            all = groups.flatMap(g => g[1]),
            drums = / sound$/.test(id);
        assert.deepEqual(names, GROUPS.slice(0, drums ? 8 : 7), id);
        assert.deepEqual([...all].sort(), run('instruments').filter(x => drums || x !== 'Drums').concat(id === 'groupSound' ? ['Sine', 'Saw', 'Acid'] : []).sort(), id);
        assert.deepEqual(loose, id === 'takeSound' ? ['Same as the first row'] : ['gapSound', 'unsureSound'].includes(id) ? ['The instrument of the row'] : [], id)
    }
    assert.equal(run("$('sound1').value"), run('styles[$("style").selectedIndex][6].split("|")[3]'), 'the chosen one is shown')
});

test('every node of a new instrument that is started is stopped, and the note is let go at its end', () => {
    const page = open(), { run, play } = page;
    for (const sound of Object.keys(NEW)) for (const l of [.05, 2]) {
        const count = play({ sound, l }),
            nodes = run('nodesNow.map(n => ({ kind: n.kind, from: n.from, until: n.until }))').filter(n => n.from !== undefined);
        // The entrance of the strip is made once and shared, and these notes have none.
        assert.ok(count <= 8, sound + ' takes ' + count + ' nodes');
        assert.ok(nodes.length && nodes.every(n => n.from >= 1 && n.until > n.from && n.until <= 1 + l + .6), sound + JSON.stringify(nodes));
        assert.equal(run('nodesNow.some(n => n.gone)'), false);
        run('(nodesNow.forEach(n => n.onended?.()), 1)');
        assert.equal(run('nodesNow.filter(n => n.to.includes(o.bus)).length'), 0, sound + ' is cut from the mix');
    }
});

test('a new instrument starts and ends in silence, and returns the gain that a held key fades', () => {
    const { run, play } = open();
    for (const sound of Object.keys(NEW)) for (const l of [.03, .4, 6]) {
        play({ sound, l });
        const steps = run('gainNow.steps');
        assert.deepEqual(steps[0], ['set', 0, 1], sound + ' is silent from its first moment');
        // The amplifier of the electric guitar delays the sound, and its loudness waits for it.
        assert.equal(steps.filter(s => s[1] === 0).length, sound === 'Electric guitar' ? 3 : 2, sound);
        assert.equal(steps.at(-1)[0], 'line');
        assert.equal(steps.at(-1)[1], 0, sound);
        assert.ok(steps.every((s, i) => !i || s[2] > steps[i - 1][2]), sound + ' ' + l + ': times go forward')
    }
});

test('no two new instruments are made the same way, and high plucked notes die sooner', () => {
    const { run, play } = open(),
        made = run('Object.values(PATCHES).map(({ level, ...x }) => JSON.stringify(x))'),
        left = p => {
            play({ sound: 'Banjo', l: .5, p });
            const peak = run('gainNow.steps[1][1]');
            return run('gainNow.steps[2][1]') / peak
        };
    assert.equal(new Set(made).size, 16);
    assert.ok(left(84) < left(48));
});

test('brightness and roughness work on new instruments too', () => {
    const { run, play } = open(),
        waves = [];
    run('(c.createPeriodicWave = (re, im) => (globalThis.waveNow = [...im], {}), 1)');
    for (const bright of [0, 1]) { play({ sound: 'Harpsichord', bright }); waves.push(run('waveNow')) }
    const top = w => w.slice(5).reduce((s, x) => s + Math.abs(x), 0) / w.reduce((s, x) => s + Math.abs(x), 0);
    assert.ok(top(waves[1]) > top(waves[0]));
    const smooth = play({ sound: 'Oboe' });
    assert.equal(play({ sound: 'Oboe', rough: 1 }) - smooth, 3);
    assert.ok(run("nodesNow.filter(n => n.kind === 'Oscillator').every(n => n.until > n.from)"))
});

test('four more drum kits have a sound of their own for every drum', () => {
    const { run, play } = open();
    assert.deepEqual(run("$('sound2').options.map(o => o.value)"), ['Studio kit', 'Soft brushes', 'Electronic', 'Hand percussion', ...KITS]);
    const seen = new Set();
    for (const kit of KITS) for (const p of DRUMS) {
        run(`($('sound2').value = '${kit}', 1)`);
        const nodes = play({ sound: 'Drums', p, l: .13 });
        assert.ok(nodes <= 4);
        const [peak, end, all] = run("(() => { const d = nodesNow.find(n => n.kind === 'BufferSource').buffer.getChannelData(0); return [d.reduce((m, x) => Math.max(m, Math.abs(x)), 0), Math.abs(d.at(-1)), d.reduce((s, x, i) => s + Math.abs(x) * (i % 97), 0)] })()");
        assert.ok(peak > .2 && peak <= 1.001, kit + ' ' + p + ' peak ' + peak);
        assert.ok(end < .001, kit + ' ' + p + ' ends in silence');
        seen.add(all.toFixed(4))
    }
    assert.equal(seen.size, KITS.length * DRUMS.length, 'no two are alike')
});

test('twenty styles follow the first fifteen, which keep their places', () => {
    const { run } = open(),
        styles = run('styles');
    assert.equal(styles.length, 35);
    assert.deepEqual([styles[0][0], styles[13][0], styles[14][0]], ['Island sunset', 'Pulse study', 'Spot differences']);
    assert.deepEqual(styles.slice(15).map(s => s[1]), GENRES);
    assert.equal(new Set(styles.map(s => s[0])).size, 35);
    for (const [name, genre, bpm, key, scale, prog, sounds, about] of styles.slice(15)) {
        assert.ok(run('names').includes(key) && run(`Object.hasOwn(scales, '${scale}')`) && run('progressions').includes(prog), name);
        assert.ok(bpm >= 30 && bpm <= 320);
        assert.equal(sounds.split('|').length, 6);
        for (const s of sounds.split('|')) assert.ok(run('instruments').includes(s), name + ' ' + s);
        assert.match(about, /^[A-Z][^.\u2013\u2014]*\.$/, 'one sentence: ' + about);
        assert.ok(run('Object.keys(RHYTHMS)').includes(genre), genre)
    }
    assert.deepEqual(run("Array.from($('beat').options, o => o.value)").slice(-20), GENRES);
    const text = run("Array.from($('style').options, o => o.textContent)");
    assert.ok(text.find(t => t.startsWith('Harbor tavern')).includes('9/8'))
});

test('a new style plays arranged, and sets nothing that another style would not set back', () => {
    const { run, $ } = open(),
        usual = run('Object.keys(presetValues(0))').sort();
    for (let i = 15; i < 27; i++) {
        run(`(preset(${i}), 1)`);
        assert.deepEqual(run(`Object.keys(presetValues(${i}))`).sort(), usual, run(`styles[${i}][0]`));
        assert.deepEqual([$('mode').value, $('beat').value], ['Arranged', GENRES[i - 15]]);
        for (const [id, value] of Object.entries(run(`presetValues(${i})`))) if (typeof value !== 'boolean') assert.equal($(id).value, String(value), id + ' takes ' + value);
        const parts = run('[...new Set(events().map(e => e.src))]');
        for (const part of ['Row 1', 'Harmony', 'Bass', 'Kit']) assert.ok(parts.includes(part), run(`styles[${i}][0]`) + ' ' + part)
    }
});

// Which steps of a bar a part of the band plays, over `bars` bars.
const steps = (page, i, src, bars, p) => {
    page.run(`(preset(${i}), $('form').value = 'Full ensemble', $('human').value = 0, $('breath').value = 0, refresh(), 1)`);
    const per = page.run('timing().ticks');
    return page.run('events()').filter(e => e.src === src && (!p || e.p === p) && e.i >= 0 && e.i < per * bars).map(e => e.i).filter((x, k, all) => all.indexOf(x) === k)
};
test('the rhythms are what their names promise', () => {
    const page = open('?lib=1'), at = name => 15 + GENRES.indexOf(name);
    for (const name of ['Disco', 'Techno']) {
        assert.deepEqual(steps(page, at(name), 'Kit', 1, 36), [0, 2, 4, 6], name + ': four on the floor');
        assert.deepEqual(steps(page, at(name), 'Kit', 1, 46), [1, 3, 5, 7], name + ': hats between the beats')
    }
    assert.deepEqual(steps(page, at('Salsa'), 'Kit', 2, 37), [0, 3, 6, 10, 12], 'three and two strokes of the son clave');
    assert.deepEqual(steps(page, at('Salsa'), 'Bass', 1), [3, 6], 'a bass that comes before the beat');
    assert.deepEqual(steps(page, at('Tango'), 'Bass', 1), [0, 3, 4, 6]);
    assert.deepEqual(steps(page, at('Country'), 'Bass', 1), [0, 4, 8, 12], 'boom');
    assert.deepEqual(steps(page, at('Country'), 'Harmony', 1), [2, 6, 10, 14], 'chick');
    steps(page, at('Cinematic'), 'Kit', 1);
    assert.ok(page.run("events().filter(e => e.src === 'Kit').every(e => [36, 45].includes(e.p))"), 'low hits only');
    assert.deepEqual(steps(page, at('Zeibekiko'), 'Kit', 1, 36), [0, 4, 8, 12], 'two, two, two and three');
    assert.equal(page.run('timing().n + "/" + timing().d + " " + timing().ticks'), '9/8 18')
});

// The strokes as published. The sources are named beside the patterns in js/data/rhythms.js.
test('the dances and grooves have the strokes of their published patterns', () => {
    const page = open('?lib=1'),
        bar = (genre, src, p, bars = 1) => steps(page, page.run(`styles.findIndex(s => s[1] === '${genre}')`), src, bars, p),
        kit = (genre, p, bars) => bar(genre, 'Kit', p, bars);
    assert.deepEqual([kit('Zeibekiko', 36), kit('Zeibekiko', 37), bar('Zeibekiko', 'Harmony')], [[0, 4, 8, 12], [1, 3, 6, 9, 11, 14, 16], [1, 3, 6, 9, 11, 14, 16]], 'short, long, short, long, long, twice, and one more');
    page.run("(preset(styles.findIndex(s => s[1] === 'Zeibekiko')), 1)");
    const bars = page.run("60 / (9 / 2 * 60 / num('tempo'))");
    assert.ok(bars >= 6 && bars <= 10, bars + ' bars a minute');
    assert.deepEqual([kit('Oriental tsifteteli', 36), kit('Oriental tsifteteli', 37), bar('Oriental tsifteteli', 'Bass')], [[0, 4], [1, 3, 6], [0, 4]]);
    assert.deepEqual([kit('Kalamatianos', 36), bar('Kalamatianos', 'Bass'), bar('Kalamatianos', 'Harmony')], [[0, 3], [0, 3], [2, 5]]);
    assert.deepEqual([kit('6/8', 36), kit('6/8', 38), bar('6/8', 'Bass'), bar('6/8', 'Harmony')], [[0], [3], [0, 3], [0, 1, 2, 3, 4, 5]], 'two beats of three, and no waltz');
    assert.deepEqual([kit('7/8', 36), kit('7/8', 38), bar('7/8', 'Bass')], [[0, 2, 4], [4], [0, 2, 4]], 'two, two and a long three');
    assert.deepEqual([bar('Waltz', 'Bass'), bar('Waltz', 'Harmony'), kit('Waltz', 36)], [[0], [2, 4], [0]], 'a bass, a chord, a chord');
    assert.deepEqual([kit('Swing', 46), kit('Swing', 42), bar('Swing', 'Bass')], [[0, 2, 3, 4, 6, 7], [2, 6], [0, 2, 4, 6]], 'the ride, the foot and a walking bass');
    assert.deepEqual([kit('Blues', 42), bar('Blues', 'Harmony')], [[0, 1, 2, 3, 4, 5, 6, 7], [0, 1, 2, 3, 4, 5, 6, 7]]);
    assert.deepEqual([kit('House', 46), bar('House', 'Bass')], [[1, 3, 5, 7], [0, 1, 3, 5, 7]], 'an open hat between the beats');
    assert.deepEqual([kit('Bossa', 37, 2), kit('Bossa', 36)], [[0, 3, 6, 10, 13], [0, 3, 4, 7]], 'both bars of the clave');
    assert.deepEqual([kit('Cumbia', 45), kit('Cumbia', 46), kit('Cumbia', 42)], [[2, 6], [0, 4], [2, 3, 6, 7]]);
    assert.deepEqual(kit('Salsa', 36, 2), [3], 'the low conga is on the side of three');
    assert.deepEqual([kit('Chinese', 37), kit('Chinese', 45)], [[0], [2, 4, 6]], 'one clapper and three drums');
    // Tintal: beats 10 to 13 have no bass.
    assert.deepEqual(kit('Indian', 36, 4).map(i => i / 2 + 1), [1, 2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16])
});

test('a new rhythm fits any meter and column length, and every player is still heard', () => {
    const { run, $ } = open('?lib=1');
    for (const genre of GENRES) for (const meter of run("Array.from($('meter').options, o => o.value)")) {
        const heard = {};
        for (const step of run("Array.from($('step').options, o => o.value)")) {
            Object.entries({ beat: genre, meter, step, form: 'Full ensemble' }).forEach(([id, v]) => $(id).value = v);
            run('(refresh(), 1)');
            const about = [genre, meter, step].join(' ');
            assert.ok(run("events().every(e => Number.isFinite(e.at + e.l + e.v) && Number.isInteger(e.p) && e.l > 0)"), about);
            heard[step] = run("['Harmony', 'Bass', 'Kit'].filter(src => events().some(e => e.src === src))").join();
            assert.equal(heard[step], 'Harmony,Bass,Kit', about)
        }
    }
});

test('in triplets a step between the beats waits for the last third, as in a shuffle', () => {
    const { run } = open(), at = (perBar, steps) => run(`Array.from({ length: ${perBar} }, (_, s) => rhythmNotes({ steps: ${steps}, chords: '.', bass: '.', drums: { 42: 'x', 36: '${steps === 2 ? 'X.......' : 'X...............'}' } }, { bar: 0, s: s, perBar: ${perBar}, quarters: 4, chord: [60, 64, 67], next: 60 }).map(n => n.p)).map((l, s) => l.includes(42) ? s : -1).filter(s => s >= 0)`);
    assert.deepEqual(at(12, 2), [0, 2, 3, 5, 6, 8, 9, 11]);
    assert.equal(at(12, 4).length, 12, 'three thirds take the four sixteenths');
    assert.deepEqual(at(4, 2), [0, 1, 2, 3], 'a quarter takes both of its eighths');
    assert.deepEqual(at(16, 2), [0, 2, 4, 6, 8, 10, 12, 14], 'shorter columns leave the steps where they are')
});

test('the octave in the bass is always an octave above the root', () => {
    const { run } = open(), seen = new Set();
    for (let key = 48; key < 60; key++) for (const scale of [[0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10]]) for (let d = 0; d < 7; d++) {
        const note = x => key + scale[x % 7] + 12 * Math.floor(x / 7),
            chord = [note(d), note(d + 2), note(d + 4)],
            [root, octave] = run(`[0, 1].map(s => rhythmNotes(RHYTHMS.Disco, { bar: 0, s, perBar: 8, quarters: 4, chord: ${JSON.stringify(chord)}, next: 60 }).find(n => n.part === 1).p)`);
        assert.equal(octave - root, 12, chord.join());
        assert.equal(root % 12, chord[0] % 12);
        assert.ok(octave < Math.min(...chord) || octave === chord[0] && root >= 33, chord.join() + ' ' + octave);
        seen.add(root)
    }
    assert.ok(Math.min(...seen) >= 33 && Math.max(...seen) <= 50, [...seen].join())
});

test('a bass that announces a chord announces the one that comes', () => {
    for (const lib of [0, 1, 2, 5]) for (const form of ['Build & resolve', 'Full ensemble']) {
        const { run } = open('?lib=' + lib);
        run(`(preset(21), $('form').value = '${form}', refresh(), 1)`);
        const per = run('timing().ticks'),
            // The strings below a chord name are its first note.
            root = b => run(`names.indexOf(/^[A-G]#?/.exec(plan[${b * per}].name)[0])`),
            early = run('events()').filter(e => e.src === 'Bass' && e.i % per === 6),
            last = Math.floor((run('plan.length') - 1) / per);
        assert.ok(early.length > 2);
        for (const e of early) {
            const b = Math.floor(e.i / per);
            assert.equal(e.p % 12, root(b === last ? 0 : b + 1), `record ${lib}, ${form}, bar ${b + 1} of ${last + 1}`)
        }
    }
});

test('every drum of the new rhythms has a line in the Note editor', () => {
    const { run } = open('?lib=0&tab=14'), lines = run('SS.DRUM_NOTES.map(d => d[0])');
    for (const genre of GENRES) for (const p of run(`[...Object.keys(RHYTHMS['${genre}'].drums), RHYTHMS['${genre}'].opens ?? 36]`)) assert.ok(lines.includes(+p), genre + ' ' + p);
    for (let i = 15; i < 27; i++) {
        run(`(preset(${i}), $('editPart').value = 'Kit', refresh(), 1)`);
        assert.equal(run('editable(A, B).filter(x => !editFrame().lines.includes(x.e.p)).length'), 0, run(`styles[${i}][0]`))
    }
});

test('the sounds that take time are computed before the clock of the player starts', async () => {
    const { run } = open(), settle = () => new Promise(r => setTimeout(r, 5));
    run("globalThis.computed = []; { const b = bake, f = fade; bake = (key, make) => b(key, () => (computed.push(key), make())); fade = (...a) => (computed.push('clock'), f(...a)) } 1");
    for (const i of [15, 16, 18, 21]) {
        run(`(baked.clear(), computed.length = 0, preset(${i}), 1)`);
        run('(play(), 1)');
        await settle();
        const order = run('computed');
        assert.ok(order.indexOf('clock') > 4, order.join());
        run("(events().forEach(e => sound(chain, e, 1)), clicks(0, 2, 1), 1)");
        const late = run('computed').slice(order.indexOf('clock') + 1).filter(k => k !== 'clock' && !k.startsWith('drive'));
        assert.deepEqual(late, [], run(`styles[${i}][0]`));
        run('(stop(), 1)')
    }
    run("(baked.clear(), computed.length = 0, $('takeSound').value = 'Koto', 1)");
    run('(holdKey(60), 1)');
    await settle();
    assert.ok(run('computed').some(k => k.startsWith('Koto noise')))
});

test('a MIDI file and a score name the drums of the Latin and 808 kits', async () => {
    const { run, $ } = open('?lib=1'),
        drums = () => [...new Set([...run('[...midiBytes()].join()').matchAll(/,153,(\d+),/g)].map(m => +m[1]))].sort((a, b) => a - b);
    run('(preset(21), 1)');
    assert.deepEqual(drums(), [56, 62, 63, 64, 70, 75], 'cowbell, muted, open and low conga, maracas, claves');
    const xml = run('scoreText()');
    for (const [p, name, midi] of [[37, 'Claves', 75], [53, 'Cowbell', 56], [36, 'Low conga', 64]]) {
        assert.match(xml, new RegExp(`-I${p}"><instrument-name>${name}<`));
        assert.match(xml, new RegExp(`-I${p}"><midi-channel>10</midi-channel><midi-unpitched>${midi + 1}<`))
    }
    run('(preset(19), 1)');
    assert.ok(drums().includes(39) && !drums().includes(38), 'hands that clap');
    for (const kit of ['Studio kit', 'Soft brushes', 'Electronic', 'Hand percussion', 'Rock kit', '8-bit kit']) {
        run(`($('sound2').value = '${kit}', refresh(), 1)`);
        assert.deepEqual(drums(), run("[...new Set(events().filter(e => e.sound === 'Drums').map(e => e.p))]").sort((a, b) => a - b), kit)
    }
    // Two drums on one number would cut each other off.
    for (const all of run('Object.values(KIT_NOTES)')) assert.equal(new Set(DRUMS.map(p => all[p]?.[0] ?? p)).size, DRUMS.length);
    // What is sent to a connected instrument is the same.
    run("($('sound2').value = 'Latin percussion', globalThis.sent = [], midiPort = { send: m => sent.push(m) }, 1)");
    run("(ctx = c, sendMidi({ sound: 'Drums', p: 37, v: 1, l: .1 }, 0), 1)");
    assert.deepEqual(run('sent.map(m => m[1])'), [0, 75]);
    // The end is sent when it is due, or when the music stops.
    run('(midiQuiet(), 1)');
    assert.deepEqual(run('sent.map(m => m[1])'), [0, 75, 75])
});

test('sessions and links carry the new styles, instruments and kits', async () => {
    const page = open('?lib=1');
    for (let i = 15; i < 27; i++) {
        page.run(`(preset(${i}), rows[1].sound = 'Sitar', $('sound0').value = 'Koto', mixer(), refresh(), 1)`);
        const before = page.run('events()'),
            text = page.run('sessionText()'),
            link = page.run('shareLink()'),
            there = open();
        assert.equal(there.run(`openSession(${JSON.stringify(text)})`), true);
        assert.deepEqual(there.run('events()'), before, 'session ' + i);
        assert.deepEqual(openStudio({ url: link.slice(link.indexOf('#')) }).run('events()'), before, 'link ' + i)
    }
});

test('MIDI files name the program of a new instrument and the meter of nine eighths', () => {
    const { run, $ } = open('?lib=1');
    run("(preset(26), rows.forEach((r, i) => r.sound = Object.keys(MORE_VOICES)[i]), $('human').value = 0, refresh(), 1)");
    const bytes = run('Array.from(midiBytes())').join();
    assert.ok(bytes.includes('255,88,4,9,3,'), 'nine over two to the third');
    for (const name of run("[...new Set(events().filter(e => e.sound !== 'Drums').map(e => e.sound))]"))
        assert.ok(new RegExp(`,0,(19[2-9]|20[0-7]),${run(`voices['${name}']`)},`).test(bytes), name);
    assert.equal($('meter').value, '9/8')
});

test('sheet music of the zeibekiko fills every bar of nine eighths, beams it 2 + 2 + 2 + 3, and names the players', () => {
    const page = open('?lib=1'), { run, $, downloads } = page;
    run('(preset(26), 1)');
    const plan = run('SS.scorePlan(scoreData())');
    for (const part of plan.parts) for (const bar of part.measures) {
        assert.equal(bar.reduce((s, p) => s + p.length, 0), 24 * 4.5);
        // No note or rest hides the start of a group.
        for (const p of bar.filter(p => p.length < 24)) for (const edge of [24, 48, 72]) assert.ok(p.from >= edge || p.from + p.length <= edge, part.name + ' ' + p.from + '+' + p.length)
    }
    $('musicxml').click();
    const xml = downloads.at(-1).text;
    assert.ok(xml.includes('<beats>2+2+2+3</beats><beat-type>8</beat-type>'));
    assert.ok(xml.includes('<instrument-name>Bouzouki</instrument-name>'));
    const clef = src => plan.parts.find(p => p.name === src).clef;
    assert.deepEqual([clef('Bass'), clef('Kit')], ['F', 'drums']);
    assert.ok(run('SS.engrave(SS.scorePlan(scoreData())).count') > 0);
    assert.equal(run("(refresh(), $('pattern').querySelectorAll('button').length)"), 18, 'a button for each column of the bar');
    run("($('beat').value = 'Straight', refresh(), 1)");
    assert.equal(run('SS.scorePlan(scoreData()).groups'), undefined, 'other nines keep three groups of three');
    assert.ok(run('scoreText()').includes('<beats>9</beats><beat-type>8</beat-type>'))
});

test('the instruments and kits are in the Music tab, and the Biology tab has no sound sections', () => {
    const { run } = open('?lib=0&view=science');
    assert.ok(run("VIEW_TABS.music.includes(1) && !VIEW_TABS.science.includes(1) && !VIEW_TABS.science.includes(11)"));
    assert.ok(run("$('sound2').options.some(o => o.value === 'Latin percussion')"))
});

test('the first instruments and kits are made as before', () => {
    const { run, play } = open(),
        taken = [];
    for (const sound of FIRST) taken.push(play({ sound }));
    assert.ok(taken.every(n => n === 3 || n === 5), taken.join());
    assert.deepEqual(run('Object.keys(tones)'), [...FIRST, 'Sine', 'Saw', 'Acid']);
    assert.equal(createHash('sha256').update(JSON.stringify(run('tones'))).digest('hex').slice(0, 12), '52f4b08a3d1e');
    assert.ok(FIRST.every(n => run(`!PATCHES[${JSON.stringify(n)}]`)))
});

// Three plain sounds, for the published mappings, are not offered for a sequence.
test('pages, Help and README count what the app has', () => {
    const { run } = openStudio(),
        n = run('({ styles: styles.length, instruments: Object.keys(voices).filter(x => !["Drums", "Sine", "Saw", "Acid"].includes(x)).length, kits: Object.keys(KITS).length, docs: SS_DOCS.map(d => d.html).join(" ") })');
    assert.deepEqual([n.styles, n.instruments, n.kits], [35, 40, 8]);
    assert.match(read('README.md'), /Thirty-five styles[\s\S]*40 instruments for each sequence and eight drum kits/);
    assert.match(n.docs, /All thirty-five[\s\S]*The 40 instruments[\s\S]*eight kits/);
    const names = Array.from(read('index.html').matchAll(/style=(\d+)">([^<]+)/g), m => [+m[1], m[2]]);
    for (const [i, name] of names) assert.ok(run('styles[' + i + '].includes(' + JSON.stringify(name) + ')'), name)
});

test('the first styles strike each accent once, in columns of any length', () => {
    const { run } = open('?lib=0'),
        bar = (style, step, src, drum) => run(`(preset(styles.findIndex(s => s[0] === '${style}')), $('step').value = '${step}', $('form').value = 'Full ensemble', refresh(), [...new Set(events().filter(e => e.src === '${src}' && ${drum ? 'e.p === ' + drum : true} && e.i < timing().ticks).map(e => e.i))])`),
        named = beat => run(`styles.find(s => s[1] === '${beat}')[0]`);
    assert.deepEqual(bar(named('Pop'), 'Sixteenth note', 'Kit', 36), [0, 8]);
    assert.deepEqual(bar(named('Pop'), 'Sixteenth note', 'Kit', 38), [4, 12]);
    assert.deepEqual(bar(named('Pop'), 'Sixteenth note', 'Bass'), [0, 8]);
    assert.deepEqual(bar(named('Pop'), 'Eighth note', 'Kit', 36), [0, 4]);
    assert.deepEqual(bar(named('Bossa'), 'Sixteenth note', 'Kit', 36), [0, 6, 8, 14]);
    assert.deepEqual(bar(named('Waltz'), 'Sixteenth note', 'Kit', 38), [4, 8]);
    assert.deepEqual(bar(named('Waltz'), 'Eighth note', 'Kit', 38), [2, 4]);
    // House and Reggae play their chords on the offbeats, and House has a kick on each beat.
    for (const beat of ['House', 'Reggae']) {
        assert.deepEqual(bar(named(beat), 'Sixteenth note', 'Harmony'), [2, 6, 10, 14]);
        assert.deepEqual(bar(named(beat), 'Eighth note', 'Harmony'), [1, 3, 5, 7]);
        assert.deepEqual(bar(named(beat), 'Quarter note', 'Harmony'), [1, 3])
    }
    assert.deepEqual(bar(named('House'), 'Sixteenth note', 'Kit', 36), [0, 4, 8, 12]);
    assert.deepEqual(bar(named('House'), 'Eighth note', 'Kit', 36), [0, 2, 4, 6]);
    assert.deepEqual(bar(named('House'), 'Quarter note', 'Kit', 36), [0, 1, 2, 3])
});

test('diminished and augmented chords are named as what they are', () => {
    const { run, $ } = open('?lib=0');
    run("(preset(styles.findIndex(s => s[0] === 'After hours')), 1)");
    assert.match($('musicHelp').textContent, /Gdim {2}→ {2}Cm {2}→ {2}Fm/);
    assert.equal(run('plan[0].name'), 'Gdim');
    assert.deepEqual(run('[[3, 7], [4, 7], [3, 6], [4, 8]].map(x => chordKind(...x))'), ['m', '', 'dim', 'aug'])
});

test('a beat button changes its own beat, also when the pattern was written with other characters', () => {
    const { run, $ } = open('?lib=0');
    run("($('mask').value = 'Custom pattern', $('custom').value = 'x, ., x, .', refresh(), toggleBeat(1), 1)");
    assert.equal($('custom').value, 'xxx.x.x.')
});

test('a range of one column is one column', () => {
    const { run, $ } = open('?lib=0');
    run("($('to').value = 1, range(), 1)");
    assert.match($('length').textContent, /^1 column · /);
    run("($('meter').value = '2/4', $('step').value = 'Half note', refresh(), 1)");
    assert.match($('patternHint').textContent, /^1 column per bar/)
});
