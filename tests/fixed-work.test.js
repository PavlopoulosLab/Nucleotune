// Repairs of keeping, opening, undoing and exporting work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStudio, read } from './helpers/studio.js';

const own = "$('type').value = 'DNA'; load('>mine\\nACGTACGGTT\\n>other\\nACG-ACGGTA', 'My data'); $('tempo').value = 150; rows[1].sound = 'Violin'; marks = [2]; refresh(); remember(); 1",
    mine = page => page.run("[label, raw, kind, marks, rows[1].sound, num('tempo')]"),
    leave = page => page.fire('pagehide'),
    tick = page => {
        page.$('keepWork').checked = true;
        page.$('keepWork').onchange()
    },
    newTab = (from, url = '') => openStudio({ localStorage: from.localStorage, url }),
    refreshed = (from, url = '') => openStudio({ sessionStorage: from.sessionStorage, localStorage: from.localStorage, navigation: 'reload', url }),
    said = page => page.$('notice').textContent,
    open = (page, session) => page.run('openSession(' + JSON.stringify(typeof session === 'string' ? session : JSON.stringify(session)) + ')'),
    state = page => page.run("[label, raw, kind, marks, rows, map, A, B, view, projectState().settings, val('type')]"),
    // Everything the studio draws and plays, to see that it still works.
    works = page => page.run('refresh(); seek(1); stop(); events().length > 0'),
    sharedLink = () => {
        const url = openStudio({ url: '?lib=1&style=5' }).run('shareLink()');
        return url.slice(url.indexOf('#'))
    },
    keeper = () => {
        const page = openStudio();
        page.run(own);
        tick(page);
        leave(page);
        return page
    };

test('a kept copy is still there after looking at an example or a shared link', () => {
    const first = keeper(),
        before = mine(first);
    for (const [url, label] of [['?lib=0&style=3', /^Alpha globins/], ['?demo=1&view=science&tab=4&mode=Direct', /^Variant walk/], [sharedLink(), /^Beta globins/]]) {
        const linked = newTab(first, url);
        assert.match(linked.run('label'), label);
        linked.run('saveWork(); 1');
        leave(linked);
        assert.deepEqual(mine(newTab(first)), before, url);
        // The same tab, back at the plain address.
        assert.deepEqual(mine(openStudio({ sessionStorage: linked.sessionStorage, localStorage: linked.localStorage })), before, url)
    }
});

test('Undo brings the own work back after a link, and the page says so', () => {
    const first = keeper(),
        before = mine(first);
    for (const url of ['?lib=0&style=3', sharedLink()]) {
        const linked = newTab(first, url);
        assert.match(said(linked), /Undo brings your earlier work back/);
        assert.equal(linked.$('undo').disabled, false);
        linked.$('undo').onclick();
        assert.deepEqual(mine(linked), before);
        leave(linked);
        assert.deepEqual(mine(newTab(first)), before);
        // Looking at the example once more does not cost the work either.
        linked.$('redo').onclick();
        leave(linked);
        assert.deepEqual(mine(newTab(first)), before)
    }
});

test('a refresh of a linked page shows the example again, with the own work still one Undo away', () => {
    const first = keeper(),
        before = mine(first);
    for (const url of ['?lib=0&style=3&view=science&tab=8', sharedLink()]) {
        let page = newTab(first, url);
        page.run('seek(5); 1');
        const shown = page.run('[label, val("style"), view, page, pos]');
        for (let k = 0; k < 2; k++) {
            leave(page);
            page = refreshed(page, url);
            assert.deepEqual(page.run('[label, val("style"), view, page, pos]'), shown)
        }
        leave(page);
        assert.deepEqual(mine(newTab(first)), before);
        page.$('undo').onclick();
        assert.deepEqual(mine(page), before)
    }
});

test('an example opened over own work sounds as it does in an empty studio', () => {
    const first = keeper();
    first.run("setView('science'); $('swing').value = 60; $('mode').value = 'Direct'; $('mode').onchange(); $('bright').value = 'Residue size'; refresh(); 1");
    leave(first);
    for (const url of ['?lib=0', '?lib=0&style=3', '?demo=1&view=science&mode=Direct', sharedLink()]) {
        const over = newTab(first, url), fresh = openStudio({ url });
        assert.deepEqual(over.run('[view, val("mode"), rows, map, events()]'), fresh.run('[view, val("mode"), rows, map, events()]'), url)
    }
});

