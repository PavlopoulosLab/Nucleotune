// Repairs from the third review of the whole app.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/core/properties.js';
import '../js/core/figures.js';
import '../js/core/plotfigure.js';
import '../js/core/matrix.js';
import '../js/core/readmusic.js';
import '../js/core/alignment.js';
import '../js/core/tree.js';
import '../js/core/melody.js';
import '../js/core/fitschemes.js';
import '../js/core/likeness.js';
import '../js/core/owntracks.js';
import { openStudio, read } from './helpers/studio.js';

const { SS } = globalThis,
    open = (text, type = 'Protein', url) => {
        const page = openStudio({ url, agreed: true });
        page.run(`$('type').value = '${type}'; load(${JSON.stringify(text)}, 'x'); refresh(); 1`);
        return page
    },
    file = (name, text, size = text.length) => `{ name: ${JSON.stringify(name)}, size: ${size}, text: async () => ${JSON.stringify(text)} }`;

/* structures and annotations */
test('each Hear button for structures and annotations puts the others at rest', () => {
    const page = openStudio({ url: '?lib=0' }),
        ids = ['shapeLoud', 'shapeRough', 'shapePitch', 'markAt', 'domainLoud', 'effectRough', 'foldRhythm'],
        now = () => page.run(`${JSON.stringify(ids)}.filter(id => val(id) !== String(SCIENCE_REST[id])).join()`);
    page.run('play = async () => {}; 1');
    const press = id => (page.$(id).click(), now());
    press('hearHarm');
    assert.equal(press('hearTrust'), 'shapeRough');
    press('hearFold');
    assert.equal(press('hearExposure'), 'shapeLoud');
    press('hearDepth');
    assert.equal(press('hearSites'), 'markAt')
});

test('Hear beside a variant starts from the letter without the change', () => {
    const page = openStudio();
    page.run("play = async () => {}; $('type').value = 'Protein'; const whole = TOUR_GLOBIN.entry.sequence.value; load('>HBB P68871\\n' + whole.slice(0, 6) + 'V' + whole.slice(7), 'x'); addKnown([TOUR_GLOBIN]); 1");
    const n = page.run("known[0].variants.findIndex(v => v.at === 6 && v.from === 'E' && v.to === 'V')");
    assert.ok(n >= 0);
    page.run(`hearVariant(${n}); 1`);
    assert.deepEqual(page.run('rows.map(r => r.seq[6])'), ['E', 'V'])
});

test('corrected values of your own change the colors that are kept for the structure', () => {
    const page = open('>a\nACDEFGHK'),
        key = values => {
            page.run(`ownTracks = [{ name: 's', row: -1, values: ${values} }]; ownFresh(); $('ownColor').value = '0'; 1`);
            return page.run('ownColorKey()')
        };
    assert.notEqual(key('[0,1,0,1,0,1,0,1]'), key('[1,0,1,0,1,0,1,0]'))
});

test('parameters in use name the values of your own that shape the sound', () => {
    const page = open('>a\nACDEFGHK');
    page.run("$('mode').value = 'Direct'; ownTracks = [{ name: 'harm', row: -1, values: [0,1,0,1,0,1,0,1] }]; ownFresh(); $('ownPitch').value = '0'; refresh(); 1");
    assert.match(page.run('JSON.stringify(usedParameters())'), /Pitch from your values.*harm/);
    page.run("$('ownPitch').value = ''; refresh(); 1");
    assert.doesNotMatch(page.run('JSON.stringify(usedParameters())'), /harm/)
});

