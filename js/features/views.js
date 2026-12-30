'use strict';
// The tabs share one loaded sequence and one transport.
const LISTEN = 11,
    IMPORT = 15;
const EXPORTS = MENU[EXPORT][2],
    VIEW_TABS = Object.fromEntries(Object.entries(VIEW_GROUPS).map(([name, groups]) => [name, groups.flatMap(k => MENU[k][2])]));
// The musician shapes the sound, and Data saves it. The scientist and the statistician hear the data itself, with nothing to set.
const soundOf = name => ['music', 'data'].includes(name) ? 'music' : 'science';
// The section that was last open in each tab.
const lastPanel = {};
let view = 'music';

// Eighth notes in a bar of four, and what the echo and reverb of a mixer strip go by.
const PLAIN_PULSE = { meter: '4/4', step: 'Eighth note', sustain: 85, fxRoom: 'Hall', fxEchoTime: 'Dotted eighth', fxRepeats: 0 };
// With these settings nothing but the listening mode decides what sounds, and when.
const PLAIN = {
    swing: 0,
    human: 0,
    random: 0,
    mask: 'Every column',
    stops: '',
    drop: 0,
    breath: 0,
    site: 'All',
    lcMode: 'Highlight',
    accent: 0,
    oct: 0,
    rare: 0,
    common: 100,
    bypass: true,
    fxBass: 0,
    fxTreble: 0,
    fxDrive: 0,
    fxChorus: 0,
    fxEcho: 0,
    fxReverb: 0,
    fadeIn: 0,
    fadeOut: 0,
    ...PLAIN_PULSE
};
// Settings of what each letter plays, with the values that change nothing.
const SCIENCE_REST = {
        rare: 0,
        common: 100,
        site: 'All',
        lcMode: 'Highlight',
        consLoud: 'Nothing',
        bright: 'Nothing',
        charge: 'Same as others',
        rough: 'Rough tone',
        shapeLoud: 'Nothing',
        shapeRough: 'Nothing',
        shapePitch: 'Letters',
        markAt: 'Nothing',
        domainLoud: 'Same as others',
        effectRough: 'Nothing',
        foldRhythm: 'Nothing'
    },
    // Those that no section of the musician shows, so there they always rest: nothing could take a change back.
    SCIENCE_ONLY = ['shapeLoud', 'shapeRough', 'shapePitch', 'markAt', 'domainLoud', 'effectRough', 'foldRhythm'],
    // The band of the musician. A style sets the first five.
    BAND_IDS = ['beat', 'prog', 'form', 'density', 'phrase', 'seed', 'custom', 'lo', 'hi'],
    BAND_START = Object.fromEntries(BAND_IDS.map(id => [id, val(id)])),
    // All that each view has for itself. The sequences, the rows heard, the range, the tempo, the note map with its key,
    // the instruments and the mixer are the same in all.
    OWN_IDS = ['mode', 'style', ...new Set([...Object.keys(PLAIN), ...Object.keys(SCIENCE_REST), ...BAND_IDS])],
    MUSIC_IDS = OWN_IDS.filter(id => !SCIENCE_ONLY.includes(id)),
    only = (ids, values) => Object.fromEntries(ids.filter(id => values?.[id] != null).map(id => [id, values[id]]));
// Each view keeps its own style, listening mode, timing and effects. Biology and Analysis start in Direct.
// null, or a value left out, means what `usualSound` says.
let sounds = { music: null, science: null },
    musicMode = 'Arranged';

function putControl(e, value) {
    if (e.type === 'checkbox') e.checked = !!value;
    else if (e.tagName === 'SELECT') {
        if (Array.from(e.options).some(o => o.value === value)) e.value = value
    } else if (e.type === 'number') {
        if (value !== '' && Number.isFinite(+value)) e.value = clamp(+value, e.min === '' ? -1e9 : +e.min, e.max === '' ? 1e9 : +e.max)
    } else e.value = value
}

function putSound(sound) {
    for (const [id, value] of Object.entries(only(OWN_IDS, sound))) putControl($(id), value)
}

const takeSound = (ids = OWN_IDS) => ({
    ...Object.fromEntries(ids.map(id => [id, id === 'bypass' ? $(id).checked : val(id)])),
    mode: soundOf(view) === 'music' ? musicMode : val('mode')
});

const styleNumber = name => {
    const i = styles.findIndex(s => s[0] === name);
    return i < 0 ? $('style').selectedIndex : i
};
// What a view starts with: the plain arrangement of a style, or a listening mode with nothing added.
const usualSound = (mode, i) => only(OWN_IDS, { ...BAND_START, ...PLAIN, ...presetValues(i), ...mode === 'Arranged' ? { bypass: true } : PLAIN, ...SCIENCE_REST, mode, style: styles[i][0] });

