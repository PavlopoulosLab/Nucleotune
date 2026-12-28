// Written music: the MusicXML score, and the folding score and piano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/musicxml.js';
import '../js/core/figures.js';
import '../js/core/engrave.js';
import { openStudio } from './helpers/studio.js';

const SS = globalThis.SS,
    make = (notes, more = {}) => SS.musicXml({ title: 'T', tempo: 90, beats: 4, unit: 4, columns: 8, perBar: 8, parts: [{ name: 'P', program: 0, drums: false, notes }], ...more }),
    all = (xml, tag) => [...xml.matchAll(new RegExp('<' + tag + '(?: [^>]*)?>([\\s\\S]*?)</' + tag + '>', 'g'))].map(m => m[1]),
    one = (xml, tag) => all(xml, tag)[0];

test('notes get their written length, and rests fill every bar', () => {
    const xml = make([{ at: 0, length: 1, p: 60 }, { at: 2, length: 2, p: 61 }]),
        notes = all(xml, 'note');
    assert.equal(all(xml, 'measure').length, 1);
    assert.deepEqual(notes.map(n => (n.includes('<rest/>') ? 'rest' : one(n, 'step') + (one(n, 'alter') ?? '') + one(n, 'octave')) + ' ' + one(n, 'type')), ['C4 eighth', 'rest eighth', 'C14 quarter', 'rest half']);
    const divisions = +one(xml, 'divisions');
    assert.equal(notes.reduce((s, n) => s + +one(n, 'duration'), 0), 4 * divisions)
});

test('every bar of every part is exactly full, in any meter and step', () => {
    for (const [beats, unit, perBar] of [[4, 4, 8], [3, 4, 6], [6, 8, 6], [7, 8, 7], [5, 4, 10], [4, 4, 12], [4, 4, 4], [4, 4, 2], [7, 8, 4], [12, 8, 24]]) {
        const notes = Array.from({ length: 40 }, (_, i) => ({ at: i * 2 % 50, length: 1 + i % 5, p: 40 + i })),
            xml = make(notes, { beats, unit, perBar, columns: 50 });
        for (const bar of all(xml, 'measure')) {
            const sum = all(bar, 'note').filter(n => !n.includes('<chord/>')).reduce((s, n) => s + +one(n, 'duration'), 0);
            assert.equal(sum, beats * 4 / unit * +(one(xml, 'divisions')), [beats, unit, perBar].join('/'))
        }
        assert.ok(all(xml, 'note').every(n => one(n, 'type')))
    }
});

test('a note over a bar line is tied, and notes together are a chord', () => {
    const xml = make([{ at: 6, length: 4, p: 64 }, { at: 6, length: 4, p: 67 }], { columns: 16 }),
        [first, second] = all(xml, 'measure').map(m => all(m, 'note').filter(n => n.includes('<pitch>')));
    assert.ok(first[1].includes('<chord/>'));
    assert.ok(first.every(n => n.includes('<tie type="start"/>') && n.includes('<tied type="start"/>')));
    assert.ok(second.every(n => n.includes('<tie type="stop"/>')))
});

test('thirds of a beat are written as triplets', () => {
    const xml = make([{ at: 0, length: 1, p: 60 }, { at: 1, length: 1, p: 62 }, { at: 2, length: 1, p: 64 }], { perBar: 12, columns: 12 });
    assert.equal(all(xml, 'time-modification').filter(t => one(t, 'actual-notes') === '3').length, 3)
});

test('low parts read in the bass clef, drums on a percussion staff, and names are escaped', () => {
    const xml = make([], { title: 'A & <b>', parts: [{ name: '<i>"x"', program: 32, notes: [{ at: 0, length: 1, p: 40 }] }, { name: 'Kit', drums: true, notes: [{ at: 0, length: 1, p: 36 }, { at: 0, length: 1, p: 42 }] }] });
    assert.ok(xml.includes('A &amp; &lt;b&gt;') && xml.includes('&lt;i&gt;&quot;x&quot;'));
    assert.deepEqual(all(xml, 'sign'), ['F', 'percussion']);
    assert.equal(all(xml, 'unpitched').length, 2);
    assert.ok(xml.includes('<midi-channel>10</midi-channel>') && xml.includes('<midi-program>33</midi-program>'))
});

