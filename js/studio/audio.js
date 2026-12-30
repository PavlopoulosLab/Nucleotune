'use strict';
// Web Audio synth and transport.
const noteListeners = [],
    silenceListeners = [];

function playNote(e, at) {
    let internal = true;
    for (const listen of noteListeners)
        if (listen(e, at) === false) internal = false;
    if (internal) sound(chain, e, at)
}
const tones = {
    Piano: [.006, .9, 1, .42, .23, .09, .04],
    Rhodes: [.009, 1.35, 1, .09, .23, .04, .06],
    Guitar: [.004, .64, 1, .54, .24, .21, .08, .08],
    'Clean guitar': [.006, .83, 1, .34, .15, .25, .1],
    Harp: [.008, 1.15, 1, .33, .13, .06],
    Bass: [.012, .73, 1, .41, .13, .09],
    'Deep bass': [.015, 1.2, 1, .18, .04],
    Violin: [.052, 5, 1, .53, .44, .28, .19, .1, .09, .08],
    Cello: [.07, 5, 1, .7, .41, .25, .06],
    Flute: [.037, 6, 1, .12, .04],
    Clarinet: [.022, 4, 1, .06, .49, .04, .21],
    Brass: [.035, 4, 1, .73, .47, .33, .18, .05],
    Sax: [.029, 3, 1, .61, .25, .36, .13],
    Marimba: [.004, .38, 1, .02, .04, .35],
    Xylophone: [.002, .21, 1, .19, .03, .45, .16],
    Kalimba: [.002, .48, 1, .03, .16, .03, .31],
    'Music box': [.003, .74, 1, .04, .08, .2, .17],
    Bells: [.003, 1.15, 1, .17, .1, .4, .06, .21],
    Organ: [.009, 8, 1, .64, .04, .28, .04, .07],
    Choir: [.085, 5, 1, .22, .46, .18, .12],
    Pad: [.12, 8, 1, .19, .12, .19],
    Synth: [.014, 2, 1, .46, .32, .23, .17, .13, .1],
    'Steel pan': [.005, .53, 1, .53, .02, .22, .11],
    Vibraphone: [.007, 1.33, 1, .02, .03, .12]
};

// The overtones of an instrument, made duller (0) or brighter (1). Without a value they are left alone.
const overtones = (h, bright) => bright === undefined ? h : Array.from({ length: Math.max(8, h.length) }, (_, i) => (h[i] ?? 0) * (i + 1) ** (bright - 1) + (i ? .6 * bright / (i + 1) : 0));

// `master` holds the mix together at the end. Separate tracks do without, so that they add up to the mix.
// `dry` leaves out every effect, for listening tests.
function routing(c, master = true, dry = false) {
    let bus = c.createGain(),
        hp = c.createBiquadFilter(),
        lp = c.createBiquadFilter(),
        comp = master ? c.createDynamicsCompressor() : c.createGain(),
        vol = c.createGain(),
        fade = c.createGain(),
        an = c.createAnalyser(),
        waving = [];
    hp.type = 'highpass';
    lp.type = 'lowpass';
    hp.Q.value = lp.Q.value = -3;
    if (master) {
        comp.threshold.value = -16;
        comp.ratio.value = 5;
        comp.attack.value = .004
    }
    fade.gain.value = 1;
    an.fftSize = 4096;
    bus.connect(hp);
    hp.connect(lp);
    for (const out of dry ? [lp] : effects(c, lp, waving)) out.connect(comp);
    (master && !dry ? limiter(c, comp) : comp).connect(vol).connect(fade).connect(an).connect(c.destination);
    let o = {
        bus,
        hp,
        lp,
        vol,
        fade,
        an,
        c,
        cache: new Map(),
        waves: new Map(),
        strips: new Map(),
        waving,
        limited: limited()
    };
    filter(o);
    return o
}

// Ends a sound path. It fades for a few milliseconds first, because a sudden end is heard as a click.
function drop(o) {
    if (o.c.state !== 'running') return unplug(o);
    const g = o.fade.gain,
        now = o.c.currentTime,
        level = o.level?.(now) ?? 1;
    g.cancelScheduledValues(now);
    g.setValueAtTime(level, now);
    g.linearRampToValueAtTime(0, now + .015);
    setTimeout(() => unplug(o), 40)
}
// The browser goes on computing whatever feeds a meter, and waves that nobody stops.
function unplug(o) {
    o.vol.disconnect();
    o.an.disconnect();
    for (const s of o.strips.values()) s.end.disconnect();
    for (const wave of o.waving) wave.stop()
}

