'use strict';
// Library, record fetching, import handlers and keyboard shortcuts.
// Each example says what it brings: how many aligned rows, and whether structures come with it.
const shelfBadges = ([, , ids]) => {
    const n = families[ids] ? families[ids].split('>').length - 1 : 1,
        codes = shelfStructures[ids];
    return '<span class="badges"><span>' + (n > 1 ? 'Aligned, ' + n + ' rows' : 'One sequence') + '</span>' + (codes ? '<span class="has3d">3D: ' + codes.join(', ') + '</span>' : '') + '</span>'
};
const shelfChoices = wanted => '<div class="choices">' + shelf.map((x, i) => wanted(x) ? '<button ' + act('pick', i) + '>' + x[0] + '<small>' + x[4] + '</small>' + shelfBadges(x) + '</button>' : '').join('') + '</div>';
// The public databases that can be looked up. Only services that let a browser read their answers belong here.
const NCBI_FASTA = id => 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=' + id + '&rettype=fasta&retmode=text',
    DATABASES = {
        'UniProt · protein': { example: 'P69905', about: 'One accession, such as P69905.', type: 'Protein', url: id => 'https://rest.uniprot.org/uniprotkb/' + id + '.fasta' },
        'ENA · nucleotide': { example: 'X56734', about: 'One accession, such as X56734.', type: 'DNA', url: id => 'https://www.ebi.ac.uk/ena/browser/api/fasta/' + id },
        'NCBI · DNA': { example: 'NC_012920.1', about: 'One accession of up to 20,000 letters, such as NC_012920.1.', type: 'DNA', url: NCBI_FASTA },
        'NCBI · RNA': { example: 'NM_000518.5', about: 'One accession, such as NM_000518.5. T is written as U.', type: 'RNA', url: NCBI_FASTA },
        'AlphaFold DB · protein and model': { example: 'P69905', about: 'One UniProt accession. The predicted structure comes with the sequence.', get: 'model' },
        'miRBase · microRNA': { example: 'hsa-miR-21-5p', about: 'A name such as hsa-miR-21-5p, several names, a family such as hsa-let-7, or a name without the species to compare species. The list is inside the app, so nothing is sent.', get: 'microRNA' },
        'PDB · structure': { example: '1A3N', about: 'One PDB code, such as 1A3N. It opens in the Structure tab of the scientist view.', get: 'structure' }
    };
// One kind of example is in sight at a time.
const SHELVES = [
    ['Families', 'alignments', 'Related sequences of several species, already aligned.', shelfChoices(x => families[x[2]])],
    ['With 3D', 'shelf3d', 'Each comes with structures from the Protein Data Bank. In the scientist view they are fetched when you choose one, so a connection is needed for them; the sequences work offline.', shelfChoices(x => shelfStructures[x[2]])],
    ...['Protein', 'DNA', 'RNA'].map(type => [type === 'Protein' ? 'Proteins' : type, 'single' + type, 'One sequence.' + (type === 'RNA' ? ' Messenger RNA uses U in place of T.' : ''), shelfChoices(x => x[1] === type && !families[x[2]])]),
    ['Lessons', 'shelfLessons', '', ''],
    ['Test patterns', 'shelfTests']
];
$('shelves').innerHTML = SHELVES.map(([name, id]) => '<button ' + act('shelf', id) + ' aria-pressed="false">' + name + '</button>').join('');
$('shelves').insertAdjacentHTML('afterend', SHELVES.slice(0, -1).map(([, id, about, choices]) => '<div id="' + id + '" hidden>' + (about && '<p>' + about + ' Choose one, then press Play.</p>') + choices + '</div>').join(''));
$('library').insertAdjacentHTML('beforeend', '<details><summary>Where the examples come from</summary><p>They are stored with the app and work offline. Protein records are from <a target="_blank" rel="noopener" href="https://www.uniprot.org/help/license">UniProtKB (CC BY 4.0)</a>, DNA and messenger RNA from NCBI Nucleotide, and short RNA from RNAcentral. Alpha and beta globins were aligned with FAMSA2 and Sixteen globins by global alignment. The histones and cytochromes have equal lengths and need no gaps. The accessions are kept in the names.</p></details>');
ACTIONS.shelf = id => {
    SHELVES.forEach(([, other], k) => {
        $(other).hidden = other !== id;
        $('shelves').children[k].setAttribute('aria-pressed', String(other === id))
    })
};
ACTIONS.shelf('alignments');
// A choice from the shelf, unlike a link or a test, also brings the structures, once the Scientist tab is opened.
let laterStructures = null;
function fetchLater() {
    const codes = laterStructures;
    laterStructures = null;
    if (codes) getStructures(codes).catch(e => $('shapeMsg').textContent = e.message)
}
ACTIONS.pick = i => {
    pick(i);
    laterStructures = shelfStructures[shelf[i][2]] ?? null;
    if (view === 'science') fetchLater()
};
$('lookup').innerHTML = '<h4>One record</h4><div class="row compact"><select id="db" aria-label="Database">' + opts(Object.keys(DATABASES)) + '</select><input id="accession" placeholder="P69905" aria-label="Accession or name" aria-describedby="dbAbout"><button id="fetchBtn" class="primary">Fetch record</button></div><p id="dbAbout">' + DATABASES['UniProt · protein'].about + '</p><p id="remote" role="status"></p><div class="science-only"><h4>Similar sequences</h4><p>Hands one of your sequences to NCBI in a new tab.</p><div class="row compact"><button id="blast">BLAST at NCBI</button></div></div>';