/* files */
test('a GFF file is not placed on old rows when the sequences beside it cannot be read', async () => {
    const page = open('>myseq\nACGTACGTACGTACG', 'DNA'),
        gff = 'chr1\tme\texon\t2\t9\t.\t+\t.\tID=e';
    for (const fasta of [file('new.fasta', '>chr1\nACGT123ACGT'), file('new.fasta', '>chr1\n' + 'ACGT'.repeat(1.5e6))]) {
        await page.wait(`openFile(${fasta}, [${fasta}, ${file('new.gff3', gff)}])`);
        assert.equal(page.run('tracks.length'), 0);
        assert.doesNotMatch(page.$('toast')?.textContent ?? '', /feature/)
    }
    const good = file('new.fasta', '>chr1\nACGTACGTACGT');
    await page.wait(`openFile(${good}, [${good}, ${file('new.gff3', gff)}])`);
    assert.deepEqual(page.run('[rows[0].name, tracks.length]'), ['chr1', 1])
});

test('sequences that come with a structure are opened before it', async () => {
    const page = open('>old\nMKTAYIAKQR'),
        fasta = file('new.fasta', '>fresh\nMVHLTPEEKS'),
        pdb = file('x.pdb', 'ATOM      1  CA  MET A   1      11.104   6.134  -6.504  1.00  0.00           C\n');
    page.run('globalThis.openedNow = []; openStructures = async f => { openedNow.push(rows[0].name + " " + f.length) }; 1');
    await page.wait(`openFile(${pdb}, [${pdb}, ${fasta}])`);
    assert.deepEqual(page.run('openedNow'), ['fresh 1'])
});

test('remarks in FASTA are no residues when sequences are aligned', () => {
    const page = openStudio();
    page.$('alignText').value = ';kinase set\n>a\nMKTAYIAKQR\n;checked by hand\n>b\nMKTAYIKQR';
    assert.deepEqual(page.run('alignInput()'), [{ name: 'a', seq: 'MKTAYIAKQR' }, { name: 'b', seq: 'MKTAYIKQR' }])
});

test('a PDF and a table file keep minus signs and arrows', () => {
    const page = SS.pdfPage({ width: 100, height: 100, items: [{ text: '−0.35 V→I', x: 0, y: 0, size: 10, fill: '#000000' }] }),
        code = JSON.stringify(page);
    assert.match(code, /2d302e3335/);
    assert.doesNotMatch(code, /3f/);
    const studio = openStudio(),
        said = studio.run("cellText({ querySelector: () => null, textContent: ' −0.35 ' })");
    assert.equal(said, '-0.35')
});

test('a wide table keeps its numbers in the PDF', () => {
    const many = 50,
        pages = SS.tablePages({ title: 'Identity', header: ['Row', ...Array.from({ length: many }, (_, i) => String(i + 1))], rows: [['first', ...Array(many).fill('100.0%')]] }),
        texts = pages.flatMap(p => p.items.map(i => i.text));
    assert.equal(texts.filter(t => t === '100.0%').length, many);
    assert.ok(pages[0].items.every(i => i.x === undefined || i.x < pages[0].width));
    // An ordinary table stays on A4.
    assert.ok(Math.abs(SS.tablePages({ title: 't', header: ['a'], rows: [['1']] })[0].width - 793.7) < 1)
});

test('the numbers of a logo count T and U as the same base', () => {
    for (const [type, text, base] of [['RNA', '>a\nACGTTT\n>b\nACGTTA', 'U'], ['DNA', '>a\nACGUUU\n>b\nACGUUA', 'T']]) {
        const page = open(text, type);
        let saved = '';
        page.run('SS.download = (name, text) => { globalThis.saved = text }; 1');
        page.$('logoTable').onclick();
        saved = page.run('saved');
        assert.match(saved, new RegExp(base + '\\s+\\[\\s*0\\s+0\\s+0\\s+2\\s+2\\s+1 \\]'), saved)
    }
});

test('a turned axis title stays turned when a plot is enlarged', () => {
    const e = (tag, attrs, kids = [], text = '') => ({ tagName: tag, children: kids, textContent: text, getAttribute: k => attrs[k] ?? null }),
        svg = e('svg', {}, [e('text', { transform: 'translate(12 80) rotate(-90)' }, [], 'Smoothness score'), e('text', { x: 3, y: 4 }, [], 'flat')]),
        items = SS.svgItems(svg, () => ({ fill: 'rgb(0, 0, 0)', stroke: 'none', fontSize: '12px' }), '#ffffff');
    assert.deepEqual(items.map(i => [i.text, i.x, i.y, !!i.turn]), [['Smoothness score', 12, 80, true], ['flat', 3, 4, false]])
});

