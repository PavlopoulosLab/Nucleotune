'use strict';
// The instruments and drum kits that came after the first ones, described as data. js/studio/synth.js plays them.
// General MIDI programs, counted from 0.
const MORE_VOICES = {
        Harpsichord: 6,
        'Church organ': 19,
        Celesta: 8,
        Accordion: 21,
        Harmonica: 22,
        Trumpet: 56,
        'French horn': 60,
        Oboe: 68,
        'Pan flute': 75,
        'Pizzicato strings': 45,
        // General MIDI has no bouzouki. A guitar with steel strings comes nearest.
        Bouzouki: 25,
        Banjo: 105,
        Sitar: 104,
        Koto: 107,
        // Overdriven guitar.
        'Electric guitar': 29,
        '8-bit lead': 80
    },
    // The order of the menus. Names that a menu does not offer are left out of it.
    INSTRUMENT_GROUPS = {
        Keys: ['Piano', 'Rhodes', 'Harpsichord', 'Organ', 'Church organ', 'Accordion'],
        Plucked: ['Guitar', 'Clean guitar', 'Electric guitar', 'Bass', 'Harp', 'Banjo', 'Bouzouki', 'Sitar', 'Koto'],
        Strings: ['Violin', 'Cello', 'Pizzicato strings'],
        Winds: ['Flute', 'Pan flute', 'Clarinet', 'Oboe', 'Sax', 'Trumpet', 'French horn', 'Brass', 'Harmonica'],
        'Bells and mallets': ['Bells', 'Celesta', 'Music box', 'Marimba', 'Xylophone', 'Vibraphone', 'Kalimba', 'Steel pan'],
        'Voices and pads': ['Choir', 'Pad'],
        Electronic: ['Synth', '8-bit lead', 'Deep bass', 'Sine', 'Saw', 'Acid'],
        Drums: ['Drums']
    };

