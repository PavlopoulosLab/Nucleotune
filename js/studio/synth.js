'use strict';
// Plays the instruments and drum kits of js/data/instruments.js, and groups the menus of instruments.
// `sound` in audio.js hands them over.
function instrumentOptions(offered, chosen) {
    return Object.entries(INSTRUMENT_GROUPS).map(([group, all]) => [group, all.filter(x => offered.includes(x))]).filter(([, all]) => all.length)
        .map(([group, all]) => '<optgroup label="' + group + '">' + all.map(x => '<option' + (x === chosen ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</optgroup>').join('')
}

// The note a MIDI instrument is asked for. Some kits have drums of their own.
const midiNote = e => e.sound === 'Drums' ? KIT_NOTES[val('sound2')]?.[e.p]?.[0] ?? e.p : e.p;

// Sounds that are computed once and kept, for every later play too.
const baked = new Map();
function bake(key, make) {
    if (!baked.has(key)) baked.set(key, make());
    return baked.get(key)
}

// Keeps what lies between two frequencies, in place. 0 leaves that side open.
function between(d, rate, from, to) {
    for (const [hz, high] of [[from, true], [to, false]]) {
        if (!hz || hz > rate * .45) continue;
        const w = 2 * Math.PI * hz / rate,
            alpha = Math.sin(w) / 1.414,
            cos = Math.cos(w),
            b = (high ? 1 + cos : 1 - cos) / 2 / (1 + alpha),
            a1 = -2 * cos / (1 + alpha),
            a2 = (1 - alpha) / (1 + alpha);
        let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        for (let i = 0; i < d.length; i++) {
            const x = d[i],
                y = b * (x + (high ? -2 : 2) * x1 + x2) - a1 * y1 - a2 * y2;
            x2 = x1;
            x1 = x;
            y2 = y1;
            y1 = y;
            d[i] = y
        }
    }
    return d
}
// Plain loops, because these run over whole sounds while somebody waits for the first note.
function samples(length, f) {
    const d = new Float32Array(length);
    for (let i = 0; i < length; i++) d[i] = f(i);
    return d
}
function loudest(d) {
    let top = 1e-9;
    for (let i = 0; i < d.length; i++) top = Math.max(top, Math.abs(d[i]));
    return top
}
function power(d) {
    let sum = 0;
    for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
    return sum / d.length
}
// Two seconds of it, the same every time.
const NOISE = () => bake('noise', () => samples(88200, i => 2 * rnd(i + 59) - 1));

/* pitched instruments */
const BREATH = 1.2, // seconds of noise that go round while a note is blown
    CHIFF = .4; // seconds before that, for the start of the note
// The noise of an instrument in one piece: its start, then the part that repeats.
function noiseOf(c, name, x) {
    return bake(name + ' noise ' + c.sampleRate, () => {
        const rate = c.sampleRate,
            head = Math.round(CHIFF * rate),
            round = x.stay ? Math.round(BREATH * rate) : 0,
            mix = Math.round(.1 * rate) * !!x.stay,
            width = 2 ** (1 / x.q),
            all = NOISE(),
            raw = between(samples(head + round + mix, i => all[i % 88200]), rate, x.hz / width, x.hz * width),
            strength = Math.sqrt(power(raw)) * 3,
            buffer = c.createBuffer(1, head + round || 1, rate),
            d = buffer.getChannelData(0);
        for (let i = 0; i < d.length; i++) {
            // The end of the round runs into its beginning, so that the seam is not heard.
            const k = i - (head + round - mix),
                y = k > 0 ? raw[i] * Math.sqrt(1 - k / mix) + raw[head - mix + k] * Math.sqrt(k / mix) : raw[i],
                burst = i < head ? x.burst * Math.exp(-i / rate / x.fade) : 0;
            d[i] = y / strength * (burst + (x.stay ?? 0))
        }
        return buffer
    })
}
// A wave of given overtones whose highest point is `level`.
function waveOf(o, key, partials, level, bright) {
    key += (bright ?? '') + ' ' + level;
    if (!o.waves.has(key)) {
        const h = overtones(partials, bright),
            top = loudest(samples(256, i => h.reduce((s, y, k) => s + y * Math.sin(2 * Math.PI * (k + 1) * i / 256), 0)));
        o.waves.set(key, o.c.createPeriodicWave(new Float32Array(h.length + 1), new Float32Array([0, ...h.map(y => y / top * level)]), { disableNormalization: true }))
    }
    return o.waves.get(key)
}
const pushed = k => bake('drive ' + k, () => samples(1025, i => Math.tanh(k * (i / 512 - 1)) / Math.tanh(k)));

function playPatch(o, e, a) {
    const { c } = o,
        x = PATCHES[e.sound],
        f = hz(e.p),
        l = e.l,
        decay = x.decay * 2 ** ((60 - e.p) / 12 * (x.damp ?? 0)),
        end = a + l + x.release,
        amp = e.v * .245 * x.level,
        v = c.createGain(),
        pan = c.createStereoPanner(),
        running = [],
        run = (node, ...from) => {
            node.start(a, ...from);
            node.stop(end + .005);
            running.push(node);
            return node
        };
    // Strings, reeds and pipes meet at the first of drive, filter and loudness.
    let into = v;
    if (x.filter) {
        const filter = c.createBiquadFilter(),
            cutoff = y => clamp(y < 40 ? y * f : y, 60, Math.min(18000, c.sampleRate * .45)),
            [first, ...later] = x.filter.sweep;
        filter.type = x.filter.type ?? 'lowpass';
        filter.Q.value = x.filter.q ?? 0;
        if (x.filter.gain) filter.gain.value = x.filter.gain;
        filter.frequency.setValueAtTime(cutoff(first[0]), a);
        for (const [y, t] of later) filter.frequency.exponentialRampToValueAtTime(cutoff(y), a + t);
        filter.connect(into);
        into = filter
    }
    if (x.drive) {
        const amplifier = c.createWaveShaper();
        amplifier.curve = pushed(x.drive);
        amplifier.oversample = '2x';
        amplifier.connect(into);
        into = amplifier
    }
    const strings = [{ ratio: 1, cents: 0, wave: x.wave, level: x.drive ? .5 : 1 }, ...x.second ? [{ wave: x.wave, ...x.second }] : []].map((s, i) => {
        const osc = c.createOscillator();
        osc.frequency.value = f * s.ratio * 2 ** (s.cents / 1200);
        osc.setPeriodicWave(waveOf(o, e.sound + i, s.wave, s.level, e.bright));
        if (x.slide) {
            osc.detune.setValueAtTime(x.slide.cents, a);
            osc.detune.linearRampToValueAtTime(0, a + x.slide.time)
        }
        osc.connect(into);
        return run(osc)
    });
    if (x.vibrato && l > x.vibrato.after) {
        const wave = c.createOscillator(),
            depth = c.createGain(),
            from = a + x.vibrato.after;
        wave.frequency.value = x.vibrato.hz;
        depth.gain.setValueAtTime(0, a);
        depth.gain.setValueAtTime(0, from);
        depth.gain.linearRampToValueAtTime(x.vibrato.cents, from + .25);
        wave.connect(depth);
        for (const s of strings) depth.connect(s.detune);
        run(wave)
    }
    if (x.noise) {
        const breath = c.createBufferSource();
        breath.buffer = noiseOf(c, e.sound, x.noise);
        if (x.noise.follow) breath.playbackRate.value = clamp(f / hz(60), .25, 4);
        if (x.noise.stay) {
            breath.loop = true;
            breath.loopStart = CHIFF;
            breath.loopEnd = CHIFF + BREATH
        }
        breath.connect(v);
        run(breath)
    }
    pan.pan.value = e.pan;
    if (e.rough) {
        // As in audio.js: loudness that trembles about 70 times a second is heard as a rough tone.
        const tremor = c.createOscillator(),
            depth = c.createGain(),
            shaken = c.createGain();
        tremor.frequency.value = 70;
        depth.gain.value = e.rough / 2;
        shaken.gain.value = 1 - e.rough / 2;
        tremor.connect(depth).connect(shaken.gain);
        v.connect(shaken).connect(pan);
        run(tremor)
    } else v.connect(pan);
    pan.connect(stripIn(o, e.ch));
    const g = v.gain;
    // The amplifier passes the sound on about 3 ms late, so its loudness rises then, or the note would begin with a click.
    const opens = a + (x.drive ? .003 : 0),
        risen = opens - a + Math.min(x.attack, l * .48);
    g.setValueAtTime(0, a);
    if (opens > a) g.setValueAtTime(0, opens);
    g.linearRampToValueAtTime(amp, a + risen);
    g.exponentialRampToValueAtTime(Math.max(.000001, amp * Math.exp(-(l - risen) / decay)), a + l);
    g.linearRampToValueAtTime(0, end);
    // Cut off from the mix, a note that is over takes up no more of the computer.
    strings[0].onended = () => {
        for (const node of running) node.disconnect();
        pan.disconnect()
    };
    return g
}

/* before playing */
// Computes what these notes will need. Done in the middle of the music, it would make notes late.
function prepareSounds(c, notes) {
    for (const name of new Set(notes.map(e => e.sound))) if (PATCHES[name]?.noise) noiseOf(c, name, PATCHES[name].noise);
    const kit = val('sound2');
    // The click track plays drum 37 at any time.
    if (Object.hasOwn(MORE_KITS, kit)) for (const p of new Set([37, ...notes.filter(e => e.sound === 'Drums').map(e => e.p)])) drumOf(c, kit, p)
}

/* drum kits */
const PULSE = {
    sine: Math.sin,
    triangle: x => 2 / Math.PI * Math.asin(Math.sin(x))
};
// The sound of one drum, loudest at 1.
function drumOf(c, kit, p) {
    return bake(kit + p + ' ' + c.sampleRate, () => {
        const x = MORE_KITS[kit][p] ?? MORE_KITS[kit][38],
            rate = c.sampleRate,
            parts = [...(x.tone ?? []).map(t => (t[6] ?? 0) + t[4] * 7), ...(x.noise ?? []).map(n => (n[5] ?? 0) + n[1] * 7)],
            length = Math.round(rate * Math.max(.05, Math.min(2, Math.max(...parts)))),
            buffer = c.createBuffer(1, length, rate),
            d = buffer.getChannelData(0);
        for (const [f, high, fall, level, decay, wave = 'sine', wait = 0] of x.tone ?? []) {
            const from = Math.round(wait * rate),
                many = wave === 'square' ? Math.max(1, Math.floor((9000 / f + 1) / 2)) : 1;
            // A square wave as the sum of its overtones below 9 kHz, so that none is folded back.
            for (let n = 0; n < many; n++) {
                const w = 2 * Math.PI * f * (2 * n + 1) / rate,
                    keep = Math.exp(-1 / rate / decay),
                    turn = 2 * Math.cos(w);
                let size = level * (wave === 'square' ? 1.27 / (2 * n + 1) : 1);
                if (fall || wave === 'triangle') {
                    const shape = PULSE[wave];
                    for (let i = from; i < length; i++, size *= keep) {
                        const t = (i - from) / rate;
                        d[i] += size * shape(2 * Math.PI * f * (t + (fall ? (high - 1) / fall * (1 - Math.exp(-fall * t)) : 0)))
                    }
                    continue
                }
                // Without a fall each point follows from the two before it, which is quicker. What cannot be heard is left out.
                for (let i = from, was = -Math.sin(w), is = 0, next; i < length && size > 1e-5; i++, size *= keep) {
                    d[i] += size * is;
                    next = turn * is - was;
                    was = is;
                    is = next
                }
            }
        }
        for (const [k, [level, decay, from, to, held = 0, wait = 0]] of (x.noise ?? []).entries()) {
            const start = Math.round(wait * rate),
                all = NOISE(),
                noise = between(samples(length - start, i => all[(k * 9001 + (held ? Math.floor(i / rate * 44100 / (held + 1)) : i)) % all.length]), rate, from, to),
                strength = held ? 1 : Math.sqrt(power(noise)) * 2.5;
            for (let i = start; i < length; i++) d[i] += level * noise[i - start] / strength * Math.exp(-(i - start) / rate / decay)
        }
        between(d, rate, x.high ?? 0, x.low ?? 0);
        const soft = Math.round(.006 * rate);
        for (let i = 0; i < length; i++) d[i] *= Math.min(1, i / (.0004 * rate), (length - 1 - i) / soft);
        const top = loudest(d);
        for (let i = 0; i < length; i++) d[i] /= top;
        return buffer
    })
}

function playDrum(o, e, a) {
    const { c } = o,
        src = c.createBufferSource(),
        v = c.createGain(),
        pan = c.createStereoPanner(),
        kit = val('sound2');
    src.buffer = drumOf(c, kit, e.p);
    pan.pan.value = e.pan;
    v.gain.setValueAtTime(e.v * .245 * ((MORE_KITS[kit][e.p] ?? MORE_KITS[kit][38]).loud ?? 1.4), a);
    src.connect(v).connect(pan).connect(stripIn(o, e.ch));
    src.start(a);
    src.stop(a + src.buffer.length / c.sampleRate);
    src.onended = () => pan.disconnect();
    return v.gain
}
