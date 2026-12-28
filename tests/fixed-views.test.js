// What each view plays, shows and keeps for itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStudio } from './helpers/studio.js';
import { FakeAudio } from './helpers/audio.js';

// Whether a control is there in a view: its section belongs to the view, and nothing around it is for the other one.
const HAS = `const has = (view, id) => {
    for (let e = $(id); e; e = e.parentElement) {
        if (e.classList.contains(view === 'music' ? 'science-only' : 'music-only')) return false;
        if (/^p\\d+$/.test(e.id ?? '') && !VIEW_TABS[view].includes(+e.id.slice(1))) return false
    }
    return true
};
// Everything that shapes the sound and that only the other view shows. The note map is one for both, and so is what makes it,
// also the notes of gaps and of uncertain letters.
// The tempo, the reference tone and the mixer are set in Music and are one for the whole Studio.
const missing = view => [...PARAMETERS.map(p => p.id), 'style'].filter(id => !has(view, id) && !['key', 'scale', 'mapBy', 'tempo', 'refTone'].includes(id) && !/^(band(Echo|Reverb)|gap(Note|Long|Sound|Loud|Ends)$|unsure)/.test(id));
const turn = ids => { for (const id of ids) {
    const e = $(id);
    if (e.type === 'checkbox') e.checked = !e.checked;
    else if (id === 'stops') e.value = '2-9, 30';
    else if (id === 'groups') e.value = 'ACDEFGHIKLMNPQRSTVWY 40 Piano';
    else if (e.tagName === 'SELECT') e.selectedIndex = e.selectedIndex === e.options.length - 1 ? 0 : e.options.length - 1;
    else if (id !== 'custom') e.value = +e.value === +e.max ? e.min : e.max
} };
const heard = () => [events(), num('fadeIn'), num('fadeOut'), soundTail(), ...FX.map(num), $('bypass').checked];1`,
    // A pair of proteins with annotations, a structure for each and an uncertain letter, so that every setting has something to act on.
    DATA = `(globinPair(), rows[0].seq, load('>HBB_HUMAN P68871\\n' + rows[0].seq.replace('K', 'X') + '\\n>E7V\\n' + rows[1].seq, 'pair'), preset(0), addKnown([TOUR_GLOBIN]),
        shapes = rows.map(r => { const n = r.seq.length; return { name: 'x', chain: 'A', identity: 1, exposure: Array.from({ length: n }, (_, i) => i % 10 / 10), trust: Array.from({ length: n }, (_, i) => i % 60), ca: Array.from({ length: n }, (_, i) => [i, i % 7, i % 3]) } }), setView('music'), sounds.science = null, refresh(), 1)`,
    studio = (url = '') => {
        const page = openStudio({ url });
        page.give('AudioContext', FakeAudio);
        page.run(HAS);
        return page
    },
    choose = (page, mode) => {
        page.$('mode').value = mode;
        page.$('mode').onchange()
    },
    plainDirect = run => run(`events().length === rows.reduce((n, r) => n + [...r.seq].filter(x => !gap(x)).length, 0)
        && events().every(e => e.p === map[rows[+e.src.slice(4) - 1].seq[e.i]] && Math.abs(e.at - e.i * timing().dt) < 1e-9)`);

test('nothing a musician sets that a scientist cannot see changes what the scientist hears', () => {
    const hidden = studio().run("missing('science')");
    for (const id of ['swing', 'human', 'breath', 'step', 'meter', 'sustain', 'fxEcho', 'fxRoom', 'fxReverb', 'fadeIn', 'bypass', 'beat', 'prog', 'form', 'density', 'seed', 'style']) assert.ok(hidden.includes(id), id);
    for (const mode of ['Arranged', 'Direct', 'Consensus', 'Differences']) {
        const plain = studio(), wild = studio();
        for (const p of [plain, wild]) { p.run(DATA); p.run("rows[0].echo = 40; rows[1].reverb = 30; $('refTone').value = 'Every bar'; refresh()"); choose(p, mode) }
        // A style also sets what both views share, so its own menu is tried in a test below.
        wild.run("(turn(missing('science').filter(id => id !== 'style')), refresh(), 1)");
        assert.notDeepEqual(wild.run('heard()'), plain.run('heard()'), mode + ': the musician hears it');
        for (const p of [plain, wild]) p.run("setView('science')");
        assert.equal(wild.$('mode').value, 'Direct', 'the scientist hears the data itself');
        assert.deepEqual(wild.run('heard()'), plain.run('heard()'), mode + ' at the first visit');
        const once = wild.run('heard()');
        wild.run("(setView('music'), turn(missing('science').filter(id => id !== 'style')), refresh(), setView('science'), 1)");
        assert.deepEqual(wild.run('heard()'), once, mode + ' at a later visit')
    }
});

