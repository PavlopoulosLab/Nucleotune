'use strict';
// The API: `Nucleotune` in this page, and the same calls for the page that opened this Studio with ?api=1.
// js/nucleotune-client.js holds what both sides share, and API.md describes every call.
const WORKSPACES = { data: 'data', music: 'music', biology: 'science', analysis: 'stats' },
    // Settings that have a call of their own.
    NOT_SET = ['ref', 'origin'],
    settable = () => ['style', 'volume', ...SHARED].filter(id => $(id) && !NOT_SET.includes(id)),
    kindOf = e => e.type === 'checkbox' ? 'boolean' : e.tagName === 'SELECT' ? 'choice' : ['range', 'number'].includes(e.type) ? 'number' : 'text',
    settingNow = id => {
        const e = $(id);
        return { boolean: () => e.checked, number: () => +e.value }[kindOf(e)]?.() ?? e.value
    },
    stepOf = e => +e.getAttribute('step') || 1,
    // Styles and modes bring other settings along, and a new key moves the chords, so these go first. The last ones are
    // changed by others: chords and accents of your own, and the limits of the filter.
    SET_FIRST = ['style', 'mode', 'key'],
    SET_LAST = ['mask', 'prog', 'bypass'];

// A change of settings ends the sound and starts it again a moment later. In between, the music has not stopped.
// `restarting` is the start that does so, by its number in latestStart: any later start or stop makes it void.
let restarting = null;
const soundsNow = () => (playing || restarting === latestStart) && !ringing;
function playOn() {
    if (soundsNow()) return;
    resuming = true;
    play().catch(e => tell(e.message))
}
const keepsPlaying = f => () => {
    const played = soundsNow();
    f();
    if (played) playOn()
};

// Everything the API tells. Columns and rows count from one, as they do on the screen.
let readState = () => ({
    title: label,
    alphabet: kind,
    columns: L,
    profile: profile && { ...profile },
    range: { from: A + 1, to: B + 1 },
    column: place() + 1,
    playing: soundsNow(),
    seconds: +(plan.length * timing().dt).toFixed(3),
    workspace: Object.keys(WORKSPACES).find(name => WORKSPACES[name] === view),
    reference: { row: num('ref') + 1, first: num('origin') },
    settings: Object.fromEntries(settable().map(id => [id, settingNow(id)])),
    mapping: Object.fromEntries(Object.entries(map).map(([x, n]) => [x, n < 0 ? null : n])),
    rows: rows.map(({ name, sound, role, octave, level, pan, mute, solo, ...rest }) => ({ name, instrument: sound, role, octave, level, pan, mute, solo, ...Object.fromEntries(Object.keys(TONE).map(k => [k, rest[k] ?? 0])) })),
    sounding: soundsNow() ? (plan[pos - A]?.a ?? []).map(noteOut) : []
});
const noteOut = e => ({ column: e.i + 1, source: e.src, instrument: e.sound, midi: midiNote(e), hz: e.sound === 'Drums' ? null : +hz(e.p).toFixed(3), start: e.at, seconds: e.l, volume: e.v, pan: e.pan }),
    // A file without a note is no music, and some programs refuse it.
    ifItSounds = make => {
        if (!events().length) throw Error('Nothing sounds in this range.');
        return make()
    },
    isObject = x => !!x && typeof x === 'object' && !Array.isArray(x),
    // What may be given with a call. Anything else is a slip of the pen, and is said rather than passed over.
    given = (x, names, what) => {
        if (!isObject(x)) throw Error('Give ' + what + ' as an object.');
        for (const k of Object.keys(x)) if (!names.includes(k)) throw Error('There is no "' + k + '" here. ' + capital(what) + ' can have ' + names.join(', ') + '.');
        return x
    },
    wholeIn = (n, from, to, what) => {
        if (!Number.isInteger(n) || n < from || n > to) throw Error('Give the ' + what + ' as a whole number from ' + from + ' to ' + to + '.');
        return n
    };