test('once something is changed in a linked example, that is what is kept', () => {
    const linked = newTab(keeper(), '?lib=0');
    linked.run("$('tempo').value = 133; refresh(); remember(); 1");
    leave(linked);
    assert.deepEqual(newTab(linked).run("[label.slice(0, 13), num('tempo')]"), ['Alpha globins', 133]);
    assert.deepEqual(refreshed(linked, '?lib=0').run("num('tempo')"), 133)
});

test('going from one untouched example to the next leaves nothing to undo', () => {
    const first = openStudio({ url: '?lib=0' });
    leave(first);
    const second = openStudio({ sessionStorage: first.sessionStorage, url: '?lib=2' });
    assert.equal(second.$('undo').disabled, true);
    assert.doesNotMatch(said(second), /Undo/);
    leave(second);
    assert.match(openStudio({ sessionStorage: second.sessionStorage }).run('label'), /^Human mitochondrial|^Mitochondrial/)
});

test('a tour on top of a linked example keeps the own work', () => {
    const first = keeper(),
        before = mine(first),
        linked = newTab(first, '?lib=0');
    linked.run('startTour(0); remember(); 1');
    linked.$('tourNext').click();
    leave(linked);
    assert.deepEqual(mine(newTab(first)), before);
    linked.$('tourClose').click();
    leave(linked);
    assert.deepEqual(mine(newTab(first)), before);
    assert.match(refreshed(linked, '?lib=0').run('label'), /^Alpha globins/)
});

test('a shared link opened in a studio that is already open keeps the own work too', () => {
    const page = keeper(),
        before = mine(page);
    page.run('location.hash = ' + JSON.stringify(sharedLink()) + '; 1');
    page.fire('hashchange');
    assert.match(page.run('label'), /^Beta globins/);
    assert.match(said(page), /Undo brings your earlier work back/);
    leave(page);
    assert.deepEqual(mine(newTab(page)), before);
    page.$('undo').onclick();
    assert.deepEqual(mine(page), before)
});

test('a link that cannot be opened leaves the own work open and kept', () => {
    const first = keeper(),
        before = mine(first),
        later = openStudio().run("SS.encodeSettings({ v: 9, s: { t: 'lib', i: 0 }, c: {} })");
    for (const url of ['?lib=999', '#s=' + later, '#s=x', '?pair=nothing']) {
        const page = newTab(first, url);
        assert.deepEqual(mine(page), before, url);
        assert.equal(page.$('undo').disabled, true);
        assert.match(said(page), url[0] === '#' ? /That share link is damaged/ : /Your work is back/);
        leave(page);
        assert.deepEqual(mine(newTab(first)), before)
    }
});

test('a link with settings alone goes over the own sequences', () => {
    const first = keeper(),
        from = openStudio();
    from.run("load('>theirs\\nACGT', 'Theirs'); $('tempo').value = 71; refresh(); 1");
    const url = from.run('shareLink()'),
        page = newTab(first, url.slice(url.indexOf('#')));
    assert.deepEqual(page.run("[label, num('tempo')]"), ['My data', 71]);
    leave(page);
    assert.deepEqual(mine(newTab(first)), mine(first));
    page.$('undo').onclick();
    assert.deepEqual(mine(page), mine(first))
});

test('the Explorer gets the linked example that is on the screen', () => {
    const linked = newTab(keeper(), '?lib=0');
    leave(linked);
    const explorer = openStudio({ file: 'explore.html', url: '?from=studio', sessionStorage: linked.sessionStorage });
    assert.equal(explorer.run('al.text'), linked.run('raw'))
});

test('fewer rows can be opened while the Note editor shows a later one', async () => {
    const short = '>one\nACGTACGT',
        editing = () => {
            const page = openStudio();
            page.run("tab(14); $('editPart').value = 'Row 3'; $('editPart').onchange(); remember(); 1");
            assert.equal(page.run("val('editPart')"), 'Row 3');
            return page
        };
    const loaded = editing();
    loaded.run("load('" + short.replace('\n', '\\n') + "', 'Short'); remember(); 1");
    assert.deepEqual(loaded.run("[label, val('editPart')]"), ['Short', 'Row 1']);
    assert.ok(works(loaded));

    const single = openStudio();
    single.run("load('" + short.replace('\n', '\\n') + "', 'Short'); 1");
    const page = editing();
    assert.equal(open(page, single.run('projectState()')), true);
    assert.equal(page.run('label'), 'Short');

    const back = openStudio();
    back.run("load('" + short.replace('\n', '\\n') + "', 'Short'); remember(); demo(0); remember(); tab(14); $('editPart').value = 'Row 3'; $('editPart').onchange(); 1");
    back.$('undo').onclick();
    assert.equal(back.run('label'), 'Short');
    back.$('redo').onclick();
    assert.match(back.run('label'), /^Island quartet/)
});