test('flats are used in flat keys', () => {
    assert.match(make([{ at: 0, length: 1, p: 70 }], { flats: true }), /<step>B<\/step>\s*<alter>-1<\/alter>/);
    assert.match(make([{ at: 0, length: 1, p: 70 }]), /<step>A<\/step>\s*<alter>1<\/alter>/)
});

test('the Studio writes every sounding pitch into the score, one part per row and band player', () => {
    for (const url of ['?lib=0', '?lib=0&view=science', '?demo=6&style=5', '?lib=0&method=4', '?pair=ACTB%20DNA']) {
        const page = openStudio({ url });
        page.run('plan.length > 200 && (B = 199, refresh())');
        page.$('musicxml').click();
        const xml = page.downloads.at(-1).text,
            written = all(xml, 'note').filter(n => n.includes('<pitch>') && !n.includes('<tie type="stop"/>')).length,
            sounding = page.run("new Set(events().filter(e => e.sound !== 'Drums').map(e => [scorePart(e), e.i, e.p].join())).size");
        assert.equal(written, sounding, url)
    }
});

const planOf = (notes, more = {}) => SS.scorePlan({ title: 'T', tempo: 90, beats: 4, unit: 4, columns: 8, perBar: 8, parts: [{ name: 'P', drums: false, notes }], ...more }),
    scale = n => Array.from({ length: n }, (_, i) => ({ at: i, length: 1, p: 60 + i % 13 }));

test('the engraved pages hold every bar, inside the paper', () => {
    const score = SS.engrave(planOf(scale(800), { columns: 800 }));
    assert.ok(score.count > 1);
    for (let k = 0; k < score.count; k++) {
        const { width, height, items } = score.page(k);
        for (const [x, y] of items.flatMap(i => i.shape ?? i.points ?? [[i.x, i.y]])) assert.ok(x >= 0 && x <= width && y >= 0 && y <= height && Number.isFinite(x + y), [k, x, y].join(' '))
    }
    const spots = Array.from({ length: 800 }, (_, c) => score.place(c));
    for (let c = 1; c < 800; c++) {
        const [a, b] = [spots[c - 1], spots[c]];
        assert.ok(b.page > a.page || b.page === a.page && (b.y > a.y || b.y === a.y && b.x > a.x), 'column ' + c + ' comes after the one before')
    }
    assert.equal(spots.at(-1).page, score.count - 1)
});

test('accidentals are written once in a bar and taken back with a natural', () => {
    const signs = pitches => {
        const count = SS.engrave(planOf(pitches.map((p, at) => ({ at, length: 1, p })))).page(0).items.length;
        return count
    };
    assert.equal(signs([61, 61, 61, 61]) - signs([60, 60, 60, 60]), 4, 'one sharp, four strokes');
    assert.equal(signs([61, 60, 60, 60]) - signs([61, 61, 61, 61]), 4 + 0, 'one natural more')
});

test('the score view shows pages that follow the position, and can be turned by hand', () => {
    const { run, $, localStorage } = openStudio({ url: '?lib=0' });
    assert.equal($('sheetView').hidden, true);
    $('showSheet').click();
    assert.equal($('showSheet').getAttribute('aria-pressed'), 'true');
    assert.equal($('sheetView').hidden, false);
    assert.ok($('sheetPage').src.startsWith('data:image/svg+xml,'));
    assert.match($('pageNow').textContent, /^Page 1 of \d+$/);
    $('pageOn').click();
    assert.match($('pageNow').textContent, /^Page 2/);
    run('(seek(L - 1), 1)');
    assert.match($('pageNow').textContent, /^Page (\d+) of \1$/);
    assert.equal($('sheetCursor').hidden, false);
    // Opened again, the Music tab starts on the Score.
    assert.equal(openStudio({ localStorage }).$('sheetView').hidden, true);
    $('showMoving').click();
    assert.equal($('sheetView').hidden, true)
});

test('the score is saved as a PDF page by page, with progress, and can be stopped', async () => {
    const { run, $, downloads } = openStudio({ url: '?lib=0' }),
        seen = [];
    run('(globalThis.waiting = [], setTimeout = f => (waiting.push(f), 0), 1)');
    const tick = async () => {
        for (let i = 0; i < 60; i++) {
            seen.push($('engravingBar').value + '/' + $('engravingBar').max);
            run('(waiting.splice(0).forEach(f => f()), 1)');
            await new Promise(setImmediate)
        }
    };
    $('pdfScore').click();
    assert.equal($('engraving').hidden, false);
    await tick();
    const pages = run('engravedScore().count');
    assert.ok(new Set(seen).size >= pages);
    assert.equal($('engraving').hidden, true);
    assert.equal(downloads.length, 1);
    assert.equal(downloads[0].type, 'application/pdf');
    $('pdfScore').click();
    $('engravingStop').click();
    await tick();
    assert.equal(downloads.length, 1)
});

