'use strict';
// The Waves view: how loud every channel of the mixer was in the last seconds, or two sequences against each other.
const WAVE_SECONDS = 6,
    WAVE_ROW = 40, // pixels, where the page does not say
    PAIR_ROOM = 48, // pixels under the two waves for their letters
    NOTE_ROOM = 38; // pixels a column needs to hold a letter and its note
let waveLog = [], // { t, at, peaks }: the time, the column that sounded, and the loudness of each channel by its name
    waveClock = 0, // seconds of sound recorded, without the pauses
    waveFrame = 0,
    waveNames = null;
const wavesShown = () => document.body.dataset.show === 'waves',
    // One comparison goes on at a time, whether it began here or under Two or three rows.
    comparing = () => !!sounds.beforePair,
    // Soft sounds are raised a little, the same for every channel, so that heights can be compared.
    waveHeight = peak => Math.min(1, 1.4 * Math.sqrt(peak));

function recordWaves(seconds) {
    if (!wavesShown() || !playing || !chain) return;
    // A page in the background draws nothing. The time it slept is left out.
    waveClock += Math.min(seconds, .1);
    const peaks = { master: peakOf(chain.an) },
        begun = ctx.currentTime - start >= (plan[pos - A]?.t ?? 0) - .03;
    for (const [ch, s] of chain.strips) if (s.an) peaks[ch] = peakOf(s.an);
    waveLog.push({ t: waveClock, at: ringing || !begun ? -1 : pos, peaks });
    while (waveLog[0].t < waveClock - WAVE_SECONDS - 1) waveLog.shift()
}

/* drawing */
function waveSurface(c, h) {
    const w = c.clientWidth || 800,
        d = Math.min(devicePixelRatio, 2),
        g = c.getContext('2d');
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
        c.width = Math.round(w * d);
        c.height = Math.round(h * d)
    }
    g.setTransform(d, 0, 0, d, 0, 0);
    rect(g, P.bg, 0, 0, w, h);
    return [g, w]
}
const waveX = (t, w) => w - (waveClock - t) / WAVE_SECONDS * w;
// One channel around the line `mid`. `up` and `down` are the room above and below it.
function drawWave(g, w, ch, color, mid, up, down) {
    rect(g, P.grid, 0, mid - .5, w, 1);
    if (!waveLog.length) return;
    const points = waveLog.map(s => [waveX(s.t, w), waveHeight(s.peaks[ch] ?? 0)]);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(points[0][0], mid);
    for (const [x, v] of points) g.lineTo(x, mid - v * up);
    g.lineTo(points.at(-1)[0], mid);
    for (const [x, v] of points.reverse()) g.lineTo(x, mid + v * down);
    g.fill()
}
// One color for the sequences, one for the band and one for the mix.
const waveColor = ch => ch === 'master' ? P.label : ch.startsWith('band') ? purple : teal;

function drawChannels() {
    const box = $('waveRows'),
        top = box.scrollTop ?? 0,
        end = top + (box.clientHeight || 1e4);
    for (const c of box.querySelectorAll('canvas')) {
        const y = c.closest('.waveRow').offsetTop ?? 0,
            h = c.clientHeight || WAVE_ROW;
        // The mix stays in sight. Others may be scrolled away.
        if (c.dataset.wave !== 'master' && (y + h < top || y > end)) continue;
        const [g, w] = waveSurface(c, h);
        if (/^\d/.test(c.dataset.wave)) repeatBands(g, w, +c.dataset.wave, 0, h);
        drawWave(g, w, c.dataset.wave, waveColor(c.dataset.wave), h / 2, h / 2 - 1, h / 2 - 1);
        if (/^\d/.test(c.dataset.wave)) themeBands(g, w, +c.dataset.wave, h);
        if (c.dataset.wave === 'master' && !playing && !waveLog.length) {
            g.textAlign = 'center';
            text(g, w > 300 ? 'Press Play, and every part draws its wave here' : 'Press Play', w / 2, h / 2 + 4, P.label);
            g.textAlign = 'left'
        }
    }
}

