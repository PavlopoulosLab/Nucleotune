'use strict';
// Saving from the Waves view: the waves as they are drawn, the loudness behind them, and the spectrogram of the range.
$('waveNote').insertAdjacentHTML('afterend', '<div class="row compact" id="waveSaveRow"><label>Save <select id="waveFormat">' +
    opts(['Waves as PNG', 'Wave data as CSV', 'Spectrogram as PNG', 'Spectrogram as SVG', 'Spectrogram as PDF', 'Spectrogram data as CSV']) +
    '</select></label><button id="waveSave">Save</button></div>');

// One picture of what the view shows: the two waves compared, or every channel under its name.
function wavePicture() {
    const scale = Math.min(globalThis.devicePixelRatio || 1, 2);
    if (comparing()) return $('wavePair');
    const lines = Array.from($('waveRows').querySelectorAll('.waveRow')).map(r => [r.querySelector('.name')?.textContent ?? '', r.querySelector('canvas')]).filter(([, c]) => c?.width),
        room = 160 * scale,
        w = room + Math.max(...lines.map(([, c]) => c.width), 200),
        h = lines.reduce((s, [, c]) => s + c.height + 6 * scale, 6 * scale),
        out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const g = out.getContext('2d');
    rect(g, P.bg, 0, 0, w, h);
    g.font = 13 * scale + 'px Arial, Helvetica, sans-serif';
    let y = 6 * scale;
    for (const [name, c] of lines) {
        text(g, name.slice(0, 22), 8 * scale, y + c.height / 2 + 4 * scale, P.label);
        g.drawImage(c, room, y);
        y += c.height + 6 * scale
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