// What an instrument may have. Times are in seconds.
// wave     strengths of the overtones, from the fundamental up
// attack, decay, release   how the loudness rises, sinks and ends
// damp     how much sooner a note dies one octave higher: at 1 in half the time
// second   another string, reed or pipe: `ratio` to the pitch, `cents` beside it, its `level` and perhaps a `wave`
// filter   `sweep` lists [cutoff, time]. A cutoff below 40 counts in multiples of the pitch, others are in Hz
// noise    a sound without pitch: a `burst` that dies in `fade` seconds, and breath that will `stay`, around `hz`.
//          With `follow` it moves with the pitch, and `hz` is for middle C
// vibrato  `cents` wide, `hz` fast, and only `after` some time
// slide    starts this many `cents` off and reaches the pitch after `time`
// drive    how hard the sound is pushed into an amplifier
// level    brings all to the same loudness
const PATCHES = {
    // Two sets of strings an octave apart, plucked by quills.
    Harpsichord: { wave: [.55, .8, .9, .75, .7, .55, .5, .42, .36, .3, .26, .22, .18, .15, .12, .1], attack: .003, decay: 1, damp: .5, release: .09, second: { ratio: 2, cents: 2, level: .45 }, filter: { sweep: [[24, 0], [7, .5]] }, noise: { hz: 3800, q: 1, burst: .5, fade: .012 }, level: 1.35 },
    // Pipes of several lengths, with the soft start of a flue pipe.
    'Church organ': { wave: [.6, 1, .16, .75, .05, .3, 0, .5, 0, .05, 0, .18, 0, 0, 0, .16], attack: .06, decay: 40, release: .28, second: { ratio: .5, cents: 5, level: .75, wave: [1, .12, .4, .05, .12] }, noise: { hz: 900, q: 1.2, burst: .12, fade: .05, stay: .012, follow: true }, level: .72 },
    // Steel plates over wooden boxes, struck by felt.
    Celesta: { wave: [1, .03, .01, .1], attack: .004, decay: .7, damp: .35, release: .3, second: { ratio: 4.02, cents: 0, level: .36, wave: [1, .2] }, filter: { sweep: [[14, 0], [1.8, .3]] }, noise: { hz: 1500, q: 1.5, burst: .3, fade: .01 }, level: .88 },
    // Two reeds a little out of tune beat against each other.
    Accordion: { wave: [.9, .6, .75, .5, .55, .3, .34, .2, .2, .12, .12, .08], attack: .045, decay: 30, release: .08, second: { ratio: 1, cents: 14, level: .85 }, filter: { sweep: [[3, 0], [8, .09]] }, level: .9 },
    Harmonica: { wave: [.8, 1, .35, .6, .22, .4, .12, .2, .08, .1], attack: .035, decay: 20, release: .07, filter: { sweep: [[2, 0], [7, .16], [4.5, .5]], q: 2 }, noise: { hz: 2600, q: .8, burst: .1, fade: .04, stay: .035 }, vibrato: { hz: 5.6, cents: 16, after: .18 }, slide: { cents: -70, time: .07 }, level: .97 },
    // Brass grows brighter as it is blown.
    Trumpet: { wave: [.6, .85, 1, .95, .85, .72, .58, .45, .34, .26, .18, .13], attack: .03, decay: 14, release: .06, filter: { sweep: [[1.3, 0], [15, .1], [8, .35]] }, noise: { hz: 1800, q: .8, burst: .14, fade: .02 }, vibrato: { hz: 5, cents: 9, after: .45 }, slide: { cents: -45, time: .035 }, level: 1.32 },
    'French horn': { wave: [1, .75, .42, .2, .1, .05, .025], attack: .07, decay: 16, release: .14, filter: { sweep: [[1.1, 0], [3.6, .13], [2.4, .5]] }, noise: { hz: 500, q: .8, burst: .1, fade: .05 }, slide: { cents: -25, time: .06 }, level: .93 },
    // A nasal tone: the reed favors the same high range on every note.
    Oboe: { wave: [.22, .4, 1, .95, .5, .14, .1, .16, .12, .06, .03], attack: .018, decay: 20, release: .07, filter: { type: 'peaking', q: 1.1, gain: 7.5, sweep: [[1250, 0]] }, vibrato: { hz: 5.6, cents: 14, after: .2 }, level: .8 },
    'Pan flute': { wave: [1, .03, .16, .01, .03], attack: .028, decay: 9, release: .1, noise: { hz: 523, q: 3, burst: 1.1, fade: .045, stay: .16, follow: true }, vibrato: { hz: 4.8, cents: 11, after: .3 }, slide: { cents: -35, time: .06 }, level: .66 },
    // Several players pluck almost together.
    'Pizzicato strings': { wave: [1, .6, .3, .22, .12, .08, .05], attack: .005, decay: .15, damp: .3, release: .09, second: { ratio: 1, cents: 11, level: .8 }, filter: { sweep: [[9, 0], [1.6, .12]] }, noise: { hz: 420, q: 1, burst: .7, fade: .014 }, level: 1.2 },
    // Two steel strings side by side, played with a plectrum.
    Bouzouki: { wave: [.7, 1, .75, .55, .5, .3, .34, .2, .22, .12, .14, .08], attack: .003, decay: .55, damp: .4, release: .16, second: { ratio: 1, cents: 8, level: .9 }, filter: { sweep: [[20, 0], [4, .45]] }, noise: { hz: 3000, q: 1.2, burst: .55, fade: .009 }, level: 1.15 },
    // Strings over a drum skin: loud, bright and soon gone.
    Banjo: { wave: [.45, .8, 1, .85, .9, .5, .55, .34, .3, .2, .14, .1], attack: .002, decay: .26, damp: .45, release: .12, filter: { sweep: [[24, 0], [5, .25]], q: 2 }, noise: { hz: 750, q: 2.5, burst: .55, fade: .022 }, level: 1.75 },
    // The strings buzz on the flat bridge: overtones bloom after the pluck, over strings that ring along.
    Sitar: { wave: [.55, .5, .8, .7, .95, .8, .9, .7, .75, .55, .5, .4, .35, .28, .2, .16], attack: .003, decay: 1.1, damp: .35, release: .3, second: { ratio: 2, cents: -6, level: .3, wave: [1, .3, .6, .2, .5, .2, .4] }, filter: { sweep: [[3, 0], [15, .1], [3.5, .9]], q: 5 }, noise: { hz: 3400, q: 1, burst: .3, fade: .008 }, slide: { cents: 65, time: .09 }, level: 1.2 },
    // A hard pluck whose pitch sinks to its place.
    Koto: { wave: [1, .5, .62, .16, .4, .1, .22, .05, .1], attack: .002, decay: .6, damp: .45, release: .2, filter: { sweep: [[22, 0], [2.4, .3]] }, noise: { hz: 2200, q: 2, burst: .8, fade: .008 }, slide: { cents: 32, time: .05 }, level: 1.25 },
    // Two waves pushed into an amplifier, behind the dull cone of its loudspeaker.
    'Electric guitar': { wave: [1, .7, .5, .36, .26, .18, .12, .08], attack: .004, decay: 2.4, release: .1, second: { ratio: 1, cents: 6, level: .7 }, drive: 5, filter: { sweep: [[4200, 0], [2700, .5]] }, vibrato: { hz: 5, cents: 14, after: .35 }, level: .65 },
    // A pulse that is on for a quarter of the time, as in early home computers.
    '8-bit lead': { wave: Array.from({ length: 24 }, (_, i) => Math.abs(Math.sin((i + 1) * Math.PI / 4)) / (i + 1)), attack: .002, decay: 1.4, release: .02, vibrato: { hz: 6.5, cents: 22, after: .16 }, level: .9 }
};

