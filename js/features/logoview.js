'use strict';
// The Logo view: the whole alignment, or a matrix, as a sequence logo in lines. It can be heard, and saved as a drawing or a table.
$('logoStage').innerHTML = '<div class="row compact"><label>Height <select id="logoHeight">' + opts(SS.LOGO_HEIGHTS) + '</select></label><label class="check"><input type="checkbox" id="logoFixHere"> Correct for few rows</label><span class="pair"><button id="logoSmaller" aria-label="Smaller letters">−</button><button id="logoBigger" aria-label="Larger letters">+</button></span><span class="pair"><label>Hear it as <select id="logoWay">' + opts(SS.LOGO_WAYS) + '</select></label><button id="logoHear" class="primary" aria-pressed="false">Hear the logo</button></span><span class="row compact push"><button id="logoSave">Enlarge or save</button><button id="logoTable">Save the numbers</button></span></div>' +
    '<p id="logoNow" role="status"></p><div class="scope" id="logoScroll" tabindex="0" role="group" aria-label="Sequence logo in lines"><canvas id="logoCanvas" role="img" aria-label="Sequence logo"></canvas><div id="logoTall"></div></div><p id="logoNote" class="hint"></p>';
$('logoPlay').innerHTML = opts(SS.LOGO_WAYS);
// Widths of a column in pixels.
const LOGO_CELLS = [8, 12, 17, 24, 34, 48, 66],
    logoShown = () => document.body.dataset.show === 'logo',
    inLogo = () => val('mode') === 'Sequence logo';
let logoCell = null, // null: as large as fits
    logoLines = null,
    logoAt = null, // the column under the pointer
    logoLineSeen = -1;

