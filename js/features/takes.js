'use strict';
// Recordings on tracks: every recording goes on a track of its own, or on one that is there, and each track has an
// instrument, a level, a place from left to right, Mute and Solo.
$('p36').innerHTML = card('', '<p>Press Piano in the play bar, then Record what I play. Each recording gets a track of its own, up to ' + TRACKS_MOST + ', and the tracks before it play along while you record. To add notes to a track, choose it under Record on.</p>' +
    '<p id="takeNone" class="hint">Nothing is recorded yet.</p><div id="takeList" class="strips"></div>');
$('takeClear').insertAdjacentHTML('afterend', '<label>Record on <select id="takeTrack"><option value="new">A new track</option></select></label>');
let recordingOn = 0;
const tracksUsed = () => [...new Set(take.map(n => n.track ?? 0))].sort((a, b) => a - b),
    trackForNew = () => {
        const used = tracksUsed(),
            free = Array.from({ length: TRACKS_MOST }, (_, k) => k).find(k => !used.includes(k));
        return val('takeTrack') === 'new' ? free ?? TRACKS_MOST - 1 : +val('takeTrack')
    };
// Settings from a file, with what is damaged at rest.
const safeTracks = list => (Array.isArray(list) ? list : []).slice(0, TRACKS_MOST).map(t => ({
    ...instruments.includes(t?.sound) && t.sound !== 'Drums' ? { sound: t.sound } : {},
    level: Number.isFinite(t?.level) ? clamp(t.level, 0, 100) : 100,
    pan: Number.isFinite(t?.pan) ? clamp(t.pan, -100, 100) : 0,
    mute: t?.mute === true,
    solo: t?.solo === true
}));
KEPT.takeTracks = {
    label: 'Your part',
    get: () => takeTracks,
    set: x => takeTracks = safeTracks(x),
    clear: () => takeTracks = []
};
function setTrack(track, key, value) {
    takeTracks = safeTracks(Array.from({ length: Math.max(takeTracks.length, track + 1) }, (_, k) => ({ ...takeTracks[k], ...k === track ? { [key]: value } : {} })));
    refresh()
}
ACTIONS.dropTrack = track => {
    take = take.filter(n => (n.track ?? 0) !== track);
    takeTracks = takeTracks.map((t, k) => k === track ? { ...TRACK_REST } : t);
    if (chosen?.kind === 'take') chosen = null;
    $('takeStatus').textContent = 'Track ' + (track + 1) + ' was deleted. Undo brings it back.';
    refresh()
};
document.addEventListener('change', e => {
    const place = e.target.dataset?.track;
    if (!place) return;
    const [track, key] = place.split(' ');
    // The tracks of a tune that is turned into letters have boxes too.
    if (!key) return;
    setTrack(+track, key, e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value)
});

let tracksShown = '';
function showTracks() {
    const used = tracksUsed(),
        counts = used.map(k => take.filter(n => (n.track ?? 0) === k).length),
        list = used.join() + '|' + counts.join();
    $('takeNone').hidden = used.length > 0;
    // The controls stay the same ones while only their values change, so that the keyboard keeps its place.
    if (list !== tracksShown) {
        tracksShown = list;
        const on = val('takeTrack');
        $('takeTrack').innerHTML = '<option value="new">A new track</option>' + used.map(k => '<option value="' + k + '">Track ' + (k + 1) + '</option>').join('');
        $('takeTrack').value = used.includes(+on) && on !== 'new' ? on : 'new';
        $('takeList').innerHTML = used.map((k, j) => {
            const at = (key, name) => 'data-track="' + k + ' ' + key + '" aria-label="' + name + ', track ' + (k + 1) + '"';
            return '<div class="strip" role="group" aria-label="Track ' + (k + 1) + '"><h5>Track ' + (k + 1) + ' · ' + counts[j] + (counts[j] === 1 ? ' note' : ' notes') + '</h5>' +
                '<label class="pick"><span>Sound</span><select ' + at('sound', 'Sound') + '><option>As recorded</option>' + instrumentOptions(instruments.slice(0, -1)) + '</select></label>' +
                '<label class="knob"><span>Level</span><input type="range" min="0" max="100" ' + at('level', 'Level') + '></label><label class="knob"><span>Pan</span><input type="range" min="-100" max="100" ' + at('pan', 'Pan') + '></label>' +
                '<div class="pushes"><label class="push-key mute"><input type="checkbox" ' + at('mute', 'Mute') + '><span>Mute</span></label><label class="push-key solo"><input type="checkbox" ' + at('solo', 'Solo') + '><span>Solo</span></label></div>' +
                '<button ' + act('dropTrack', k) + ' aria-label="Delete track ' + (k + 1) + '">Delete</button></div>'
        }).join('')
    }
    for (const e of $('takeList').querySelectorAll('[data-track]')) {
        const [k, key] = e.dataset.track.split(' '),
            value = (takeTracks[k] ?? TRACK_REST)[key];
        if (e.type === 'checkbox') e.checked = value;
        else e.value = value ?? 'As recorded'
    }
}
const refreshBeforeTracks = refresh;
refresh = function() {
    refreshBeforeTracks();
    showTracks()
};