function pick(i) {
    let [t, k, ids, j] = shelf[i];
    $('type').value = k;
    let src = families[ids] ?? cached[ids];
    if (k === 'RNA') src = src.split('\n').map(l => l.startsWith('>') ? l : l.replaceAll('T', 'U')).join('\n');
    const list = ids.split(' ');
    load(src, t + ' · ' + (list.length > 4 ? list.slice(0, 3).join(' ') + ' and ' + (list.length - 3) + ' more' : ids));
    preset(j)
}
$('db').onchange = () => {
    $('accession').placeholder = DATABASES[val('db')].example;
    $('dbAbout').textContent = DATABASES[val('db')].about
};
$('fetchBtn').onclick = async function() {
    const { get, type, url } = DATABASES[val('db')];
    // Several names at once, and nothing leaves the computer.
    if (get === 'microRNA') return getMirna(val('accession').trim() || $('accession').placeholder);
    let id = val('accession').trim().toUpperCase() || $('accession').placeholder;
    if (!/^[A-Z0-9][A-Z0-9_.-]{2,30}$/.test(id)) return tell('Enter a single accession.');
    if (get === 'model') return getModel(id);
    if (get === 'structure') {
        showStructure();
        return getStructures([id])
    }
    let source = url(id),
        previous = rows;
    this.disabled = true;
    $('remote').textContent = 'Requesting ' + id + '…';
    try {
        let r = await fetch(source, {
            signal: AbortSignal.timeout(18000),
            credentials: 'omit',
            referrerPolicy: 'no-referrer'
        });
        if (!r.ok) throw Error('HTTP ' + r.status);
        let src = '',
            stream = r.body.getReader(),
            dec = new TextDecoder();
        while (true) {
            let {
                done,
                value
            } = await stream.read();
            if (done) break;
            src += dec.decode(value);
            if (src.length > 30000) {
                stream.cancel();
                throw Error('Choose a record under 20,000 letters')
            }
        }
        if (!src.startsWith('>') || /\n\s*>/.test(src)) throw Error('Expected one FASTA record');
        if (rows !== previous) throw Error('Another example is active');
        if (type === 'RNA') src = src.split('\n').map(l => l.startsWith('>') ? l : l.replaceAll('T', 'U')).join('\n');
        // What came back is shown first, so that you decide whether it is what you wanted.
        const [head, ...body] = src.trim().split('\n'),
            letters = body.join('').replace(/\s/g, ''),
            answer = await pickFrom({
                title: 'Import ' + id + '?',
                intro: val('db') + ' sent this record. Importing it replaces the sequences now open, which Undo brings back.',
                columns: ['Record', 'Type', 'Letters', 'Starts with'],
                items: [[head.slice(1, 90), type, letters.length, letters.slice(0, 24) + (letters.length > 24 ? '…' : '')]],
                checked: [0],
                single: true,
                actions: [{ label: 'Import and play', value: 'play', primary: true }, { label: 'Import', value: 'load' }]
            });
        if (!answer) return void ($('remote').textContent = 'Nothing imported.');
        if (rows !== previous) throw Error('Another example is active');
        $('type').value = type;
        load(src, val('db') + ' · ' + id);
        preset(type === 'Protein' ? 3 : 0);
        $('remote').textContent = 'Loaded ' + id;
        if (answer.action === 'play') play();
        else tell('Loaded ' + id + ' · Press Play')
    } catch (e) {
        $('remote').innerHTML = esc(e.message) + ' · Browser or network restrictions may block requests. <a target="_blank" rel="noopener" href="' + source + '">Open source</a> and save the FASTA, then open it under My data.'
    } finally {
        this.disabled = false
    }
};
// Where sequences come from. One of the three is always in sight.
const sources = { browse: 'library', open: 'importer', byId: 'lookup' };