test('a PDF of several pages has a correct cross-reference table', () => {
    const score = SS.engrave(planOf(scale(800), { columns: 800 })),
        pdf = Buffer.from(SS.pdfFile('T', Array.from({ length: score.count }, (_, k) => SS.pdfPage(score.page(k))))).toString('latin1');
    assert.equal(+/\/Count (\d+)/.exec(pdf)[1], score.count);
    const table = pdf.slice(+/startxref\n(\d+)/.exec(pdf)[1]);
    [...table.matchAll(/^(\d{10}) 00000 n/gm)].forEach((m, i) => assert.ok(pdf.slice(+m[1]).startsWith(i + 1 + ' 0 obj')))
});

test('the tempo can be typed or chosen by name, and stays inside its limits', () => {
    const { run, $ } = openStudio({ url: '?lib=0' }),
        type = x => {
            $('tempo').value = x;
            $('tempo').onchange();
            return run("num('tempo')")
        };
    assert.equal(type('133'), 133);
    assert.equal($('pace').value, '');
    assert.equal(type('9999'), 320);
    assert.equal(type('1'), 40);
    assert.equal(type(''), 40);
    assert.equal($('tempo').value, '40');
    $('pace').value = '120';
    $('pace').onchange();
    assert.equal(run("num('tempo')"), 120);
    assert.equal($('tempo').value, '120');
    run("($('tempo').value = 90, refresh(), 1)");
    assert.equal($('pace').value, '90')
});

test('the sheet can be a dark or a light page, follows the app at first, and prints on white', async () => {
    const page = openStudio({ url: '?lib=7' }), { run, $, downloads } = page,
        picture = () => decodeURIComponent($('sheetPage').src.split(',').slice(1).join(',')),
        ground = () => /<rect width="100%" height="100%" fill="(#\w+)"/.exec(picture())[1].toLowerCase();
    run("document.documentElement.dataset.theme = 'dark'; document.documentElement.dataset.tone = 'dark'; 1");
    $('showSheet').click();
    assert.equal(ground(), '#0f1d33');
    assert.doesNotMatch(picture(), /="#(04121f|4a5d7c|ffffff)"/i, 'no dark ink on a dark page');
    $('sheetColor').value = 'Light page';
    $('sheetColor').onchange();
    assert.equal(ground(), '#ffffff');
    assert.match(picture(), /="#04121f"/);
    $('sheetColor').value = 'Same as the app';
    $('sheetColor').onchange();
    // A light theme other than Light, such as Colorblind safe, has light paper too.
    run("document.documentElement.dataset.theme = 'colorblind'; document.documentElement.dataset.tone = 'light'; document.dispatchEvent(new CustomEvent('themechange')); 1");
    assert.equal(ground(), '#ffffff');
    $('sheetColor').value = 'Dark page';
    $('sheetColor').onchange();
    assert.equal(ground(), '#0f1d33');
    assert.equal(openStudio({ url: '?lib=7', localStorage: page.localStorage }).$('sheetColor').value, 'Dark page', 'remembered');
    assert.doesNotMatch(run('sessionText()'), /sheetColor/);
    assert.deepEqual(run('engravedScore().page(0).items.map(i => i.fill).filter(Boolean)').filter(c => c === '#e6efff'), [], 'the PDF is made from the page as it was, in black ink')
});

