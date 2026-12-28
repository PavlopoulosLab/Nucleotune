'use strict';
// How far what you hear follows the note map. Arranged moves notes into the chords, so most of them land elsewhere.
const MAP_MODES = ['Arranged', 'Direct', 'Differences', 'Consensus', 'Sequence logo', 'Imported SNVs'],
    share100 = x => Math.round(x * 100) + '%';
// null where the letters do not come from the map at all.
function mappingShare() {
    if (!rows.length || !MAP_MODES.includes(val('mode'))) return null;
    const oct = 12 * num('oct'),
        all = val('mode') === 'Consensus',
        heardNow = heardRows(),
        variants = val('mode') === 'Imported SNVs',
        logo = val('mode') === 'Sequence logo',
        // These modes play one line for all rows, with the first row that is heard.
        line = all || variants || logo,
        // The alternate bases of a column, spelled as the sequences are.
        changes = c => c.v.map(x => kind === 'RNA' ? x.a.replace('T', 'U') : x.a.replace('U', 'T')),
        mine = line ? e => e.src === val('mode') : e => /^Row \d+$/.test(e.src),
        inLogo = i => logoColumnNotes(i).map(x => x.letter),
        lettersAt = e => logo ? inLogo(e.i) : variants ? changes(cols[e.i]) : [all ? cols[e.i].top : rows[+e.src.slice(4) - 1].seq[e.i]],
        shiftOf = e => oct + 12 * (line ? rows[heardNow[0]]?.octave ?? 0 : rows[+e.src.slice(4) - 1].octave);
    let heard = 0,
        exact = 0,
        sameName = 0;
    for (const e of events()) {
        if (e.sound === 'Drums' || e.hand || !mine(e)) continue;
        // A column with several variants plays them all, so a note may be any of them.
        const want = lettersAt(e).map(x => map[x]).filter(p => p >= 0);
        if (!want.length) continue;
        heard++;
        if (want.some(p => e.p === p + shiftOf(e))) exact++;
        if (want.some(p => (e.p - p) % 12 === 0)) sameName++
    }
    // Every letter that could have sounded, whether it did or not.
    let of = 0;
    for (let i = A; i <= B; i++)
        if (line) of += (logo ? inLogo(i) : all ? [cols[i].top] : changes(cols[i])).filter(x => map[x] >= 0).length;
        else
            for (const j of heardNow)
                if (rows[j].sound !== 'Drums' && map[rows[j].seq[i]] >= 0) of++;
    return { heard, of: Math.max(of, heard), exact, sameName }
}
function showFollow() {
    const s = mappingShare();
    $('mapFollow').textContent = !s ? 'This listening mode does not play the note map letter by letter, so there is nothing to compare.' :
        !s.heard ? 'No letter sounds as a note with these settings, so there is nothing to compare with the note map.' :
        s.heard + ' of ' + s.of + ' letters sound. ' + share100(s.exact / s.heard) + ' of them keep the exact note from the map, ' + share100(s.sameName / s.heard) + ' its note name in some octave.' +
        (val('mode') === 'Arranged' ? ' Arranged fits every note to the chord of the bar, so what you hear is mostly not the mapped note. Direct keeps the map.' : '')
}
$('soundNote').insertAdjacentHTML('afterend', '<p id="mapFollow" class="hint"></p>');
const refreshBeforeFollow = refresh;
refresh = function() {
    refreshBeforeFollow();
    showFollow()
};