test('nothing a scientist sets that a musician cannot see changes what the musician hears', () => {
    const hidden = studio().run("missing('music')");
    // Which letters sound and how loud is part of the music now. The structure and the annotations stay with the scientist.
    for (const id of ['shapeLoud', 'shapeRough', 'shapePitch', 'markAt', 'domainLoud', 'effectRough', 'foldRhythm']) assert.ok(hidden.includes(id), id);
    for (const mode of ['Arranged', 'Direct']) {
        const page = studio();
        page.run(DATA);
        choose(page, mode);
        const before = page.run('heard()');
        // One at a time, because one setting can hide another, and then all of them.
        for (const ids of [...hidden.map(id => [id]), hidden]) {
            const wanted = page.run(`(setView('science'), turn(${JSON.stringify(ids)}), refresh(), ${JSON.stringify(ids)}.map(id => $(id).value))`);
            page.run("setView('music')");
            assert.deepEqual(page.run('heard()'), before, mode + ' ' + ids);
            page.run("setView('science')");
            assert.deepEqual(page.run(`${JSON.stringify(ids)}.map(id => $(id).value)`), wanted, 'the scientist finds it as it was')
        }
    }
});

test('Direct plays the data itself at the first visit of a scientist, however the musician had it', () => {
    for (const style of [1, 2, 5, 9]) {
        const page = studio('?lib=0');
        page.run(`preset(${style}); ACTIONS.fx(2); $('oct').value = 1; $('stops').value = '3-9'; $('random').value = 30`);
        choose(page, 'Direct');
        assert.equal(plainDirect(page.run), false);
        page.run("setView('science')");
        assert.equal(page.$('mode').value, 'Direct');
        assert.equal(plainDirect(page.run), true);
        assert.deepEqual(page.run("['fxEcho', 'fxReverb', 'swing', 'human', 'breath'].map(num)"), [0, 0, 0, 0, 0]);
        assert.doesNotMatch(page.$('soundNote').textContent, /settings are on/);
        assert.equal(page.run('soundTail()'), 2);
        // And the musician finds everything again.
        page.run("setView('music')");
        assert.deepEqual(page.run("['swing', 'fxReverb', 'oct', 'random'].map(num)"), [style === 2 ? 55 : 0, 60, 1, 30])
    }
});

test('each view keeps its own style, and says so', () => {
    const page = studio('?lib=0');
    page.run("preset(2); setView('science')");
    const before = page.run('events().map(e => [e.i, e.src])');
    page.run("setView('music'); $('style').value = 'Night drive'; $('style').onchange(); setView('science')");
    assert.equal(page.$('style').value, 'After hours');
    assert.deepEqual(page.run('events().map(e => [e.i, e.src])'), before);
    page.run("setView('music')");
    assert.equal(page.$('style').value, 'Night drive');
    assert.equal(page.$('desc').textContent, page.run('styles[6][7]'))
});

test('Compare rows in the scientist view leaves the arrangement of the musician alone', () => {
    const page = studio('?lib=0');
    page.run("preset(2); $('fxReverb').value = 25; refresh(); setView('science'); ACTIONS.compareRows()");
    assert.equal(page.$('mode').value, 'Direct');
    page.run("setView('music')");
    assert.deepEqual(page.run("[val('mode'), val('style'), num('swing'), num('fxReverb'), num('human')]"), ['Arranged', 'After hours', 55, 25, 6])
});