test('Undo and Redo lose no step when one cannot be brought back', () => {
    for (const way of ['undo', 'redo']) {
        const page = openStudio();
        page.run(own);
        page.run("$('tempo').value = 99; refresh(); remember(); 1");
        if (way === 'redo') page.$('undo').onclick();
        const now = state(page),
            steps = page.run('[past.length, future.length]');
        // One part of the drawing fails for that state alone, after the sequences are in.
        page.run("var healthy = refresh, failing = " + (way === 'undo' ? '150' : '99') + "; refresh = () => { healthy(); if (num('tempo') === failing) throw new TypeError('Cannot read properties of undefined') }; 1");
        page.$(way).onclick();
        assert.deepEqual(state(page), now, way);
        assert.deepEqual(page.run('[past.length, future.length]'), steps, way);
        assert.match(said(page), /nothing was changed/);
        page.run('refresh = healthy; 1');
        page.$(way).onclick();
        assert.equal(page.run("num('tempo')"), way === 'undo' ? 150 : 99)
    }
});

test('a load that fails halfway leaves the work, the typed text and the alphabet as they were', () => {
    const page = openStudio();
    page.run(own);
    const before = state(page);
    page.run("var healthy = remap; remap = () => { if (label !== 'My data') throw new TypeError('Cannot read properties of undefined'); healthy() }; 1");
    page.$('type').value = 'Protein';
    page.$('input').value = '>new\nMKVLA';
    page.$('load').click();
    assert.match(page.$('msg').textContent, /could not be opened, so nothing was changed/);
    assert.deepEqual(page.run("[val('input'), val('type')]"), ['>new\nMKVLA', 'Protein']);
    page.$('type').value = 'DNA';
    assert.deepEqual(state(page), before);
    for (const code of ['pick(0)', 'demo(3)', "openPair(ensCache['ACTB DNA'], 1, 'ACTB DNA')"]) {
        page.run('try { ' + code + ' } catch {} 1');
        assert.deepEqual(state(page), before, code)
    }
    page.run('remap = healthy; 1');
    assert.ok(works(page))
});

test('a load that fails while a tour ends does not put the tour in place of the own work', () => {
    const page = openStudio();
    page.run(own);
    const before = mine(page);
    page.run("startTour(0); var tries = 0, healthy = remap; remap = () => { healthy(); if (label === 'New' && ++tries === 2) throw Error('Broken') }; 1");
    page.run("$('type').value = 'DNA'; try { load('>n\\nACGT', 'New') } catch {} 1");
    assert.deepEqual(mine(page), before)
});

test('a refused JSON file is not announced as loaded', async () => {
    const page = openStudio(),
        file = (name, text) => ({ name, size: text.length, text: async () => text }),
        drop = f => {
            page.give('dropped', f);
            return page.run('openFile(dropped); 1')
        },
        settle = () => new Promise(r => setTimeout(r, 5));
    page.run("load('>a\\nACGT\\n>b\\nACGT', 'Two rows'); 1");
    for (const f of [file('x.json', '{"foo":1}'), file('x.txt', '{"foo":1}'), file('x.json', '[1]'), file('x.json', '{')]) {
        drop(f);
        await settle();
        assert.doesNotMatch(said(page), /Loaded/);
        assert.match(said(page), /not a session file/);
        assert.equal(page.run('label'), 'Two rows')
    }
    drop(file('x.fasta', '>a\nACGT\n>b\nACGT\n>c\nACGT'));
    await settle();
    assert.match(said(page), /Loaded 3 rows/)
});

test('a session chosen as an alignment file is opened', async () => {
    const page = openStudio(), text = (() => {
        const first = openStudio();
        first.run(own);
        return first.run('sessionText()')
    })();
    const choose = t => page.$('fasta').onchange.call({ files: [{ name: 'x.json', size: t.length, text: async () => t }], value: 'x' });
    await choose(text);
    assert.equal(page.run('label'), 'My data');
    assert.match(said(page), /^Session loaded/);
    await choose('{"sequence":"ACGU"}');
    assert.match(said(page), /not a session file/);
    assert.equal(page.run('label'), 'My data')
});