// The letters of A and B in a column, and the notes that sound for them. Two letters can be equally loud and still
// differ in pitch, which no wave shows. A gap is no difference, as in the numbers under Two or three rows.
function pairLetters(i) {
    const [a, b] = ['cmpA', 'cmpB'].map(id => {
        const letter = rows[num(id)]?.seq[i] ?? '-',
            e = plan[i - A]?.a.find(e => e.ch === num(id));
        return { letter, note: e && e.sound !== 'Drums' ? pitch(e.p) : '' }
    });
    return { a, b, differ: !gap(a.letter) && !gap(b.letter) && a.letter !== b.letter }
}
function drawPair() {
    const c = $('wavePair'),
        h = c.clientHeight || 260,
        [g, w] = waveSurface(c, h),
        mid = (h - PAIR_ROOM) / 2,
        column = timing().dt / WAVE_SECONDS * w;
    // The letters go first, so that the shade behind a difference lies under the waves.
    g.font = '15px Arial, Helvetica, sans-serif';
    g.textAlign = 'center';
    waveLog.forEach((s, k) => {
        if (s.at < 0 || waveLog[k - 1]?.at === s.at) return;
        const x = waveX(s.t, w),
            { a, b, differ } = pairLetters(s.at);
        if (differ) rect(g, P.grid, x, 0, Math.max(2, column - 1), h);
        if (column < 11) return;
        for (const [{ letter, note }, y] of [[a, h - 28], [b, h - 8]])
            text(g, letter + (note && column > NOTE_ROOM ? ' ' + note : ''), x + column / 2, y, gap(letter) ? P.gaptext : P.label)
    });
    g.textAlign = 'left';
    repeatBands(g, w, num('cmpA'), 0, mid);
    repeatBands(g, w, num('cmpB'), mid, mid);
    drawWave(g, w, $('cmpA').value, teal, mid, mid - 2, 0);
    drawWave(g, w, $('cmpB').value, amber, mid, 0, mid - 2);
    text(g, 'A', 6, 18, P.label);
    text(g, 'B', 6, mid * 2 - 6, P.label)
}
function drawWaves() {
    if (wavesShown() && cols.length) comparing() ? drawPair() : drawChannels()
}

function animateWaves() {
    cancelAnimationFrame(waveFrame);
    let last = performance.now();
    const step = () => {
        if (!playing || !wavesShown()) return;
        const now = performance.now();
        recordWaves((now - last) / 1000);
        last = now;
        drawWaves();
        waveFrame = requestAnimationFrame(step)
    };
    step()
}

