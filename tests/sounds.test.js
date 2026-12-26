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
    GENRES = ['Rock', 'Funk', 'Disco', 'Techno', 'Hip-hop', 'Chiptune', 'Salsa', 'Samba', 'Tango', 'Country', 'Cinematic', 'Zeibekiko'],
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
    for (const id of ['0 sound', 'sound0', 'sound1', 'takeSound', 'groupSound']) assert.ok(ids.includes(id), id + ' in ' + ids);
    for (const { id, groups, loose } of found) {
        const names = groups.map(g => g[0]),
            all = groups.flatMap(g => g[1]),
            drums = / sound$/.test(id);
        assert.deepEqual(names, GROUPS.slice(0, drums ? 8 : 7), id);
        assert.deepEqual([...all].sort(), run('instruments').filter(x => drums || x !== 'Drums').concat(id === 'groupSound' ? ['Sine', 'Saw', 'Acid'] : []).sort(), id);
        assert.deepEqual(loose, id === 'takeSound' ? ['Same as the first row'] : [], id)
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

test('twelve styles follow the first fifteen, which keep their places', () => {
    const { run } = open(),
        styles = run('styles');
    assert.equal(styles.length, 27);
    assert.deepEqual([styles[0][0], styles[13][0], styles[14][0]], ['Island sunset', 'Pulse study', 'Spot differences']);
    assert.deepEqual(styles.slice(15).map(s => s[1]), GENRES);
    assert.equal(new Set(styles.map(s => s[0])).size, 27);
    for (const [name, genre, bpm, key, scale, prog, sounds, about] of styles.slice(15)) {
        assert.ok(run('names').includes(key) && run(`Object.hasOwn(scales, '${scale}')`) && run('progressions').includes(prog), name);
        assert.ok(bpm >= 40 && bpm <= 320);
        assert.equal(sounds.split('|').length, 6);
        for (const s of sounds.split('|')) assert.ok(run('instruments').includes(s), name + ' ' + s);
        assert.match(about, /^[A-Z][^.\u2013\u2014]*\.$/, 'one sentence: ' + about);
        assert.ok(run('Object.keys(RHYTHMS)').includes(genre), genre)
    }
    assert.deepEqual(run("Array.from($('beat').options, o => o.value)").slice(-12), GENRES);
    const text = run("Array.from($('style').options, o => o.textContent)");
    assert.ok(text.at(-1).includes('9/8'))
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
    assert.deepEqual(steps(page, at('Country'), 'Bass', 1), [0, 4], 'boom');
    assert.deepEqual(steps(page, at('Country'), 'Harmony', 1), [2, 6], 'chick');
    steps(page, at('Cinematic'), 'Kit', 1);
    assert.ok(page.run("events().filter(e => e.src === 'Kit').every(e => [36, 45].includes(e.p))"), 'low hits only');
    assert.deepEqual(steps(page, at('Zeibekiko'), 'Kit', 1, 36), [0, 4, 8, 12], 'two, two, two and three');
    assert.equal(page.run('timing().n + "/" + timing().d + " " + timing().ticks'), '9/8 18')
});

test('a new rhythm fits any meter and step', () => {
    const { run, $ } = open('?lib=1');
    for (const genre of GENRES) for (const meter of run("Array.from($('meter').options, o => o.value)")) for (const step of run("Array.from($('step').options, o => o.value)")) {
        Object.entries({ beat: genre, meter, step }).forEach(([id, v]) => $(id).value = v);
        run('(refresh(), 1)');
        assert.ok(run("events().some(e => e.src === 'Kit') && events().every(e => Number.isFinite(e.at + e.l + e.v) && Number.isInteger(e.p) && e.l > 0)"), [genre, meter, step].join(' '))
    }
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
    assert.ok(xml.includes('<beats>9</beats><beat-type>8</beat-type>'));
    assert.ok(xml.includes('<instrument-name>Bouzouki</instrument-name>'));
    const clef = src => plan.parts.find(p => p.name === src).clef;
    assert.deepEqual([clef('Bass'), clef('Kit')], ['F', 'drums']);
    assert.ok(run('SS.engrave(SS.scorePlan(scoreData())).count') > 0);
    assert.equal(run("(refresh(), $('pattern').querySelectorAll('button').length)"), 18, 'a button for each column of the bar');
    run("($('beat').value = 'Straight', refresh(), 1)");
    assert.equal(run('SS.scorePlan(scoreData()).groups'), undefined, 'other nines keep three groups of three')
});

test('the scientist view has the instruments and kits, but no styles', () => {
    const { run } = open('?lib=0&view=science');
    assert.equal(run("!!$('style').closest('.music-only')"), true);
    assert.ok(run("VIEW_TABS.science.includes(1) && $('sound2').options.some(o => o.value === 'Latin percussion')"))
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
