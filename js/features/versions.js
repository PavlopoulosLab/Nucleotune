'use strict';
// Versions of an arrangement. New version changes what is not locked. A lock keeps the very notes of a part, which go
// back into every plan, while its level, instrument and Mute in the mixer go on working.
$('p35').innerHTML = card('', '<p>New version makes other choices for whatever is not locked: which notes sound, who leads, the instruments and the chords. A locked part keeps its notes exactly. The key, the note map and the tempo never change.</p><div class="row compact"><button id="newVersion" class="primary">New version</button><span id="versionList" class="row compact" role="group" aria-label="Versions"></span></div><p id="versionNote" class="hint" role="status"></p>') +
    card('Lock the notes of', '<div id="lockList" class="row compact" role="group" aria-label="Locked parts"></div>') +
    card('Leave as they are', '<div class="row compact"><label class="check"><input type="checkbox" id="keepSounds"> Instruments and roles</label><label class="check"><input type="checkbox" id="keepChords"> Chords</label><label class="check"><input type="checkbox" id="keepBeat" checked> Rhythm of the band</label></div>');
const BAND_PARTS = ['Harmony', 'Bass', 'Kit'],
    VERSIONS_MOST = 8,
    VERSION_IDS = ['seed', 'density', 'prog', 'ownChords', 'form', 'beat', 'swing', 'arp', 'arpRate', 'arpOct', 'arpLong', 'arpOwn', 'arpUnder', 'sound0', 'sound1', 'sound2', 'songOn', 'songText'],
    canLock = () => musicFront() && val('mode') === 'Arranged',
    isPart = src => BAND_PARTS.includes(src) || /^Row \d{1,2}$/.test(src) && +src.slice(4) >= 1 && +src.slice(4) <= rows.length,
    anyOf = list => list[Math.floor(Math.random() * list.length)];

/* locks */
// part -> { from, to, notes: [{ i, late, l, p, v, sound, bright, rough }] }, times in columns and `v` beside the level of the part.
let locks = {},
    // Parts whose notes are taken from the next plan.
    locking = new Set;
keepParts = () => {
    if (!canLock()) return;
    const { dt } = timing();
    for (const src of locking) {
        const voice = partVoice(src);
        if (!voice) continue;
        locks = { ...locks, [src]: { from: A, to: B, notes: plan.flatMap(x => x.a.filter(e => e.src === src).map(e => ({
            i: e.i, late: (e.at - x.t) / dt, l: e.l / dt, p: e.p, v: e.v / voice.v,
            ...e.sound === voice.sound ? {} : { sound: e.sound }, ...e.bright === undefined ? {} : { bright: e.bright }, ...e.rough === undefined ? {} : { rough: e.rough },
            // Where in its column a step begins, for the score, and whether it sounds on over a gap.
            ...e.late ? { step: e.late } : {}, ...e.held ? { held: true } : {}
        }))) } }
    }
    locking.clear();
    for (const [src, { from, to, notes }] of Object.entries(locks)) {
        const voice = partVoice(src);
        for (let i = Math.max(from, A); i <= Math.min(to, B); i++) plan[i - A].a = plan[i - A].a.filter(e => e.src !== src);
        if (voice) for (const { i, late, l, v, sound, step, ...n } of notes) if (i >= A && i <= B) {
            const x = plan[i - A];
            x.a.push({ ...n, ...step ? { late: step } : {}, sound: sound ?? voice.sound, l: Math.max(.025, l * dt), v: v * voice.v, pan: voice.pan, src, at: Math.max(0, x.t + late * dt), i, ch: voice.ch })
        }
    }
};
function setLock(src, on) {
    if (on) locking.add(src);
    else locks = Object.fromEntries(Object.entries(locks).filter(([k]) => k !== src));
    refresh()
}
document.addEventListener('change', e => {
    if (e.target.dataset?.lock) setLock(e.target.dataset.lock, e.target.checked)
});
const inBounds = (x, a, b) => Number.isFinite(x) && x >= a && x <= b,
    safeLocks = x => Object.fromEntries(Object.entries(x && typeof x === 'object' ? x : {}).filter(([src, k]) => isPart(src) && Number.isInteger(k?.from) && Number.isInteger(k.to) && Array.isArray(k.notes)).map(([src, { from, to, notes }]) => [src, {
        from: clamp(from, 0, L - 1), to: clamp(to, 0, L - 1),
        notes: notes.filter(n => n && Number.isInteger(n.i) && inBounds(n.i, 0, L - 1) && inBounds(n.late, -4, 4) && inBounds(n.l, 0, 1e5) && Number.isInteger(n.p) && inBounds(n.p, 12, 119) && inBounds(n.v, 0, 20)).slice(0, 1e5).map(({ i, late, l, p, v, sound, bright, rough, step, held }) => ({
            i, late, l, p, v, ...instruments.includes(sound) ? { sound } : {}, ...inBounds(bright, 0, 1) ? { bright } : {}, ...inBounds(rough, 0, 1) ? { rough } : {}, ...step && inBounds(step, 0, 1) ? { step } : {}, ...held === true ? { held } : {}
        }))
    }]));
KEPT.locks = {
    label: 'Locked parts',
    get: () => locks,
    set: x => (locking.clear(), locks = safeLocks(x)),
    clear: () => (locking.clear(), locks = {})
};

