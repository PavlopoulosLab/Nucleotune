'use strict';
// Values of your own, such as measurements or predictions: each column of a table can be heard as pitch, loudness, length,
// instrument, place, roughness, and seen as color, apart from one another.
const OWN_USES = { Pitch: 'Pitch', Loud: 'Volume', Long: 'Duration', Voice: 'Instrument', Pan: 'Left to right', Rough: 'Roughness', Color: 'Color of the letters' },
    OWN_MOST = 40,
    // Low, middle and high values.
    OWN_VOICES = ['Cello', 'Clarinet', 'Flute'],
    OWN_INK = '#0f766e';
$('p37').innerHTML = card('Add a table', '<p>Open a CSV or TSV file, or paste cells from a spreadsheet. The first column is the position from 1, and every other column holds values such as disorder scores, mutation effects or measurements.</p><div class="fields"><label>Positions count<select id="ownFor"></select></label></div><div class="row compact"><label class="file">Open a table<input class="vh" type="file" id="ownFile" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"></label>' + button('ownTemplate', 'Empty table for these sequences') + '</div><details class="fold"><summary>Paste values</summary><label>Table<textarea id="ownText" rows="5" spellcheck="false" placeholder="position,score&#10;1,0.42&#10;2,0.57"></textarea></label><div class="row compact">' + button('ownAdd', 'Add these values') + '</div></details><p id="ownNote" class="hint" role="status"></p>') +
    '<div id="ownUse" hidden>' + card('Hear and see them', '<p>Choose what each value controls. They work together, in Direct and Differences.</p><div class="fields">' + Object.entries(OWN_USES).map(([id, name]) => '<label>' + name + '<select id="own' + id + '"></select></label>').join('') +
        '<label>Direction<select id="ownTurn">' + opts(['High values high', 'High values low']) + '</select></label><label>Mean over columns<input id="ownWindow" type="number" min="1" max="51" step="2" value="1"></label></div><p id="ownHow" class="hint"></p>') + card('Your values', '<div id="ownTracks"></div>') + '</div>';

// { name, row, values }: a value or null for each column. `row` is -1 where the values belong to all rows.
let ownTracks = [],
    // Goes up whenever the values or their use change, so that pictures kept for speed are drawn anew.
    ownTimes = 0,
    ownMemoFor = '',
    ownScaled = {};
const ownChosen = use => ownTracks[val('own' + use) === '' ? -1 : num('own' + use)],
    ownWide = () => clamp(Math.round(num('ownWindow')) || 1, 1, 51),
    ownColorKey = () => ownChosen('Color') ? [val('ownColor'), val('ownTurn'), ownWide(), ownTimes].join() : '';
// The values of a track from 0 to 1, after the mean over a window.
function ownShares(track) {
    const key = ownWide() + val('ownTurn');
    if (ownMemoFor !== key) {
        ownScaled = new Map;
        ownMemoFor = key
    }
    if (!ownScaled.has(track)) {
        const values = SS.slide(track.values, ownWide()),
            known = values.filter(v => v !== null),
            low = known.reduce((a, v) => Math.min(a, v), Infinity),
            high = known.reduce((a, v) => Math.max(a, v), -Infinity),
            turned = val('ownTurn') === 'High values low';
        ownScaled.set(track, values.map(v => {
            if (v === null) return null;
            const share = high > low ? (v - low) / (high - low) : .5;
            return turned ? 1 - share : share
        }))
    }
    return ownScaled.get(track)
}
// The share of the value that controls `use` for row j in column i, or null.
function ownShare(use, j, i) {
    const track = ownChosen(use);
    return track && (track.row < 0 || track.row === j) ? ownShares(track)[i] ?? null : null
}
ownValues = (j, i) => {
    if (!ownTracks.length) return null;
    const get = (use, f) => {
        const share = ownShare(use, j, i);
        return share === null ? undefined : f(share)
    };
    return {
        pitch: get('Pitch', x => fitKey(Math.round(48 + 36 * x))),
        loud: get('Loud', x => QUIETEST + (1 - QUIETEST) * x),
        long: get('Long', x => .35 + 1.65 * x),
        sound: get('Voice', x => OWN_VOICES[Math.min(2, Math.floor(x * 3))]),
        pan: get('Pan', x => 2 * x - 1),
        rough: get('Rough', x => x < .05 ? 0 : x)
    }
};
// The color of a letter by its value, or undefined where no values color this row.
function ownPaint(j, i, paper) {
    const track = ownChosen('Color');
    if (!track || track.row >= 0 && track.row !== j) return;
    const share = ownShares(track)[i];
    return share === null ? null : SS.mix(OWN_INK, .08 + .92 * share, paper)
}