function filter(o = chain) {
    if (!o) return;
    let by = $('bypass').checked;
    o.hp.frequency.value = by ? 0 : num('lo');
    o.lp.frequency.value = by ? o.c.sampleRate / 2 : num('hi');
    o.vol.gain.value = num('volume') / 100
}

function sound(o, e, at) {
    // The later instruments and kits are played in synth.js.
    if (Object.hasOwn(PATCHES, e.sound)) return playPatch(o, e, at);
    if (e.sound === 'Drums' && Object.hasOwn(MORE_KITS, val('sound2'))) return playDrum(o, e, at);
    let {
        c,
        cache,
        waves
    } = o, v = c.createGain(), pan = c.createStereoPanner(), a = at, p = e.p, n = e.sound, l = e.l, src, amp = e.v * .245, attack = .003, decay = 1, release = .06;
    if (n === 'Drums') {
        let kit = val('sound2'),
            key = kit + p;
        src = c.createBufferSource();
        if (!cache.has(key)) {
            let buf = c.createBuffer(1, Math.round(c.sampleRate * .52), c.sampleRate),
                d = buf.getChannelData(0),
                last = 0;
            for (let i = 0; i < d.length; i++) {
                let t = i / c.sampleRate,
                    noise = 2 * rnd(i + 59) - 1,
                    click = noise - last;
                last = noise;
                let f = kit === 'Hand percussion' ? 1.75 : kit === 'Electronic' ? .84 : 1;
                d[i] = p === 36 || p === 45 ? Math.sin(6.283 * f * ((p === 36 ? 52 : 112) * t + 2.6 * (1 - Math.exp(-45 * t)))) * Math.exp(-10 * t) : p === 37 ? (.6 * Math.sin(6.28 * t * 815 * f) + noise * .3) * Math.exp(-52 * t) : p === 38 || p === 40 ? (noise * .6 + Math.sin(6.28 * t * 186 * f) * .54) * Math.exp(-21 * t) : p === 49 ? noise * .55 * Math.exp(-7 * t) : p === 52 ? noise * Math.sin(6.28 * t * 430 * f) * .7 * Math.exp(-10 * t) : p === 53 ? (Math.sin(6.28 * t * 1240 * f) + Math.sin(6.28 * t * 1873 * f)) * .28 * Math.exp(-8 * t) : click * .34 * Math.exp(-(p === 42 ? 63 : 14) * t)
            }
            cache.set(key, buf)
        }
        src.buffer = cache.get(key);
        l = .48;
        amp *= kit === 'Soft brushes' ? .59 : 1.55;
        attack = .0003
    } else {
        let [aa, dd, ...h] = tones[n];
        attack = Math.min(aa, l * .48);
        decay = dd;
        release = dd > 3 ? .12 : Math.min(.33, dd * .35);
        const key = n + (e.bright ?? '');
        if (!waves.has(key)) {
            const parts = overtones(h, e.bright);
            waves.set(key, c.createPeriodicWave(new Float32Array(parts.length + 1), new Float32Array([0, ...parts])))
        }
        src = c.createOscillator();
        src.frequency.value = hz(p);
        src.setPeriodicWave(waves.get(key));
        if (['Violin', 'Choir', 'Flute', 'Cello', 'Sax', 'Pad'].includes(n) && l > .15) {
            let mod = c.createOscillator(),
                depth = c.createGain();
            mod.frequency.value = n === 'Pad' ? 1.8 : 5.1;
            depth.gain.value = n === 'Flute' ? 5 : 12;
            mod.connect(depth).connect(src.detune);
            mod.start(a);
            mod.stop(a + l + release)
        }
    }
    pan.pan.value = e.pan;
    src.connect(v);
    if (e.rough && n !== 'Drums') {
        // Loudness that trembles about 70 times a second is heard as a rough tone.
        const tremor = c.createOscillator(),
            depth = c.createGain(),
            shaken = c.createGain();
        tremor.frequency.value = 70;
        depth.gain.value = e.rough / 2;
        shaken.gain.value = 1 - e.rough / 2;
        tremor.connect(depth).connect(shaken.gain);
        v.connect(shaken).connect(pan).connect(stripIn(o, e.ch));
        tremor.start(a);
        tremor.stop(a + l + release + .005)
    } else v.connect(pan).connect(stripIn(o, e.ch));
    let g = v.gain;
    g.setValueAtTime(0, a);
    g.linearRampToValueAtTime(amp, a + attack);
    g.exponentialRampToValueAtTime(Math.max(.000001, amp * Math.exp(-l / decay)), a + l);
    g.linearRampToValueAtTime(0, a + l + release);
    src.start(a);
    src.stop(a + l + release + .005);
    return g
}