const logoLook = () => ({ cols, kind, rows: rows.length, heights: val('logoHeight'), few: $('logoFix').checked });
const paintItems = (g, items) => {
    for (const i of items) {
        if (i.glyph) {
            const { a, d, x, y } = SS.glyphPlace(i);
            g.save();
            g.font = 'bold 100px Arial, Helvetica, sans-serif';
            g.translate(x, y);
            g.scale(a, d);
            text(g, i.glyph, 0, 0, i.fill);
            g.restore()
        } else if (i.w !== undefined) rect(g, i.fill, i.x, i.y, i.w, i.h);
        else if (i.points) {
            g.strokeStyle = i.stroke;
            g.lineWidth = i.width;
            g.beginPath();
            i.points.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y));
            g.stroke()
        } else {
            g.font = i.size + 'px Arial, Helvetica, sans-serif';
            g.textAlign = { middle: 'center', end: 'right' }[i.anchor] ?? 'left';
            text(g, i.text, i.x, i.y, i.fill);
            g.textAlign = 'start'
        }
    }
};
function drawLogoView() {
    if (!logoShown() || !cols.length) return;
    const box = $('logoScroll'),
        wide = $('logoCanvas').clientWidth || 800,
        high = box.clientHeight || 400,
        LEFT = 46,
        z = LOGO_CELLS[logoCell ??= Math.max(3, LOGO_CELLS.findLastIndex(c => L * c <= wide - LEFT - 6))],
        fits = Math.max(5, Math.floor((wide - LEFT - 6) / z)),
        per = fits >= 20 ? fits - fits % 10 : fits,
        H = clamp(Math.round(z * 3.4), 70, 190),
        tall = H + 44,
        count = Math.ceil(L / per);
    logoLines = { per, tall, left: LEFT, z };
    $('logoSmaller').disabled = !logoCell;
    $('logoBigger').disabled = logoCell === LOGO_CELLS.length - 1;
    $('logoTall').style.height = Math.max(0, count * tall + 8 - high) + 'px';
    // The line that plays is brought into sight when the music moves on to it.
    const here = Math.floor(pos / per);
    if (here !== logoLineSeen) {
        if (here * tall < box.scrollTop || (here + 1) * tall > box.scrollTop + high) box.scrollTop = Math.max(0, here * tall - 6);
        logoLineSeen = here
    }
    const [g] = surface('logoCanvas', high),
        look = logoLook(),
        scale = SS.logoScale(cols, kind, rows.length, look.heights, look.few),
        shift = 8 - (box.scrollTop || 0),
        first = Math.max(0, Math.floor(-shift / tall));
    for (let line = first; line < count && shift + line * tall < high; line++) {
        const from = line * per,
            to = Math.min(L, from + per) - 1,
            top = shift + line * tall,
            at = i => LEFT + (i - from) * z;
        for (const [i, color] of [[logoAt, P.gap], [pos, SS.mix(P.cursor, .22, P.bg)]]) if (i !== null && i >= from && i <= to) rect(g, color, at(i), top - 4, z, H + 12);
        paintItems(g, SS.logoLine({ ...look, from, to, at, cell: z, top, H, scale, size: 12, ink: P.text, muted: P.label, rule: P.gap, gap: P.label, color: (x, i) => {
            const c = legible(paletteColor(x, i) ?? P.text, P.bg, SEE);
            return i < A || i > B ? SS.mix(c, FADED, P.bg) : c
        } }))
    }
    g.font = '13px Arial, Helvetica, sans-serif';
    $('logoCanvas').setAttribute('aria-label', 'Sequence logo of ' + (label || 'this alignment') + ', ' + L + ' columns. Consensus of the columns in sight: ' + cols.slice(first * per, first * per + per).map(c => c.top || '-').join(''));
    sayLogo()
}
// A column in words: the shares of its letters, its information and its gaps.
function logoWords(i) {
    const c = cols[i],
        few = $('logoFix').checked;
    if (!c.n) return 'Column ' + (i + 1) + ': only gaps.';
    const all = Object.entries(c.c).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)),
        bits = SS.logo(c, kind, rows.length, few).reduce((s, x) => s + x.bits, 0),
        missing = 1 - c.n / rows.length;
    return 'Column ' + (i + 1) + ': ' + all.slice(0, 6).map(([x, n]) => x + ' ' + pct(n / c.n)).join(', ') + (all.length > 6 ? ' and ' + (all.length - 6) + ' more' : '') + '. ' + bits.toFixed(2) + ' of ' + SS.logoTop(kind).toFixed(2) + ' bits' + (missing ? ', ' + pct(missing) + ' gaps' : '') + '.'
}
const sayLogo = () => $('logoNow').textContent = logoWords(logoAt ?? pos);
const logoColumn = e => {
    if (!logoLines) return null;
    const box = $('logoCanvas').getBoundingClientRect(),
        x = Math.floor((e.clientX - box.left - logoLines.left) / logoLines.z),
        i = Math.floor((e.clientY - box.top - 4 + $('logoScroll').scrollTop) / logoLines.tall) * logoLines.per + x;
    return x >= 0 && x < logoLines.per && i >= 0 && i < L ? i : null
};
$('logoCanvas').onpointermove = e => {
    const i = e.pointerType === 'mouse' ? logoColumn(e) : null;
    if (i === logoAt) return;
    logoAt = i;
    drawLogoView()
};
$('logoCanvas').onpointerleave = () => {
    logoAt = null;
    drawLogoView()
};
// The notes of one column, with the usual instrument, for a listener who asks for that column alone.
function hearLogoColumn(i) {
    const lead = rows.find(isHeard) ?? rows[0],
        sound = lead.sound === 'Drums' ? 'Piano' : lead.sound,
        LONG = 1.1;
    return playAside(SS.logoNotes(cols[i], kind, rows.length, { how: val('logoPlay'), few: $('logoFix').checked }).filter(x => map[x.letter] >= 0).map(x => ({ sound, p: map[x.letter], l: LONG * x.long, v: x.loud, pan: 0, at: x.late * LONG }))).catch(e => tell(e.message))
}
$('logoCanvas').onclick = e => {
    const i = logoColumn(e);
    if (i === null) return;
    seek(i);
    if (!playing) hearLogoColumn(i)
};
$('logoScroll').onscroll = () => drawLogoView();
$('logoScroll').onkeydown = e => {
    const to = { ArrowRight: pos + 1, ArrowLeft: pos - 1, ArrowDown: pos + (logoLines?.per ?? 10), ArrowUp: pos - (logoLines?.per ?? 10), Home: A, End: B }[e.key];
    if (to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    e.stopPropagation();
    if (to < A || to > B) return;
    seek(to);
    if (!playing) hearLogoColumn(to)
};
const logoZoom = by => {
    logoCell = clamp((logoCell ?? 3) + by, 0, LOGO_CELLS.length - 1);
    logoLineSeen = -1;
    drawLogoView()
};
$('logoSmaller').onclick = () => logoZoom(-1);
$('logoBigger').onclick = () => logoZoom(1);
$('logoHeight').onchange = () => drawLogoView();
// While the logo sounds, the logo over the alignment is another place to set the same thing.
$('logoFix').addEventListener('change', () => {
    if (!inLogo()) return;
    $('logoFew').checked = $('logoFix').checked;
    refresh()
});
$('logoFixHere').onchange = () => {
    $('logoFix').checked = $('logoFixHere').checked;
    if (!inLogo()) return draw();
    $('logoFew').checked = $('logoFix').checked;
    refresh()
};
$('logoWay').onchange = () => {
    $('logoPlay').value = val('logoWay');
    refresh()
};
// A link leaves out what is as it always is at the start.
for (const id of ['logoPlay', 'logoClear', 'logoFew', 'logoHeight']) if (typeof FRESH === 'object') FRESH[id] = $(id).type === 'checkbox' ? $(id).checked : val(id);
$('logoPlay').onchange = $('logoClear').onchange = $('logoFew').onchange = () => refresh();
// The sound follows the picture: the same letters, as loud as they are tall.
$('logoHear').onclick = () => {
    if (inLogo()) return logoOff();
    $('logoFew').checked = $('logoFix').checked;
    putSound({ mode: 'Sequence logo', ...PLAIN });
    hearIt()
};
function logoOff() {
    silence();
    putSound({ mode: 'Direct', ...PLAIN });
    refresh()
}
// The mode begins with the correction as it is for the picture, also from the menu and from an address.
const modeBeforeLogo = $('mode').onchange;
let logoWas = false;
$('mode').onchange = () => {
    if (inLogo() && !logoWas) $('logoFew').checked = $('logoFix').checked;
    modeBeforeLogo()
};
// The mode goes on when another view is opened: the listening menu below shows it everywhere, and ends it.
const showStageBeforeLogo = showStage;
showStage = function(what) {
    showStageBeforeLogo(what);
    drawLogoView()
};
const drawBeforeLogo = draw;
draw = function() {
    drawBeforeLogo();
    drawLogoView()
};
const refreshBeforeLogo = refresh;
refresh = function() {
    refreshBeforeLogo();
    logoWas = inLogo();
    $('logoSound').hidden = !inLogo();
    $('logoWay').value = val('logoPlay');
    // The logo in sight is the one that sounds.
    if (inLogo()) $('logoFix').checked = $('logoFew').checked;
    $('logoFixHere').checked = $('logoFix').checked;
    $('logoHear').textContent = inLogo() ? 'Stop hearing the logo' : 'Hear the logo';
    $('logoHear').setAttribute('aria-pressed', String(inLogo()));
    $('logoNote').textContent = profile ? 'A tall letter is probable, and the column is tall where few letters are. Click a column to go there and hear it. Its letters sound as loud as they are tall in bits.' + (profile.sites ? '' : profile.format === 'HMMER profile' ? ' The probabilities of a HMMER profile are corrected already, so nothing more is.' : ' The file does not say how many sites it counts, so there is nothing to correct for.') : 'A tall letter is common where the rows agree. ' + (rows.length < 2 ? 'With one sequence every column is full. Open an alignment or a matrix to see a logo.' : 'Click a column to go there and hear it. Its letters sound as loud as they are tall in bits, so gaps and disagreement make it quieter.');
    $('madeRows').hidden = !madeUp();
    $('madeRows').textContent = profile ? 'This is a ' + (profile.format === 'HMMER profile' ? 'profile' : 'matrix') + ' and not an alignment. The row is its consensus, the most probable letter of each position. Logo, entropy and the listening modes for columns use the probabilities themselves. Tests are off, since there are no sequences.' : 'An earlier version made these rows from a matrix. Each column has about the right letters, but no row is a real sequence, so tests are off. Open the matrix again to use its exact probabilities.';
    $('logoFixHere').disabled = $('logoFix').disabled = $('logoFew').disabled = profile?.sites === 0;
    drawLogoView()
};
const loadBeforeLogo = load;
load = function(src, title) {
    logoAt = logoCell = null;
    logoLineSeen = -1;
    $('logoScroll').scrollTop = 0;
    loadBeforeLogo(src, title)
};
const logoPicture = () => {
    const name = look('palette');
    return SS.logoFigure({ ...logoLook(), from: A, to: B, ...name === 'Letters' ? {} : { colors: name, color: (x, i) => paletteColor(x, i, true) } })
};
$('logoSave').onclick = () => openPlot(logoPicture);
// Counts for DNA and RNA in the form of JASPAR, and a table with a letter over each column for proteins. A profile gives its
// probabilities as such a table with the gaps and the sites, which opens again as the same profile.
$('logoTable').onclick = () => {
    const part = cols.slice(A, B + 1);
    if (profile) {
        const letters = [...kind === 'Protein' ? 'ACDEFGHIKLMNPQRSTVWY' : kind === 'RNA' ? 'ACGU' : 'ACGT'];
        for (const x of Object.keys(counts).sort()) if (!letters.includes(x)) letters.push(x);
        return SS.download('logo.csv', ['position,' + letters.join(',') + ',gap,sites', ...part.map((c, i) => [A + i + 1, ...letters.map(x => c.c[x] ?? 0), +(1 - c.n).toFixed(6), c.sites].join(','))].join('\n') + '\n', 'text/csv')
    }
    if (kind !== 'Protein') {
        const letters = kind === 'RNA' ? 'ACGU' : 'ACGT',
            width = String(rows.length).length + 1,
            // RNA often comes written with T, and the other way round.
            count = (c, x) => (c.c[x] ?? 0) + (c.c[{ U: 'T', T: 'U' }[x]] ?? 0);
        return SS.download('logo.jaspar', '>' + (label || 'logo').replace(/\s+/g, '_') + ' ' + (A + 1) + '-' + (B + 1) + '\n' + Array.from(letters, x => x + '  [' + part.map(c => String(count(c, x)).padStart(width)).join(' ') + ' ]').join('\n') + '\n')
    }
    // The twenty amino acids, then any other letter of the range, such as U or X.
    const usual = [...'ACDEFGHIKLMNPQRSTVWY'],
        letters = [...usual, ...[...new Set(part.flatMap(c => Object.keys(c.c)))].filter(x => !usual.includes(x)).sort()];
    SS.download('logo.csv', ['position,' + letters.join(','), ...part.map((c, i) => [A + i + 1, ...letters.map(x => c.c[x] ?? 0)].join(','))].join('\n') + '\n', 'text/csv')
};
