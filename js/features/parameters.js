'use strict';
// Lists every parameter that shapes the sound, and which of them the current listening mode uses.
// Shown whenever something plays, and written into session files.
const now = () => {
    const mode = val('mode'),
        bio = bioID(),
        arranged = mode === 'Arranged',
        codons = mode === 'Codons',
        letters = ['Arranged', 'Direct', 'Differences', 'Consensus', 'Sequence logo', 'Imported SNVs'].includes(mode);
    return {
        mode, bio, arranged, codons, letters,
        plain: bio < 0,
        shaped: ROW_MODES.includes(mode) && shapes.some(Boolean),
        known: ROW_MODES.includes(mode) && known.some(Boolean),
        residues: codons || letters && kind === 'Protein' && mode !== 'Imported SNVs',
        rests: num('random') > 0,
        // Strips of the mixer send to one echo and one room, which go by the settings for the whole mix.
        // The research mappings leave the strips out.
        sent: k => bio < 0 && !stripsRest() && (rows.some(r => r[k]) || arranged && PLAYERS.some((_, i) => num(bandId(k, i)))),
        drums: arranged || codons || rows.some(r => r.sound === 'Drums')
    }
};
const gapsHeard = m => ROW_MODES.includes(m.mode) && val('gapNote') !== 'Silent',
    unsureHeard = m => (m.letters || m.mode === 'Entropy') && m.mode !== 'Imported SNVs' && Object.keys(counts).some(x => SS.uncertain(x, kind));
const always = () => true,
    unit = u => v => v + ' ' + u,
    percent = v => v + '%';