// The notes of a MIDI file: per track its name, and all events in the order a player sends them.
function readMidi(page) {
    const bytes = Buffer.from(page.run('Array.from(midiBytes())')),
        tracks = [],
        sent = [];
    let at = 14;
    while (at < bytes.length) {
        const end = at + 8 + bytes.readUInt32BE(at + 4),
            track = { name: '', on: 0, off: 0, channels: new Set() },
            number = () => {
                let n = 0, b;
                do n = n << 7 | (b = bytes[at++]) & 127; while (b & 128);
                return n
            };
        let time = 0;
        at += 8;
        while (at < end) {
            time += number();
            const status = bytes[at++];
            if (status === 255) {
                const type = bytes[at++], length = number();
                if (type === 3) track.name = bytes.toString('utf8', at, at + length);
                at += length
            } else if (status >> 4 === 12) {
                track.channels.add(status & 15);
                sent.push({ time, track: tracks.length, channel: status & 15, program: bytes[at++] })
            } else {
                const on = status >> 4 === 9;
                track[on ? 'on' : 'off']++;
                sent.push({ time, track: tracks.length, channel: status & 15, p: bytes[at], on });
                at += 2
            }
        }
        tracks.push(track)
    }
    assert.equal(bytes.readUInt16BE(10), tracks.length);
    return { tracks: tracks.slice(1), sent: sent.sort((a, b) => a.time - b.time || a.track - b.track) }
}
// How long each pitch really sounds in a player that knows one note per channel and pitch.
function heardFrom(sent) {
    const since = new Map(), struck = new Map(), spans = [];
    let lost = 0;
    for (const { time, channel, p, on } of sent) {
        if (p === undefined) continue;
        const key = channel + ' ' + p;
        if (on) {
            if (since.has(key) && time - struck.get(key) > 1) lost++;
            struck.set(key, time);
            if (!since.has(key)) since.set(key, time)
        } else if (since.has(key)) {
            spans.push([channel, p, since.get(key), time]);
            since.delete(key)
        }
    }
    return { spans, lost, hanging: since.size }
}
const many = n => "$('type').value = 'DNA'; load(Array.from({ length: " + n + " }, (_, i) => '>s' + i + '\\n' + 'ACGTTGCAAGCTTGACCCGTA'.slice(i % 5) + 'ACGTAC'.slice(0, i % 5)).join('\\n'), 'Many'); $('mode').value = 'Direct'; $('mode').onchange(); 1",
    piano = "rows.forEach(r => r.sound = 'Piano'); refresh(); 1";

test('a MIDI file has one named track for each part, on a channel of its own', () => {
    const page = openStudio({ url: '?lib=0' });
    page.run("$('mode').value = 'Direct'; $('mode').onchange(); " + piano);
    const { tracks } = readMidi(page);
    assert.equal(tracks.length, 3);
    assert.equal(new Set(tracks.flatMap(t => [...t.channels])).size, 3);
    tracks.forEach((t, i) => assert.ok(t.name.startsWith(page.run('rows[' + i + '].name').slice(0, 10)), t.name));
    const band = readMidi(openStudio({ url: '?lib=0&style=0' }));
    assert.ok(band.tracks.some(t => t.name === 'Bass') && band.tracks.some(t => t.name === 'Chords') && band.tracks.some(t => t.name === 'Drums'));
    assert.equal(band.tracks.length, new Set(openStudio({ url: '?lib=0&style=0' }).run('events().map(e => scorePart(e) + e.sound)')).size)
});