const MEME = 'ALPHABET= ACGT\nletter-probability matrix: alength= 4 w= 2 nsites= 5\n1 0 0 0\n0 1 0 0\n';
test('the text output of MEME and DREME is read', () => {
    const stars = '*'.repeat(20);
    for (const head of [`${stars}\nMEME - Motif discovery tool\n${stars}\nMEME version 5.5.5\n`, '# DREME 5.5.5\nMEME version 5.5.5\n'])
        assert.equal(SS.readMatrix(head + MEME)?.positions.length, 2)
});

test('a file with several profiles says that only the first was read', () => {
    const one = 'HMMER3/f\nNSEQ 5\nHMM A C G T\n m->m m->i m->d i->m i->i d->m d->d\n 0 * * 0 * 0 *\n1 0 * * *\n 1 1 1 1\n 0 * * 0 * 0 *\n//\n';
    assert.equal(!!SS.readMatrix(one).more, false);
    assert.equal(SS.readMatrix(one + one).more, true)
});

/* music files */
const note = (p, length, more = '') => `<note>${more.includes('cue') ? '<cue/>' : ''}<pitch><step>${p[0]}</step><octave>${p[1]}</octave></pitch><duration>${length}</duration>${more.replace('cue', '')}</note>`,
    score = (...bars) => SS.readMusicXml('<score-partwise><part-list><score-part id="P1"><part-name>x</part-name></score-part></part-list><part id="P1">' + bars.map((b, i) => '<measure>' + (i ? '' : '<attributes><divisions>1</divisions></attributes>') + b + '</measure>').join('') + '</part></score-partwise>').tracks[0].notes.map(n => [n.at, n.length, n.p]).sort((a, b) => a[0] - b[0] || b[1] - a[1]);
test('a tie holds while another voice plays the same pitch, and cue notes are silent', () => {
    assert.deepEqual(score(note('C4', 4, '<tie type="start"/>') + '<backup><duration>4</duration></backup>' + note('C4', 1), note('C4', 4, '<tie type="stop"/>')), [[0, 8, 60], [0, 1, 60]]);
    assert.deepEqual(score(note('C4', 4, 'cue'), note('D4', 4)), [[4, 4, 62]]);
    // Over three bars.
    assert.deepEqual(score(note('C4', 4, '<tie type="start"/>'), note('C4', 4, '<tie type="stop"/><tie type="start"/>'), note('C4', 4, '<tie type="stop"/>')), [[0, 12, 60]])
});

test('a tune that is too large to open says so', async () => {
    const page = openStudio();
    page.run("tuneLetters = 'A'; globalThis.said = []; tell = s => { said.push(s) }; openTune = async () => { throw Error('Limit is 20,000 columns') }; 1");
    for (const id of ['tuneLoad', 'tuneBiology', 'tuneAnalysis']) await page.$(id).onclick();
    assert.deepEqual(page.run('said'), Array(3).fill('Limit is 20,000 columns'))
});

/* recordings */
const TWO = '>a\nACDEFGHKACDEFGHK\n>b\nACDEYGHKACDEYGHK',
    taken = (...tracks) => {
        const page = open(TWO);
        page.run(`take = ${JSON.stringify(tracks.map(track => ({ at: 1, length: 1, p: 72, v: .8, sound: 'Piano', track })))}; refresh(); 1`);
        return page
    };
test('Delete my part puts the tracks at rest for the next recording', () => {
    const page = taken(0);
    page.run("setTrack(0, 'mute', true); 1");
    page.$('takeClear').onclick();
    assert.deepEqual(page.run('takeTracks'), [])
});