function enterSound(name) {
    const kept = sounds[name],
        i = styleNumber(kept?.style);
    // In two steps, so that a value a file got wrong leaves the usual one.
    putSound(usualSound(kept?.mode ?? (name === 'music' ? 'Arranged' : 'Direct'), i));
    if (kept) putSound(kept);
    $('desc').textContent = styles[i][7]
}
// Files and links from before the musician view had values of its own may bring some that it cannot show.
function clearHidden() {
    if (soundOf(view) !== 'music' || !SCIENCE_ONLY.some(id => val(id) !== String(SCIENCE_REST[id]))) return;
    putSound(only(SCIENCE_ONLY, SCIENCE_REST));
    refresh()
}

function setView(name, showPanel = true) {
    const changed = view !== name;
    if (soundOf(view) !== soundOf(name)) {
        sounds[soundOf(view)] = takeSound();
        enterSound(soundOf(name))
    }
    if (changed) exporting = false;
    view = name;
    document.body.dataset.view = name;
    for (const b of document.querySelectorAll('[data-view-button]')) b.setAttribute('aria-pressed', String(b.dataset.viewButton === name));
    if (!showPanel) showParts();
    if (showPanel) tab(VIEW_TABS[name].includes(page) || exporting && EXPORTS.includes(page) ? page : lastPanel[name] ?? VIEW_TABS[name][0]);
    if (!cols.length) return;
    if (!changed) return draw();
    refresh();
    endMapping()
}

// Opening a section of another tab brings that tab to the front first.
const showTab = tab;
tab = function(i, scroll) {
    if (!VIEW_TABS[view].includes(i) && !EXPORTS.includes(i)) setView(Object.keys(VIEW_TABS).find(v => VIEW_TABS[v].includes(i)) ?? view, false);
    showTab(i, scroll)
};

// Music plays an arrangement and Biology plain notes, so the same sequences sound different after a change of tab. The
// first time in each direction a message says why. About this mode, beside the listening mode, says it for good.
const soundSaid = new Set();
function sayWhySoundChanged(before) {
    const now = soundOf(view);
    if (before.sound === now || before.mode === val('mode') || soundSaid.has(now)) return;
    soundSaid.add(now);
    const name = VIEW_NAMES[view];
    tell('The sound changes with the tab. ' + (val('mode') === 'Arranged' ? name + ' plays the full arrangement.' + (now === 'music' && before.mode === 'Direct' ? ' Biology and Analysis play plain notes from the data.' : '') :
        now === 'science' && val('mode') === 'Direct' ? name + ' plays plain notes from the data, so that you hear only what is there.' + (before.mode === 'Arranged' ? ' Music keeps the full arrangement.' : '') :
        name + ' is set to ' + listeningName() + '.'))
}

// On a phone the piano gives way to the panel of the tab that is chosen.
for (const b of document.querySelectorAll('[data-view-button]')) b.onclick = () => {
    roomForPanel();
    foldPanel(false);
    const before = { view, sound: soundOf(view), mode: val('mode') };
    setView(b.dataset.viewButton);
    sayWhySoundChanged(before);
    // A tab opens with all its sections closed, so that everything it offers is in sight.
    foldSections();
    $('panes').scrollTop = 0
};

document.addEventListener('themechange', () => {
    paint();
    if (!cols.length) return;
    draw();
    if (page === 3) spectrum();
    if (page === 4 || page === 33 || page === 43) analysis();
    if (page === 8) lab()
});

// Loading an example arranges a band for the musician. The other tabs keep hearing the data itself.
const arrange = preset;
preset = function(i) {
    arrange(i);
    delete arrangedSound[soundOf(view)];
    if (soundOf(view) === 'music') return void (musicMode = val('mode'));
    // The band of a new example waits in Music. A comparison is no band, and leaves the music alone.
    // The scientist and the statistician go on hearing the data itself.
    if (picking) {
        sounds.music = { ...sounds.music, ...only(MUSIC_IDS, presetValues(i)), style: styles[i][0], mode: 'Arranged' };
        delete arrangedSound.music
    }
    putSound(usualSound('Direct', i));
    refresh()
};
let picking = false;
const pickInView = pick;
pick = function(i) {
    picking = true;
    try {
        pickInView(i)
    } finally {
        picking = false
    }
};

// In Science, leaving Arranged also drops its rests, swing and timing variation, so that the data is heard as it is.
// Coming back to Arranged brings them back. What each sound had is kept under its name, and goes along with the work, so
// that Undo, a refresh and a session file keep it too.
let arrangedSound = {},
    modeBefore = 'Arranged';
const keepSound = () => arrangedSound[soundOf(view)] ??= takeSound(Object.keys(PLAIN)),
    bringBackSound = mode => {
        const name = soundOf(view),
            sound = arrangedSound[name] ?? (mode === 'Arranged' ? { ...only(Object.keys(PLAIN), presetValues($('style').selectedIndex)), bypass: true } : {});
        delete arrangedSound[name];
        putSound({ ...sound, mode })
    };