test('no note in a MIDI file cuts off another of the same pitch', () => {
    const cases = [
        ['three pianos', { url: '?lib=0' }, "$('mode').value = 'Direct'; $('mode').onchange(); " + piano],
        ['the default style', { url: '?lib=0&style=0' }, '1'],
        ['long notes', { url: '?lib=0&style=1' }, '1'],
        ['more pianos than channels', {}, many(40) + ';' + piano],
        ['more rows than channels', {}, many(20)],
        ['timing variation', {}, many(20) + ";$('human').value = 32; $('sustain').value = 180; " + piano],
        ['reading frames', { url: '?pair=ACTB%20DNA&view=science&mode=Codons' }, "$('frame').value = 'All three'; $('frameVoices').selectedIndex = 1; refresh(); 1"]
    ];
    for (const [name, options, code] of cases) {
        const page = openStudio(options);
        page.run(code);
        const { tracks, sent } = readMidi(page),
            { spans, lost, hanging } = heardFrom(sent),
            unit = page.run("480 * (bioID() >= 0 ? 30 * num('bioSpeed') : num('tempo')) / 60"),
            events = page.run('events().map(e => [scorePart(e), e.sound, e.p, e.at, e.l])'),
            pitched = new Map();
        assert.equal(tracks.reduce((s, t) => s + t.on, 0), events.length, name);
        for (const t of tracks) assert.equal(t.on, t.off, name);
        assert.deepEqual([lost, hanging], [0, 0], name);
        // A channel plays one instrument, and drums have the tenth.
        for (const e of sent) if (e.program !== undefined && e.channel !== 9) {
            assert.equal(pitched.get(e.channel) ?? e.program, e.program, name);
            pitched.set(e.channel, e.program)
        }
        // Each note sounds from its start to its end, but for the tick before its pitch is struck again.
        const byPitch = new Map();
        for (const [c, p, from, to] of spans) byPitch.set((c === 9) + ' ' + p, [...byPitch.get((c === 9) + ' ' + p) ?? [], [from, to]]);
        for (const [, sound, p, at, l] of events) {
            const from = Math.round(at * unit), to = Math.round((at + l) * unit),
                list = byPitch.get((sound === 'Drums') + ' ' + p).filter(s => s[1] >= from && s[0] <= to).sort((a, b) => a[0] - b[0]);
            let reached = from;
            for (const s of list) if (s[0] <= reached + 2) reached = Math.max(reached, s[1]);
            assert.ok(reached >= to - 1, name + ': ' + [sound, p, from, to, reached])
        }
    }
});

test('the alphabet of the loaded sequences survives a refresh, whatever the menu says', () => {
    const first = openStudio();
    first.run("load('>a\\nACGTACGT\\n>b\\nACGTACGA', 'Mine'); $('type').value = 'Protein'; $('type').onchange(); 1");
    const kind = first.run('kind');
    assert.equal(kind, 'DNA');
    leave(first);
    assert.equal(refreshed(first).run('kind'), 'DNA');
    const other = openStudio();
    assert.equal(open(other, first.run('sessionText()')), true);
    assert.equal(other.run('kind'), 'DNA')
});

test('Undo of another change leaves the alphabet of the sequences alone', () => {
    const { run, $ } = openStudio();
    $('type').value = 'DNA';
    $('type').onchange();
    run("load('>a\\nACGTACGT', 'Mine'); remember(); pick(0); remember(); 1");
    assert.equal(run('kind'), 'Protein');
    $('input').value = '>typed\nACGT';
    $('input').oninput();
    run('remember(); 1');
    assert.match($('undo').title, /Sequence/, 'the menu alone is no step');
    run("$('tempo').value = 91; refresh(); remember(); 1");
    $('undo').onclick();
    assert.deepEqual(run("[kind, val('type'), val('input')]"), ['Protein', 'DNA', '>typed\nACGT']);
    $('undo').onclick();
    assert.deepEqual(run('[kind, label]'), ['DNA', 'Mine'])
});

test('loading the same letters as another alphabet is a step that Undo names and takes back', () => {
    const { run, $ } = openStudio();
    run("$('type').value = 'DNA'; load('>a\\nACGTACGT', 'Mine'); remember(); $('type').value = 'Protein'; load(raw, label); remember(); 1");
    assert.match($('undo').title, /Alphabet/);
    $('undo').onclick();
    assert.deepEqual(run("[kind, val('type')]"), ['DNA', 'DNA'])
});

const saved = () => {
    const first = openStudio();
    first.run("$('type').value = 'Protein'; load('>a\\nMKVLA\\n>b\\nMKILA', 'Proteins'); $('tempo').value = 97; rows[1].sound = 'Violin'; refresh(); 1");
    return first.run('projectState()')
};

test('a session with an unknown alphabet or style opens, says what stands in for it, and works', () => {
    for (const [key, value, word] of [['type', 'protein', 'alphabet'], ['type', undefined, 'alphabet'], ['type', '', 'alphabet'], ['style', 'Style of tomorrow', 'style'], ['style', undefined, 'style']]) {
        const page = openStudio(), file = saved();
        file.settings[key] = value;
        assert.equal(open(page, file), true, key + ' ' + value);
        assert.deepEqual(page.run("[label, kind, num('tempo'), rows[1].sound]"), ['Proteins', 'Protein', 97, 'Violin']);
        assert.match(said(page), new RegExp('^Session loaded: Proteins\\. Its ' + word + ' is not known here'));
        assert.ok(page.run("val('style') && val('type')"));
        assert.ok(works(page));
        page.run('pick(0); remember(); 1');
        page.$('undo').onclick();
        assert.equal(page.run('label'), 'Proteins')
    }
});