function fillOwn() {
    const places = [['-1', 'Columns of the alignment'], ...rows.map((r, j) => [String(j), 'Letters of ' + (j + 1) + ' ' + clip(r.name)])],
        fill = (box, list) => {
            const had = box.value;
            box.replaceChildren(...list.map(([v, name]) => new Option(name, v)));
            box.value = list.some(([v]) => v === had) ? had : list[0][0]
        };
    fill($('ownFor'), places);
    for (const use of Object.keys(OWN_USES)) fill($('own' + use), [['', 'Not used'], ...ownTracks.map((t, k) => [String(k), t.name])]);
    $('ownUse').hidden = !ownTracks.length;
    $('ownTracks').innerHTML = ownTracks.map((t, k) => {
        const known = t.values.filter(v => v !== null),
            low = known.reduce((a, v) => Math.min(a, v), Infinity),
            high = known.reduce((a, v) => Math.max(a, v), -Infinity),
            y = v => high > low ? 34 - 30 * (v - low) / (high - low) : 19,
            // At most 300 points, each the mean of its columns.
            step = Math.max(1, Math.ceil(L / 300));
        let line = '',
            on = false;
        for (let i = 0; i < L; i += step) {
            const here = t.values.slice(i, i + step).filter(v => v !== null);
            if (!here.length) on = false;
            else {
                line += (on ? 'L' : 'M') + (i / L * 300).toFixed(1) + ' ' + y(here.reduce((a, v) => a + v, 0) / here.length).toFixed(1) + (on ? '' : 'h1');
                on = true
            }
        }
        return '<div class="ownTrack"><div class="row compact"><b>' + esc(t.name) + '</b><span class="hint">' + (t.row < 0 ? 'All rows' : 'Row ' + (t.row + 1)) + ', ' + known.length + ' values from ' + +low.toPrecision(4) + ' to ' + +high.toPrecision(4) + '</span><button ' + act('dropValues', k) + ' aria-label="Remove ' + esc(t.name) + '">Remove</button></div><svg viewBox="0 0 300 38" preserveAspectRatio="none" aria-hidden="true"><path d="' + line + '"></path></svg></div>'
    }).join('')
}
const ownFresh = () => {
    ownTimes++;
    ownMemoFor = '';
    fillOwn()
};
KEPT.ownTracks = {
    label: 'Your own values',
    get: () => ownTracks,
    set: (x, settings) => {
        // The menus list the values, so a choice can be made only once they are there.
        const wanted = Object.fromEntries(Object.keys(OWN_USES).map(use => [use, String(settings['own' + use] ?? '')]));
        ownTracks = (Array.isArray(x) ? x : []).filter(t => typeof t?.name === 'string' && Array.isArray(t.values)).slice(0, OWN_MOST).map(t => ({
            name: t.name.slice(0, 60),
            row: Number.isInteger(t.row) && t.row >= 0 && t.row < rows.length ? t.row : -1,
            values: Array.from({ length: L }, (_, i) => Number.isFinite(t.values[i]) ? t.values[i] : null)
        }));
        ownFresh();
        for (const [use, k] of Object.entries(wanted)) if (k !== '' && within(+k, ownTracks)) $('own' + use).value = k
    },
    clear: () => {
        ownTracks = [];
        $('ownNote').textContent = '';
        for (const use of Object.keys(OWN_USES)) $('own' + use).value = ''
    }
};