test('Solo on a recorded track dims the other strips, and Reset mute & solo ends it', () => {
    const page = taken(0);
    page.run("setTrack(0, 'solo', true); 1");
    assert.deepEqual(page.run("['0', '1', '100'].map(x => x === '100' ? isSilent(String(channelOf(0))) : isSilent(x))"), [true, true, true]);
    assert.equal(page.run("isSilent('master')"), false);
    page.$('unmute').onclick();
    assert.equal(page.run('tracksSolo()'), false);
    assert.equal(page.run("isSilent('0')"), false)
});

test('a recording that cannot be heard is not said to play', () => {
    for (const [key, track] of [['solo', 0], ['mute', 1]]) {
        const page = taken(0);
        page.run(`setTrack(${track}, '${key}', true); recordingOn = 1; recording = true; playing = true; fresh = [{ at: 2, length: 1, p: 74, v: .8, sound: 'Piano', track: 1 }]; for (const f of silenceListeners) f(); 1`);
        assert.match(page.$('takeStatus').textContent, /rests/, key)
    }
});

/* arrangement */
test('a sequence logo of DNA has no amino acid properties in its sound', () => {
    const page = open('>a\nACGTRACGT\n>b\nACGTRACGT', 'DNA');
    page.run("$('mode').value = 'Direct'; setView('science'); $('mode').value = 'Sequence logo'; $('bright').value = 'Residue size'; $('charge').value = 'Louder'; refresh(); 1");
    assert.equal(page.run('events().length > 0 && events().every(e => e.bright === undefined)'), true)
});

test('a lock keeps the steps of an arpeggio for the sheet music', () => {
    const page = open(TWO),
        lates = () => page.run("plan.flatMap(x => x.a.filter(e => e.src === 'Harmony').map(e => [e.i, +(e.late ?? 0).toFixed(3), !!e.held]))");
    page.run("$('arp').value = 'Up'; $('arpRate').value = 'Sixteenth notes'; refresh(); 1");
    const before = lates();
    assert.ok(before.some(x => x[1] > 0));
    page.run("setLock('Harmony', true); 1");
    assert.deepEqual(lates(), before);
    page.run('locks = safeLocks(JSON.parse(JSON.stringify(locks))); refresh(); 1');
    assert.deepEqual(lates(), before, 'also from a file')
});

test('the lock of a silent part cannot be ticked', () => {
    const page = open(TWO);
    page.run('rows[1].mute = true; refresh(); 1');
    assert.equal(page.run(`[...$('lockList').querySelectorAll('[data-lock]')].find(e => e.dataset.lock === 'Row 2').disabled`), true);
    assert.equal(page.run(`[...$('lockList').querySelectorAll('[data-lock]')].find(e => e.dataset.lock === 'Row 1').disabled`), false)
});

test('written chords follow the home note in every version and with every style', () => {
    const page = open(TWO),
        chords = () => page.run("val('ownChords')"),
        change = (id, value) => {
            page.run(`$('${id}').value = ${JSON.stringify(value)}; 1`);
            page.$(id).onchange();
            page.run('refresh(); 1')
        };
    change('key', 'C');
    page.run("writeChords('C F G C'); $('songChords2').value = 'C F'; newVersion(); 1");
    change('key', 'D');
    assert.equal(chords(), 'D G A D');
    page.run('ACTIONS.version(0); 1');
    assert.equal(chords(), 'D G A D');
    change('key', 'C');
    page.run("writeChords('C F G C'); 1");
    page.$('style').selectedIndex = page.run("styles.findIndex(s => s[0] === 'After hours')");
    page.$('style').onchange();
    const key = page.run("val('key')");
    assert.notEqual(key, 'C');
    assert.equal(page.run("val('songChords2')"), page.run(`SS.moveChords('C F', names.indexOf('${key}') - names.indexOf('C'))`));
    change('key', 'C');
    assert.equal(page.run("val('songChords2')"), 'C F')
});