// A property mapping drops them in either tab, and in Music the other modes have them too.
const chooseMapping = chooseBio;
chooseBio = function(id) {
    if ((kind === 'Protein' || id === 3) && (modeBefore === 'Arranged' || soundOf(view) === 'music' && !bioModes.includes(modeBefore))) keepSound();
    chooseMapping(id)
};
// New sequences, or a mapping they cannot play, end the one that was on.
function endMapping() {
    if (soundOf(view) !== 'music' || bioID() >= 0 || !arrangedSound.music) return;
    bringBackSound(val('mode'));
    refresh()
}
const chooseMode = $('mode').onchange;
$('mode').onchange = () => {
    const mode = val('mode');
    if (bioID() < 0 && mode !== modeBefore) {
        if (soundOf(view) === 'music') {
            if (bioModes.includes(modeBefore) || arrangedSound.music) bringBackSound(mode)
        } else if (modeBefore === 'Arranged') {
            keepSound();
            putSound(PLAIN)
        } else if (mode === 'Arranged') bringBackSound(mode)
    }
    chooseMode();
    endMapping()
};
const loadRowsIntoView = load;
load = function(src, title) {
    loadRowsIntoView(src, title);
    if (soundOf(view) === 'music') {
        sounds.science = null;
        delete arrangedSound.science
    }
    // Stops are columns of the alignment that was there before.
    else if (sounds.music) sounds.music = { ...sounds.music, stops: '' };
    for (const sound of Object.values(arrangedSound)) sound.stops = '';
    endMapping()
};
const openSharedSound = openProject;
openProject = function(x) {
    // Files saved in Data or Analysis once named the sound in front by its tab.
    const named = ['data', 'stats'].includes(x?.view) && x.sounds?.[x.view],
        had = Object.entries(only(['music', 'science'], x?.sounds?.arranged)).map(([name, sound]) => [name, only([...Object.keys(PLAIN), 'mode'], sound)]);
    if (named) x = { ...x, sounds: { ...x.sounds, [soundOf(x.view)]: named } };
    openSharedSound(x);
    arrangedSound = Object.fromEntries(had);
    const other = soundOf(view) === 'music' ? 'science' : 'music';
    if (!x.sounds?.[other]) sounds[other] = null;
    if (x.sounds?.[soundOf(view)]?.consLoud != null) return;
    // In older files both views shared most settings. Each goes to the view that shows it.
    if (soundOf(view) === 'music') sounds.science = { ...only(SCIENCE_ONLY, x.settings), ...sounds.science };
    else if (sounds.music) sounds.music = { ...only(MUSIC_IDS, x.settings), ...sounds.music };
    clearHidden()
};

const MODE_NOTES = {
    Arranged: 'Arranged: a generated band, shifted pitches and at most four sequences at once. Enjoy it, but do not read data from it. Choose Direct to hear every letter, or press Preview for a first impression.',
    Direct: 'Direct: all sequences sound together, each on the instrument you choose. Every letter plays its note from the Note map, in its own column. No band is added.',
    Consensus: 'Consensus: one note per column, for its most common letter.',
    'Sequence logo': 'Sequence logo: every letter of a column sounds, as loud as it is tall in bits. Where the rows agree you hear one clear note, where they differ several quieter ones, and gaps make a column quieter.',
    Differences: 'Differences: only letters that differ from the reference row sound.',
    Entropy: 'Entropy: one note per column. The more mixed the letters, the higher the pitch. The overview and the Explorer do the opposite: there, high means that the rows agree.',
    'Imported SNVs': 'Imported SNVs: only the new letters of the variants you mapped sound.',
    Codons: 'Codons: each codon plays its amino acid, higher when it has more affinity for water, so silent mutations sound the same. Standard genetic code. A stop codon clicks. Choose the reading frame below.',
    'Helix stability': 'Helix stability: each pair of neighboring bases plays how strongly it holds the double helix together. Higher is stronger.'
};
$('desc').insertAdjacentHTML('afterend', '<p id="soundNote"></p>');
// Whether rests, timing or effects change what the listening mode alone would play.
const settingsAltered = () => Object.keys(PLAIN).filter(id => !(id in PLAIN_PULSE)).some(id => id === 'bypass' ? !$(id).checked : val(id) !== String(PLAIN[id]));
const refreshSound = refresh;
refresh = function() {
    refreshSound();
    // A mapping from Sound from properties belongs to Music too. Read afterward, because DNA turns a protein mapping into Direct.
    if (soundOf(view) === 'music') musicMode = val('mode');
    modeBefore = val('mode');
    $('soundNote').textContent = (MODE_NOTES[val('mode')] ?? explanations[bioID()]) + (settingsAltered() ? ' Rest, timing, filter or echo settings are on and change what you hear.' : '')
};

// What every Hear button does once its settings are in place.
function hearIt() {
    silence();
    pos = A;
    refresh();
    play().catch(e => tell(e.message))
}