// A musician and a scientist who each set things of their own.
const both = page => {
    page.run("pick(0); preset(2); $('swing').value = 40; $('step').value = 'Quarter note'; $('fxReverb').value = 35; $('fxRoom').value = 'Cathedral'; $('stops').value = '4, 8'; $('seed').value = 77; refresh()");
    page.run("setView('science')");
    choose(page, 'Direct');
    page.run("$('consLoud').value = 'Conservation'; $('bright').value = 'Residue size'; $('rare').value = 3; refresh()")
};
const seen = page => ['music', 'science'].map(v => page.run(`(setView('${v}'), [val('mode'), [...missing('music'), ...missing('science')].map(id => $(id).value), heard()])`));

test('a session, a refresh, Undo and a share link keep the sound of both views', () => {
    for (const front of ['music', 'science']) {
        const first = studio();
        both(first);
        first.run(`setView('${front}'); remember()`);
        const link = first.run('shareLink()'),
            work = JSON.stringify(first.run('projectState()')),
            session = first.run('sessionText()'),
            expected = seen(first);
        first.run(`setView('${front}')`);
        assert.notDeepEqual(expected[0], expected[1]);

        const file = studio();
        assert.equal(file.run(`openSession(${JSON.stringify(session)})`), true);
        assert.equal(file.run('view'), front);
        assert.deepEqual(seen(file), expected, 'session, ' + front);

        const undone = studio();
        undone.run(`openProject(${work}); startUndo(); $('tempo').value = 150; refresh(); $('undo').click()`);
        assert.deepEqual(seen(undone), expected, 'Undo, ' + front);

        first.fire('pagehide');
        const again = openStudio({ sessionStorage: first.sessionStorage, navigation: 'reload' });
        again.run(HAS);
        assert.equal(again.run('view'), front);
        assert.deepEqual(seen(again), expected, 'refresh, ' + front);

        // Also into a page where both views were set otherwise.
        const other = studio();
        other.run("preset(6); $('swing').value = 11; $('human').value = 30; setView('science'); $('markAt').value = 'Both'; $('site').value = 'Variable'; refresh()");
        other.run(`applyState(SS.decodeSettings(${JSON.stringify(link.split('#s=')[1])}))`);
        assert.equal(other.run('view'), front);
        assert.deepEqual(seen(other), expected, 'link, ' + front)
    }
});

test('a link cannot bring the other view a value the page does not know', () => {
    const page = studio('?lib=0'),
        state = page.run('shrink(collectState())');
    state.o = { style: 'No such style', mode: 'No such mode', stops: '<b>1</b>', custom: 7, consLoud: { a: 1 }, seat: 1, rare: 4 };
    assert.equal(page.run(`applyState(${JSON.stringify(state)})`), true);
    page.run("setView('science')");
    assert.deepEqual(page.run("[val('mode'), val('stops'), val('consLoud'), num('rare'), val('style')]"), ['Arranged', '', 'Nothing', 4, page.run("(setView('music'), val('style'))")]);
    for (const o of [7, 'x', [], null]) assert.equal(page.run(`applyState(${JSON.stringify({ ...state, o })})`), true)
});

test('an older session gives each view the settings it can show, and none it cannot', () => {
    // Before, both views shared all but these.
    const own = ['swing', 'human', 'random', 'mask', 'stops', 'drop', 'breath', 'site', 'lcMode', 'accent', 'oct', 'rare', 'common', 'bypass', 'fxBass', 'fxTreble', 'fxDrive', 'fxChorus', 'fxEcho', 'fxReverb', 'fadeIn', 'fadeOut', 'fxEchoTime', 'fxRepeats', 'mode'],
        older = x => {
            for (const v of ['music', 'science']) if (x.sounds[v]) x.sounds[v] = Object.fromEntries(own.map(id => [id, x.sounds[v][id]]));
            return x
        };
    for (const front of ['music', 'science']) {
        const first = studio();
        both(first);
        first.run(`setView('${front}')`);
        const x = older(first.run('projectState()'));
        // The musician has these two in Which notes sound and in the Note map now, and only the scientist has the third.
        Object.assign(x.settings, { consLoud: 'Conservation', bright: 'Residue size', markAt: 'Both', step: 'Quarter note', seed: '77', sustain: '20' });
        const page = studio();
        assert.equal(page.run(`openSession(${JSON.stringify(JSON.stringify(x))})`), true);
        page.run("setView('music')");
        assert.deepEqual(page.run("[val('consLoud'), val('bright'), val('step'), num('seed'), num('sustain'), num('swing'), val('mode')]"), ['Conservation', 'Residue size', 'Quarter note', 77, 20, 40, 'Arranged'], front);
        page.run("setView('science')");
        assert.deepEqual(page.run("[val('markAt'), num('swing'), val('mode')]"), ['Both', 0, 'Direct'], front);
        page.run("setView('music')");
        assert.equal(page.$('markAt').value, 'Nothing', front)
    }
});