test('Remove the last takes one chord, however the chords are separated', () => {
    const page = open(TWO),
        left = text => (page.run(`writeChords(${JSON.stringify(text)}); 1`), page.$('chordsBack').onclick(), page.run("val('ownChords')"));
    assert.deepEqual(['Am,F,C,G', 'Am | F | C', 'Am F C ', 'Am'].map(left), ['Am,F,C', 'Am | F', 'Am F', ''])
});

test('a share link carries chords and steps however they were typed', () => {
    const page = open(TWO);
    page.run("$('arpOwn').value = '1,3,5,3'; $('ownChords').value = 'Am – F – C'; $('songText').value = 'Verse 4 · Chorus 8'; 1");
    const c = page.run('collectState().c');
    assert.equal(c.arpOwn, '1353');
    assert.deepEqual(page.run(`SS.readChords(${JSON.stringify(c.ownChords)}).chords.map(c => c.name)`), page.run("SS.readChords('Am F C').chords.map(c => c.name)"));
    assert.ok(page.run(`PATTERNS.ownChords.test(${JSON.stringify(c.ownChords)}) && PATTERNS.songText.test(${JSON.stringify(c.songText)})`))
});

test('Surprise me ends a comparison of two sequences first', () => {
    const page = open(TWO);
    page.run('play = async () => {}; 1');
    page.$('wavePair')?.onclick?.();
    page.run("if (!comparing()) hearPair('both'); 1");
    assert.equal(page.run('comparing()'), true);
    page.$('surprise').onclick();
    assert.deepEqual(page.run('[comparing(), versions.list.length > 0]'), [false, true])
});

test('Correct for few rows changes the sound of the logo together with its picture', () => {
    const page = open(TWO + '\n>c\nACDEFGHKACDEFGHK');
    page.run('play = async () => {}; 1');
    page.$('logoHear').onclick();
    for (const on of [false, true]) {
        page.$('logoFixHere').checked = on;
        page.$('logoFixHere').onchange();
        assert.equal(page.run("$('logoFew').checked"), on)
    }
});

/* the Explorer */
test('the Explorer saves no variant where none is left', () => {
    const page = openStudio({ file: 'explore.html' });
    page.run("openAndSay({ text: '>a\\nACGTACGTAC\\n>b\\nACGTACGTAC', title: 'x', type: 'Auto' }); $('variants').value = 'POS,REF,ALT\\n3,G,A'; 1");
    page.$('applyReference').onclick();
    page.run("target = { what: 'Variant', from: 2, to: 2 }; $('variants').value = ''; 1");
    page.$('applyReference').onclick();
    assert.equal(page.run('target'), null)
});

/* tests and measures */
const FIVE = '>a\nMKTAYIAKQRQISFVKSHFS\n>b\nMKTAYIARQRQISFVKSHFS\n>c\nMKSAYLAKQRNISFVRSHFS\n>d\nMRTGYIAKDRQLSFVKTHFA\n>e\nMKTVYIGKQRQISYVKSHWS',
    compared = async () => {
        const page = open(FIVE);
        page.give('setTimeout', setTimeout);
        page.run("setView('stats'); $('testShuffles').value = '199'; 1");
        await page.wait('compareLikeness()');
        return page
    };
test('Biology against sound lets go of its result when the rows, the range or the notes change', async () => {
    for (const change of ["$('from').value = 5; range(); 1", "load('>q1\\nMKTAYIAKQR\\n>q2\\nMKTAYIAKQR', 'y'); refresh(); 1", 'map = { ...map, A: 90 }; refresh(); 1']) {
        const page = await compared();
        assert.equal(page.run('!!likeness'), true);
        page.run("tab(39); 1");
        page.run(change);
        assert.equal(page.run('!!likeness'), false, change);
        assert.equal(page.$('likeCsv').disabled, true);
        assert.match(page.$('likeNote').textContent, /Compare again/)
    }
});