// Group, control, label, how to write the value, and when it matters.
const PARAMETERS = [
    ['Timing', 'tempo', 'Tempo', unit('BPM'), m => m.plain],
    ['Timing', 'bioSpeed', 'Columns per second', null, m => !m.plain],
    ['Timing', 'meter', 'Beats per bar', null, m => m.plain],
    ['Timing', 'step', 'One column lasts', null, m => m.plain],
    ['Timing', 'swing', 'Swing', percent, always],
    ['Timing', 'human', 'Timing variation', unit('ms'), always],
    ['Timing', 'phrase', 'Phrase', unit('bars'), always],
    ['Timing', 'breath', 'Rest at phrase end', unit('columns'), always],
    ['Timing', 'drop', 'Silent bar every', v => +v ? v + ' bars' : 'Never', always],
    ['Timing', 'random', 'Chance of rest', percent, always],
    ['Timing', 'mask', 'Play on', null, always],
    ['Timing', 'custom', 'Custom pattern', null, () => val('mask') === 'Custom pattern'],
    ['Timing', 'stops', 'Manual stops', v => v || 'None', always],
    ['Timing', 'seed', 'Variation number', null, m => m.arranged || m.rests || num('human') > 0],
    ['Timing', 'sustain', 'Note length', percent, m => m.plain],
    ['Notes', 'key', 'Home note', null, m => m.letters || m.codons || themesPlay() || !m.arranged && val('refTone') !== 'Nothing'],
    ['Notes', 'refTone', 'Reference tone', null, m => !m.arranged],
    ['Notes', 'codonUse', 'Codon usage', null, m => m.codons],
    ['Notes', 'scale', 'Pitch palette', null, m => m.letters || m.codons || themesPlay()],
    ['Notes', 'mapBy', 'Order notes by', null, m => m.letters],
    ['Notes', 'gapNote', 'A gap plays', null, m => ROW_MODES.includes(m.mode)],
    ['Notes', 'gapLong', 'Length of a gap', null, m => gapsHeard(m)],
    ['Notes', 'gapSound', 'Instrument of gaps', null, m => gapsHeard(m)],
    ['Notes', 'gapLoud', 'Loudness of gaps', percent, m => gapsHeard(m)],
    ['Notes', 'gapEnds', 'Gaps at the ends of a row', null, m => gapsHeard(m)],
    ['Notes', 'bright', 'Brightness follows', null, m => m.residues],
    ['Notes', 'charge', 'Charged residues', null, m => m.residues],
    ['Notes', 'unsureNote', 'Uncertain letters play', null, m => unsureHeard(m)],
    ['Notes', 'unsureLong', 'Length of uncertain letters', null, m => unsureHeard(m)],
    ['Notes', 'unsureSound', 'Instrument of uncertain letters', null, m => unsureHeard(m)],
    ['Notes', 'unsureLoud', 'Loudness of uncertain letters', percent, m => unsureHeard(m)],
    ['Notes', 'rough', 'Tone of uncertain letters', null, m => (m.letters && m.mode !== 'Imported SNVs' || m.bio >= 0 && m.bio !== 3) && Object.keys(counts).some(x => SS.uncertain(x, kind))],
    ['Notes', 'shapeLoud', 'Loudness follows', null, m => m.shaped],
    ['Notes', 'shapeRough', 'Roughness follows', null, m => m.shaped],
    ['Notes', 'shapeFar', 'Full effect at', unit('Å'), m => m.shaped && [val('shapeLoud'), val('shapeRough')].includes(SHAPE_KINDS[2])],
    ['Notes', 'shapeFit', 'Structure positions', null, m => m.shaped && [val('shapeLoud'), val('shapeRough')].includes(SHAPE_KINDS[2])],
    ['Notes', 'domainLoud', 'Letters in domains', null, m => m.known],
    ['Notes', 'effectRough', 'Roughness from predictions', null, m => m.known && known[knownRow()].effects],
    ['Filters and effects', 'markAt', 'Bell rings at', null, () => known.some(Boolean)],
    ['Notes', 'frame', 'Codon reading frame', null, m => m.codons],
    ['Notes', 'frameStop', 'After a stop codon', null, m => m.codons],
    ['Notes', 'frameVoices', 'Instruments of the frames', null, m => m.codons],
    ['Notes', 'shapePitch', 'Pitch of structures', null, m => m.shaped],
    ['Notes', 'foldRhythm', 'Rhythm of the fold', null, m => m.known],
    ['Notes', 'logoPlay', 'Letters of the logo', null, m => m.mode === 'Sequence logo'],
    ['Notes', 'logoClear', 'Rough where the rows differ', () => $('logoClear').checked ? 'On' : 'Off', m => m.mode === 'Sequence logo'],
    ['Notes', 'logoFew', 'Logo corrected for few rows', () => $('logoFew').checked ? 'On' : 'Off', m => m.mode === 'Sequence logo'],
    ['Notes', 'consLoud', 'Loudness of columns', null, m => ROW_MODES.includes(m.mode) && (profile || rows.length > 1)],
    ['Notes', 'oct', 'Overall pitch', unit('octaves'), m => m.plain],
    ['Notes', 'polarity', 'Pitch direction', null, m => !m.plain],
    ['Notes', 'stretch', 'Pitch spacing', percent, m => !m.plain],
    ['Notes', 'bioTone', 'Mapping tone', null, m => !m.plain && (m.bio !== 2 || Object.keys(counts).some(x => SS.uncertain(x, kind)))],
    ['Notes', 'groups', 'Letter groups', null, m => m.bio === 1 || m.bio === 2],
    ['Notes', 'gapRule', 'Gap rule', null, m => m.bio === 3],
    ['Band', 'beat', 'Rhythm', null, m => m.arranged],
    ['Band', 'prog', 'Chord journey', null, m => m.arranged],
    ['Band', 'motifChords', 'Motifs choose the chords', () => $('motifChords').checked ? 'On' : 'Off', m => m.arranged],
    ['Motif melodies', 'themePlay', 'Motifs play their melodies', () => $('themePlay').checked ? 'On' : 'Off', always],
    ['Motif melodies', 'themeText', 'Motifs', () => !themeAsked ? 'None' : themesNow().motifs.map(m => m.name).join(', ') || 'Not read', () => themesPlay()],
    ['Motif melodies', 'themeSound', 'Instrument of the motifs', null, () => themesPlay()],
    ['Motif melodies', 'themeWhere', 'Motifs searched in', null, () => themesPlay()],
    ['Motif melodies', 'themeBoth', 'Motifs on both strands', () => $('themeBoth').checked ? 'On' : 'Off', () => themesPlay() && kind !== 'Protein'],
    ['Band', 'ownChords', 'Your own chords', null, m => m.arranged && val('prog') === OWN_CHORDS],
    ['Band', 'arp', 'Arpeggio', null, m => m.arranged],
    ...[['arpRate', 'One step of the arpeggio', null], ['arpOct', 'Octaves of the arpeggio', null], ['arpLong', 'Length of a step', percent], ['arpUnder', 'Struck chords too', () => $('arpUnder').checked ? 'On' : 'Off']].map(([id, label, write]) => ['Band', id, label, write, m => m.arranged && val('arp') !== 'Off']),
    ['Band', 'arpOwn', 'Steps of the arpeggio', null, m => m.arranged && val('arp') === 'Your own steps'],
    ['Band', 'form', 'Band entrance', null, m => m.arranged],
    ['Band', 'songOn', 'Song form', () => $('songOn').checked ? 'On' : 'Off', m => m.arranged],
    ['Band', 'songText', 'Sections', null, m => m.arranged && $('songOn').checked],
    ...SS.SONG_PARTS.flatMap((k, i) => [['songWho' + i, 'players', null], ['songLoud' + i, 'loudness', null], ['songChords' + i, 'chords', null]].map(([id, what, write]) => ['Band', id, k + ', ' + what, write, m => m.arranged && $('songOn').checked && (what !== 'chords' || val(id) !== '')])),
    ['Band', 'density', 'Row activity', percent, m => m.arranged],
    ['Band', 'back0', 'Chord level', null, m => m.arranged],
    ['Band', 'sound0', 'Chord sound', null, m => m.arranged],
    ['Band', 'back1', 'Bass level', null, m => m.arranged],
    ['Band', 'sound1', 'Bass sound', null, m => m.arranged],
    ['Band', 'back2', 'Drum level', null, m => m.arranged],
    ['Band', 'sound2', 'Drum sound', null, m => m.drums],
    ['Filters and effects', 'rare', 'Minimum abundance', percent, m => m.plain],
    ['Filters and effects', 'common', 'Maximum abundance', percent, m => m.plain],
    ['Filters and effects', 'site', 'Column selection', null, always],
    ['Filters and effects', 'lcMode', 'Low complexity', null, always],
    ['Filters and effects', 'win', 'Low complexity window', unit('residues'), () => val('lcMode') !== 'Highlight'],
    ['Filters and effects', 'threshold', 'Low complexity cutoff', unit('bits'), () => val('lcMode') !== 'Highlight'],
    ['Filters and effects', 'accent', 'SNV bell level', null, always],
    ['Filters and effects', 'fxReverb', 'Reverb', percent, always],
    ['Filters and effects', 'fxRoom', 'Reverb space', null, m => num('fxReverb') > 0 || m.sent('reverb')],
    ['Filters and effects', 'fxEcho', 'Echo', percent, always],
    ['Filters and effects', 'fxEchoTime', 'Echo every', null, m => num('fxEcho') > 0 || m.sent('echo')],
    ['Filters and effects', 'fxRepeats', 'Echo repeats', percent, m => num('fxEcho') > 0 || m.sent('echo')],
    ['Filters and effects', 'fxChorus', 'Chorus', percent, always],
    ['Filters and effects', 'fxDrive', 'Warmth', percent, always],
    ['Filters and effects', 'fxBass', 'Bass', unit('dB'), always],
    ['Filters and effects', 'fxTreble', 'Treble', unit('dB'), always],
    ['Filters and effects', 'fadeIn', 'Fade in', unit('s'), always],
    ['Filters and effects', 'fadeOut', 'Fade out', unit('s'), always],
    ['Filters and effects', 'bypass', 'Audio filter', () => $('bypass').checked ? 'Off' : 'On', always],
    ['Filters and effects', 'lo', 'Lower limit', unit('Hz'), () => !$('bypass').checked],
    ['Filters and effects', 'hi', 'Upper limit', unit('Hz'), () => !$('bypass').checked],
    ['Filters and effects', 'volume', 'Volume', percent, always],
    // The band strips of the mixing desk, where they are not at rest.
    ...PLAYERS.flatMap((name, i) => ['high', 'low', 'echo', 'reverb', 'pan', 'mute', 'solo'].map(k => {
        const id = bandId(k, i), switched = ['mute', 'solo'].includes(k);
        return ['Band', id, name + ' ' + k, switched ? () => 'On' : v => stripText(k, +v), m => m.arranged && (switched ? $(id).checked : num(id) !== BAND_REST[id])]
    }))
].map(([group, id, label, write, uses]) => ({ group, id, label, write: write ?? (v => v), uses }));