test('an older link does the same', () => {
    const page = studio('?lib=0'),
        state = page.run('shrink(collectState())');
    Object.assign(state.c, { consLoud: 'Conservation', site: 'Variable', markAt: 'Both', swing: 30 });
    page.run(`applyState(${JSON.stringify(state)})`);
    assert.deepEqual(page.run("[view, val('consLoud'), val('site'), val('markAt'), num('swing')]"), ['music', 'Conservation', 'Variable', 'Nothing', 30]);
    page.run("setView('science')");
    assert.deepEqual(page.run("[val('consLoud'), val('site'), val('markAt'), num('swing')]"), ['Nothing', 'All', 'Both', 0])
});

test('Open Export in Help shows the exports over the workspace you are in', () => {
    for (const [view, at] of [['science', 26], ['music', 26]]) {
        const { run } = studio();
        run(`(setView('${view}'), $('helpLaunch').onclick(), $('manualNav').onclick({ target: [...$('manualNav').querySelectorAll('button')].find(b => SS_DOCS[+b.dataset.id].title === 'Exports and reproducibility') }), $('manualGo').onclick())`);
        assert.deepEqual(run('[view, exporting, page]'), [view, true, at])
    }
});

test('Open score and Open piano in Help end in a section of the musician view, also after a refresh', () => {
    for (const target of ['notes', 'piano']) {
        const page = studio();
        page.run(`(setView('science'), tab(4), $('helpLaunch').onclick(), $('manualNav').onclick({ target: [...$('manualNav').querySelectorAll('button')].find(b => SS_DOCS[+b.dataset.id].target === '${target}') }), $('manualGo').onclick())`);
        assert.equal(page.run('view'), 'music');
        assert.equal(page.run('VIEW_TABS.music.includes(page)'), true);
        assert.equal(page.run("$('p' + page).hidden || partOf(page).hidden"), false, 'the section is open');
        page.fire('pagehide');
        assert.equal(openStudio({ sessionStorage: page.sessionStorage, navigation: 'reload' }).run('view'), 'music')
    }
});

test('Restore mix still works after a refresh or an Undo, and is off when there is nothing to restore', () => {
    const start = "$('type').value = 'Protein'; load('>a\\nMKVLA\\n>b\\nMKVLG\\n>c\\nMRILG\\n>d\\nMRILA', 'four'); preset(2); rows[2].mute = true; rows[1].pan = 33; rows[3].level = 21; mixer(); refresh(); setView('science'); remember();1",
        mix = 'rows.map(({ mute, solo, pan, level }) => [mute, solo, pan, level])';
    for (const [hear, back] of [["hearPair('a')", 'cmpRestore'], ["hearBranch('only')", 'branchBack'], ["hearBranch('sides')", 'branchBack']]) {
        const page = studio();
        page.run(start);
        const before = page.run(`[${mix}, val('mode'), events()]`);
        assert.equal(page.$(back).disabled, true);
        page.run(`${hear}; remember();1`);
        assert.equal(page.$(back).disabled, false);
        assert.notDeepEqual(page.run(mix), before[0]);
        page.run("$('tempo').value = 150; refresh(); $('undo').click()");
        assert.equal(page.$(back).disabled, false, 'after Undo');
        page.fire('pagehide');
        const again = openStudio({ sessionStorage: page.sessionStorage, navigation: 'reload' });
        for (const p of [page, again]) {
            p.$(back).click();
            assert.deepEqual(p.run(`[${mix}, val('mode'), events()]`), before);
            assert.equal(p.$(back).disabled, true)
        }
        // Undo of the Hear itself takes the kept mix back with it, and new sequences have none.
        page.run(`remember(); ${hear}; remember(); $('undo').click()`);
        assert.equal(page.$(back).disabled, true);
        page.run(`${hear}; pick(0)`);
        assert.equal(page.$(back).disabled, true)
    }
});