test('every drum of the Note editor has its own place, name and head in sheet music', () => {
    const { run, $, downloads } = openStudio({ url: '?lib=0&tab=14' }),
        drums = run('SS.DRUM_NOTES');
    $('editPart').value = 'Kit';
    $('editPart').onchange();
    for (const i of [0, 1, 2]) $('bandMute' + i).checked = i < 2;
    run("($('hearNone').onclick(), $('editPart').value = 'Kit', 1)");
    const midi = () => run("[...midiBytes()].join()"),
        cues = [49, 52, 53];
    run('(' + JSON.stringify(cues) + '.forEach((p, i) => addNote(i + 1, p)), 1)');
    assert.deepEqual(run('events().filter(e => e.hand).map(e => e.p)'), cues);
    for (const p of cues) assert.ok(midi().includes('153,' + p + ','), 'MIDI drum ' + p);
    $('musicxml').click();
    const xml = downloads.at(-1).text,
        ids = [...xml.matchAll(/<score-instrument id="([^"]+)"><instrument-name>([^<]+)/g)].map(m => [m[1], m[2]]),
        notes = all(xml, 'note').filter(n => n.includes('<unpitched>')),
        of = p => notes.find(n => n.includes('-I' + p + '"/>'));
    for (const n of notes) assert.ok(ids.some(([id]) => id === /<instrument id="([^"]+)"/.exec(n)[1]), 'an instrument that is listed');
    assert.deepEqual(cues.map(p => ids.find(([id]) => id.endsWith('-I' + p))?.[1]), ['Crash cymbal', 'Chinese cymbal', 'Ride bell']);
    assert.deepEqual(cues.map(p => [one(of(p), 'display-step') + one(of(p), 'display-octave'), one(of(p), 'notehead')]), [['A5', 'x'], ['B5', 'x'], ['F5', 'x']]);
    for (const p of cues) assert.ok(xml.includes(`-I${p}"><midi-channel>10</midi-channel><midi-unpitched>${p + 1}<`));
    // No two drums share a place and a head, so that they can be told apart.
    const plan = SS.scorePlan({ title: 'T', tempo: 90, beats: 4, unit: 4, columns: drums.length, perBar: 16, parts: [{ name: 'Kit', drums: true, notes: drums.map(([p], at) => ({ at, length: 1, p })) }] }),
        places = plan.parts[0].measures.flat().filter(m => m.chord).map(m => m.chord[0]);
    assert.deepEqual(places.map(n => n.p), drums.map(d => d[0]));
    assert.equal(new Set(places.filter(n => ![42, 46].includes(n.p)).map(n => n.drum[0] + n.drum[1] + n.drum[3])).size, drums.length - 2)
});

test('the drawn sheet shows a crash above the staff with a cross, not a snare', () => {
    const drawn = p => {
            const { items } = SS.engrave(SS.scorePlan({ title: 'T', tempo: 90, beats: 4, unit: 4, columns: 4, perBar: 4, parts: [{ name: 'Kit', drums: true, notes: [{ at: 0, length: 1, p }] }] })).page(0),
                // The two strokes of a cross are the only slanting lines.
                cross = items.filter(i => i.points?.length === 2 && i.points[0][0] !== i.points[1][0] && i.points[0][1] !== i.points[1][1]),
                staff = Math.min(...items.filter(i => i.points && i.points[0][1] === i.points[1][1] && i.points[1][0] - i.points[0][0] > 300).map(i => i.points[0][1]));
            return { strokes: cross.length, above: cross.length ? staff - (cross[0].points[0][1] + cross[0].points[1][1]) / 2 : null }
        },
        [snare, crash, china, bell] = [38, 49, 52, 53].map(drawn);
    assert.equal(snare.strokes, 0);
    assert.deepEqual([crash.strokes, china.strokes, bell.strokes], [2, 2, 2]);
    assert.ok(china.above > crash.above && crash.above > 0);
    assert.ok(Math.abs(bell.above) < 1e-9, 'on the top line')
});

test('the sheet music expands to the whole window, and Escape, another view or a menu word brings the rest back', () => {
    const page = openStudio({ url: '?lib=0' }), { run, $ } = page, big = () => run("document.body.classList.contains('bigView')");
    $('showSheet').click();
    $('enlarge').click();
    assert.deepEqual([big(), $('enlarge').getAttribute('aria-pressed'), $('enlarge').textContent.replace(/.*>/, '')], [true, 'true', 'Back to normal']);
    page.fire('keydown', { key: 'Escape', target: $('enlarge'), preventDefault() {}, stopImmediatePropagation() {} });
    assert.deepEqual([big(), $('enlarge').getAttribute('aria-pressed'), $('enlarge').textContent.replace(/.*>/, '')], [false, 'false', 'Enlarge']);
    $('enlarge').click();
    $('showMoving').click();
    assert.equal(big(), false, 'the score has no button to leave it');
    $('showSheet').click();
    $('enlarge').click();
    run('(ACTIONS.open(1), 1)');
    assert.equal(big(), false, 'a button that leads to a section shows it')
});