// Drums. tone: [Hz, how many times higher it starts, how fast it falls, level, decay, wave]. noise: [level, decay, from Hz, to Hz, held].
// `held` keeps each random number for a while, as old sound chips did. `wait` starts a sound again after some time, as hands that clap.
const METAL = [205, 304, 370, 523, 540, 800],
    metal = (level, decay) => METAL.map(f => [f * 1.6, 1, 0, level, decay, 'square']);
const MORE_KITS = {
    'Rock kit': {
        36: { loud: 1.85, tone: [[50, 4, 38, 1, .16], [100, 3, 60, .3, .05]], noise: [[.5, .006, 1500, 6000]] },
        37: { loud: 1.52, tone: [[1650, 1, 0, .5, .014], [430, 1.2, 50, .5, .02]], noise: [[.4, .012, 1500, 7000]] },
        38: { loud: 1.74, tone: [[188, 1.6, 60, .75, .07], [332, 1.3, 60, .3, .04]], noise: [[.8, .085, 1400, 9000]] },
        40: { loud: 1.85, tone: [[215, 1.5, 60, .7, .05], [395, 1.2, 60, .4, .05]], noise: [[.7, .06, 2200, 11000]] },
        42: { loud: .84, tone: metal(.05, .03), noise: [[.6, .028, 7000, 15000]] },
        45: { loud: 1.48, tone: [[92, 1.9, 22, 1, .22], [150, 1.7, 30, .25, .08]], noise: [[.2, .02, 600, 4000]] },
        46: { loud: .85, tone: metal(.05, .2), noise: [[.55, .22, 6500, 15000]] },
        49: { loud: 1.14, tone: metal(.03, .4), noise: [[.7, .42, 3500, 14000], [.3, .06, 1200, 6000]] },
        52: { loud: 1.07, tone: [[610, 1, 0, .12, .3, 'square'], ...metal(.05, .3)], noise: [[.6, .28, 2200, 9000]] },
        53: { loud: .69, tone: [[2150, 1, 0, .4, .3], [3480, 1, 0, .3, .24], [5320, 1, 0, .16, .16]], noise: [[.15, .1, 6000, 14000]] }
    },
    '808 kit': {
        36: { loud: 1.34, tone: [[46, 2.4, 45, 1, .42]], noise: [[.12, .004, 800, 4000]] },
        37: { loud: 1.57, tone: [[1720, 1, 0, .7, .012], [505, 1, 0, .6, .014]] },
        // Hands that clap almost together.
        38: { loud: 1.63, noise: [[.7, .008, 800, 2400], [.7, .008, 800, 2400, 0, .011], [.9, .09, 800, 2400, 0, .022]] },
        40: { loud: 1.78, tone: [[182, 1.3, 70, .7, .075], [334, 1.1, 70, .35, .045]], noise: [[.55, .1, 2800, 12000]] },
        42: { loud: .92, tone: metal(.13, .025), high: 7000 },
        45: { loud: 1.22, tone: [[88, 1.7, 18, 1, .26]], noise: [[.06, .05, 300, 1500]] },
        46: { loud: 1.01, tone: metal(.13, .24), high: 7000 },
        49: { loud: 1.14, tone: metal(.12, .4), noise: [[.35, .3, 5000, 14000]], high: 4500 },
        52: { loud: 1.19, tone: metal(.13, .3), high: 2600 },
        // Two square waves make the well-known cowbell.
        53: { loud: 1.42, tone: [[540, 1, 0, .5, .11, 'square'], [800, 1, 0, .5, .11, 'square']], low: 4500, high: 450 }
    },
    '8-bit kit': {
        36: { loud: 1.63, tone: [[58, 6, 34, 1, .1, 'triangle']] },
        37: { loud: .87, tone: [[1480, 1, 0, .6, .016, 'square']] },
        38: { loud: 1.45, tone: [[190, 2.2, 60, .4, .04, 'triangle']], noise: [[.8, .07, 0, 0, 6]] },
        40: { loud: 1.18, tone: [[240, 2, 60, .3, .03, 'triangle']], noise: [[.8, .1, 0, 0, 4]] },
        42: { loud: .73, noise: [[.7, .018, 0, 0, 1]] },
        45: { loud: 1.54, tone: [[105, 3, 20, 1, .14, 'triangle']] },
        46: { loud: .62, noise: [[.7, .1, 0, 0, 1]] },
        49: { loud: .7, noise: [[.8, .28, 0, 0, 3]] },
        52: { loud: .73, noise: [[.8, .2, 0, 0, 9]] },
        53: { loud: .63, tone: [[988, 1, 0, .5, .05, 'square'], [1319, 1, 0, .5, .16, 'square', .06]] }
    },
    'Latin percussion': {
        // Low conga, clave, slapped conga and high bongo.
        36: { loud: 1.34, tone: [[98, 1.25, 40, 1, .2], [205, 1.1, 40, .2, .06]], noise: [[.18, .008, 500, 3000]] },
        37: { loud: 1.15, tone: [[2480, 1, 0, 1, .022], [4900, 1, 0, .2, .01]] },
        38: { loud: 1.85, tone: [[290, 1.1, 60, .5, .03], [1050, 1, 0, .35, .02]], noise: [[.8, .022, 1000, 5500]] },
        40: { loud: 1.55, tone: [[405, 1.12, 60, 1, .06], [780, 1.1, 60, .3, .025]], noise: [[.25, .006, 1500, 7000]] },
        // Shaker.
        42: { loud: .79, noise: [[.35, .012, 5000, 11000], [.8, .03, 5000, 12000, 0, .022]] },
        // Open high conga.
        45: { loud: 1.34, tone: [[196, 1.12, 45, 1, .17], [402, 1.1, 45, .22, .05]], noise: [[.15, .008, 800, 3500]] },
        // A long shake.
        46: { loud: .91, noise: [[.5, .1, 4500, 11000], [.6, .06, 5000, 12000, 0, .07]] },
        // Timbale cymbal, struck timbale and cowbell.
        49: { loud: 1.22, tone: metal(.05, .3), noise: [[.6, .3, 3000, 12000]] },
        52: { loud: 1.48, tone: [[520, 1.1, 40, .8, .1], [860, 1, 0, .5, .08], [1490, 1, 0, .3, .05]], noise: [[.3, .02, 1500, 8000]] },
        53: { loud: 1.48, tone: [[587, 1, 0, .6, .09, 'square'], [845, 1, 0, .45, .08, 'square'], [2520, 1, 0, .1, .03]], low: 6500, high: 400 }
    }
};
// What the drums of a kit are called in General MIDI, where they are not the usual ones: [note, name].
const KIT_NOTES = {
    '808 kit': { 38: [39, 'Hand clap'], 40: [38, 'Snare'], 53: [56, 'Cowbell'] },
    'Latin percussion': { 36: [64, 'Low conga'], 37: [75, 'Claves'], 38: [62, 'Muted conga'], 40: [60, 'High bongo'], 42: [70, 'Maracas'], 45: [63, 'Open conga'], 46: [69, 'Cabasa'], 52: [65, 'Timbale'], 53: [56, 'Cowbell'] }
};