test('a kept mix from a file that does not fit the rows is left out', () => {
    const page = studio();
    page.run("pick(0); setView('science'); hearPair('a'); hearBranch('only')");
    const x = page.run('projectState()');
    for (const bad of [{ rows: [] }, { rows: x.rows.map(() => null) }, 7]) {
        page.run(`openProject(${JSON.stringify({ ...x, sounds: { ...x.sounds, beforePair: bad, beforeBranch: bad } })})`);
        assert.deepEqual(page.run("[$('cmpRestore').disabled, $('branchBack').disabled]"), [true, true])
    }
});

test('the panel counts the variants that sound in Imported SNVs', () => {
    const page = studio();
    page.run("demo(1); setView('science')");
    choose(page, 'Imported SNVs');
    const sounding = page.run('events().length');
    assert.ok(sounding > 0);
    assert.match(page.$('mapFollow').textContent, new RegExp('^' + sounding + ' of ' + sounding + ' letters sound\\. 100% of them keep the exact note'));
    page.run("map[events()[0] && cols[events()[0].i].v[0].a] = -1; refresh()");
    assert.deepEqual(page.run('[mappingShare().heard, mappingShare().of]'), Array(2).fill(page.run('events().length')));
    page.run('chooseRows([])');
    assert.match(page.$('mapFollow').textContent, /No letter sounds/)
});

test('the window before playing never says 60 seconds', () => {
    const page = studio();
    page.run("$('type').value = 'Protein'; load('>x\\n' + 'MKVLA'.repeat(80).slice(0, 319), 'Long'); preset(0)");
    page.$('play').click();
    assert.match(page.$('playWhat').textContent, /, 2 min 0 s\.$/);
    page.run("load('>x\\n' + 'MKVLA'.repeat(80).slice(0, 159), 'Long'); preset(0)");
    page.$('play').click();
    assert.match(page.$('playWhat').textContent, /, 1 min 0 s\.$/)
});

test('the echo and the room of a mixer strip count as in use', () => {
    const page = studio('?lib=0'),
        idle = () => page.run("unusedParameters().map(p => p.id).filter(id => ['fxRoom', 'fxEchoTime', 'fxRepeats'].includes(id))");
    page.run("$('fxEcho').value = $('fxReverb').value = 0; refresh()");
    assert.deepEqual(idle(), ['fxRoom', 'fxEchoTime', 'fxRepeats']);
    page.run('rows[0].echo = 60; refresh()');
    assert.deepEqual(idle(), ['fxRoom']);
    page.run("rows[0].echo = 0; $('bandReverb1').value = 50; refresh()");
    assert.deepEqual(idle(), ['fxEchoTime', 'fxRepeats']);
    assert.equal(page.run("usedParameters()['Filters and effects']['Reverb space']"), 'Hall');
    page.run("$('mode').value = 'Direct'; refresh()");
    assert.deepEqual(idle(), ['fxRoom', 'fxEchoTime', 'fxRepeats'], 'the band is off here')
});

test('the stops of an old alignment do not come back in the musician view', () => {
    const page = studio();
    page.run("$('stops').value = '4, 8'; refresh(); setView('science'); $('type').value = 'DNA'; load('>new\\nACGTACGTACGT', 'New'); setView('music')");
    assert.equal(page.$('stops').value, '');
    assert.equal(page.run('plan[3].rest'), false)
});