async function addValues(text, from = '') {
    const say = s => {
        $('ownNote').textContent = s;
        tell(s)
    };
    try {
        const { tracks: read, skipped } = SS.readValues(text),
            row = num('ownFor'),
            placed = read.map(t => ({ name: t.name, ...SS.placeValues(t, L, row < 0 ? undefined : rows[row].seq) })),
            useful = placed.filter(t => t.values.some(v => v !== null)),
            outside = placed.reduce((a, t) => a + t.outside, 0),
            inside = placed.reduce((a, t) => a + t.values.filter(v => v !== null).length, 0),
            room = OWN_MOST - ownTracks.length;
        if (!useful.length) return say('No position in this table lies in ' + (row < 0 ? 'the alignment' : 'that row') + '.');
        if (room < 1) return say('There are ' + OWN_MOST + ' sets of values already. Remove some first.');
        const where = row < 0 ? 'the columns of the alignment' : shortName(row);
        if (outside > inside) {
            $('ownNote').textContent = 'These values do not fit ' + where + '.';
            return refused('These values do', outside + ' of ' + (outside + inside) + ' are at positions that ' + where + (row < 0 ? ' do not have.' : ' does not have.'))
        }
        if (from && await adding('the values in ' + from.slice(0, 60), 'They go to ' + where + ', by the position.', () => true) === false) return void ($('ownNote').textContent = 'No values added.');
        ownTracks = [...ownTracks, ...useful.slice(0, room).map(({ name, values }) => ({ name, row, values }))];
        ownFresh();
        refresh();
        say([(from ? from.slice(0, 60) + ': ' : '') + Math.min(room, useful.length) + (useful.length === 1 ? ' set' : ' sets') + ' of values added.',
            outside && outside + (outside === 1 ? ' value lies' : ' values lie') + ' outside.',
            skipped && skipped + (skipped === 1 ? ' line' : ' lines') + ' without a position left out.',
            useful.length > room && 'The others did not fit.', 'Choose below what they control.'].filter(Boolean).join(' '))
    } catch (e) {
        $('ownNote').textContent = e.message + '.';
        from ? failedFile(from, e.message) : tell(e.message + '.')
    }
}
$('ownFile').onchange = async function() {
    const file = this.files[0],
        asked = rows;
    this.value = '';
    if (!file) return;
    try {
        const read = await fileFor('ownFile', file);
        if (read && rows === asked) return await addValues(read.text, file.name)
    } catch {
        unread()
    }
};
$('ownAdd').onclick = () => addValues(val('ownText'));
$('ownTemplate').onclick = () => {
    const row = num('ownFor'),
        list = row < 0 ? cols.map((c, i) => [i + 1, c.ref, '']) : [...rows[row].seq].filter(x => !gap(x)).map((x, i) => [i + 1, x, '']);
    csv('own-values', ['position', 'letter', 'my_value'], list)
};
ACTIONS.dropValues = k => {
    const keep = Object.fromEntries(Object.keys(OWN_USES).map(use => [use, val('own' + use) === '' ? -1 : num('own' + use)]));
    ownTracks = ownTracks.filter((_, i) => i !== k);
    ownFresh();
    for (const [use, was] of Object.entries(keep)) $('own' + use).value = was < 0 || was === k ? '' : String(was - (was > k));
    refresh()
};

let ownRowsFor = null;
const refreshBeforeValues = refresh;
refresh = function() {
    if (ownRowsFor !== rows) {
        ownRowsFor = rows;
        ownFresh()
    }
    refreshBeforeValues();
    const used = Object.keys(OWN_USES).some(use => ownChosen(use)),
        heard = Object.keys(OWN_USES).some(use => use !== 'Color' && ownChosen(use));
    $('ownHow').textContent = (heard && val('mode') !== 'Direct' && val('mode') !== 'Differences' ? 'To hear them, set Listening mode to Direct or Differences. ' : '') + (used ? 'The lowest value stands at one end and the highest at the other. ' : '') + (ownChosen('Voice') ? 'Low, middle and high values: ' + OWN_VOICES.join(', ').toLowerCase() + '.' : '')
};
