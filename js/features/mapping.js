'use strict';
// Shows how well the current note map keeps similar letters close in sound.
for (const id of ['gapSound', 'unsureSound']) $(id).innerHTML = opts(['The instrument of the row']) + instrumentOptions(instruments.slice(0, -1));
const plainMapping = () => {
    for (const id of ['mapBy', 'bright', 'charge', 'rough', 'frame', 'frameStop', 'frameVoices', 'shapeLoud', 'shapePitch', 'shapeRough', 'shapeFit', 'codonUse', 'refTone', 'gapNote', 'gapLong', 'gapSound', 'gapEnds', 'unsureNote', 'unsureLong', 'unsureSound']) $(id).selectedIndex = 0;
    $('motifChords').checked = false;
    songRest();
    $('gapLoud').value = 60;
    $('unsureLoud').value = 100;
    $('shapeFar').value = 3;
    $('groups').value = SS.DEFAULT_GROUPS
};
$('fit').insertAdjacentHTML('beforebegin', fields(field('fitBy', 'Compare with', Object.keys(SS.FIT_SCHEMES)), field('fitSound', 'Distance in sound', ['Semitones', 'Note names, whatever the octave', 'Steps on the circle of fifths']), field('fitHow', 'Compare', ['By rank', 'By value']), field('fitBases', 'Compare with', Object.keys(SS.BASE_SCHEMES))));
const sizeHeard = () => val('bright') === 'Residue size';
const FIT_SOUNDS = { 'Semitones': 'pitch', 'Note names, whatever the octave': 'name', 'Steps on the circle of fifths': 'fifths' };
// What the score goes by, besides whether size is heard.
const fitOptions = () => ({ scheme: val('fitBy'), sound: FIT_SOUNDS[val('fitSound')], linear: val('fitHow') !== 'By rank' });
const noteFit = () => kind === 'Protein' ? SS.proteinFit(map, { ...fitOptions(), size: sizeHeard() }) : SS.nucleotideFit(map, val('fitBases'));

// Two decimals, and never minus zero.
const score2 = x => (Math.round(x * 100) / 100 + 0).toFixed(2);
const semitones = n => +n.toFixed(1) + (n === 1 ? ' semitone' : ' semitones');
const BASE_FIT = {
    'Transitions and transversions': (a, t) => ['Transitions (A↔G, C↔' + t + ') are the more common mutations. Here they', 'a transversion', 'transitions', 'transversions'],
    'Base pairs': (a, t) => ['A and ' + t + ' pair, and C and G. Here the two bases of a pair', 'two that do not pair', 'pairs', 'other bases'],
    'Amino and keto': (a, t) => ['A and C carry an amino group at the pairing edge, G and ' + t + ' a keto group. Here two of one group', 'two of different groups', 'one group', 'different groups']
};