test('the instrument a musician plays along with does not change how a scientist hears the tree', async () => {
    const page = studio();
    page.run("$('takeSound').value = 'Violin'; $('type').value = 'Protein'; load('>a\\nMKVLA\\n>b\\nMKVLG\\n>c\\nMRILG'); setView('science'); const played = [], ring = sound; sound = (o, e, at) => (played.push(e.sound), ring(o, e, at));1");
    await page.$('treeHear').click();
    assert.deepEqual(page.run('[...new Set(played)].sort()'), ['Pad', page.run('rows[0].sound')].sort())
});

test('no field of the Note map leaves an empty place where its menu belongs to the other view', () => {
    const { run } = studio(), empty = view => run(`(() => {
        const away = e => e.hidden || e.classList.contains('${view === 'music' ? 'science-only' : 'music-only'}');
        return [...document.querySelectorAll('.fields')].flatMap(f => [...f.children]).filter(e => !away(e) && e.children.length && [...e.children].every(away)).map(e => e.id || e.textContent.slice(0, 30))
    })()`);
    for (const view of ['music', 'science']) {
        run("setView('" + view + "'); 1");
        assert.deepEqual(empty(view), [], view)
    }
});

test('work saved, undone or refreshed in Data keeps the tab and the sound of the musician', () => {
    const first = studio('?lib=0');
    choose(first, 'I · Hydrophobicity');
    first.run("$('site').value = 'Conserved'; $('rare').value = 5; $('bright').value = 'Residue size'; refresh(); setView('data'); remember(); 1");
    const seen = page => page.run("[view, val('mode'), val('site'), num('rare'), val('bright'), sounds.science?.mode ?? 'Direct', (setView('science'), val('mode'))]"),
        right = ['data', 'I · Hydrophobicity', 'Conserved', 5, 'Residue size', 'Direct', 'Direct'],
        session = first.run('projectState()'),
        file = studio();
    file.run(`setView('science'); openProject(${JSON.stringify(session)}); 1`);
    assert.deepEqual(seen(file), right, 'session');
    // A file from when the sound in front was named by its tab.
    const older = studio();
    older.run(`openProject(${JSON.stringify({ ...session, sounds: { music: null, science: null, data: session.sounds.music } })}); 1`);
    assert.deepEqual(seen(older), right, 'older session');
    first.fire('pagehide');
    assert.deepEqual(seen(openStudio({ sessionStorage: first.sessionStorage, navigation: 'reload' })), right, 'refresh');
    first.run("$('tempo').value = 150; refresh(); $('undo').click(); 1");
    assert.deepEqual(seen(first), right, 'Undo')
});

test('a link from Music keeps what is set in Which notes sound and in the Note map', () => {
    const page = studio('?lib=0');
    choose(page, 'Direct');
    page.run("$('site').value = 'Variable'; $('consLoud').value = 'Conservation'; $('bright').value = 'Residue size'; $('charge').value = 'Louder'; $('rare').value = 1; refresh(); 1");
    const other = studio();
    other.run(`applyState(SS.decodeSettings(${JSON.stringify(page.run('shareLink()').split('#s=')[1])}))`);
    assert.deepEqual(other.run('heard()'), page.run('heard()'));
    assert.deepEqual(other.run("(setView('science'), ['site', 'consLoud', 'bright', 'charge', 'rare'].map(val))"), ['All', 'Nothing', 'Nothing', 'Same as others', '0'])
});

test('the arrangement comes back after a property mapping, whichever way the mapping ends', () => {
    const kept = page => page.run("[val('mode'), num('swing'), num('human'), num('breath'), num('fxEcho')]"),
        start = () => {
            const page = studio('?lib=0');
            page.run("$('swing').value = 30; $('human').value = 11; refresh(); 1");
            return page
        };
    for (const mode of ['Arranged', 'Direct']) {
        const page = start();
        choose(page, mode);
        const before = kept(page);
        for (const x of ['I · Hydrophobicity', 'II · Four groups', mode]) choose(page, x);
        assert.deepEqual(kept(page), before, mode)
    }
    const loaded = start();
    choose(loaded, 'I · Hydrophobicity');
    loaded.run("$('type').value = 'DNA'; load('>a\\nACGTACGT\\n>b\\nACGAACGT', 'DNA'); 1");
    assert.deepEqual(kept(loaded), ['Direct', 30, 11, 1, 16]);
    // A mapping that DNA cannot play leaves Direct as it was too.
    choose(loaded, 'IV · Alignment entropy');
    choose(loaded, 'I · Hydrophobicity');
    assert.deepEqual(kept(loaded), ['Direct', 30, 11, 1, 16])
});