/* what stands beside the waves */
function waveRow(ch, name, spoken) {
    const push = (what, letter) => '<button ' + act('wave' + what, ch) + ' aria-pressed="false" aria-label="' + what + ', ' + esc(spoken) + '">' + letter + '</button>';
    return '<div class="waveRow' + (ch === 'master' ? ' mix' : '') + '" data-channel="' + ch + '"><span class="name">' + esc(name) + '</span>' + (ch === 'master' ? '<span></span>' : '<span class="pushes">' + push('Mute', 'M') + push('Solo', 'S') + '</span>') +
        '<span class="scope"><canvas data-tip="wave" data-wave="' + ch + '" role="img" aria-label="' + esc('Wave of ' + spoken) + '"></canvas></span></div>'
}
function showWaves() {
    if (!wavesShown() || !rows.length) return;
    if (waveNames !== rows) {
        waveNames = rows;
        $('waveRows').innerHTML = rows.map((r, i) => waveRow(String(i), i + 1 + ' ' + r.name, 'sequence ' + (i + 1) + ', ' + r.name)).join('') +
            ['Chords', 'Bass', 'Drums'].map((name, i) => waveRow(channelOf(i), name, name.toLowerCase())).join('') + waveRow('master', 'Mix', 'the whole mix');
        for (const id of ['waveA', 'waveB']) $(id).replaceChildren(...rows.map((r, j) => new Option(j + 1 + ' ' + r.name, j)))
    }
    for (const e of $('waveRows').querySelectorAll('.waveRow')) {
        const ch = e.dataset.channel,
            i = onBand(/^\d/.test(ch) ? +ch : ch);
        e.classList.toggle('silent', isSilent(ch));
        if (ch === 'master') continue;
        const [mute, solo] = e.querySelectorAll('button');
        mute.setAttribute('aria-pressed', String(i === null ? rows[ch].mute : $('bandMute' + i).checked));
        solo.setAttribute('aria-pressed', String(i === null ? rows[ch].solo : $('bandSolo' + i).checked))
    }
    const two = comparing();
    $('waveA').value = $('cmpA').value;
    $('waveB').value = $('cmpB').value;
    $('waveAll').setAttribute('aria-pressed', String(!two));
    $('waveTwo').setAttribute('aria-pressed', String(two));
    $('waveTwo').disabled = rows.length < 2;
    $('waveTwo').title = rows.length < 2 ? 'Load two sequences or more to compare them.' : '';
    $('waveRows').hidden = two;
    $('wavePair').hidden = $('wavePick').hidden = !two;
    if (two) $('wavePair').setAttribute('aria-label', 'Wave of ' + rows[num('cmpA')]?.name + ' above the line and of ' + rows[num('cmpB')]?.name + ' below it, with their letters');
    $('waveNote').textContent = (playing || waveLog.length ? '' : 'Press Play to see the waves. ') + (two ? 'A is above the line and in your left ear, B below it and in your right. Under them are the letters with their notes. Those that differ are shaded.' :
        bioID() >= 0 ? 'This listening mode plays a line of its own, so only the mix moves.' : val('mode') !== 'Arranged' ? 'Chords, bass and drums play in Arranged mode only.' : 'The newest sound is at the right edge.');
}

/* switches */
function pushChannel(ch, k) {
    const i = onBand(ch);
    if (i === null) {
        rows[ch][k] = !rows[ch][k];
        mixer()
    } else {
        const box = $((k === 'mute' ? 'bandMute' : 'bandSolo') + i);
        box.checked = !box.checked
    }
    refresh()
}
ACTIONS.waveMute = ch => pushChannel(ch, 'mute');
ACTIONS.waveSolo = ch => pushChannel(ch, 'solo');

// Does something that stops the player, and lets the music go on after it if it was on.
function andGoOn(f) {
    const on = playing && !ringing;
    f();
    refresh();
    if (!on) return;
    resuming = true;
    play().catch(e => tell(e.message))
}
function beginPair() {
    waveLog = [];
    andGoOn(() => setPair('both'))
}
function endPair() {
    if (!comparing()) return;
    waveLog = [];
    andGoOn(restoreMix)
}
$('waveTwo').onclick = beginPair;
$('waveAll').onclick = endPair;
for (const [id, twin, other] of [['waveA', 'cmpA', 'cmpB'], ['waveB', 'cmpB', 'cmpA']]) $(id).onchange = () => {
    // A sequence is not compared with itself. Choosing the other one swaps the two.
    if (val(id) === $(other).value) $(other).value = $(twin).value;
    $(twin).value = val(id);
    showComparison();
    beginPair()
};

const playBeforeWaves = play;
play = async function() {
    await playBeforeWaves();
    showWaves();
    animateWaves()
};
const drawBeforeWaves = draw;
draw = function() {
    drawBeforeWaves();
    if (!playing) drawWaves()
};
const refreshBeforeWaves = refresh;
refresh = function() {
    refreshBeforeWaves();
    showWaves()
};
const loadBeforeWaves = load;
load = function(src, title) {
    waveLog = [];
    loadBeforeWaves(src, title);
    showWaves()
};
const openBeforeWaves = openProject;
openProject = function(x) {
    openBeforeWaves(x);
    // Only the waves have a way out of a comparison in the musician view.
    if (comparing() && view === 'music' && !wavesShown()) showStage('waves');
    showWaves()
};