function checkSetting(id, value) {
    const wrong = says => {
        throw Error('The setting "' + id + '" takes ' + says + '.')
    };
    if (!settable().includes(id)) throw Error('There is no setting "' + id + '". settings() lists them.');
    // What the page holds is right, also a text that a visitor typed in a way of their own.
    if (value === settingNow(id)) return;
    if (soundOf(view) === 'music' && SCIENCE_ONLY.includes(id)) throw Error('The setting "' + id + '" belongs to Biology and Analysis. Call workspace("biology") first.');
    const e = $(id),
        type = kindOf(e);
    if (type === 'boolean' && typeof value !== 'boolean') wrong('true or false');
    if (type === 'number' && !(typeof value === 'number' && value >= +e.min && value <= +e.max)) wrong('a number from ' + e.min + ' to ' + e.max);
    if (type === 'choice' && !Array.from(e.options).some(o => o.value === String(value))) wrong('one of ' + Array.from(e.options).map(o => o.value).join(', '));
    if (type === 'text' && !(typeof value === 'string' && value.length <= 1000 && (PATTERNS[id]?.test(value) ?? true))) wrong('text' + (PATTERNS[id] ? ' that fits ' + PATTERNS[id].source : ''));
    if (id === 'mode' && kind === 'Protein' && BASE_MODES.includes(value)) wrong('"' + value + '" only with DNA or RNA');
    if (id === 'mode' && kind !== 'Protein' && bioModes.includes(value) && value !== bioModes[3]) wrong('"' + value + '" only with protein sequences')
}
// As if the visitor had used the control, so that all that hangs on it follows.
function putSetting(id, value) {
    const e = $(id);
    if (settingNow(id) === value) return;
    if (e.type === 'checkbox') e.checked = value;
    else e.value = String(value);
    for (const type of ['input', 'change']) e.dispatchEvent(new Event(type, { bubbles: true }))
}
// Some settings change others, so all are looked at twice, and a set that cannot hold together is refused.
function setAll(values) {
    if (!isObject(values)) throw Error('Give the settings as an object, such as { tempo: 90 }.');
    const ids = Object.keys(values);
    for (const id of ids) checkSetting(id, values[id]);
    const wanted = Object.fromEntries(ids.map(id => {
            const e = $(id);
            return [id, kindOf(e) === 'number' ? Math.min(+e.max, +(+e.min + Math.round((values[id] - e.min) / stepOf(e)) * stepOf(e)).toFixed(6)) : kindOf(e) === 'choice' ? String(values[id]) : values[id]]
        })),
        rank = id => SET_FIRST.includes(id) ? SET_FIRST.indexOf(id) - SET_FIRST.length : SET_LAST.indexOf(id) + 1,
        inOrder = ids.sort((a, b) => rank(a) - rank(b));
    for (let round = 0; round < 2; round++) for (const id of inOrder) putSetting(id, wanted[id]);
    for (const id of inOrder) if (settingNow(id) !== wanted[id]) throw Error('The setting "' + id + '" cannot be ' + JSON.stringify(values[id]) + ' together with the other settings and the sequences that are open.')
}
function checkReference(row, first, of) {
    wholeIn(row, 1, of, 'row of the reference');
    wholeIn(first, 1, 1e9, 'number of its first residue')
}
function setReference(row, first = 1) {
    checkReference(row, first, rows.length);
    $('ref').value = row - 1;
    $('origin').value = first;
    variants();
    refresh()
}
function loadText(text, options = {}) {
    const { title = 'Alignment', alphabet = 'Auto', reference, first } = given(options, ['title', 'alphabet', 'reference', 'first'], 'the options');
    if (typeof text !== 'string') throw Error('Give the sequences as text: FASTA, another alignment format, or one sequence on each line.');
    if (typeof title !== 'string') throw Error('Give the title as text.');
    if (!knownAlphabet(alphabet)) throw Error('The alphabet is one of ' + Array.from($('type').options).map(o => o.value).join(', ') + '.');
    // Before anything changes.
    checkReference(reference ?? 1, first ?? 1, SS.readAlignment(text, alphabet).rows.length);
    $('type').value = alphabet;
    load(text, title.slice(0, 200));
    if (reference !== undefined || first !== undefined) setReference(reference ?? 1, first)
}
function fitOut() {
    const f = noteFit();
    if (!f) return null;
    return kind === 'Protein' ? { compared: val('fitBy'), score: f.fit, p: f.p } : { compared: val('fitBases'), score: f.right / f.of, p: null }
}
function openExample(name) {
    const i = shelf.findIndex(x => x[0] === name),
        k = demos.findIndex(x => x[0] === name);
    if (i >= 0) pick(i);
    else if (k >= 0) demo(k);
    else throw Error('There is no example "' + name + '". examples() lists them.')
}
async function startPlaying() {
    if (soundsNow()) return;
    if (!events().length) throw Error('Nothing sounds in this range.');
    let timer;
    const late = new Promise((_, no) => timer = setTimeout(() => {
        // Otherwise it would start at some later click.
        latestStart++;
        no(Error('The browser allows sound only after a click. Call play() from a click, or press Play in the Studio.'))
    }, 1500));
    try {
        await Promise.race([play(), late])
    } finally {
        clearTimeout(timer)
    }
}
// Calls that change something. They answer with the state after it. All but the last ones are steps of Undo, and a call
// that fails leaves everything as it was.
const API_CHANGES = {
        load: loadText,
        example: openExample,
        set: setAll,
        workspace: name => {
            if (!Object.hasOwn(WORKSPACES, name)) throw Error('The workspaces are ' + Object.keys(WORKSPACES).join(', ') + '.');
            setView(WORKSPACES[name])
        },
        range: (from = 1, to = L) => {
            wholeIn(from, 1, L, 'first column');
            wholeIn(to, from, L, 'last column');
            $('from').value = from;
            $('to').value = to;
            range()
        },
        reference: setReference,
        mapping: notes => {
            if (!isObject(notes)) throw Error('Give the notes as an object, such as { K: 62, G: null }.');
            for (const [x, n] of Object.entries(notes)) {
                if (!Object.hasOwn(map, x)) throw Error('There is no letter "' + x + '" in this note map. It has ' + Object.keys(map).join(' ') + '.');
                if (n !== null) wholeIn(n, LOWEST, HIGHEST, 'MIDI note of ' + x)
            }
            map = { ...map, ...Object.fromEntries(Object.entries(notes).map(([x, n]) => [x, n ?? -1])) };
            renderMap();
            refresh()
        },
        mixer: (row, change) => {
            wholeIn(row, 1, rows.length, 'row');
            const limits = { octave: [-3, 3], level: [0, 100], pan: [-100, 100], ...TONE },
                lists = { instrument: instruments, role: roles };
            for (const [k, x] of Object.entries(given(change, [...Object.keys(lists), 'mute', 'solo', ...Object.keys(limits)], 'the change')))
                if (limits[k]) wholeIn(x, ...limits[k], k);
                else if (lists[k] ? !lists[k].includes(x) : typeof x !== 'boolean') throw Error('Give ' + k + ' as ' + (lists[k] ? 'one of ' + lists[k].join(', ') : 'true or false') + '.');
            const { instrument, ...rest } = change;
            Object.assign(rows[row - 1], rest, instrument === undefined ? {} : { sound: instrument });
            mixer();
            refresh()
        },
        open: session => {
            if (openSession(typeof session === 'string' ? session : JSON.stringify(session)) !== true) throw Error($('notice').textContent)
        }
    },
    API_MOVES = {
        seek: column => seek(wholeIn(column, 1, L, 'column') - 1),
        play: startPlaying,
        pause: () => {
            // Also one that still waits for its sound.
            latestStart++;
            silence()
        },
        stop: () => stop(),
        undo: keepsPlaying(() => undo()),
        redo: keepsPlaying(() => redo())
    },
    API_READS = {
        about: () => ({ app: 'Nucleotune', api: 1, ...SS.BUILD }),
        sequences: () => rows.map(({ name, seq }) => ({ name, letters: seq })),
        columns: () => cols.map((c, i) => ({ column: i + 1, position: c.coord, reference: c.ref, consensus: c.top, share: c.n ? c.share : null, missing: rows.length - c.n, entropy: c.n ? c.h : null, conserved: profile ? null : !!c.conserved, variable: profile ? null : !!c.variable, lowComplexity: !!c.low, variants: c.v.map(v => v.r + '>' + v.a), ...profile ? { probabilities: { ...c.c } } : {} })),
        examples: () => [...shelf.filter(x => !shelfRetired.has(x[0])).map(([name, alphabet, , , about]) => ({ name, alphabet, about })), ...demos.map(([name, alphabet]) => ({ name, alphabet, about: 'Made-up test pattern' }))],
        settings: () => settable().map(id => {
            const e = $(id),
                type = kindOf(e);
            return { name: id, label: PARAMETERS.find(p => p.id === id)?.label ?? id, type, value: settingNow(id), ...type === 'number' ? { min: +e.min, max: +e.max, step: stepOf(e) } : type === 'choice' ? { options: Array.from(e.options).map(o => o.value) } : {} }
        }),
        notes: () => events().map(noteOut),
        agreement: fitOut,
        session: () => JSON.parse(sessionText()),
        link: () => shareLink(),
        midi: () => ifItSounds(midiBytes),
        wav: async () => new Uint8Array(wavBytes(await renderRange(soundTail()))),
        musicxml: () => ifItSounds(scoreText)
    },
    API_CALLS = { ...API_READS, ...API_CHANGES, ...API_MOVES };

