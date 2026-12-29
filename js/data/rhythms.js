'use strict';
// The styles that came after the first fifteen, and the rhythms of their bands, described as data. js/studio/rhythm.js plays them.
// Name, rhythm, beats per minute, key, palette, chords, an instrument for each role, what it is like, and what differs from the usual settings.
// Only settings that every style sets belong here (presetValues in js/studio/model.js), or they would stay on in the next style.
const SIXTEENTHS = { step: 'Sixteenth note', form: 'Full ensemble' };
const MORE_STYLES = [
    ['Loud garage', 'Rock', 128, 'E', 'Minor pentatonic', '1645', 'Electric guitar|Organ|Electric guitar|Bass|Harmonica|Piano', 'Overdriven guitars, a bass in steady eighths and a hard backbeat.', { sound2: 'Rock kit', back0: 42 }],
    ['Corner strut', 'Funk', 96, 'E', 'Dorian', '1415', 'Sax|Trumpet|Clean guitar|Bass|Organ|Clean guitar', 'Short guitar chords and a bass full of gaps around a heavy first beat.', { ...SIXTEENTHS, density: 62, sustain: 70, swing: 12, sound2: 'Rock kit' }],
    ['Glitter floor', 'Disco', 118, 'A', 'Minor', '1645', 'Violin|Brass|Rhodes|Bass|Pizzicato strings|Clean guitar', 'Four kicks to the bar, open hats between them and a bass that jumps in octaves.', { sound2: 'Rock kit' }],
    ['Concrete basement', 'Techno', 132, 'C', 'Minor pentatonic', '1111', 'Synth|Marimba|Synth|Deep bass|Bells|Organ', 'One chord, a relentless kick and a bass on every offbeat.', { sound2: '808 kit', human: 0, back0: 40 }],
    ['Rooftop cipher', 'Hip-hop', 88, 'D', 'Minor pentatonic', '1415', 'Flute|Vibraphone|Rhodes|Deep bass|Piano|Choir', 'A laid-back beat with a deep kick, a dry clap and plenty of space.', { ...SIXTEENTHS, density: 52, swing: 24, sound2: '808 kit' }],
    ['Tiny pixels', 'Chiptune', 144, 'C', 'Major', '1564', '8-bit lead|Music box|8-bit lead|Synth|8-bit lead|Xylophone', 'Chords broken into quick single notes, as early game computers played them.', { human: 0, sound2: '8-bit kit', back0: 40 }],
    ['Hot pavement', 'Salsa', 184, 'G', 'Major', '1451', 'Trumpet|Flute|Piano|Bass|Brass|Vibraphone', 'A piano montuno and a bass that arrives early, held together by the son clave.', { sound2: 'Latin percussion' }],
    ['Feathers and drums', 'Samba', 100, 'D', 'Major', '1625', 'Flute|Guitar|Guitar|Bass|Brass|Kalimba', 'Two beats to a bar, a low drum on the second and shakers that never rest.', { ...SIXTEENTHS, meter: '2/4', density: 66, sound2: 'Latin percussion' }],
    ['Red curtain', 'Tango', 122, 'D', 'Harmonic minor', '1451', 'Accordion|Violin|Piano|Bass|Cello|Clarinet', 'An accordion over clipped piano chords and the uneven step of a habanera bass.', { sustain: 72, form: 'Trade phrases', sound2: 'Soft brushes', back2: 34 }],
    ['Front porch', 'Country', 112, 'G', 'Major pentatonic', '1451', 'Harmonica|Banjo|Guitar|Bass|Violin|Piano', 'A bass note, then a strummed chord, with brushes rolling along like a train.', { ...SIXTEENTHS, density: 62, sound2: 'Soft brushes' }],
    ['Slow horizon', 'Cinematic', 76, 'D', 'Minor', '1645', 'French horn|Violin|Choir|Cello|Oboe|Celesta', 'Long chords, a patient cello and a few low drum hits far away.', { sustain: 130, fxEcho: 30, sound2: 'Rock kit', back2: 46 }],
    ['Harbor tavern', 'Zeibekiko', 36, 'D', 'Harmonic minor', '1451', 'Bouzouki|Clarinet|Guitar|Bass|Accordion|Violin', 'The slow Greek solo dance: nine beats to a bar, counted 2 + 2 + 2 + 3, with a strum just after the beat.', { ...SIXTEENTHS, meter: '9/8', density: 60, back0: 62, sound2: 'Hand percussion' }],
    ['Desert caravan', 'Arabic maqsum', 96, 'D', 'Hijaz', '1471', 'Violin|Flute|Bouzouki|Bass|Accordion|Clarinet', 'Arab music in the Hijaz mode, with its wide step between the second and third notes, over the maqsum rhythm of a darbuka.', { sound2: 'Hand percussion' }],
    ['Spice market', 'Oriental tsifteteli', 112, 'A', 'Hijaz', '1471', 'Clarinet|Violin|Bouzouki|Bass|Accordion|Flute', 'The oriental belly dance of Greece and Anatolia: a clarinet over the swaying tsifteteli beat.', { sound2: 'Hand percussion' }],
    ['Village square', 'Kalamatianos', 132, 'A', 'Minor', '1415', 'Clarinet|Violin|Bouzouki|Bass|Accordion|Guitar', 'The Greek circle dance in seven, counted 3 + 2 + 2, with clarinet and violin leading the line.', { meter: '7/8', sound2: 'Hand percussion' }],
    ['Brass wedding', 'Balkan brass', 152, 'E', 'Harmonic minor', '1451', 'Trumpet|Clarinet|Accordion|Bass|Brass|Sax', 'A Balkan brass band at full speed in nine, counted 2 + 2 + 2 + 3.', { meter: '9/8', sound2: 'Hand percussion', back0: 44 }],
    ['River town', 'Cumbia', 100, 'C', 'Major', '1451', 'Accordion|Flute|Guitar|Bass|Brass|Marimba', 'The Colombian cumbia: an accordion, a scraper going long, short, short, and a hand drum on every offbeat.', { ...SIXTEENTHS, meter: '2/4', sound2: 'Latin percussion' }],
    ['Moss garden', 'Japanese', 70, 'E', 'Hirajoshi', '1645', 'Koto|Flute|Koto|Cello|Bells|Celesta', 'A koto and a breathy flute on the five notes of the Hirajoshi scale, with far-off taiko strokes.', { sustain: 110, density: 50, sound2: 'Hand percussion', fxEcho: 24 }],
    ['Silk road', 'Chinese', 92, 'D', 'Major pentatonic', '1564', 'Violin|Flute|Koto|Cello|Bells|Xylophone', 'A singing fiddle like the erhu, a bamboo flute and a plucked zither, all on five notes.', { sound2: 'Hand percussion' }],
    ['Morning raga', 'Indian', 112, 'C', 'Bhairav', '1111', 'Sitar|Flute|Pad|Cello|Sitar|Bells', 'A sitar over a steady drone in the morning raga Bhairav, with the tabla cycle tintal: sixteen beats in four bars.', { form: 'Full ensemble', sustain: 90, sound2: 'Hand percussion' }]
];