test('a refused session changes nothing and says why', () => {
    const page = openStudio();
    page.run(own);
    const before = state(page),
        cases = [
            ['nonsense', /not a session file/],
            [{ foo: 1 }, /not a session file/],
            [{ ...saved(), rows: [] }, /nothing was changed.*mixer/],
            [{ ...saved(), rows: [{ sound: 'Kazoo' }, null] }, /nothing was changed.*mixer/],
            [{ ...saved(), map: { A: 'loud' } }, /nothing was changed.*note map/],
            [{ ...saved(), raw: '>a\n12' }, /nothing was changed.*Only letters, gaps and stops/]
        ];
    for (const [file, why] of cases) {
        assert.notEqual(open(page, file), true);
        assert.match(said(page), why);
        assert.deepEqual(state(page), before)
    }
    assert.ok(works(page))
});

test('work that was saved in a damaged state opens again', () => {
    for (const damage of [
        x => { x.settings.type = '' },
        x => { x.settings.style = '' },
        x => { delete x.settings.type; x.settings.palette = ''; x.settings.mapBy = '' },
        x => { x.settings.style = 'Gone'; x.A = x.B = null; delete x.label; delete x.variantText }
    ]) {
        const first = openStudio();
        first.run(own);
        leave(first);
        const work = JSON.parse(first.sessionStorage.getItem('ss-work'));
        damage(work.project);
        first.sessionStorage.setItem('ss-work', JSON.stringify(work));
        const page = refreshed(first);
        assert.deepEqual(page.run('[raw, kind, A, B]'), ['>mine\nACGTACGGTT\n>other\nACG-ACGGTA', 'DNA', 0, 9]);
        assert.doesNotMatch(page.run("label + val('variants')"), /undefined/);
        assert.ok(works(page))
    }
});

test('a style that does not exist changes nothing', () => {
    const page = openStudio();
    page.run('preset(-1); preset(99); 1');
    assert.ok(page.run('$("style").selectedIndex >= 0'));
    page.run('pick(0); 1');
    assert.ok(works(page))
});

test('the front page offers only what the Studio has', () => {
    assert.doesNotMatch(read('index.html'), /tap a tempo/i);
    assert.match(read('index.html'), /set the tempo/)
});

test('the address can ask for either view, also when earlier work comes back', () => {
    const first = openStudio();
    first.run(own);
    for (const [now, asked] of [['science', 'music'], ['music', 'science']]) {
        first.run("setView('" + now + "'); 1");
        leave(first);
        const page = openStudio({ sessionStorage: first.sessionStorage, url: '?view=' + asked });
        assert.deepEqual(page.run('[view, label]'), [asked, 'My data']);
        assert.equal(openStudio({ sessionStorage: first.sessionStorage }).run('view'), now)
    }
    assert.match(read('index.html'), /href="studio\.html\?view=music">Make music</)
});

test('Suggest a style stays among the modes a musician has', () => {
    const { run, $ } = openStudio({ url: '?demo=1' });
    assert.ok(run('hits.length'));
    const before = run('events().length');
    $('recommend').onclick();
    assert.ok(run("EASY_MODES.includes(val('mode'))"), run("val('mode')"));
    assert.ok(run('events().length') > before / 2);
    assert.equal(said({ $ }), run("styles[$('style').selectedIndex][7]"))
});

test('B saves a bookmark only where bookmarks are shown', () => {
    const { run, fire } = openStudio(),
        press = () => run("window.onkeydown({ code: 'KeyB', key: 'b', target: { tagName: 'BODY' } }); marks.length");
    assert.equal(press(), 0);
    run("setView('science'); 1");
    assert.equal(press(), 1)
});

test('the player has no left over variable', () => assert.doesNotMatch(read('js/studio/model.js'), /\bepoch\b/));

test('the picture of all notes has a name', () => {
    const { $ } = openStudio();
    assert.equal($('roll').getAttribute('role'), 'img');
    assert.ok($('roll').getAttribute('aria-label').length > 10)
});