// A share link carries the sound of the view that is not in front too, as far as it differs from what that view starts with.
function otherSound() {
    const s = sounds[soundOf(view) === 'music' ? 'science' : 'music'];
    if (!s) return;
    const style = styles[styleNumber(s.style)][0],
        mode = s.mode ?? (soundOf(view) === 'music' ? 'Direct' : 'Arranged'),
        usual = usualSound(mode, styleNumber(style)),
        own = Object.fromEntries(Object.entries(only(OWN_IDS, s)).map(([id, x]) => [id, TRAVEL[id]?.(String(x)) ?? x]).filter(([id, x]) => String(x) !== String(usual[id])));
    return soundOf(view) !== 'music' && mode === 'Arranged' && style === val('style') && !Object.keys(own).length ? undefined : { ...own, style, mode }
}
// Only what the page knows. Values that do not fit are left out when the view is opened.
function safeOther(o) {
    return Object.fromEntries(Object.entries(only(OWN_IDS, o)).filter(([id, x]) => ['string', 'number', 'boolean'].includes(typeof x) && (!PATTERNS[id] || PATTERNS[id].test(x))))
}
const collectView = collectState;
collectState = function() {
    const o = otherSound();
    return { ...collectView(), ...o ? { o } : {} }
};
const applyView = applyState;
applyState = function(state) {
    if (!applyView(state)) return false;
    arrangedSound = {};
    // The view that is not in front leaves out what equals its style too, and older links mean the style of their time.
    const o = state.o ?? {},
        was = [2, 3].includes(state.v) && (o.mode ?? (soundOf(view) === 'music' ? 'Direct' : 'Arranged')) === 'Arranged' ? only(OWN_IDS, FORMER[o.style ?? state.style]) : {};
    // Older links from the musician view may name settings that only the scientist view shows, so they go there.
    if (soundOf(view) === 'music') sounds.science = safeOther({ ...only(SCIENCE_ONLY, state.c), ...was, ...o });
    else sounds.music = safeOther({ ...was, ...o });
    clearHidden();
    return true
};