function openSource(name) {
    for (const [button, box] of Object.entries(sources)) {
        $(box).hidden = box !== name;
        $(button).setAttribute('aria-pressed', String(box === name))
    }
}
for (const [button, box] of Object.entries(sources)) $(button).onclick = () => {
    openSource(box);
    if (box === 'lookup') $('accession').focus()
};
$('load').onclick = () => {
    try {
        load(val('input'), 'Local alignment');
        tell('Alignment loaded')
    } catch (e) {
        $('msg').textContent = e.message
    }
};
$('clear').onclick = () => $('input').value = '';
// Examples set the alphabet menu too, so new text returns it to what the visitor last chose.
let chosenAlphabet = 'Auto';
$('type').onchange = () => chosenAlphabet = val('type');
$('input').oninput = () => $('type').value = chosenAlphabet;
// Reads a file into the text of the alignment or of the variants. True when it was used as such.
async function readInto(dest, f) {
    if (f.size > 5000000) return tell('Choose a plain text file under 5 MB.');
    const txt = await f.text();
    // A saved session is opened as one. It says itself how that went.
    if (dest === 'input' && txt.trim().startsWith('{')) {
        openSession(txt);
        return
    }
    $(dest).value = txt;
    if (dest === 'input') {
        $('type').value = 'Auto';
        $('load').click()
    } else $('apply').click();
    return true
}
for (const id of ['fasta', 'vcf']) $(id).onchange = function() {
    const files = Array.from(this.files);
    this.value = '';
    if (files.length) return id === 'vcf' ? readInto('variants', files[0]) : openFile(files[0], files)
};
$('apply').onclick = () => {
    variants();
    refresh();
    tell($('report').textContent)
};
$('remove').onclick = () => {
    $('variants').value = '';
    $('apply').click()
};
for (let id of ['ref', 'origin', 'contig']) $(id).onchange = () => {
    variants();
    refresh()
};
$('demo').onclick = () => demo($('example').selectedIndex);
$('style').onchange = () => preset($('style').selectedIndex);
$('recommend').onclick = () => {
    let index = cols.filter(c => c.low).length > L * .15 ? 3 : L > 300 ? 6 : rows.length > 7 ? 1 : kind === 'RNA' ? 8 : kind === 'DNA' ? 0 : 2;
    preset(index);
    tell(styles[index][7])
};
$('unmute').onclick = () => {
    rows.forEach(x => x.mute = x.solo = false);
    freeBand(true);
    mixer();
    refresh()
};
$('same').onclick = () => {
    rows.forEach(x => x.sound = 'Piano');
    mixer();
    refresh()
};
$('combo').onclick = () => {
    assign();
    refresh()
};
$('remap').onclick = () => {
    remap();
    refresh()
};
$('play').onclick = () => playing ? silence() : play().catch(e => tell(e.message));
$('stop').onclick = stop;
$('volume').oninput = () => filter();
// It stays within the part that plays. The box above it says where that is.
$('seek').oninput = () => seek(clamp(num('seek') - 1, A, B));