function fitText() {
    const f = noteFit();
    if (!f) return '<p>Give at least four letters different notes to see a score.</p>';
    if (kind !== 'Protein') {
        const [start, other, near, apart] = BASE_FIT[val('fitBases')]('A', kind === 'RNA' ? 'U' : 'T');
        return meter(f.right + ' of ' + f.of, f.right / f.of) +
            '<p>' + start + ' sound like a smaller step than ' + other + ' in ' + f.right + ' of ' + f.of + ' comparisons. Chance is about half.</p><p>Average step: ' + semitones(f.transitions) + ' for ' + near + ', ' + semitones(f.transversions) + ' for ' + apart + '.</p>'
    }
    const how = fitOptions(),
        size = sizeHeard() && how.sound === 'pitch',
        score = (m, more) => SS.proteinFit(m, { ...how, shuffles: 0, ...more }),
        shown = f => f ? score2(f.fit) : 'NA',
        others = Object.entries(SS.NOTE_ORDERS.Protein).map(([name, order]) => [name, ...(how.sound === 'pitch' ? [false, true] : [false]).map(size => shown(score(notesFor(order), { size })))]),
        all = Object.entries(SS.FIT_SCHEMES).map(([scheme, { about }]) => [scheme === how.scheme ? '<b>' + scheme + '</b>' : scheme, shown(score(map, { scheme, size })), about]),
        // By note name six semitones are the most there can be, and so are six steps on the circle.
        far = f.far.filter(x => x.step > (how.sound === 'pitch' ? 7 : 3)).slice(0, 3),
        steps = n => how.sound === 'fifths' ? n + ' steps on the circle' : semitones(n);
    return meter(score2(f.fit), f.fit) +
        '<p>By ' + how.scheme + ', which is ' + SS.FIT_SCHEMES[how.scheme].about + ', ' + (f.p <= .05 ? 'similar amino acids sound closer than chance would make them' : 'similar amino acids sound no closer than chance would make them') + ' (p ' + (f.p <= .001 ? '≤ 0.001' : '= ' + f.p.toFixed(3)) + '). 0 is chance and 1 is perfect agreement with ' + how.scheme + '.</p>' +
        (far.length ? '<p>Similar, but far apart here: ' + far.map(x => x.pair[0] + ' and ' + x.pair[1] + ', ' + steps(x.step)).join('. ') + '.</p>' : '') +
        '<h5>This map by every scheme</h5>' + table(['Compared with', 'Score', 'What it says'], all) +
        '<h5>Other orders by ' + how.scheme + '</h5>' + table(['Order in this key and palette', ...how.sound === 'pitch' ? ['Pitch only', 'With size as brightness'] : ['Score']], others) +
        '<details><summary>How the score is calculated</summary><p>For all pairs of amino acids, the distance in sound is compared with the chosen table or distance. By rank, only the order of the pairs counts (Spearman). By value, their size counts too (Pearson). The p value comes from a Mantel test: the letters are shuffled over the same sounds 999 times. It holds for one scheme. If you try them all and keep the best, a small p is less surprising. When brightness is on, pitch and brightness count equally, which is an assumption about hearing; with note names or fifths only the note counts. Rests are left out.</p><p>The score shows that the information is in the sound. It does not show that people can hear it. That needs a listening test.</p></details>'
}

const meter = (label, share) => '<div class="fitScore"><strong>' + label + '</strong><div class="meter"><div style="width:' + pct(clamp(share, 0, 1)) + '"></div></div></div>';

function showFit() {
    for (const id of ['fitBy', 'fitSound', 'fitHow']) $(id).parentElement.hidden = kind !== 'Protein';
    $('fitBases').parentElement.hidden = kind === 'Protein';
    const unsure = Object.keys(counts).filter(x => counts[x] && SS.uncertain(x, kind)).sort(),
        many = unsure.reduce((s, x) => s + counts[x], 0);
    $('roughNote').textContent = many && profile ? 'Uncertain letters: ' + unsure.join(', ') : many ? many + ' uncertain letter' + (many > 1 ? 's' : '') + ': ' + unsure.map(x => x + ' ' + counts[x]).join(', ') : 'No uncertain letters in this sequence.';
    $('proteinSound').hidden = $('chargeSound').hidden = kind !== 'Protein' && val('mode') !== 'Codons';
    $('codonSettings').hidden = kind === 'Protein' || val('mode') !== 'Codons';
    $('orderNote').hidden = val('mapBy') === 'Alphabetical';
    $('orderNote').textContent = 'Reset notes keeps the order of letters in use, ' + val('mapBy') + '. You can choose another under Order notes by.';
    if (page !== 5) return;
    const mode = val('mode'),
        shifted = mode === 'Arranged' ? 'This describes Direct mode. Arranged moves notes to fit the chords, so the score does not hold there.' : MAP_MODES.includes(mode) ? '' : 'The current listening mode does not play this note map.' + (mode === 'Codons' ? ' Codons take their notes from the home note and the palette.' : '');
    $('fit').innerHTML = (shifted ? '<p>' + shifted + '</p>' : '') + fitText()
}
// Says which order of the letters a reset keeps.
$('remap').insertAdjacentHTML('afterend', '<p id="orderNote" class="hint" hidden></p>');
const refreshBeforeFit = refresh;
refresh = function() {
    refreshBeforeFit();
    showFit()
};
const tabBeforeFit = tab;
tab = function(i, scroll) {
    tabBeforeFit(i, scroll);
    if (cols.length) showFit()
};