test('time warping done pair by pair gives the same distances, and note maps can be tried with it', async () => {
    const page = await compared();
    assert.deepEqual(page.run("likeness.sound['Dynamic time warping']"), page.run("SS.soundDistances(likeRows(), map, ['Dynamic time warping'])['Dynamic time warping']"));
    page.run("ACTIONS.likeCell(likeness.cells.findIndex(c => c.sound === 'Dynamic time warping')); 1");
    await page.wait('shuffleMaps()');
    assert.equal(page.run('likeness.maps.length'), 99);
    assert.equal(page.run("likeness.orders.length === Object.keys(SS.NOTE_ORDERS.Protein).length && likeness.orders.every(o => typeof o[1] === 'number')"), true)
});

test('the search for borders is made again after its range has come and gone', async () => {
    const page = open('>a\n' + 'AT'.repeat(40) + 'GC'.repeat(40), 'DNA');
    page.give('setTimeout', setTimeout);
    page.run("setView('stats'); $('testShuffles').value = '4999'; 1");
    await page.wait('findBorders()');
    assert.match(page.$('changeNote').textContent, /1 border/);
    // A p value from shuffled versions is never 0.
    assert.equal(page.run('showP(parts[0].p)'), '0.0002');
    page.$('changeCsv').onclick();
    assert.match(page.downloads.at(-1).text, /0\.0002/);
    page.run("$('from').value = 5; range(); $('from').value = 1; range(); forgetParts(); 1");
    assert.equal(page.run('bordersFor === changeKey()'), false)
});

test('values of your own keep their places around empty cells, and read decimal commas', () => {
    const at = text => SS.readValues(text).tracks[0].at;
    assert.deepEqual(at('score\n1.5\n\n3.5\n4.5\n\n'), [[1, 1.5], [3, 3.5], [4, 4.5]]);
    assert.deepEqual(at('position,s\n1,2\n\n2,3\n'), [[1, 2], [2, 3]]);
    assert.deepEqual(at('position\tscore\n1\t0,5\n2\t1\n3\t0,7'), [[1, .5], [2, 1], [3, .7]]);
    assert.deepEqual(at('position\tscore\n1\t0,512\n2\t0,125'), [[1, .512], [2, .125]]);
    // Thousands are no decimals, and neither are commas beside points.
    assert.deepEqual(at('position\tscore\n1\t1,234\n2\t5'), [[2, 5]]);
    assert.deepEqual(at('position\tscore\n1\t0,5\n2\t1.5'), [[2, 1.5]])
});

test('biological distances stay in order at their far end', () => {
    const base = 'A'.repeat(20),
        far = n => SS.bioDistances([base, 'W'.repeat(n) + 'A'.repeat(20 - n)], 'Protein')['Evolutionary distance'][0][1];
    assert.ok(far(17) <= far(19) && far(19) <= 5);
    const D = SS.bioDistances(['WWWWWW------', '------GGGGGG', 'GGGGGGGGGGGG'], 'Protein')['Physicochemical properties'];
    assert.ok(D[0][1] >= D[0][2], 'nothing in common is not close')
});

test('the branch menu loses its support values with the result', async () => {
    const page = open(FIVE);
    page.give('setTimeout', setTimeout);
    page.run("setView('stats'); $('testDraws').value = '100'; 1");
    await page.wait('testBranches(false)');
    const names = () => page.run("[...$('branch').options].map(o => o.textContent).join()");
    assert.match(names(), /support/);
    page.run('forgetSupport(); 1');
    assert.doesNotMatch(names(), /support/)
});

test('the trade-off is saved under the scheme it was made with', () => {
    const page = open(FIVE);
    page.run("$('mode').value = 'Direct'; tradeoff = { fitBy: 'BLOSUM62', trials: 1, dots: [[50, .5]], front: [{ score: 60, fit: .7, scale: 'Major', map: { A: 60 } }] }; $('fitBy').value = 'PAM250'; ACTIONS.tradeCsv(); 1");
    assert.match(page.downloads.at(-1).text, /similarity_BLOSUM62/);
    assert.match(page.run('schemes = { old: { f: null, fit: null }, list: [] }, tradeoffHtml()'), /close in pitch \(BLOSUM62\)/)
});