test('stops of the old alignment do not come back when a mapping ends', () => {
    const page = studio('?lib=0');
    page.run("$('stops').value = '2-9'; refresh(); 1");
    choose(page, 'I · Hydrophobicity');
    page.run("setView('science'); $('type').value = 'Protein'; load('>a\\nMKVLAGWW\\n>b\\nMKVLAGWY', 'New'); setView('music'); 1");
    choose(page, 'Arranged');
    assert.equal(page.$('stops').value, '')
});

test('a mapping that DNA cannot play is not remembered as the mode of the musician', () => {
    const shared = studio();
    shared.run("$('type').value = 'Protein'; load('>a\\nMKVLAGWW', 'Mine'); 1");
    choose(shared, 'I · Hydrophobicity');
    const page = studio();
    page.run("$('type').value = 'DNA'; load('>a\\nACGTACGT', 'DNA'); 1");
    page.run(`applyState(SS.decodeSettings(${JSON.stringify(shared.run('shareLink()').split('#s=')[1])}))`);
    assert.deepEqual(page.run("[val('mode'), musicMode]"), ['Direct', 'Direct'])
});

test('a link carries the mode of the tab that is not in front, and sharing it again changes nothing', () => {
    const page = studio('?lib=0'),
        opened = from => {
            const next = studio();
            next.run(`applyState(SS.decodeSettings(${JSON.stringify(from.run('shareLink()').split('#s=')[1])}))`);
            return next
        };
    // The scientist was never there, and is still in Direct after two links.
    assert.equal(opened(opened(page)).run("(setView('science'), val('mode'))"), 'Direct');
    choose(page, 'I · Hydrophobicity');
    page.run("setView('science')");
    assert.equal(opened(page).run("(setView('music'), val('mode'))"), 'I · Hydrophobicity')
});

test('the button in Help names the section it opens, and Open alignment leads to letters or maps', () => {
    const go = (view, topic) => {
        const { run } = studio('?lib=0');
        run(`(setView('${view}'), $('helpLaunch').onclick(), $('manualNav').onclick({ target: [...$('manualNav').querySelectorAll('button')].find(b => +b.dataset.id === ${topic}) }), 1)`);
        return [run("$('manualGo').textContent"), run("($('manualGo').onclick(), [view, page, document.body.dataset.show])")]
    };
    const [says, [, page]] = go('science', 33);
    assert.equal(says, 'Open ' + studio().run(`pages[${page}]`));
    const shows = (view, topic) => go(view, topic)[1].filter((_, i) => i !== 1);
    assert.deepEqual(shows('music', 25), ['science', 'rows']);
    assert.deepEqual(shows('stats', 39), ['science', 'maps']);
    assert.deepEqual(shows('music', 26), ['music', 'score'])
});