const valueOf = p => String(p.write(val(p.id)));
const unusedParameters = () => {
    const m = now();
    return PARAMETERS.filter(p => !p.uses(m) && !(p.id in BAND_REST))
};

function rowText(r) {
    return r.sound + (r.octave ? ', octave ' + (r.octave > 0 ? '+' : '') + r.octave : '') + (val('mode') === 'Arranged' ? ', ' + r.role : '') + ', level ' + r.level + ', pan ' + r.pan + Object.keys(TONE).filter(k => !stripsRest() && r[k]).map(k => ', ' + k + ' ' + stripText(k, r[k])).join('')
}

// { group: { label: value } } for everything the current sound depends on.
function usedParameters() {
    const m = now(),
        used = {
            Sequence: {
                Name: label,
                Alphabet: kind,
                ...profile ? { Source: profile.format + (profile.sites ? ', ' + profile.sites.toLocaleString('en') + ' sites' : '') } : { Sequences: String(rows.length) },
                Columns: A + 1 + ' to ' + (B + 1) + ' of ' + L,
                'Reference row': rows[num('ref')]?.name ?? ''
            },
            Listening: { Mode: m.mode, ...m.arranged ? { Style: val('style') } : {}, Notes: events().length.toLocaleString('en'), ...editedNotes() ? { 'Edited notes': editedNotes() } : {}, Length: (plan.length * timing().dt).toFixed(1) + ' s' }
        };
    for (const p of PARAMETERS)
        if (p.uses(m)) (used[p.group] ??= {})[p.label] = valueOf(p);
    if (['Direct', 'Differences'].includes(m.mode)) for (const [use, name] of Object.entries(OWN_USES))
        if (use !== 'Color' && ownChosen(use)) (used.Notes ??= {})[name + ' from your values'] = ownChosen(use).name + ', ' + val('ownTurn').toLowerCase() + (ownWide() > 1 ? ', mean over ' + ownWide() + ' columns' : '');
    if (m.mode === 'Entropy' && Object.keys(lengths).length) (used.Notes ??= {})['Length of letters'] = Object.entries(lengths).map(([x, n]) => x + ' ×' + n).join(', ');
    if (m.letters) (used.Notes ??= {})['Note map'] = Object.entries(map).map(([x, n]) => x + ' ' + (n < 0 ? 'rest' : pitch(n)) + (lengths[x] ? ' ×' + lengths[x] : '')).join(', ');
    // Mappings I to IV play one line and leave the mixer out. Column modes use the first row that sounds.
    if (m.plain || m.bio === 4) {
        let heard = rows.filter(r => isHeard(r));
        if (LINES.includes(m.mode)) heard = heard.slice(0, 1);
        used.Instruments = Object.fromEntries(rows.map((r, i) => [i + 1 + ' ' + r.name, heard.includes(r) ? m.plain ? rowText(r) : 'Sounding' : 'Silent']))
    }
    return used
}