test('the sheet music can be made larger and smaller, within limits, and is found as it was left', () => {
    const page = openStudio({ url: '?lib=0' }), { run, $ } = page;
    $('showSheet').click();
    $('pageOn').click();
    assert.equal($('sheetSize').textContent, '100%');
    $('sheetLarger').click();
    assert.equal($('sheetSize').textContent, '125%');
    assert.match($('pageNow').textContent, /^Page 2/, 'a page turned by hand stays');
    assert.equal(openStudio({ localStorage: page.localStorage }).$('sheetSize').textContent, '125%');
    for (let i = 0; i < 9; i++) $('sheetLarger').click();
    assert.deepEqual([$('sheetSize').textContent, $('sheetLarger').disabled], ['300%', true]);
    for (let i = 0; i < 9; i++) $('sheetSmaller').click();
    assert.deepEqual([$('sheetSize').textContent, $('sheetSmaller').disabled, $('sheetLarger').disabled], ['50%', true, false])
});

test('a drum stroke is written once, with rests after it, however long its column is', () => {
    // Five columns to a 4/4 bar have no single written length, and neither have seven.
    for (const [perBar, beats, unit] of [[5, 4, 4], [7, 4, 4], [8, 7, 8], [5, 3, 4], [4, 9, 8]]) {
        const notes = Array.from({ length: perBar * 2 }, (_, at) => ({ at, length: 1, p: at % 2 ? 38 : 36 })),
            // Both at once, one of them held over the bar line.
            both = [{ at: perBar - 1, length: 3, p: 36 }, { at: perBar - 1, length: 3, p: 42 }];
        for (const [list, strokes] of [[notes, notes.length], [both, 2]]) {
            const xml = make(list, { perBar, beats, unit, columns: perBar * 2, parts: [{ name: 'Kit', drums: true, notes: list }] });
            assert.equal(all(xml, 'note').filter(n => n.includes('<unpitched>')).length, strokes, perBar + ' columns in ' + beats + '/' + unit);
            assert.ok(!xml.includes('<tie '));
            for (const bar of all(xml, 'measure')) assert.equal(all(bar, 'note').filter(n => !n.includes('<chord/>')).reduce((s, n) => s + +one(n, 'duration'), 0), beats * 4 / unit * +one(xml, 'divisions'));
            // The sheet on the screen is drawn from the same plan.
            const plan = SS.scorePlan({ title: 'T', tempo: 90, beats, unit, columns: perBar * 2, perBar, parts: [{ name: 'Kit', drums: true, notes: list }] });
            assert.equal(plan.parts[0].measures.flat().reduce((s, m) => s + (m.chord?.length ?? 0), 0), strokes)
        }
    }
});

test('every view in the middle has a handle under it, and the height it sets stays for that view alone', () => {
    const page = openStudio({ url: '?lib=0' }), { run, $ } = page;
    assert.deepEqual(run("Object.keys(GRIPS).filter(v => $('grip-' + v)?.getAttribute('role') === 'separator')"), ['score', 'sheet', 'waves', 'piano', 'rows', 'structure', 'logo', 'maps', 'plots', 'roll', 'network', 'results']);
    run("gripHeight('maps', 600); gripHeight('rows', 300); 1");
    const again = openStudio({ url: '?lib=0', localStorage: page.localStorage });
    assert.deepEqual(again.run("['maps', 'rows', 'plots'].map(v => $(GRIPS[v]).style.getPropertyValue('--sized-h'))"), ['600px', '300px', '']);
    // The arrow keys on a handle change it too.
    again.run("$('grip-maps').onkeydown({ key: 'Home', preventDefault() {}, stopPropagation() {} }); 1");
    assert.equal(again.$('maps').classList.contains('sized'), false)
});

test('an enlarged view follows the window, and its handle keeps nothing', () => {
    const page = openStudio({ url: '?lib=0&view=science' }), { run, $ } = page,
        tall = () => run("$('maps').style.getPropertyValue('--sized-h')"),
        grip = name => $('grip-maps').getAttribute('aria-value' + name);
    $('showMaps').click();
    run("gripHeight('maps', 300); $('bar').getBoundingClientRect = () => ({ top: innerHeight - 100 }); 1");
    $('enlarge').click();
    assert.equal(tall(), '670px');
    page.give('innerHeight', 600);
    page.fire('resize', { isTrusted: true });
    assert.equal(tall(), '470px');
    // The handle still works, and the event it sends does not undo it.
    run("gripHeight('maps', 420); 1");
    page.fire('resize', {});
    assert.equal(tall(), '420px');
    assert.deepEqual([grip('min'), grip('max'), grip('now')], ['140', '1200', '420'], 'a value inside its limits');
    $('enlarge').click();
    assert.equal(tall(), '300px');
    assert.equal(page.localStorage.getItem('ss-height-maps'), '300')
});