const apiStore = Nucleotune.createStore(readState()),
    tellState = () => apiStore.update(readState());
// Undo brings the work back. How it looked, the place and the music are put back here.
function putBack({ settings, column, playing: played }) {
    for (const id of NOT_UNDONE) if (id in settings) putSetting(id, settings[id]);
    if (place() !== column - 1 && column <= L) seek(column - 1);
    if (played) playOn()
}
async function callApi(name, args) {
    if (typeof name !== 'string' || !Object.hasOwn(API_CALLS, name)) throw Error('There is no call "' + name + '".');
    if (!Array.isArray(args)) throw Error('Give the arguments as a list.');
    if (Object.hasOwn(API_READS, name)) return API_READS[name](...args);
    if (Object.hasOwn(API_CHANGES, name)) {
        remember();
        const before = readState();
        try {
            attempt(() => API_CHANGES[name](...args))
        } catch (e) {
            putBack(before);
            throw e
        }
        remember()
    } else await API_MOVES[name](...args);
    tellState()
}
{
    const api = Nucleotune.createApi({ get state() { return tellState(), apiStore.state }, subscribe: f => (tellState(), apiStore.subscribe(f)) }, async (name, args) => {
            const value = await callApi(name, args);
            return Object.hasOwn(API_READS, name) ? value : apiStore.state
        });
    // This page is the Studio itself, so `open` opens a session in it.
    Object.defineProperty(globalThis, 'Nucleotune', { value: Object.freeze(Object.defineProperties({}, Object.getOwnPropertyDescriptors(api))), configurable: true })
}