// Set while the last notes ring out. The piece is then over, although the player still runs.
let ringing = false;
// Where the player stands. Once the piece is over and only rings, that is its first column again.
const place = () => ringing ? A : pos;

function silence() {
    if (chain) {
        drop(chain);
        chain = null
    }
    restMeters();
    clearInterval(timer);
    // One that fails must not keep the others, or the player, from stopping.
    for (const f of silenceListeners) try {
        f()
    } catch (e) {
        console.error(e)
    }
    playing = false;
    $('play').textContent = '▶︎ Play';
    if (ringing) {
        ringing = false;
        pos = A;
        if (cols.length) draw()
    }
}

// Counts the starts and stops, so that a start that still waits for its sound knows when it is no longer wanted.
let latestStart = 0;

function stop() {
    latestStart++;
    silence();
    pos = A;
    if (cols.length) draw()
}
// `notes` are those about to be played.
async function audio(notes = []) {
    // An iPhone mutes a page when its silent switch is on, unless the page says that it plays music.
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    ctx ??= new AudioContext();
    // Before the wait, because the clock is read after it.
    prepareSounds(ctx, notes);
    await ctx.resume()
}
// A phone pauses the sound for a call or behind another app, and lets it go on only from a touch.
window.addEventListener('touchend', () => ctx && ctx.state !== 'running' && ctx.resume().catch(() => {}));
// The seconds that a letter sounds when it is heard alone.
const heardLength = x => .45 * (lengths[x] ?? 1);
async function audition(x) {
    if (map[x] < 0) return;
    await audio();
    let o = routing(ctx);
    const l = heardLength(x);
    sound(o, {
        sound: 'Piano',
        p: map[x],
        l,
        v: 1,
        pan: 0,
        bright: kind === 'Protein' ? brightness(x) : undefined
    }, ctx.currentTime);
    setTimeout(() => drop(o), l * 1000 + 1050)
}
// Notes that are played apart from the music, such as the tree or a finding: [{ at, sound, p, l, v, pan }], `at` in seconds.
let asideOut = null;
function hushAside() {
    if (asideOut) drop(asideOut);
    asideOut = null
}
silenceListeners.push(hushAside);
async function playAside(list) {
    if (!list.length) return;
    await audio();
    // This also ends one that still sounds.
    silence();
    const o = asideOut = routing(ctx),
        now = ctx.currentTime + .1;
    for (const { at, ...e } of list) sound(o, e, now + at);
    setTimeout(() => {
        if (asideOut === o) hushAside()
    }, (Math.max(...list.map(e => e.at + e.l)) + 3) * 1000)
}
// Set just before playback starts again by itself, after a jump or a change of settings.
let resuming = false,
    // When each pass of the music that plays began.
    passes = [];
// While the position is dragged, the sound starts again at once for the first jump and then no more often than this.
const JUMP_MS = 150;
let jumping = null,
    // The position has moved on, and the sound has yet to follow.
    behind = false;