test('what a mapping put aside goes along with Undo, a refresh, a session and a comparison in another tab', () => {
    const kept = page => page.run("[view, val('mode'), num('swing'), num('human'), num('breath'), num('fxEcho')]"),
        right = ['music', 'Arranged', 30, 11, 1, 16],
        start = () => {
            const page = studio('?lib=0');
            page.run("$('swing').value = 30; $('human').value = 11; refresh(); 1");
            assert.deepEqual(kept(page), right);
            choose(page, 'I · Hydrophobicity');
            page.run('remember(); 1');
            return page
        },
        back = page => (page.run("setView('music'); 1"), choose(page, 'Arranged'), kept(page));
    const undone = start();
    undone.run("$('tempo').value = 150; refresh(); $('undo').click(); 1");
    assert.deepEqual(back(undone), right, 'Undo');
    const first = start(),
        session = first.run('projectState()');
    first.fire('pagehide');
    assert.deepEqual(back(openStudio({ sessionStorage: first.sessionStorage, navigation: 'reload' })), right, 'refresh');
    const file = studio();
    file.run(`openProject(${JSON.stringify(session)}); 1`);
    assert.deepEqual(back(file), right, 'session');
    const other = start();
    other.run("setView('science'); ACTIONS.compareRows(); 1");
    assert.deepEqual(back(other), right, 'comparison');
    // DNA that is loaded in another tab ends the mapping as soon as Music is back in front.
    const dna = start();
    dna.run("setView('science'); $('type').value = 'DNA'; load('>a\\nACGTACGT\\n>b\\nACGAACGT', 'DNA'); setView('music'); 1");
    assert.deepEqual(kept(dna), ['music', 'Direct', 30, 11, 1, 16]);
    // The settings of a link are a new start.
    const linked = start();
    linked.run(`applyState(SS.decodeSettings(${JSON.stringify(studio('?lib=1').run('shareLink()').split('#s=')[1])})); setView('science'); setView('music'); 1`);
    assert.equal(linked.run('JSON.stringify(arrangedSound)'), '{}')
});

test('a variant to selenocysteine sounds as its own letter, not as threonine', () => {
    const page = openStudio({ url: '?lib=0' }), { run, $ } = page;
    run("$('type').value = 'Protein'; load('>a\\nMCKT\\n>b\\nMUKT', 'x'); $('variants').value = '2,C,U'; variants(); 1");
    assert.equal($('report').textContent, '1 mapped alternate allele');
    choose(page, 'Imported SNVs');
    assert.notEqual(run('map.U'), run('map.T'));
    const { heard, exact, of } = run('mappingShare()');
    assert.deepEqual([heard, exact, of], [1, 1, 1])
});

test('a variant to a letter that no row has still sounds, on a note of its own', () => {
    const page = openStudio({ url: '?lib=0' }), { run, $ } = page,
        apply = text => { $('variants').value = text; $('apply').click() };
    run("$('type').value = 'Protein'; load('>a\\nMCKX\\n>b\\nMCRX', 'x'); 1");
    const before = run('({ ...map })');
    assert.equal('U' in before, false);
    choose(page, 'Imported SNVs');
    apply('2,C,U');
    const u = run('map.U');
    // The other letters keep their notes, and U gets one that none of them has.
    assert.deepEqual(run('({ ...map })'), { ...before, U: u });
    assert.equal(Object.values(before).includes(u), false);
    assert.deepEqual(run('[events().length, mappingShare().heard, mappingShare().of, mappingShare().exact]'), [1, 1, 1, 1]);
    // O next to it has another note, and a note that was changed stays.
    run('map.U = 40; 1');
    apply('2,C,U\n3,K,O\n2,C,W');
    assert.equal(run('events().length'), 3);
    assert.equal(run('map.U'), 40);
    assert.equal([...Object.values(before), u, 40].includes(run('map.O')), false);
    // A new order of the notes keeps them, and a session brings the changed note back.
    run('map.U = 41; 1');
    const again = openStudio({ url: '?lib=0' });
    again.run('openProject(' + run('sessionText()') + '); 1');
    assert.equal(again.run('map.U'), 41);
    run('remap(); 1');
    assert.equal(run('map.U'), u);
    // Notes that a search found before the variant came do not take its note away.
    run('putScheme({ scale: val("scale"), order: val("mapBy"), prog: val("prog"), map: ' + JSON.stringify(before) + ' }); 1');
    assert.equal(run('map.U'), u);
    assert.equal(run('events().length'), 3);
    // Without the variants the note map is as it was, and so is the link.
    run('remap(); 1');
    apply('');
    assert.deepEqual(run('({ ...map })'), before);
    // In a sequence of bases nothing is added.
    run("$('type').value = 'RNA'; load('>a\\nACGA', 'x'); 1");
    apply('1,A,T');
    assert.equal(run('events().length'), 1);
    assert.deepEqual(run('Object.keys(map).sort()'), ['A', 'C', 'G', 'U'])
});
