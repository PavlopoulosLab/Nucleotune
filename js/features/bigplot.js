'use strict';
// Every small plot of the panel can be opened in a large window, as a drawing on white, and saved from there.
$('playBox').insertAdjacentHTML('afterend', '<dialog id="bigPlot" aria-labelledby="bigPlotTitle"><h2 id="bigPlotTitle" class="unseen"></h2><div id="bigPlotView"></div><div class="row"><label>Save as <select id="bigPlotFormat">' + opts(['PDF', 'SVG', 'PNG', 'JPG', 'TIFF']) + '</select></label><label>Resolution <select id="bigPlotDpi"><option value="300">300 dpi</option><option value="600">600 dpi</option></select></label><button id="bigPlotSave" class="primary">Save</button><button id="bigPlotClose">Close</button></div></dialog>');
const PLOT_WIDE = 560,
    melodySeq = () => lettersOf(rows[num('melodyRow')]),
    melodyName = () => clip(rows[num('melodyRow')].name),
    rangeWords = () => 'columns ' + (A + 1) + ' to ' + (B + 1),
    // id of a canvas: its name, how to draw it, and what to say under it.
    BIG_PLOTS = {
        fft: { name: 'Sequence periodicity', draw: () => drawPeriods(), says: () => 'Across: cycles per residue. Up: strength relative to the strongest. ' + clip(rows[num('ref')].name) + ', ' + rangeWords() + ', without gaps, ' + $('peaks').textContent.split(' ')[0] + ' residues.' },
        profile: { name: 'Properties along the alignment', draw: () => labDraw(), says: () => 'From top to bottom: affinity for water of the reference (GES scale), entropy (bars with gaps, line without) and share of missing letters. ' + sentence(rangeWords()) },
        roll: { name: 'Notes of the piece', draw: () => roll(), says: () => 'Across: time. Up: pitch. ' + sentence(rangeWords()) },
        selfMap: { name: 'Repeats within the sequence', square: true, draw: () => drawSelf(melodySeq()), says: () => melodyName() + ' against itself, from its first letter at the top left. A line beside the diagonal is a repeat.' },
        rhythmMap: { name: 'Rhythms along the sequence', draw: () => drawRhythm(melodySeq()), says: () => melodyName() + '. Across: position. Up: repeat length in letters, short at the top; stronger color is a clearer repeat. The line below is the spectral entropy: low is one clear rhythm.' },
        wordMap: { name: 'Three-base words', draw: () => drawWords(melodySeq()), says: () => melodyName() + '. How often each of the 64 words occurs, in alphabetical order.' },
        knownAll: { name: 'Known biology along the protein', draw: () => drawKnownAll(), says: () => $('knownKey').textContent },
        spectrum: { name: 'Loudness of each frequency', draw: () => spectrum(), says: () => 'Across: frequency in Hz. Up: loudness, at the moment this window was opened. The shaded parts are filtered.' },
        wave: { name: 'Waveform', draw: () => spectrum(), says: () => 'The sound at the moment this window was opened.' },
        gram: { name: 'Spectrogram of the last seconds', says: () => 'Across: time, now at the right. Up: frequency, from 20 Hz to 20 kHz. Brighter is louder.' }
    },
    // Drawings that stand in the panel as SVG, by their class or place.
    BIG_DRAWINGS = [['.histo:not(#splitPlot)', 'Compared with shuffled versions'], ['#splitPlot', 'Columns that tell two groups apart'], ['.tradePlot', 'Biology against smoothness'], ['.likeDots', 'Biological against musical distance'], ['.likeFacing', 'The rows grouped by biology and by sound'], ['.ownTrack svg', 'Your own values']];
let bigFigure = null;
const sentence = s => s[0].toUpperCase() + s.slice(1) + '.';