function range() {
    let a = Math.round(num('from')),
        b = Math.round(num('to'));
    if (a < 1 || b > L || b < a) return tell('Use an increasing range within the alignment.');
    pos = A = a - 1;
    B = b - 1;
    refresh()
}
$('region').onclick = range;
$('entire').onclick = () => {
    $('from').value = 1;
    $('to').value = L;
    range()
};
for (let [id, s] of [
        ['prev', -1],
        ['next', 1]
    ]) $(id).onclick = () => {
    let flag = i => cols[i] && test(cols[i], val('jump'));
    for (let j = 1; j <= L; j++) {
        let i = (pos + j * s + L) % L;
        if (flag(i) && (!flag(i - 1) || ['SNV', 'Variable'].includes(val('jump')))) {
            seek(i);
            return
        }
    }
    tell('No matching sites')
};
$('zoom').onchange = draw;
// A click on a picture of the alignment goes to that column. With Shift, two clicks set the range.
const columnClick = id => e => {
    let r = e.target.getBoundingClientRect(),
        x = e.clientX - r.left,
        i = id.startsWith('grid') ? x < left ? -1 : first + Math.floor((x - left) / cell) : id === 'roll' ? A + Math.floor((x - 29) / (r.width - 29) * plan.length) : Math.floor(x / r.width * L);
    if (i < 0 || i >= L) return;
    if (e.shiftKey) {
        if (anchor === null) {
            anchor = i;
            tell('Shift + click the other boundary')
        } else {
            $('from').value = 1 + Math.min(i, anchor);
            $('to').value = 1 + Math.max(i, anchor);
            anchor = null;
            range()
        }
    } else {
        anchor = null;
        seek(i)
    }
};
for (let id of ['grid', 'gridHead', 'gridFoot', 'overview']) $(id).onclick = columnClick(id);
for (let id of ['lo', 'hi', 'bypass']) $(id).onchange = () => {
    $('lo').value = clamp(num('lo'), 20, 19999);
    $('hi').value = clamp(num('hi'), num('lo') + 1, 20000);
    if (id !== 'bypass') $('bypass').checked = false;
    filter();
    spectrum()
};
let drag = null;

function cut(e) {
    let r = $('spectrum').getBoundingClientRect(),
        x = clamp((e.clientX - r.left) / r.width, 0, 1);
    if (!drag) drag = Math.abs(x - logX(num('lo'))) < Math.abs(x - logX(num('hi'))) ? 'lo' : 'hi';
    $(drag).value = clamp(Math.round(20 * 1000 ** x), drag === 'lo' ? 20 : num('lo') + 1, drag === 'lo' ? num('hi') - 1 : 20000);
    $(drag).onchange()
}
$('spectrum').onpointerdown = e => {
    e.target.setPointerCapture(e.pointerId);
    cut(e)
};
$('spectrum').onpointermove = e => {
    if (drag) cut(e)
};
$('spectrum').onlostpointercapture = () => drag = null;
$('panes').addEventListener('input', e => {
    let o = $(e.target.id + 'Out');
    if (o) o.value = e.target.value
});
$('panes').addEventListener('change', e => {
    let id = e.target.id;
    if (!id || ['lo', 'hi', 'bypass', 'restore', 'trialSeed', 'bioRef'].includes(id) || id.startsWith('kit') || isBandTone(id)) return;
    if (['regionType', 'minSpan', 'fraction', 'copies'].includes(id)) {
        findRuns();
        return
    }
    if (['key', 'scale', 'mapBy'].includes(id)) remap();
    if (id === 'custom') $('mask').value = 'Custom pattern';
    if (['win', 'threshold'].includes(id)) variants();
    if (num('rare') > num('common')) $(id === 'rare' ? 'common' : 'rare').value = val(id);
    refresh()
});
window.onkeydown = e => {
    if (/INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY/.test(e.target.tagName) && !(e.code === 'Space' && spaceIsPlay(e.target))) return;
    // The list of bookmarks is in the scientist view only.
    if (e.code === 'KeyB' && bioView()) mark();
    if (e.code === 'Space') {
        e.preventDefault();
        spaceTaken = true;
        if (!e.repeat) $('play').click()
    }
    if (e.key === 'ArrowRight') seek(Math.min(B, pos + 1));
    if (e.key === 'ArrowLeft') seek(Math.max(A, pos - 1))
};
let resized;
window.onresize = () => {
    draw();
    // These take longer, so they wait until the size stays.
    clearTimeout(resized);
    resized = setTimeout(() => {
        if (page === 8) lab();
        if (page === 4) analysis();
        if (page === 3) spectrum()
    }, 150)
};