test('the handle under the sheet sets its height, which stays, and a double-click fits it again', () => {
    const page = openStudio({ url: '?lib=7' }), { run, $ } = page;
    $('showSheet').click();
    run("sheetHeight(420); 1");
    assert.equal($('sheetScroll').classList.contains('sized'), true);
    assert.equal(run("$('sheetScroll').style.getPropertyValue('--sized-h')"), '420px');
    run("sheetHeight(20); 1");
    assert.equal(run("$('sheetScroll').style.getPropertyValue('--sized-h')"), '140px', 'never too small to read');
    run("sheetHeight(500); 1");
    assert.equal(openStudio({ url: '?lib=7', localStorage: page.localStorage }).run("$('sheetScroll').style.getPropertyValue('--sized-h')"), '500px', 'remembered');
    $('grip-sheet').ondblclick();
    assert.equal($('sheetScroll').classList.contains('sized'), false)
});

test('a key is written with seven letters, and every pitch reads back as it sounds', () => {
    const { run } = openStudio(),
        spell = (key, scale) => run(`SS.spellKey(names.indexOf('${key}'), scales['${scale}'])`),
        inKey = (key, scale) => run(`scales['${scale}'].map(s => (s + names.indexOf('${key}')) % 12)`).map(p => spell(key, scale)[p]);
    assert.deepEqual(inKey('D', 'Hijaz'), ['D', 'E-1', 'F1', 'G', 'A', 'B-1', 'C']);
    assert.deepEqual(inKey('D', 'Harmonic minor'), ['D', 'E', 'F', 'G', 'A', 'B-1', 'C1']);
    assert.deepEqual(inKey('C', 'Mixolydian'), ['C', 'D', 'E', 'F', 'G', 'A', 'B-1']);
    const natural = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 },
        odd = [];
    for (const scale of run('Object.keys(scales).filter(s => scales[s].length === 7)'))
        for (const key of run('names')) {
            if (new Set(inKey(key, scale).map(x => x[0])).size < 7) odd.push(key + ' ' + scale);
            const xml = make(Array.from({ length: 48 }, (_, at) => ({ at, length: 1, p: 36 + at })), { columns: 48, names: spell(key, scale) });
            assert.deepEqual(all(xml, 'pitch').map(p => natural[one(p, 'step')] + +(one(p, 'alter') ?? 0) + 12 * (+one(p, 'octave') + 1)), Array.from({ length: 48 }, (_, k) => 36 + k), key + ' ' + scale)
        }
    assert.deepEqual(odd, ['G# Bhairav'], 'only a key that needs double sharps does without');
    // B sharp and C flat belong to the octave of their letter, on the page as in the file.
    const stem = (p, names) => SS.engrave(planOf([{ at: 0, length: 1, p }], { names })).page(0).items.filter(i => i.points).at(-1).points[0][1];
    const usual = spell('C', 'Major');
    assert.equal(stem(60, usual.with(0, 'B1')), stem(59));
    assert.equal(stem(59, usual.with(11, 'C-1')), stem(60));
    run("(preset(styles.findIndex(s => s[0] === 'Desert caravan')), 1)");
    const steps = new Set(all(run('scoreText()'), 'pitch').map(p => one(p, 'step') + (one(p, 'alter') ?? '')));
    assert.ok(!steps.has('D1') && !steps.has('A1'), [...steps].join(' '));
    // Chords may hold a note that the palette has not: B flat in D Dorian and in F Lydian.
    for (const [key, scale] of [['D', 'Dorian'], ['F', 'Lydian']]) {
        run(`(preset(0), $('key').value = '${key}', $('scale').value = '${scale}', $('scale').onchange?.(), refresh(), 1)`);
        assert.equal(run('scoreData().names[10]'), 'B-1', key + ' ' + scale)
    }
    assert.deepEqual(inKey('B', 'Lydian'), ['B', 'C1', 'D1', 'E1', 'F1', 'G1', 'A1'])
});