test('the logo in sight is the one that sounds, however the mode was chosen', () => {
    const page = open(FIVE);
    page.run("$('logoFix').checked = true; $('logoFew').checked = false; $('mode').value = 'Sequence logo'; refresh(); 1");
    assert.equal(page.run("$('logoFix').checked || $('logoFixHere').checked"), false);
    page.$('logoFix').checked = true;
    page.$('logoFix').dispatchEvent({ type: 'change', target: page.$('logoFix') });
    assert.equal(page.run("$('logoFew').checked"), true)
});

/* what is kept */
const KEPT_ROWS = '>a\nACDEFGHKACDEFGHK\n>b\nACDEYGHKACNEFGHK\n>c\nACDWFGHKTCDEFGHK';

test('using a compared version ends a recording and keeps it', () => {
    const page = openStudio({ url: '?lib=0' });
    page.run("setView('music'); showCompare(); $('tempo').value = 150; refresh(); recording = { sound: 'Piano', from: 0 }; take = [{ p: 60, at: 0, l: 1, v: .5 }]; 1");
    let kept = 0;
    page.give('countKept', () => kept++);
    page.run("const keptBefore = keepTake; keepTake = () => (countKept(), recording = null, keptBefore()); useCompared('A'); 1");
    assert.ok(kept >= 1)
});

test('Compare after Use A keeps B when A holds an edited note', () => {
    const page = openStudio({ url: '?lib=0' });
    // The same work, but written in another order than the one it has once it is opened.
    page.run("setView('music'); showCompare(); compared.A.state = { ...compared.A.state, text: JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(compared.A.state.text)).reverse())) }; $('tempo').value = 150; refresh(); showCompare(); 1");
    assert.equal(page.run('!!compared.B'), true);
    const b = page.run('compared.B.state.text');
    page.run("useCompared('A'); showCompare(); 1");
    assert.equal(page.run('compared.B.state.text'), b)
});

test('using the version that is open does not promise an Undo', () => {
    const page = openStudio({ url: '?lib=0' });
    page.run("setView('music'); showCompare(); useCompared('A'); 1");
    assert.doesNotMatch(page.$('notice').textContent, /Undo/)
});

test('the heading of an enlarged section brings it back', () => {
    const page = openStudio({ url: '?lib=0' });
    page.run("setView('music'); const mixerAt = pages.indexOf('Mixer'); tab(mixerAt); enlargePart(mixerAt); 1");
    assert.equal(page.run('bigAt === mixerAt'), true);
    page.run('ACTIONS.tab(mixerAt); 1');
    assert.equal(page.run('bigAt'), -1);
    assert.equal(page.$('bigPart').hidden, true)
});

test('Bring back lists a result once', () => {
    const page = open(KEPT_ROWS);
    page.run("const oneResult = { id: '7', test: 't', label: 'x', kind: 'Protein', rows: 3, from: 0, to: 1, says: ['s'], spots: [], settings: '', made: '' }; foundResults = [oneResult]; droppedResults = [{ ...oneResult }]; undropResults(); 1");
    assert.equal(page.run('foundResults.length'), 1);
    page.run("droppedResults = [{ ...oneResult, says: ['another'] }]; undropResults(); 1");
    assert.deepEqual(page.run('foundResults.map(r => r.says[0])'), ['s', 'another']);
    assert.equal(page.run('new Set(foundResults.map(r => r.id)).size'), 2)
});

test('a tune that is refused leaves the alphabet as it was', async () => {
    const page = open(KEPT_ROWS);
    page.run("openTune = async () => { $('type').value = 'DNA'; throw Error('Limit') }; 1");
    await page.$('tuneLoad').onclick();
    assert.equal(page.run("val('type')"), 'Protein')
});