/* news */
// All that happens in one go is told once, and nothing is worked out while nobody listens.
let newsComing = false;
function newsSoon() {
    if (newsComing || !apiStore.followed) return;
    newsComing = true;
    Promise.resolve().then(() => {
        newsComing = false;
        tellState()
    })
}
{
    const drawAndTell = draw,
        refreshAndTell = refresh,
        playAndTell = play;
    draw = function(...a) {
        drawAndTell(...a);
        newsSoon()
    };
    refresh = function(...a) {
        refreshAndTell(...a);
        newsSoon()
    };
    play = async function(...a) {
        const again = resuming,
            started = playAndTell(...a),
            mine = latestStart;
        if (again) restarting = mine;
        try {
            await started
        } finally {
            if (restarting === mine) restarting = null;
            newsSoon()
        }
    };
    silenceListeners.push(newsSoon);
    for (const type of ['input', 'change', 'click']) document.addEventListener(type, newsSoon)
}

/* the page that opened this one */
// Only with ?api=1, only the page around this frame or the one that opened this window, only once, and only right after
// this page has loaded: one that waited until the visitor has opened something here would read it unseen. What passes
// goes through a channel that no other page has. CONNECTED also keeps the visitor's own work out, in autosave.js.
if (CONNECTED) {
    const host = window.parent && window.parent !== window ? window.parent : window.opener ?? null;
    const MEET_MS = 10000;
    let met = false,
        port = null,
        unfollow;
    const bar = document.createElement('div');
    bar.id = 'linked';
    bar.setAttribute('role', 'status');
    bar.hidden = !host;
    bar.innerHTML = '<span id="linkedTo">Another page opened this Studio and may connect to it.</span><button id="unlink">Disconnect</button>';
    document.body.prepend(bar);
    const unlink = () => {
        met = true;
        bar.hidden = true;
        if (!port) return;
        unfollow();
        port.postMessage({ gone: true });
        port.close();
        port = null
    };
    $('unlink').onclick = () => {
        unlink();
        tell('Disconnected. The other page can no longer read or change this Studio.')
    };
    const answer = async ({ data }) => {
        if (!isObject(data) || !Number.isInteger(data.id)) return;
        let said;
        try {
            const value = await callApi(data.name, data.args);
            said = { id: data.id, ...Object.hasOwn(API_READS, data.name) ? { value } : { changed: true } }
        } catch (e) {
            said = { id: data.id, error: e.message }
        }
        port?.postMessage(said)
    };
    window.addEventListener('message', e => {
        if (met || !host || e.source !== host || e.data?.nucleotune !== 'hello' || !e.ports?.[0]) return;
        met = true;
        port = e.ports[0];
        port.onmessage = answer;
        port.postMessage({ state: { ...apiStore.state, ...readState() } });
        tellState();
        unfollow = apiStore.subscribe((state, news) => port.postMessage({ state: Object.fromEntries(news.map(k => [k, state[k]])) }));
        $('linkedTo').textContent = 'Connected to ' + (e.origin === 'null' ? 'a page without an address' : e.origin) + '. That page can read and change everything open in this Studio.';
        bar.hidden = false
    });
    window.addEventListener('pagehide', unlink);
    // It holds nothing of the visitor, so any page may hear it.
    host?.postMessage({ nucleotune: 'ready' }, '*');
    setTimeout(() => port || unlink(), MEET_MS);
    // Nothing is handed over from here, so the Explorer opens as it does by itself.
    for (const a of document.querySelectorAll('a')) if (a.getAttribute('href') === 'explore.html?from=studio') a.setAttribute('href', 'explore.html')
}