const list = entries => '<dl>' + Object.entries(entries).map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>').join('') + '</dl>';

function renderUsed() {
    const idle = unusedParameters();
    $('usedNow').textContent = label + ', columns ' + (A + 1) + ' to ' + (B + 1) + ', reference ' + rows[num('ref')].name;
    $('usedBody').innerHTML = Object.entries(usedParameters()).map(([group, entries]) => '<h3>' + group + '</h3>' + list(entries)).join('') +
        '<h3>Set, but not used in this mode</h3>' + list(Object.fromEntries(idle.map(p => [p.label, valueOf(p)])))
}

function showUsed() {
    $('used').hidden = false;
    renderUsed()
}
const playThenShow = play;
play = async function() {
    if (plan.length) showUsed();
    await playThenShow()
};
const auditionThenShow = audition;
audition = async function(x) {
    await auditionThenShow(x);
    if (map[x] < 0) return;
    $('used').hidden = false;
    $('usedNow').textContent = 'Single note';
    $('usedBody').innerHTML = list({ Letter: x, Pitch: pitch(map[x]) + ', ' + hz(map[x]).toFixed(1) + ' Hz', Instrument: 'Piano', Length: +heardLength(x).toFixed(2) + ' s', 'Brightness follows': val('bright') })
};
deskChanged = () => {
    if (!$('used').hidden) renderUsed()
};
const refreshThenList = refresh;
// The list is there as soon as there is something to play, so the page does not move when play begins.
refresh = function() {
    refreshThenList();
    if (plan.length) showUsed()
};
// Every parameter in use, and those set but not used, as a table or for a script.
function usedTable() {
    const out = [];
    for (const [group, entries] of Object.entries(usedParameters())) for (const [k, v] of Object.entries(entries)) out.push([group, k, String(v)]);
    for (const p of unusedParameters()) out.push(['Set, but not used in this mode', p.label, String(valueOf(p))]);
    return out
}
// The algorithms that make the sound of the present mode.
const soundAlgorithms = () => {
    const m = now();
    return ['notes', ...m.arranged ? ['arrangement', ...$('motifChords').checked ? ['chords'] : []] : [], ...themesPlay() ? ['themes'] : [], ...m.plain ? [] : ['properties'], ...m.mode === 'Sequence logo' ? ['logo'] : [], 'sound']
};
$('usedCsv').onclick = () => csv('nucleotune-parameters', ['Group', 'Parameter', 'Value'], [...usedTable(),
    ['Made with', 'Release version', SS.BUILD.version], ['Made with', 'Build date', SS.buildDay()], ...Object.entries(SS.algorithmVersions(soundAlgorithms())).map(([name, n]) => ['Made with', name + ', algorithm version', n])]);
$('usedJson').onclick = () => {
    const out = { sequences: label, mode: val('mode'), build: SS.buildRecord(soundAlgorithms()) };
    for (const [group, k, v] of usedTable()) (out[group] ??= {})[k] = v;
    download('nucleotune-parameters.json', JSON.stringify(out, null, 2), 'application/json')
};
// The panel sits in the bar at the bottom. The page keeps that much room free, so nothing is hidden behind it.
if (globalThis.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty('--bar', $('bar').offsetHeight + 'px')).observe($('bar'));