// Draws something in the colors of the light theme, whatever theme is chosen. The page itself is not painted in between.
function onPaper(f) {
    const root = document.documentElement,
        theme = root.dataset.theme;
    root.dataset.theme = theme?.startsWith('colorblind') ? 'colorblind' : 'light';
    paint();
    try {
        return f()
    } finally {
        root.dataset.theme = theme;
        paint()
    }
}
// The pixels of a canvas with up to 256 colors.
function pictureItems(canvas) {
    const { width, height } = canvas,
        { data } = canvas.getContext('2d').getImageData(0, 0, width, height),
        palette = [],
        seen = new Map,
        pixels = new Uint8Array(width * height);
    for (let k = 0; k < pixels.length; k++) {
        // Four bits of each color are enough to tell the shades of loudness apart.
        const key = data[4 * k] >> 4 << 8 | data[4 * k + 1] >> 4 << 4 | data[4 * k + 2] >> 4;
        if (!seen.has(key)) {
            if (palette.length === 256) seen.set(key, 255);
            else seen.set(key, palette.push('#' + [0, 1, 2].map(c => data[4 * k + c].toString(16).padStart(2, '0')).join('')) - 1)
        }
        pixels[k] = seen.get(key)
    }
    while (palette.length < 256) palette.push('#000000');
    return [{ image: { cols: width, rows: height, pixels, palette }, x: 0, y: 0, w: width, h: height }]
}
function canvasFigure(id) {
    const { name, square, draw: make, says } = BIG_PLOTS[id];
    let size = null,
        items = [];
    if (!make) {
        size = [$(id).width, $(id).height];
        items = pictureItems($(id))
    } else onPaper(() => {
        plotPaper = {
            id,
            take: h => {
                const made = SS.plotRecorder(P.bg);
                size = [square ? h : PLOT_WIDE, h];
                items = made.items;
                return [made.g, size[0]]
            }
        };
        try {
            make()
        } finally {
            plotPaper = null
        }
    });
    if (!size) throw Error('There is nothing in this plot yet.');
    return SS.plotFigure({ title: name, note: says(), items, width: size[0], height: size[1] })
}
function drawingFigure(svg, name) {
    const [, , width, height] = svg.getAttribute('viewBox').split(' ').map(Number);
    return SS.plotFigure({ title: name, note: svg.getAttribute('aria-label') ?? '', items: onPaper(() => SS.svgItems(svg, getComputedStyle, '#ffffff')), width, height })
}
function openPlot(make) {
    try {
        bigFigure = make()
    } catch (e) {
        return tell(e.message)
    }
    $('bigPlotTitle').textContent = bigFigure.title;
    $('bigPlotView').innerHTML = SS.toSvg(bigFigure, 1360);
    $('bigPlot').showModal()
}
ACTIONS.bigPlot = id => openPlot(() => canvasFigure(id));
$('bigPlotSave').onclick = () => saveFigure($('bigPlotSave'), bigFigure.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), val('bigPlotFormat'), num('bigPlotDpi'), () => bigFigure);
$('bigPlotFormat').onchange = () => $('bigPlotDpi').disabled = ['SVG', 'PDF'].includes(val('bigPlotFormat'));
$('bigPlotDpi').disabled = true;
$('bigPlotClose').onclick = () => $('bigPlot').close();

const ENLARGE = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 3h5v5M17 3l-6 6M8 17H3v-5M3 17l6-6"/></svg>';
function plotButton(name, press) {
    const b = document.createElement('button');
    b.className = 'icon plotBig';
    b.dataset.tip = 'plotBig';
    b.setAttribute('aria-label', 'Enlarge or save: ' + name);
    b.innerHTML = ENLARGE;
    b.onclick = press;
    return b
}
function addPlotButtons() {
    const wrap = (e, button) => {
        const box = document.createElement('div');
        box.className = 'plotWrap';
        e.after(box);
        box.append(e, button)
    };
    for (const [where, name] of BIG_DRAWINGS)
        for (const svg of $('panes').querySelectorAll(where))
            if (!svg.closest('.plotWrap')) wrap(svg, plotButton(name, () => openPlot(() => drawingFigure(svg, name))))
}
for (const [id, { name }] of Object.entries(BIG_PLOTS)) {
    const canvas = $(id),
        box = document.createElement('div');
    box.className = 'plotWrap';
    canvas.after(box);
    box.append(canvas, plotButton(name, () => ACTIONS.bigPlot(id)))
}
// The buttons come before the page is painted again, so nothing jumps.
if (globalThis.MutationObserver) new MutationObserver(() => {
    addPlotButtons();
    addTableButtons()
}).observe($('panes'), { childList: true, subtree: true });