function jumpSound() {
    if (jumping) {
        behind = true;
        // The pictures that read the clock are there already.
        start = ctx.currentTime - plan[pos - A].t;
        return
    }
    resuming = true;
    play().catch(e => tell(e.message));
    jumping = setTimeout(() => {
        jumping = null;
        if (behind && playing) jumpSound()
    }, JUMP_MS)
}
// Beats between two times, for the click track. The first beat of a bar is louder.
function clicks(from, to, at) {
    const { dt, ticks, n } = timing(),
        beat = dt * ticks / n;
    for (let b = Math.ceil(from / beat - 1e-6); b * beat < to - 1e-6; b++)
        if (at + b * beat >= ctx.currentTime - .05) sound(chain, { sound: 'Drums', p: 37, l: .1, v: (b % n + n) % n ? .5 : .95, pan: 0 }, Math.max(ctx.currentTime, at + b * beat))
}
async function play() {
    const count = resuming ? 0 : ['Off', '1 bar', '2 bars'].indexOf(view === 'music' ? val('countIn') : 'Off');
    resuming = false;
    if (!plan.length) return;
    const mine = ++latestStart;
    await audio(events());
    if (mine !== latestStart) return;
    silence();
    behind = false;
    chain = routing(ctx);
    playing = true;
    $('play').textContent = 'Ⅱ Pause';
    let cursor = pos - A;
    // The range box moves A and B while it is pulled. What plays keeps the range and the notes it began with.
    const from = A,
        to = B,
        notes = plan,
        { dt, ticks } = timing(),
        duration = plan.length * dt,
        wait = count * ticks * dt;
    // Clicks and your own notes do not swing, so they may stand before the other notes of their column.
    start = ctx.currentTime + .06 - Math.min(wait || clicking() ? cursor * dt : plan[cursor].t, ...plan[cursor].a.filter(e => isTake(e.src)).map(e => e.at));
    if (wait) {
        // The clicks lead up to the music, each on its own beat of the bar.
        start += wait;
        clicks(cursor * dt - wait, cursor * dt, start)
    }
    fade(chain, cursor * dt, start + cursor * dt, duration, !$('loop').checked);
    // When the pass began whose notes are being set. With Loop on it runs ahead of `start`, the pass that is heard.
    let origin = start;
    passes = [start];
    const first = start,
        begins = start + cursor * dt;
    // The one note of a whole gap may have begun before this place. What is left of it is played.
    const here = notes[cursor].t;
    for (const x of notes.slice(0, cursor)) for (const e of x.a) if (e.held && e.at + e.l > here + .05) playNote({ ...e, l: e.at + e.l - here }, Math.max(ctx.currentTime, start + here));
    // Switching Loop on or off changes which pass is the last, and so whether this one fades out.
    chain.fadeAgain = () => {
        const at = Math.max(ctx.currentTime, begins);
        fade(chain, at - origin, at, duration, !$('loop').checked, origin === first)
    };

    function tick() {
        if (!playing || behind) return;
        let t = ctx.currentTime - start;
        while (t >= duration && start < origin) {
            start += duration;
            passes.push(start);
            pos = from;
            t = ctx.currentTime - start
        }
        if (t >= duration) {
            if ($('loop').checked) {
                // Loop may be switched on while the end rings. The music then starts from its first note.
                start += ringing ? t : duration;
                passes.push(start);
                origin = start;
                ringing = false;
                cursor = 0;
                pos = from;
                t = ctx.currentTime - start
            } else if (t > duration + (num('fadeOut') ? 1 : soundTail() - 1)) {
                // After a fade nothing is left to ring out. soundTail counts two seconds without effects. Here one is enough.
                stop();
                return
            } else ringing = true
        }
        for (const soon = ctx.currentTime + .13;;) {
            // A column is sent by its time without swing, because your own notes and the clicks stand there.
            while (cursor < notes.length && origin + cursor * dt < soon) {
                for (let e of notes[cursor].a)
                    if (origin + e.at >= ctx.currentTime - .05) playNote(e, Math.max(ctx.currentTime, origin + e.at));
                if (clicking()) clicks(cursor * dt, (cursor + 1) * dt, origin);
                cursor++
            }
            // The next pass is begun before this one ends, so that its first notes are on time too.
            if (cursor < notes.length || ringing || !$('loop').checked || origin + duration >= soon) break;
            origin += duration;
            cursor = 0
        }
        let k = pos;
        while (pos < to && notes[pos - from + 1]?.t <= t) pos++;
        if (k !== pos || pos === from) draw()
    }
    timer = setInterval(tick, 28);
    tick();
    let current = chain;

    function loop() {
        if (playing && current === chain) {
            if ([1, 3].includes(page) && performance.now() - last > 32) {
                page === 1 ? showMeters() : spectrum();
                last = performance.now()
            }
            requestAnimationFrame(loop)
        }
    }
    loop()
}

function seek(i) {
    if (i < A || i > B) {
        A = 0;
        B = L - 1;
        $('from').value = 1;
        $('to').value = L;
        prepare()
    }
    ringing = false;
    pos = clamp(i, A, B);
    if (playing) jumpSound();
    draw()
}

function refresh() {
    let restart = playing && !ringing;
    silence();
    document.querySelectorAll('output').forEach(o => o.value = val(o.id.slice(0, -3)));
    try {
        prepare()
    } catch (e) {
        plan = [];
        $('length').textContent = e.message;
        tell(e.message);
        return
    }
    draw();
    showDesk();
    if (page === 8) lab();
    if (page === 4 || page === 33) analysis();
    if (page === 3) spectrum();
    if (restart) {
        resuming = true;
        play().catch(e => tell(e.message))
    }
}
$('loop').onchange = () => chain?.fadeAgain?.();