test('a note struck after a tie over the bar line has its own sharp', () => {
    const items = (a, b, c) => SS.engrave(planOf([{ at: 6, length: 4, p: a }, { at: 10, length: 1, p: b }, { at: 12, length: 1, p: c }], { columns: 16 })).page(0).items.length;
    // Every sharp and every natural is four shapes: two sharps and a natural here.
    assert.equal(items(66, 66, 65) - items(65, 65, 65), 12)
});

test('nine equal notes in six eighths are three groups of triplets, and 7/8 is 2 + 2 + 3', () => {
    const plan = SS.scorePlan({ title: 'T', tempo: 90, beats: 6, unit: 8, columns: 9, perBar: 9, parts: [{ name: 'P', notes: Array.from({ length: 9 }, (_, at) => ({ at, length: 1, p: 60 })) }] });
    assert.deepEqual(plan.parts[0].measures[0].map(p => [p.from, p.length, p.type]), Array.from({ length: 9 }, (_, k) => [k * 8, 8, 'eighth']));
    const long = planOf([{ at: 0, length: 5, p: 60 }, { at: 5, length: 1, p: 62 }], { perBar: 12, columns: 12 });
    assert.deepEqual(long.parts[0].measures[0].map(p => p.length), [24, 16, 8, 48], 'a long note ends on a third of a beat');
    const { run } = openStudio({ url: '?lib=0' });
    run("(preset(styles.findIndex(s => s[0] === 'Odd footsteps')), 1)");
    assert.equal(one(run('scoreText()'), 'beats'), '2+2+3')
});

test('the start codon cue is the same drum in the score as in the MIDI file', () => {
    const { run } = openStudio();
    run("($('type').value = 'DNA', load('>a\\nATGAAATAA'), $('mode').value = 'Codons', $('frameStop').value = 'Silent until a start codon', 1)");
    for (const [kit, name] of [['808 kit', 'Snare'], ['Latin percussion', 'High bongo'], ['Studio kit', 'Snare']]) {
        run(`($('sound2').value = '${kit}', refresh(), 1)`);
        assert.ok(run("events().some(e => e.p === 40 && e.sound === 'Drums')"));
        const xml = run('scoreText()'),
            [, id] = /<instrument id="(P\d+-I40)"\/>/.exec(xml);
        assert.ok(xml.includes(`<score-instrument id="${id}"><instrument-name>${name}<`), kit)
    }
});

test('without a score the page buttons rest, and come back with it', () => {
    const { run, $ } = openStudio({ url: '?lib=0' });
    $('showSheet').click();
    run("(rows.forEach(r => r.mute = true), [0, 1, 2].forEach(i => $('bandMute' + i).checked = true), refresh(), 1)");
    assert.match($('pageNow').textContent, /Nothing sounds/);
    assert.deepEqual([$('pageBack').disabled, $('pageOn').disabled, $('sheetCursor').hidden], [true, true, true]);
    // A new size must not write a score that is not there.
    $('sheetLarger').click();
    run('(rows.forEach(r => r.mute = false), refresh(), 1)');
    assert.deepEqual([$('pageOn').disabled, $('sheetCursor').hidden], [false, false]);
    // The same after a plan that could not be made.
    run("{ const real = foldNote; foldNote = () => { throw Error('Too many notes.') }; refresh(); foldNote = real } 1");
    assert.deepEqual([$('pageBack').disabled, $('pageOn').disabled, $('sheetCursor').hidden], [true, true, true])
});

test('a long note stays in the moving score as long as it sounds', () => {
    const { run } = openStudio({ url: '?lib=0' });
    run(`(plan = [{ t: 0, a: [{ sound: 'Piano', p: 64, l: 9, v: 1, pan: 0, src: 'Row 1', at: 0, i: 0 }] }, ...Array.from({ length: 80 }, (_, k) => ({ t: (k + 1) * .25, a: [] }))], 1)`);
    run('var lines = [], rectBefore = rect; rect = (g, color, x, y, w, h) => { if (h === 2 && w > 2) lines.push([x, w]); rectBefore(g, color, x, y, w, h) }; 1');
    run("(sheetShown = false, $('notes').hidden = false, 1)");
    for (const [column, there] of [[4, true], [34, true], [70, false]]) {
        run(`(lines = [], pos = A + ${column}, drawScore(), 1)`);
        assert.equal(run('lines.length') > 0, there, 'column ' + column)
    }
});
