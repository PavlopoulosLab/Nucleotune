'use strict';
// Saving from the Waves view: the waves as they are drawn, the loudness behind them, and the spectrogram of the range.
$('waveNote').insertAdjacentHTML('afterend', '<div class="row compact" id="waveSaveRow"><label>Save <select id="waveFormat">' +
    opts(['Waves as PNG', 'Wave data as CSV', 'Spectrogram as PNG', 'Spectrogram as SVG', 'Spectrogram as PDF', 'Spectrogram data as CSV']) +
    '</select></label><button id="waveSave">Save</button></div>');

// One picture of what the view shows: the two waves compared, or every channel under its name.
function wavePicture() {
    if (comparing()) return $('wavePair');
    const scale = Math.min(globalThis.devicePixelRatio || 1, 2),
        // The page draws only the channels in sight. The picture has all of them.
        lines = Array.from($('waveRows').querySelectorAll('.waveRow'), r => [r.querySelector('.name')?.textContent ?? '', r.querySelector('canvas')]),
        room = 160,
        w = Math.max(...lines.map(([, c]) => c.clientWidth || 0), 200),
        high = c => c.clientHeight || WAVE_ROW,
        h = lines.reduce((s, [, c]) => s + high(c) + 6, 6),
        out = document.createElement('canvas');
    out.width = Math.round((room + w) * scale);
    out.height = Math.round(h * scale);
    const g = out.getContext('2d'),
        // Where the next channel is drawn, from its own corner.
        from = (x, y) => g.setTransform(scale, 0, 0, scale, x * scale, y * scale);
    from(0, 0);
    rect(g, P.bg, 0, 0, room + w, h);
    g.font = '13px Arial, Helvetica, sans-serif';
    let y = 6;
    for (const [name, c] of lines) {
        const mid = high(c) / 2;
        from(room, y);
        drawWave(g, w, c.dataset.wave, waveColor(c.dataset.wave), mid, mid - 1, mid - 1);
        // A wave begins a little before its left edge, so the name goes on top.
        from(0, y);
        rect(g, P.bg, 0, 0, room, high(c));
        text(g, SS.shorten(name, 13, room - 14), 8, mid + 4, P.label);
        y += high(c) + 6
    }
    return out
}

// The loudness of every channel at every moment that was recorded, with the column that sounded.
function waveTable() {
    const names = [...new Set(waveLog.flatMap(s => Object.keys(s.peaks)))];
    // Each channel by the name it has beside its wave.
    const shown = Object.fromEntries(Array.from($('waveRows').querySelectorAll('.waveRow'), r => [r.dataset.channel, r.querySelector('.name')?.textContent.trim()])),
        title = ch => shown[ch] || ch;
    return [['time_s', 'column', ...names.map(title)], waveLog.map(s => [s.t.toFixed(3), s.at < 0 ? '' : s.at + 1, ...names.map(n => (s.peaks[n] ?? 0).toFixed(4))])]
}

$('waveSave').onclick = async () => {
    const what = val('waveFormat');
    if (what.startsWith('Spectrogram')) {
        // The same as Save a spectrogram under Data, Export, Figures, with its colors and resolution.
        $('gramFormat').value = what.includes('CSV') ? 'CSV' : what.split(' ').pop();
        $('gramFormat').onchange();
        return $('gramSave').onclick()
    }
    if (!waveLog.length) return tell('Press Play first: the waves are drawn from the sound as it plays.');
    if (what === 'Wave data as CSV') {
        const [head, body] = waveTable();
        csv('waves', head, body);
        return tell('Saved waves.csv')
    }
    const c = wavePicture();
    c.toBlob(b => {
        if (!b) return tell('The picture could not be made.');
        download('waves.png', b, 'image/png');
        tell('Saved waves.png')
    }, 'image/png')
};