/* versions */
let versions = { at: 0, list: [] };
const versionNow = () => ({
        settings: Object.fromEntries(VERSION_IDS.map(id => [id, $(id).type === 'checkbox' ? $(id).checked : val(id)])),
        rows: rows.map(({ sound, role }) => ({ sound, role }))
    }),
    // The version in front as it is now, with what was changed by hand since.
    versionsKept = () => versions.list.length ? versions.list.map((v, k) => k === versions.at ? versionNow() : v) : [versionNow()];
function putVersion({ settings, rows: seats }) {
    for (const id of VERSION_IDS) if (settings[id] !== undefined) putControl($(id), settings[id]);
    rows.forEach((r, i) => Object.assign(r, seats[i]));
    mixer();
    refresh()
}
ACTIONS.version = k => {
    if (!versions.list[k]) return;
    versions = { at: k, list: versionsKept() };
    putVersion(versions.list[k])
};
// `bold` changes the rhythm of the band as well.
function newVersion(bold = false) {
    if (!canLock()) return tell('Versions are for the Music tab in Arranged mode.');
    const list = versionsKept(),
        next = versionNow(),
        s = next.settings,
        locked = src => src in locks,
        sounds = [...new Set(styles.flatMap(x => x[6].split('|')))].filter(x => instruments.includes(x) && x !== 'Drums');
    s.seed = 1 + (+s.seed + Math.floor(Math.random() * 997)) % 999;
    s.density = clamp(+s.density + anyOf([-20, -10, 0, 10]), 45, 100);
    if (!$('keepChords').checked && !locked('Harmony') && !locked('Bass')) s.prog = anyOf(Array.from($('prog').options, o => o.value).filter(x => ![s.prog, 'Drone', OWN_CHORDS].includes(x)));
    if (s.arp !== 'Off' && !locked('Harmony')) s.arp = anyOf(SS.ARP_PATTERNS.filter(x => x !== s.arp && x !== 'Your own steps'));
    if ((bold || !$('keepBeat').checked) && !BAND_PARTS.some(locked)) {
        const same = styles.map((_, i) => presetValues(i)).filter(v => v.mode === 'Arranged' && v.meter === val('meter') && v.beat !== s.beat);
        if (same.length) {
            const { beat, swing } = anyOf(same);
            s.beat = beat;
            // The swing moves every part, and a locked one stays exactly as it is.
            if (!Object.keys(locks).length) s.swing = swing
        }
    }
    if (!$('keepSounds').checked) {
        const free = next.rows.filter((r, i) => !locked('Row ' + (i + 1)) && r.sound !== 'Drums'),
            parts = free.map(r => r.role);
        // The roles change places, so that there are as many of each as before.
        for (const r of free) {
            r.role = parts.splice(Math.floor(Math.random() * parts.length), 1)[0];
            r.sound = anyOf(sounds)
        }
        for (const [j, src] of ['Harmony', 'Bass'].entries()) if (!locked(src)) s['sound' + j] = anyOf([...new Set(styles.map(x => x[6].split('|')[j + 2]))].filter(x => instruments.includes(x)))
    }
    // The oldest one makes room.
    if (list.length === VERSIONS_MOST) list.shift();
    list.push(next);
    versions = { at: list.length - 1, list };
    putVersion(next)
}
$('newVersion').onclick = () => newVersion();
KEPT.versions = {
    label: 'Versions',
    get: () => versions,
    set: x => {
        const list = (Array.isArray(x?.list) ? x.list : []).slice(0, VERSIONS_MOST).filter(v => v?.settings && typeof v.settings === 'object').map(v => ({
            settings: Object.fromEntries(VERSION_IDS.filter(id => ['string', 'number', 'boolean'].includes(typeof v.settings[id])).map(id => [id, v.settings[id]])),
            rows: rows.map((r, i) => ({ sound: instruments.includes(v.rows?.[i]?.sound) ? v.rows[i].sound : r.sound, role: roles.includes(v.rows?.[i]?.role) ? v.rows[i].role : r.role }))
        }));
        versions = { at: Number.isInteger(x?.at) ? clamp(x.at, 0, Math.max(0, list.length - 1)) : 0, list }
    },
    clear: () => versions = { at: 0, list: [] }
};

let locksShown = '';
const refreshBeforeVersions = refresh;
refresh = function() {
    refreshBeforeVersions();
    const parts = rows.length ? [...rows.map((r, i) => ['Row ' + (i + 1), i + 1 + ' ' + r.name]), ['Harmony', 'Chords'], ['Bass', 'Bass'], ['Kit', 'Drums']] : [],
        list = JSON.stringify(parts);
    if (list !== locksShown) {
        locksShown = list;
        $('lockList').innerHTML = parts.map(([src, name]) => '<label class="check"><input type="checkbox" data-tip="lock" data-lock="' + src + '"> ' + esc(name) + '</label>').join('')
    }
    for (const e of $('lockList').querySelectorAll('[data-lock]')) {
        e.checked = e.dataset.lock in locks;
        // There is nothing to keep of a part that is silent.
        e.disabled = !canLock() || !e.checked && !partVoice(e.dataset.lock)
    }
    $('versionList').innerHTML = versions.list.map((_, k) => '<button ' + act('version', k) + ' aria-pressed="' + (k === versions.at) + '" class="' + (k === versions.at ? 'sel' : '') + '">' + 'ABCDEFGH'[k] + '</button>').join('');
    $('versionNote').textContent = !canLock() ? 'Versions and locks work in Arranged mode.' : versions.list.length ? 'Up to ' + VERSIONS_MOST + ' versions are kept. After that the oldest one goes.' : 'What you hear now stays as version A.'
};
