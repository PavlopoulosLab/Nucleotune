'use strict';
// The tabs share one loaded sequence and one transport.
const LISTEN = 11;
const VIEW_TABS = Object.fromEntries(Object.entries(VIEW_GROUPS).map(([name, groups]) => [name, groups.flatMap(k => MENU[k][2])]));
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
// Settings that shape the sound and that only one of the two views shows, with the values that change nothing.
// The other view always has these values, because nothing there could take a change back.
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
    // The band of the musician. A style sets the first five.
    BAND_IDS = ['beat', 'prog', 'form', 'density', 'phrase', 'seed', 'custom', 'lo', 'hi'],
    BAND_START = Object.fromEntries(BAND_IDS.map(id => [id, val(id)])),
    // All that each view has for itself. The sequences, the rows heard, the range, the tempo, the note map with its key,
    // the instruments and the mixer are the same in both.
    OWN_IDS = ['mode', 'style', ...new Set([...Object.keys(PLAIN), ...Object.keys(SCIENCE_REST), ...BAND_IDS])],
    MUSIC_IDS = OWN_IDS.filter(id => !(id in SCIENCE_REST)),
    only = (ids, values) => Object.fromEntries(ids.filter(id => values?.[id] != null).map(id => [id, values[id]]));
// Each view keeps its own style, listening mode, timing and effects. Both start arranged.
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
    if (soundOf(view) !== 'music' || !Object.entries(SCIENCE_REST).some(([id, rest]) => val(id) !== String(rest))) return;
    putSound(SCIENCE_REST);
    refresh()
}

function setView(name, showPanel = true) {
    const changed = view !== name;
    if (soundOf(view) !== soundOf(name)) {
        sounds[soundOf(view)] = takeSound();
        enterSound(soundOf(name))
    }
    view = name;
    document.body.dataset.view = name;
    for (const b of document.querySelectorAll('[data-view-button]')) b.setAttribute('aria-pressed', String(b.dataset.viewButton === name));
    if (!showPanel) showParts();
    if (showPanel) tab(VIEW_TABS[name].includes(page) ? page : lastPanel[name] ?? VIEW_TABS[name][0]);
    if (cols.length) changed ? refresh() : draw()
}

// Opening a section of another tab brings that tab to the front first.
const showTab = tab;
tab = function(i, scroll) {
    if (!VIEW_TABS[view].includes(i)) setView(Object.keys(VIEW_TABS).find(v => VIEW_TABS[v].includes(i)) ?? view, false);
    showTab(i, scroll)
};

// On a phone the piano gives way to the panel of the tab that is chosen.
for (const b of document.querySelectorAll('[data-view-button]')) b.onclick = () => {
    roomForPanel();
    foldPanel(false);
    setView(b.dataset.viewButton);
    // A tab opens with all its sections closed, so that everything it offers is in sight.
    foldSections();
    $('panes').scrollTop = 0
};

document.addEventListener('themechange', () => {
    paint();
    if (!cols.length) return;
    draw();
    if (page === 3) spectrum();
    if (page === 4 || page === 33) analysis();
    if (page === 8) lab()
});

// Loading an example arranges a band for the musician. The other tabs keep hearing the data itself.
const arrange = preset;
preset = function(i) {
    arrange(i);
    arrangedSound = null;
    if (soundOf(view) === 'music') return void (musicMode = val('mode'));
    // The band of a new example waits in Musician. A comparison is no band, and leaves the music alone.
    // The scientist and the statistician go on hearing the data itself.
    if (picking) sounds.music = { ...sounds.music, ...only(MUSIC_IDS, presetValues(i)), style: styles[i][0], mode: 'Arranged' };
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
// Coming back to Arranged brings them back.
let arrangedSound = null,
    modeBefore = 'Arranged';
const chooseMode = $('mode').onchange;
$('mode').onchange = () => {
    const mode = val('mode');
    if (soundOf(view) !== 'music' && bioID() < 0 && mode !== modeBefore) {
        if (modeBefore === 'Arranged') {
            arrangedSound = { ...takeSound(Object.keys(PLAIN)), mode: 'Arranged' };
            putSound(PLAIN)
        } else if (mode === 'Arranged') putSound(arrangedSound ?? { ...presetValues($('style').selectedIndex), bypass: true, mode })
    }
    chooseMode()
};
const loadRowsIntoView = load;
load = function(src, title) {
    loadRowsIntoView(src, title);
    if (soundOf(view) === 'music') sounds.science = arrangedSound = null;
    // Stops are columns of the alignment that was there before.
    else if (sounds.music) sounds.music = { ...sounds.music, stops: '' }
};
const openSharedSound = openProject;
openProject = function(x) {
    openSharedSound(x);
    const other = soundOf(view) === 'music' ? 'science' : 'music';
    if (!x.sounds?.[other]) sounds[other] = null;
    if (x.sounds?.[soundOf(view)]?.consLoud != null) return;
    // In older files both views shared most settings. Each goes to the view that shows it.
    if (soundOf(view) === 'music') sounds.science = { ...only(Object.keys(SCIENCE_REST), x.settings), ...sounds.science };
    else if (sounds.music) sounds.music = { ...only(MUSIC_IDS, x.settings), ...sounds.music };
    clearHidden()
};

const MODE_NOTES = {
    Arranged: 'Arranged: a generated band, shifted pitches and at most four sequences at once. Enjoy it, but do not read data from it. Choose Direct to hear every letter, or press Preview for a first impression.',
    Direct: 'Direct: all sequences sound together, each on the instrument you choose. Every letter plays its note from the Note map, in its own column. No band is added.',
    Consensus: 'Consensus: one note per column, for its most common letter.',
    Differences: 'Differences: only letters that differ from the reference row sound.',
    Entropy: 'Entropy: one note per column. The more mixed the letters, the higher the pitch. The overview and the Explorer do the opposite: there, high means that the rows agree.',
    'Imported SNVs': 'Imported SNVs: only the alternate bases you mapped sound.',
    Codons: 'Codons: each codon plays its amino acid, higher when it has more affinity for water, so silent mutations sound the same. Standard genetic code. A stop codon clicks. Choose the reading frame below the listening mode.',
    'Helix stability': 'Helix stability: each pair of neighbouring bases plays how strongly it holds the double helix together. Higher is stronger.'
};
$('desc').insertAdjacentHTML('afterend', '<p id="soundNote"></p>');
const refreshSound = refresh;
refresh = function() {
    // A mapping from Sound from properties is the Musician's own too.
    if (soundOf(view) === 'music') musicMode = val('mode');
    refreshSound();
    modeBefore = val('mode');
    const altered = Object.keys(PLAIN).filter(id => !(id in PLAIN_PULSE)).some(id => id === 'bypass' ? !$(id).checked : val(id) !== String(PLAIN[id]));
    $('soundNote').textContent = (MODE_NOTES[val('mode')] ?? explanations[bioID()]) + (altered ? ' Rest, timing, filter or echo settings are on and change what you hear.' : '')
};

// What every Hear button does once its settings are in place.
function hearIt() {
    silence();
    pos = A;
    refresh();
    play().catch(e => tell(e.message))
}