// `steps` in a quarter note. A bar is a run of steps, and | begins the next bar of a pattern that takes several.
// A pattern starts again with every bar, so it is cut short in a shorter meter and goes round in a longer one.
//   .  rest        -  the note before goes on
// chords  x the whole chord, X louder, o softer, p without its third, 1 2 3 one note of it, 4 its first note an octave up. `up` moves them, in octaves
// bass    1 3 5 notes of the chord, 8 the octave, n the first note of the next chord
// drums   X loud, x plain, o soft, by General MIDI number. `opens` is a drum that opens each phrase
// groups  where beams begin, when a bar has just as many steps
// The strokes follow published descriptions: the Greek dances a percussion handout of the University of Athens
// (opencourses.uoa.gr, course ECD9), traditional-rythmes.blogspot.com, playdarbuka.com and the rhythm tables at
// socalfolkdance.org; tintal, maqsum, clave, conga and guban the articles of Wikipedia; the drum kit grooves the guides of
// Native Instruments, MusicRadar, Soundbrenner and bonedo.de. Chords, bass lines and light strokes between are arranged.
const RHYTHMS = {
    // The ride on every beat with a skip after the second and the fourth, the foot on those two, and a bass that walks.
    Swing: {
        steps: 2,
        chords: 'x--x....|...x...x',
        bass: '1-3-5-8-|8-5-3-1-',
        drums: { 36: 'o.o.o.o.', 38: '........|.....o..', 42: '..X...X.', 46: 'X.XoX.Xo' }
    },
    // The shuffle: everyone plays long and short.
    Blues: {
        steps: 2,
        chords: 'xoxoxoxo',
        bass: '11338833',
        drums: { 36: 'X...X...', 38: '..X...X.', 42: 'xoxoxoxo' }
    },
    // The rim has both bars of the clave of the bossa nova.
    Bossa: {
        steps: 2,
        chords: 'x-.x-.x.',
        bass: '1--55--1',
        drums: { 36: 'x..xx..x', 37: 'X..X..X.|..X..X..', 42: 'xoxoxoxo' }
    },
    Waltz: {
        steps: 2,
        chords: '..x.x.',
        bass: '1---..',
        drums: { 36: 'X.....', 38: '..o.o.', 42: '..x.x.' }
    },
    // Two beats of three eighths, and a chord broken into six.
    '6/8': {
        steps: 2,
        chords: '123432',
        bass: '1--5--',
        drums: { 36: 'X.....|X....o', 38: '...X..', 42: 'xooxoo' }
    },
    '7/8': {
        steps: 2,
        chords: '.x.x.xo',
        bass: '1-5-1--',
        drums: { 36: 'X.X.X..', 37: '.o.o.oo', 38: '....x..', 42: 'xoxoxoo' }
    },
    Rock: {
        steps: 2,
        chords: 'p-pppp-p',
        bass: '11111115',
        drums: { 36: 'X..xX...|X..xXx..', 38: '..X...X.', 42: 'xoxoxoxo' },
        opens: 49
    },
    Funk: {
        steps: 4,
        chords: '...x..x....x..x.|...x..x...x..x.x',
        bass: '1..1..8...5.1.81|1..1..8...3.5.5.',
        drums: { 36: 'X..x......x..x..|X..x..x...x.....', 38: '....X..o.o..X..o', 42: 'xoxoxoxoxoxox.xo', 46: '.............x..' },
        opens: 49
    },
    Disco: {
        steps: 2,
        chords: '.x.x.xx.',
        bass: '18181818',
        drums: { 36: 'X.X.X.X.', 38: '..X...X.', 42: 'o.o.o.o.', 46: '.x.x.x.x' },
        opens: 49
    },
    Techno: {
        steps: 2,
        chords: '...x..x.|.x..x...',
        bass: '.1.1.1.1|.1.1.1.8',
        drums: { 36: 'X.X.X.X.', 38: '..x...x.', 42: 'oooooooo', 46: '.x.x.x.x', 37: '.....o..|...o..o.' }
    },
    'Hip-hop': {
        steps: 4,
        chords: 'x-----....x-....|x-----..........',
        bass: '1--..1....1-....|1--..1....5-..1.',
        drums: { 36: 'X.....x...X.....|X.....x..xX.....', 38: '....X.......X...', 42: 'x.o.x.o.x.ooo.x.|x.o.x.ooo.x.o.x.' }
    },
    Chiptune: {
        steps: 2,
        up: 1,
        chords: '12341234|43214321',
        bass: '11811181',
        drums: { 36: 'X...X.x.', 38: '..X...X.', 42: 'xoxoxoxo' }
    },
    // The clave starts with its side of three strokes.
    Salsa: {
        steps: 2,
        up: 1,
        chords: '.x3x.x3x|x.xx.x3x',
        bass: '...5--n-',
        drums: { 37: 'x..x..x.|..x.x...', 38: '..x.....', 45: '......xx', 36: '...x....|........', 42: 'xoxoxoxo', 53: 'x.o.x.oo|x.o.xo.o' }
    },
    Samba: {
        steps: 4,
        chords: 'x..x.x..|x.x..x.x',
        bass: '1--55--1',
        drums: { 36: 'o...X...', 37: 'x.x.xx.x|.x.x.xx.', 42: 'XooxXoox', 53: 'x..o..x.|o..x.o..', 45: '......oo|........' }
    },
    // The step of the habanera: a dotted quarter, an eighth and two quarters.
    Tango: {
        steps: 2,
        chords: 'x.x.x.x.|.x-.x.x.',
        bass: '1--58-5-',
        drums: { 36: 'x..ox.o.', 38: '........|......oo' }
    },
    Country: {
        steps: 4,
        chords: '..x...x...x...x.',
        bass: '1---5---1---5---',
        drums: { 36: 'o...o...o...o...', 38: 'ooXoooXoooXoooXo' }
    },
    Cinematic: {
        steps: 2,
        chords: 'x-------',
        bass: '1---1-5-',
        drums: { 36: 'X.......|x.......', 45: '........|....o.xX' }
    },
    // Short, long, short, long, long, twice, and one beat more: the usual form today. It takes 6 to 10 bars a minute.
    Zeibekiko: {
        steps: 4,
        chords: '.X-x..x-.X-x..x-x-',
        bass: '1---5---1---5---..',
        drums: { 36: 'X...x...x...X.....', 37: '.X.x..x..X.x..X.X.', 42: 'o.o.o.o.o.o.o.o.o.' },
        groups: [4, 4, 4, 6]
    },
    // Doum, tek, rest, tek, doum, rest, tek, rest.
    'Arabic maqsum': {
        steps: 2,
        chords: 'x..x..x.',
        bass: '1-.1-5-.',
        drums: { 36: 'X...X...', 37: '.x.x..x.', 42: 'o.o.o.o.' }
    },
    // The strokes of the maqsum: short, long, short, long, long. The chords answer the bass on the teks.
    'Oriental tsifteteli': {
        steps: 2,
        chords: '.x-x..x-',
        bass: '1---5---',
        drums: { 36: 'X...X...', 37: '.X.x..x.', 42: 'o.o.o.o.' }
    },
    // Three, two, two: the long step first.
    Kalamatianos: {
        steps: 2,
        chords: '..x..x-',
        bass: '1-.5-..',
        drums: { 36: 'X..x...', 37: '.ox.oXo', 42: 'ooooooo' },
        groups: [3, 2, 2]
    },
    'Balkan brass': {
        steps: 2,
        chords: '.x.x.x.x.',
        bass: '1.5.1.5.8',
        drums: { 36: 'X.x.x.X..', 37: '.x.x.x.xx', 42: 'ooooooooo' },
        groups: [2, 2, 2, 3]
    },
    // The scraper goes long, short, short on every beat, and the open drum marks the offbeats.
    Cumbia: {
        steps: 4,
        chords: '..x...x.',
        bass: '1---5-5-',
        drums: { 36: 'X...x...', 42: '..xx..xx', 45: '..X...X.', 46: 'X...X...' }
    },
    // A rising and falling koto figure, and a taiko now and then.
    Japanese: {
        steps: 2,
        chords: '1.2.3...|3.2.1...',
        bass: '1-------',
        drums: { 36: 'X.......|........', 37: '........|....o.o.' }
    },
    // One ban and three yan: the clapper on the first beat, a small drum on the other three.
    Chinese: {
        steps: 2,
        chords: 'x.x.x.xx',
        bass: '1---5---',
        drums: { 37: 'X.......', 45: '..x.x.x.|..x.x.xo' }
    },
    // A drone, and tintal on the tabla: a beat to a quarter note and a cycle to four bars. The bass is silent from the
    // tenth beat to the thirteenth.
    Indian: {
        steps: 2,
        chords: 'x-------',
        bass: '1-------|5-------',
        drums: { 36: 'X.x.x.x.|X.x.x.x.|x.......|..x.x.x.', 37: 'X.....x.', 45: '..x.x...' }
    }
};
