'use strict';
// Under the alignment: conservation, consensus and occupancy, column by column. Over it: the whole alignment as one picture.
// The idea of these rows comes from Jalview. Like the rest of the viewer, they change nothing that plays.
const LANE_BAR = 18,
    LANE_LETTER = 13;

// The most common letters of a column. More than one when they share the lead.
const leaders = c => {
    const most = Math.max(0, ...Object.values(c.c));
    return Object.keys(c.c).filter(x => c.c[x] === most).sort()
};

const LANES = {
    Conservation: {
        color: () => purple,
        height: c => SS.conservation(c, rows.length).score / 11,
        // As in Jalview: * for one letter in every row, + when every property is kept.
        sign: c => {
            const { score } = SS.conservation(c, rows.length);
            return SS.hasKnown(c, kind) ? { 11: '*', 10: '+' }[score] ?? String(score) : ''
        }
    },
    Consensus: { color: () => teal, height: c => c.n ? Math.max(...Object.values(c.c)) / rows.length : 0, sign: c => leaders(c).length > 1 ? '+' : leaders(c)[0] ?? '' },
    Occupancy: { color: () => P.text, height: c => c.n / rows.length }
};
// Nucleotides do not have the properties that conservation counts.
const summaryLanes = () => Object.keys(LANES).filter(name => name !== 'Conservation' || kind === 'Protein' && !profile).map(name => ({ name, ...LANES[name] }));

function drawSummary(end) {
    const shown = look('summary') && document.body.dataset.show !== 'structure';
    $('gridFoot').hidden = !shown;
    if (!shown) return;
    const signs = cell >= 10,
        lanes = summaryLanes(),
        tall = lane => LANE_BAR + 3 + (signs && lane.sign ? LANE_LETTER : 0),
        high = 5 + lanes.reduce((n, lane) => n + tall(lane), 0),
        [g] = surface('gridFoot', high);
    // They stay in sight only where at least three sequences still fit over them.
    $('gridFoot').classList.toggle('after', $('gridBox').clientHeight - $('gridHead').clientHeight - high < 3 * letterSizes(cell).step);
    g.font = '12px Arial, Helvetica, sans-serif';
    let y = 5;
    rect(g, P.grid, 0, 0, 4000, 1);
    if (pos >= first && pos < end) rect(g, P.column, left + (pos - first) * cell, 1, cell, 200);
    for (const lane of lanes) {
        const base = y + LANE_BAR;
        text(g, lane.name, 0, base - 4, P.label);
        for (let i = first; i < end; i++) {
            const x = left + (i - first) * cell,
                h = lane.height(cols[i]) * LANE_BAR;
            const outside = i < A || i > B;
            g.globalAlpha = outside ? .25 : 1;
            rect(g, lane.color(), signs ? x + 1 : x, base - h, signs ? cell - 2 : cell, h);
            g.globalAlpha = 1;
            if (signs && lane.sign) text(g, lane.sign(cols[i]), x + cell / 2 - 4, base + LANE_LETTER - 2, outside ? legible(P.bg, P.bg, READ) : P.label)
        }
        y += tall(lane)
    }
}

// The letters of a column of a profile, the most probable first.
const likelyLetters = (c, most) => {
    const all = Object.entries(c.c).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    return all.slice(0, most).map(([x, p]) => x + ' ' + pct(p)).join(', ') + (all.length > most ? ' and ' + (all.length - most) + ' more' : '')
};
// The same in words, for the pointer.
function columnFacts(i) {
    const c = cols[i];
    if (profile) return (c.n ? likelyLetters(c, 4) + '. ' : '') + (c.n < 1 ? pct(1 - c.n) + ' gaps' : 'No gaps') + '.';
    const
        n = rows.length,
        stops = rows.filter(r => r.seq[i] === '*').length,
        gaps = n - c.n - stops,
        lead = leaders(c),
        out = [];
    if (kind === 'Protein') {
        const { score, always, never } = SS.conservation(c, n),
            why = [always.length && 'always ' + always.join(', '), never.length && 'never ' + never.join(', ')].filter(Boolean);
        out.push(!SS.hasKnown(c, kind) ? 'No known residue, so no conservation score' : 'Conservation ' + score + ' of 11' + (score < 11 && why.length ? ': ' + why.join('; ') : ''))
    }
    if (c.n) out.push(lead.join(' and ') + ' in ' + c.c[lead[0]] + ' of ' + n + ' rows' + (lead.length > 1 ? ' each' : ''));
    if (stops) out.push(stops + (stops === 1 ? ' stop' : ' stops'));
    out.push(gaps ? gaps + (gaps === 1 ? ' gap' : ' gaps') : 'No gaps');
    return out.join('. ') + '.'
}
$('gridFoot').addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || !rows.length) return;
    const x = e.clientX - $('gridFoot').getBoundingClientRect().left - left,
        i = first + Math.floor(x / cell);
    $('cellInfo').textContent = x < 0 || i >= L ? '' : 'Column ' + (i + 1) + '. ' + columnFacts(i)
});
$('gridFoot').addEventListener('pointerleave', () => $('cellInfo').textContent = '');

// One small picture of every row and column, kept until something about it changes, because the overview is redrawn at every step.
let picture = null;
function drawWhole(o, w) {
    const order = viewOrder(),
        wide = Math.min(L, Math.floor(w)),
        key = [look('palette'), look('shade'), P.bg, teal, wide, order.join(), ownColorKey()].join('|');
    if (picture?.cols !== cols || picture.key !== key) {
        const canvas = document.createElement('canvas');
        canvas.width = wide;
        canvas.height = rows.length;
        const g = canvas.getContext('2d');
        order.forEach((j, line) => {
            for (let x = 0; x < wide; x++) {
                const i = Math.floor(x * L / wide),
                    a = rows[j].seq[i];
                rect(g, gap(a) ? P.gap : colorOf(a, i, false, j) ?? P.bg, x, line, 1, 1)
            }
        });
        picture = { cols, key, canvas }
    }
    o.imageSmoothingEnabled = false;
    o.drawImage(picture.canvas, 0, 0, w, 47)
}