test('a locked part keeps its timing in a new version', () => {
    const page = openStudio({ url: '?lib=0' });
    page.run("setView('music'); locks = {}; locking.add('Row 1'); refresh(); 1");
    const starts = () => page.run("[$('swing').value, plan.flatMap(x => x.a.filter(e => e.src === 'Row 1').map(e => +((e.at - x.t) / timing().dt).toFixed(4))).join()]"),
        before = starts();
    for (let k = 0; k < 25; k++) {
        page.run('newVersion(true); 1');
        assert.deepEqual(starts(), before)
    }
});

test('rows chosen for a plot come back with the page', () => {
    const page = openStudio({ url: '?lib=0' });
    page.run("setView('stats'); fillPlotRows(); $('plotA').value = '2'; $('plotB').value = '1'; $('plotC').value = '0'; setView('music'); globalThis.keptWork = JSON.stringify(snapshot()); 1");
    const again = openStudio({ url: '?lib=0' });
    again.give('oldWork', page.run('snapshot()'));
    again.run('bringBack(oldWork); fillPlotRows(); 1');
    assert.equal(again.run("val('plotA')"), '2')
});

test('locks still rest in a comparison that comes back', () => {
    const page = openStudio({ url: '?lib=0' });
    page.run("setView('music'); locking.add('Bass'); refresh(); $('cmpA').value = '0'; $('cmpB').value = '1'; hearPair('both'); $('mode').value = 'Arranged'; refresh(); 1");
    const bass = () => page.run("plan.flatMap(x => x.a).filter(e => e.src === 'Bass').map(e => e.p).join()"),
        before = bass();
    page.run('const pairWork = snapshot(); bringBack(pairWork); 1');
    assert.equal(bass(), before)
});

test('a link carries every step and skips the chords that the player skips', () => {
    const page = openStudio({ url: '?lib=0' });
    assert.equal(page.run("TRAVEL.arpOwn('1'.repeat(50))"), '1'.repeat(50));
    assert.equal(page.run("SS.readChords(TRAVEL.ownChords('C♯m Am – F')).chords.length"), page.run("SS.readChords('C♯m Am – F').chords.length"));
    assert.equal(page.run("JSON.stringify(SS.readSong(TRAVEL.songText('Intro 2, Verse 4., Chorus 4')).parts)"), page.run("JSON.stringify(SS.readSong('Intro 2, Verse 4., Chorus 4').parts)"))
});

test('one column of numbers with decimal commas is read', () => {
    assert.deepEqual(SS.readValues('0,5\n1\n0,7').values?.map?.(x => x) ?? SS.readValues('0,5\n1\n0,7'), SS.readValues('0.5\n1\n0.7').values?.map?.(x => x) ?? SS.readValues('0.5\n1\n0.7'))
});

/* words */
test('Help, tips and pages name things as they are on the screen', () => {
    const manual = read('js/data/manual.js'),
        tips = read('js/data/tips.js'),
        all = [manual, tips, read('help.html'), read('README.md'), read('studio.html')].join('\n');
    for (const old of [/under Menu\b/, /Studio does not align/, /has no Solo of its own/, /Export, in the Data tab/, /draw four figures/, /holds all thirteen/, /Under Sound, open/, /Under Notes, Find/, /up to 1,000 times/, /Shuffles the letters 999/, /<b>Meter<\/b> sets|Meter sets the size/, /unfold Instrument/, /two letters apart/, /12 animals and plants/])
        assert.doesNotMatch(all + read('js/data/library.js'), old)
});

test('letters on the piano keys can be read in every theme', () => {
    const css = read('css/studio.css');
    assert.match(css, /#keys > \.lit \{ background: var\(--accent\); color: var\(--accent-ink\)/);
    assert.doesNotMatch(css, /#keys \.keyType \{[^}]*(--accent|opacity)/)
});
