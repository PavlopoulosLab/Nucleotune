'use strict';
// Library, record fetching, import handlers and keyboard shortcuts.
// Each example says what it brings: how many aligned rows, how alike they are, and whether structures come with it.
// Identity and gaps of an alignment, as [text, text] with what is known.
const figuresOf = (seqs, k) => {
    const { identity, gaps } = SS.alignmentFigures(seqs, k),
        share = +(gaps * 100).toFixed(1);
    return [...identity === null ? [] : [Math.round(identity * 100) + '% identity'], !gaps ? 'No gaps' : share ? share + '% gaps' : 'Under 0.1% gaps']
};
const seqsOf = fasta => fasta.split(/^>/m).slice(1).map(r => r.split('\n').slice(1).join('').trim());
const shelfFacts = x => {
    const ids = x[2],
        n = shelfRows(x),
        codes = shelfStructures[ids],
        found = shelfVariants[ids]?.text.split('\n').length - 1;
    if (SS.MATRICES[ids]) return [(x[1] === 'DNA' ? 'Matrix, ' : 'Profile, ') + SS.readMatrix(SS.MATRICES[ids]).positions.length + ' positions'];
    return [
        n > 1 ? 'Aligned, ' + n + ' rows' : 'One sequence',
        ...n > 1 ? figuresOf(seqsOf(x[1] === 'RNA' ? families[ids].replace(/^(?!>).*/gm, l => l.replaceAll('T', 'U')) : families[ids]), x[1]) : [],
        ...codes ? ['3D: ' + codes.join(', ')] : [],
        ...found ? [found + ' variants'] : []
    ]
};
// The button has the name and the marks to choose by. The rest is in the words that show for the pointer and the
// keyboard, and under the name once Details is on, since a finger cannot rest on a button.
const shelfBadges = x => {
    if (SS.MATRICES[x[2]]) return '<span class="badges"><span>' + shelfFacts(x)[0] + '</span></span>';
    const n = shelfRows(x),
        found = shelfVariants[x[2]]?.text.split('\n').length - 1;
    return '<span class="badges">' + (n > 1 ? '<span>' + n + ' rows</span>' : '') + (shelfStructures[x[2]] ? '<span class="has3d">3D</span>' : '') + (found ? '<span class="hasVariants">' + found + ' variants</span>' : '') + '</span>'
};
const choiceButton = (action, name, about, facts = [], badges = '') => '<button ' + action + ' data-about="' + esc(about.replace(/[.?!]?$/, '.') + (facts.length ? ' ' + facts.join(', ') + '.' : '')) + '">' + name + badges + '<small class="more">' + about + (facts.length ? '<br>' + facts.join(' · ') : '') + '</small></button>';
// What an example brings, for its place in a list: variants first, then structures, then many rows, then a few, then the order of the list.
const shelfRank = x => (shelfVariants[x[2]] ? 8 : 0) + (shelfStructures[x[2]] ? 4 : 0) + (shelfRows(x) > 5 ? 2 : shelfRows(x) > 1 ? 1 : 0);
const shelfChoices = wanted => '<div class="choices">' + shelf.map((x, i) => [x, i]).filter(([x]) => wanted(x) && !shelfRetired.has(x[0]))
    .sort(([a, i], [b, j]) => shelfRank(b) - shelfRank(a) || i - j)
    .map(([x, i]) => choiceButton(act('pick', i), x[0], x[4], shelfFacts(x), shelfBadges(x))).join('') + '</div>';
// The public databases that can be looked up. Only services that let a browser read their answers belong here.
const NCBI_FASTA = id => 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=' + id + '&rettype=fasta&retmode=text',
    DATABASES = {
        'UniProt · protein': { example: 'P69905', about: 'One accession, such as P69905.', type: 'Protein', url: id => 'https://rest.uniprot.org/uniprotkb/' + id + '.fasta' },
        'ENA · nucleotide': { example: 'X56734', about: 'One accession, such as X56734.', type: 'DNA', url: id => 'https://www.ebi.ac.uk/ena/browser/api/fasta/' + id },
        'NCBI · DNA': { example: 'NC_012920.1', about: 'One accession of up to 20,000 letters, such as NC_012920.1.', type: 'DNA', url: NCBI_FASTA },
        'NCBI · RNA': { example: 'NM_000518.5', about: 'One accession, such as NM_000518.5. T is written as U.', type: 'RNA', url: NCBI_FASTA },
        'AlphaFold DB · protein and model': { example: 'P69905', about: 'One UniProt accession. The predicted structure comes with the sequence.', get: 'model' },
        'miRBase · microRNA': { example: 'hsa-miR-21-5p', about: 'A name such as hsa-miR-21-5p, several names, a family such as hsa-let-7, or a name without the species to compare species. The list is inside the app, so nothing is sent.', get: 'microRNA' },
        'Pfam · protein family': { example: 'PF00034', about: 'A Pfam family, such as PF00034. InterPro sends its seed alignment, and you choose the members to import.', get: 'pfam' },
        'Pfam · profile': { example: 'PF00018', about: 'A Pfam family, such as PF00018. InterPro sends its profile (HMM). Its probabilities open as a logo.', get: 'profile' },
        'PDB · structure': { example: '1A3N', about: 'One PDB code, such as 1A3N. It opens in the Biology tab, under Structure.', get: 'structure' }
    };
$('example').innerHTML = opts(demos.map((d, i) => d[0] + ' · ' + d[1] + ' · ' + figuresOf(demoRows(i), d[1]).join(', ').replace('No', 'no')));
// One kind of example is in sight at a time.
const SHELVES = [
    ['With 3D', 'shelf3d', 'Each comes with structures from the Protein Data Bank. In the Biology tab they are fetched when you choose one, so a connection is needed for them; the sequences work offline.', shelfChoices(x => shelfStructures[x[2]])],
    ['Protein families', 'alignments', 'Related proteins, already aligned.', shelfChoices(x => x[1] === 'Protein' && families[x[2]])],
    ['Single proteins', 'singleProtein', 'One sequence.', shelfChoices(x => x[1] === 'Protein' && !families[x[2]] && !SS.MATRICES[x[2]])],
    ['DNA', 'singleDNA', 'Genes and marker genes of several species, already aligned, then single sequences.', shelfChoices(x => x[1] === 'DNA' && !SS.MATRICES[x[2]])],
    ['RNA', 'singleRNA', 'MicroRNAs and other RNA families, already aligned, then single sequences. RNA has U in place of T.', shelfChoices(x => x[1] === 'RNA')],
    ['Logos', 'shelfMatrices', 'How often each letter stands at each position, counted in binding sites or taken from the profile of a family. See them as a logo in the Biology tab, and hear them with the listening mode Sequence logo.', shelfChoices(x => SS.MATRICES[x[2]])],
    ['Lessons', 'shelfLessons', '', ''],
    ['Test patterns', 'shelfTests']
];
$('shelves').innerHTML = SHELVES.map(([name, id]) => '<button ' + act('shelf', id) + ' aria-pressed="false">' + name + '</button>').join('');
$('shelves').insertAdjacentHTML('afterend', SHELVES.slice(0, -1).map(([, id, about, choices]) => '<div id="' + id + '" hidden>' + (about && '<p>' + about + ' Choose one, then press Play.</p>') + choices + '</div>').join(''));
$('library').insertAdjacentHTML('beforeend', '<details><summary>Where the examples come from</summary><p>They are stored with the app and work offline. Identity is the share of equal letters in the columns where two rows both have one, averaged over all pairs of rows. Gaps is the share of all places in the alignment without a letter. Protein records are from <a target="_blank" rel="noopener" href="https://www.uniprot.org/help/license">UniProtKB (CC BY 4.0)</a>, DNA and messenger RNA from NCBI Nucleotide, and microRNA families from miRBase 23.1. Alpha and beta globins were aligned with FAMSA2 and Sixteen globins by global alignment. The histones have equal lengths and need no gaps. The families of 11 or more species were aligned for this app, step by step with BLOSUM62, and cut to the part that all members share. The digestive enzymes and ribonucleases are members of the seed alignments of Pfam (CC0). The binding sites are count matrices of <a target="_blank" rel="noopener" href="https://jaspar.elixir.no/">JASPAR 2026 (CC BY 4.0)</a>, and the profiles are models of Pfam (CC0). The coding genes and barcodes were chosen with equal lengths, or set codon by codon, and are cut to one region where the text says so. U6 and 5S RNA, the microRNA hairpins, HIV TAR, the coronavirus frameshift signals and the SAM riboswitches are members of the seed alignments of <a target="_blank" rel="noopener" href="https://rfam.org/">Rfam (CC0)</a>. The variants of beta globin are from UniProtKB, with their dbSNP numbers, and are those that <a target="_blank" rel="noopener" href="https://www.ncbi.nlm.nih.gov/clinvar/">ClinVar</a> calls pathogenic. The accessions are kept in the names.</p></details>');
ACTIONS.shelf = id => {
    SHELVES.forEach(([, other], k) => {
        $(other).hidden = other !== id;
        $('shelves').children[k].setAttribute('aria-pressed', String(other === id))
    })
};
ACTIONS.shelf('shelf3d');
$('shelves').insertAdjacentHTML('beforebegin', '<div class="row compact" id="shelfTop"><span class="hint">Point at an example to read about it.</span><button id="shelfDetails" aria-pressed="false">Details</button></div><p class="hint" id="shelfBrings">An example also sets its own key, tempo and mixer. Undo brings yours back.</p>');
$('shelfDetails').onclick = () => {
    const on = $('shelfDetails').getAttribute('aria-pressed') !== 'true';
    $('shelfDetails').setAttribute('aria-pressed', String(on));
    $('library').classList.toggle('details', on)
};
// A choice from the shelf, unlike a link or a test, also brings the structures, once the Biology tab is opened. Where the
// data came from says so, and so it holds after a refresh and after Undo.
const laterStructures = () => source?.later && source.t === 'lib' ? shelfStructures[shelf[source.i][2]] ?? null : null;
function fetchLater() {
    const codes = laterStructures();
    if (!codes) return;
    source = { t: 'lib', i: source.i };
    // Those that the visitor has added meanwhile stay.
    if (!shapes.some(Boolean)) getStructures(codes, true, ask).catch(e => $('shapeMsg').textContent = e.message)
}
ACTIONS.pick = i => replacing(shelf[i][0], () => {
    pick(i);
    if (source && shelfStructures[shelf[i][2]]) source = { ...source, later: true };
    if (view === 'science') fetchLater()
}, true);
$('lookup').innerHTML = '<h4>One record</h4><div class="row compact"><select id="db" aria-label="Database">' + opts(Object.keys(DATABASES)) + '</select><input id="accession" placeholder="P69905" aria-label="Accession or name" aria-describedby="dbAbout"><button id="fetchBtn" class="primary">Fetch record</button></div><p id="dbAbout">' + DATABASES['UniProt · protein'].about + '</p><p id="remote" role="status"></p><div><h4>Similar sequences</h4><p>Hands one of your sequences to NCBI in a new tab.</p><div class="row compact"><button id="blast">BLAST at NCBI</button></div></div>';

function pick(i) {
    let [t, k, ids, j] = shelf[i];
    $('type').value = k;
    let src = SS.MATRICES[ids] ?? families[ids] ?? cached[ids];
    if (k === 'RNA') src = src.split('\n').map(l => l.startsWith('>') ? l : l.replaceAll('T', 'U')).join('\n');
    const list = ids.split(' ');
    load(src, t + ' · ' + (list.length > 4 ? list.slice(0, 3).join(' ') + ' and ' + (list.length - 3) + ' more' : ids));
    preset(j);
    const given = shelfVariants[ids];
    if (given) {
        $('ref').value = given.ref;
        $('origin').value = given.origin;
        $('variants').value = given.text;
        variants();
        refresh()
    }
}
$('db').onchange = () => {
    $('accession').placeholder = DATABASES[val('db')].example;
    $('dbAbout').textContent = DATABASES[val('db')].about
};
$('accession').onkeydown = e => {
    if (e.key === 'Enter' && !$('fetchBtn').disabled) $('fetchBtn').click()
};
// Letters alone, and more of them than any name has. Such an entry is a sequence that was pasted in the wrong place, and it stays here.
function keptBack(text) {
    if (!/^[A-Z*-]{11,}$/i.test(text.replace(/\s/g, ''))) return false;
    tell('That looks like a sequence, so nothing was sent. Paste sequences under Upload data.');
    return true
}
$('fetchBtn').onclick = async function() {
    // The menu may change while the answer is on its way.
    const db = val('db'),
        { get, type, url } = DATABASES[db];
    // Several names at once, and nothing leaves the computer.
    if (get === 'microRNA') return getMirna(val('accession').trim() || $('accession').placeholder);
    if (keptBack(val('accession'))) return;
    let id = val('accession').trim().toUpperCase() || $('accession').placeholder;
    if (!/^[A-Z0-9][A-Z0-9_.-]{2,30}$/.test(id)) return tell('Enter a single accession.');
    if (get === 'model') return getModel(id);
    if (get === 'pfam') return getPfam(id, this);
    if (get === 'profile') return getProfile(id, this);
    if (get === 'structure') {
        if (!/^\d[A-Z0-9]{3}$/.test(id)) return tell('Enter a PDB code, such as 1A3N.');
        showStructure();
        return getStructures([id])
    }
    let source = url(id),
        previous = rows;
    this.disabled = true;
    $('remote').textContent = 'Requesting ' + id + '…';
    try {
        let r = await whileLoading('Waiting for ' + db.split(' · ')[0], fetch(source, {
            signal: AbortSignal.timeout(18000),
            credentials: 'omit',
            referrerPolicy: 'no-referrer'
        }));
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
            src += dec.decode(value, { stream: true });
            if (src.length > 30000) {
                stream.cancel();
                throw Error('Choose a record of up to 20,000 letters')
            }
        }
        if (!src.startsWith('>') || /\n\s*>/.test(src)) throw Error('Expected one FASTA record');
        if (rows !== previous) throw Error('Another example is active');
        if (type === 'RNA') src = src.split('\n').map(l => l.startsWith('>') ? l : l.replaceAll('T', 'U')).join('\n');
        // What came back is shown first, so that you decide whether it is what you wanted.
        const [head, ...body] = src.trim().split('\n'),
            letters = body.join('').replace(/\s/g, '');
        if (letters.length > 20000) throw Error('Choose a record of up to 20,000 letters');
        const answer = await pickFrom({
            title: 'Import ' + id + '?',
            effect: 'replace',
            intro: db + ' sent this record.',
            columns: ['Record', 'Type', 'Letters', 'Starts with'],
            items: [[head.slice(1, 90), type, letters.length, letters.slice(0, 24) + (letters.length > 24 ? '…' : '')]],
            checked: [0],
            single: true,
            actions: [{ label: 'Import and play', value: 'play', primary: true }, { label: 'Import', value: 'load' }]
        });
        if (!answer) return void ($('remote').textContent = 'Nothing imported.');
        $('type').value = type;
        load(src, db + ' · ' + id);
        preset(type === 'Protein' ? 3 : 0);
        $('remote').textContent = 'Loaded ' + id;
        if (answer.action === 'play') play().catch(e => tell(e.message));
        else tell('Loaded ' + id + ' · Press Play')
    } catch (e) {
        // Saving the file by hand helps only where the request itself failed.
        const blocked = ['TypeError', 'TimeoutError', 'AbortError'].includes(e.name);
        $('remote').innerHTML = esc(e.message.replace(/\.$/, '')) + '. ' + (blocked ? 'Browser or network restrictions may block requests. ' : '') + '<a target="_blank" rel="noopener" href="' + source + '">Open source</a>' + (blocked ? ' and save the FASTA, then open it under Upload data.' : '')
    } finally {
        this.disabled = false
    }
};
// A Pfam family from InterPro. Its members are shown first, and those you tick are imported aligned.
const PFAM_MOST = 64;
// The profile of a Pfam family. Only the probabilities in its match states are used.
async function getProfile(id, button) {
    if (!SS.PFAM_ID.test(id)) return tell('Enter a Pfam family, such as PF00018.');
    const previous = rows;
    button.disabled = true;
    $('remote').textContent = 'Requesting the profile of ' + id + ' from InterPro…';
    try {
        const r = await whileLoading('Waiting for InterPro', fetch(SS.pfamUrl(id).replace('alignment:seed', 'hmm'), { signal: AbortSignal.timeout(30000), credentials: 'omit', referrerPolicy: 'no-referrer' }));
        if (r.status === 429) throw Error('InterPro is busy. Try again in a minute.');
        if (r.status === 204 || r.status === 404) throw Error('InterPro has no profile for ' + id + '.');
        if (!r.ok) throw Error('InterPro answered HTTP ' + r.status + '.');
        const text = await SS.unpackText(await whileLoading('Waiting for InterPro', r.arrayBuffer()), 2e7),
            name = /^NAME\s+(\S+)/m.exec(text)?.[1] ?? id;
        if (rows !== previous) throw Error('Another example is active');
        if (await replacing('the profile of ' + name, () => {
                $('type').value = 'Auto';
                load(text, name + ' profile · ' + id);
                preset(3);
                return true
            }) === false) return void ($('remote').textContent = 'Nothing imported.');
        $('remote').textContent = 'Loaded the profile of ' + name + ', ' + L + ' positions. See it under Logo in the Biology tab.';
        tell('Loaded ' + id + ' · Press Play')
    } catch (e) {
        $('remote').innerHTML = esc(e.message) + ' <a target="_blank" rel="noopener" href="' + SS.pfamPage(id) + '">Open ' + id + ' at InterPro</a>'
    } finally {
        button.disabled = false
    }
}
async function getPfam(id, button) {
    if (!SS.PFAM_ID.test(id)) return tell('Enter a Pfam family, such as PF00034.');
    const previous = rows;
    button.disabled = true;
    $('remote').textContent = 'Requesting ' + id + ' from InterPro…';
    try {
        const r = await whileLoading('Waiting for InterPro', fetch(SS.pfamUrl(id), { signal: AbortSignal.timeout(30000), credentials: 'omit', referrerPolicy: 'no-referrer' }));
        if (r.status === 429) throw Error('InterPro is busy. Try again in a minute.');
        if (r.status === 204 || r.status === 404) throw Error('InterPro has no Pfam family ' + id + '.');
        if (!r.ok) throw Error('InterPro answered HTTP ' + r.status + '.');
        const bytes = await whileLoading('Waiting for InterPro', r.arrayBuffer());
        if (bytes.byteLength > 8e6) throw Error('The seed alignment of ' + id + ' is too large to import here.');
        const text = await SS.unpackText(bytes, 6e7);
        if (/throttled/i.test(text.slice(0, 200))) throw Error('InterPro is busy. Try again in a minute.');
        const family = SS.readPfamSeed(text),
            all = family.members;
        if (!all.length) throw Error('InterPro sent no alignment for ' + id + '.');
        if (rows !== previous) throw Error('Another example is active');
        const answer = await pickFrom({
            title: 'Import ' + id + (family.name ? ', ' + family.name : '') + '?',
            intro: 'InterPro sent the seed alignment of this Pfam family, ' + all.length + ' members. Tick those to import, up to ' + PFAM_MOST + '.',
            effect: 'replace',
            columns: ['Member', 'UniProt', 'Residues', 'Letters'],
            items: all.map(m => [m.name, m.acc, m.from ? m.from + '-' + m.to : '', m.seq.replace(/[.-]/g, '').length]),
            checked: all.slice(0, Math.min(all.length, 50)).map((_, i) => i),
            most: PFAM_MOST,
            actions: [{ label: 'Import and play', value: 'play', primary: true }, { label: 'Import', value: 'load' }]
        });
        if (!answer) return void ($('remote').textContent = 'Nothing imported.');
        const chosen = answer.picked.map(i => all[i]);
        $('type').value = 'Protein';
        load(SS.pfamFasta(chosen), (family.name || 'Pfam family') + ' · ' + id);
        preset(3);
        const loaded = 'Loaded ' + answer.picked.length + ' of ' + all.length + ' members of ' + id + '.';
        $('remote').textContent = loaded;
        // The music does not wait for the answer about structures.
        if (answer.action === 'play') play().catch(e => tell(e.message));
        else tell('Loaded ' + id + ' · Press Play');
        await offerStructures(chosen, loaded)
    } catch (e) {
        $('remote').innerHTML = esc(e.message) + ' <a target="_blank" rel="noopener" href="' + SS.pfamPage(id) + '">Open ' + id + ' at InterPro</a>'
    } finally {
        button.disabled = false
    }
}
// Structures of the members of a family just imported: UniProt is asked which members have one that holds
// their part of the family, and those you tick are fetched from the Protein Data Bank, as for the examples.
const STRUCTURES_MOST = 6;
async function offerStructures(members, loaded) {
    const asked = rows,
        accessions = [...new Set(members.map(m => m.acc).filter(Boolean))].slice(0, PFAM_MOST),
        say = text => $('remote').textContent = loaded + ' ' + text;
    if (!accessions.length) return;
    say('Asking UniProt which members have structures…');
    let known;
    try {
        const r = await fetch(SS.pdbOfUrl(accessions), { signal: AbortSignal.timeout(20000), credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!r.ok) throw Error('HTTP ' + r.status);
        known = SS.readPdbOf(await r.json())
    } catch {
        return void say('UniProt could not be asked for structures. Structure, in the Biology tab, takes PDB codes.')
    }
    if (rows !== asked) return void say('The sequences changed, so no structures were added.');
    const found = members.map(m => ({ m, best: SS.bestPdb(known[m.acc], m.from, m.to) })).filter(x => x.best);
    if (!found.length) return void say('None of these members has a structure in the Protein Data Bank that holds its part of the family.');
    const answer = await pickFrom({
        title: 'Add structures?',
        effect: 'add',
        intro: found.length + ' of the ' + members.length + ' members ' + (found.length === 1 ? 'has' : 'have') + ' a structure in the Protein Data Bank that holds ' + (found.length === 1 ? 'its' : 'their') + ' part of the family. Tick those to fetch, up to ' + STRUCTURES_MOST + '. Each goes to its row, and the Biology tab shows them under Structure.',
        columns: ['Member', 'UniProt', 'Structure', 'Method', 'Holds'],
        items: found.map(({ m, best }) => [m.name, m.acc, best.id, best.method + (best.resolution ? ', ' + best.resolution + ' Å' : ''), Math.round(best.cover * 100) + '%']),
        checked: found.slice(0, 3).map((_, i) => i),
        actions: [{ label: 'Add structures', value: 'add', primary: true }]
    });
    if (!answer || rows !== asked) return void say('No structures added.');
    const codes = [...new Set(answer.picked.map(i => found[i].best.id))].slice(0, STRUCTURES_MOST);
    say('Fetching ' + codes.join(', ') + ' from the Protein Data Bank. ' + (codes.length === 1 ? 'It is' : 'They are') + ' under Structure, in the Biology tab.' + (answer.picked.length > STRUCTURES_MOST ? ' Only the first ' + STRUCTURES_MOST + ' were fetched.' : ''));
    getStructures(codes, true).catch(e => $('shapeMsg').textContent = e.message)
}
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
// `name` is that of the file the text came in.
function openText(name = '') {
    const text = val('input'),
        type = val('type'),
        open = () => {
            // An example opened since the question may have set the menu.
            $('type').value = type;
            load(text, name || 'Local alignment');
            tell('Alignment loaded');
            return true
        },
        failed = e => {
            $('msg').textContent = e.message;
            return false
        };
    try {
        // Text that cannot be read says so before any question.
        const read = SS.readAlignment(text, type);
        if (text === raw && type === 'Auto' && !addedWords()) return open();
        const answer = replacing(name || (read.profile ? 'the profile you pasted' : read.rows.length === 1 ? 'the sequence you pasted' : 'the ' + read.rows.length + ' rows you pasted'), open);
        return answer.then ? answer.catch(failed) : answer
    } catch (e) {
        return failed(e)
    }
}
$('load').onclick = () => openText();
$('clear').onclick = () => $('input').value = '';
// Examples set the alphabet menu too, so new text returns it to what the visitor last chose.
let chosenAlphabet = 'Auto';
$('type').onchange = () => chosenAlphabet = val('type');
$('input').oninput = () => $('type').value = chosenAlphabet;
// Reads a file into the text of the alignment or of the variants. True when it was used as such.
async function readInto(dest, f) {
    // False when nothing was opened, so that what belongs to the file is not put on other rows.
    if (f.size > 5000000) {
        tell('Choose a plain text file under 5 MB.');
        return false
    }
    const txt = await f.text(),
        before = rows;
    // A saved session is opened as one. It says itself how that went.
    if (dest === 'input' && txt.trim().startsWith('{')) {
        await offerSession(txt, f.name);
        return
    }
    $(dest).value = txt;
    if (dest === 'input') {
        $('type').value = 'Auto';
        $('msg').textContent = '';
        if (!await openText(f.name)) {
            // Kept back by the visitor, so the box shows what is open again.
            if (rows === before && !$('msg').textContent) $('input').value = raw;
            tell($('msg').textContent || 'Nothing was opened.');
            return false
        }
        return true
    }
    return offerVariants(f.name)
}
for (const id of ['fasta', 'vcf']) $(id).onchange = function() {
    const files = Array.from(this.files);
    this.value = '';
    if (files.length) return (id === 'vcf' ? readInto('variants', files[0]) : openFile(files[0], files)).catch(unread)
};
$('apply').onclick = () => offerVariants();
$('remove').onclick = () => {
    $('variants').value = '';
    $('apply').click()
};
for (let id of ['ref', 'origin']) $(id).onchange = () => {
    variants();
    refresh()
};
// Another contig is another set of variants.
$('contig').onchange = () => offerVariants();
$('demo').onclick = () => replacing(demos[$('example').selectedIndex][0], () => demo($('example').selectedIndex), true);
$('style').onchange = () => chooseStyle($('style').selectedIndex);
$('recommend').onclick = () => {
    let index = cols.filter(c => c.low).length > L * .15 ? 3 : L > 300 ? 6 : rows.length > 7 ? 1 : kind === 'RNA' ? 8 : kind === 'DNA' ? 0 : 2;
    chooseStyle(index);
    tell(styles[index][7])
};
$('unmute').onclick = () => {
    rows.forEach(x => x.mute = x.solo = false);
    freeBand(true);
    takeTracks = takeTracks.map(t => ({ ...t, mute: false, solo: false }));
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
    if (a < 1 || b > L || b < a) {
        $('from').value = A + 1;
        $('to').value = B + 1;
        return tell('Use an increasing range within the alignment.')
    }
    pos = A = a - 1;
    B = b - 1;
    $('from').value = a;
    $('to').value = b;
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
// A click on a picture of the alignment goes to that column. With Shift, two clicks set the range.
const columnClick = id => e => {
    let r = e.target.getBoundingClientRect(),
        x = e.clientX - r.left,
        i = id.startsWith('grid') ? x < left ? -1 : first + Math.floor((x - left) / cell) : id === 'roll' ? A + Math.floor((x - 29) / (r.width - 29) * plan.length) : Math.floor(x / r.width * L);
    // The names of the notes stand left of the first column of the roll.
    if (i < 0 || i >= L || id === 'roll' && (i < A || i > B)) return;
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
    if (buttonUp(e)) drag = null;
    if (drag) cut(e)
};
$('spectrum').onlostpointercapture = () => drag = null;
$('panes').addEventListener('input', e => {
    let o = $(e.target.id + 'Out');
    if (o) o.value = e.target.value
});
$('panes').addEventListener('change', e => {
    let id = e.target.id;
    if (!id || ['lo', 'hi', 'bypass', 'restore', 'trialSeed', 'bioRef'].includes(id) || isBandTone(id)) return;
    if (['regionType', 'minSpan', 'fraction', 'copies'].includes(id)) {
        findRuns();
        showRuns();
        return
    }
    if (['key', 'scale', 'mapBy'].includes(id)) remap();
    if (id === 'custom') $('mask').value = 'Custom pattern';
    if (['win', 'threshold'].includes(id)) variants();
    if (num('rare') > num('common')) $(id === 'rare' ? 'common' : 'rare').value = val(id);
    refresh()
});
window.onkeydown = e => {
    // Shortcuts of the browser and an open window keep their keys.
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (/INPUT|TEXTAREA|SELECT|BUTTON|SUMMARY/.test(e.target.tagName) && !(e.code === 'Space' && spaceIsPlay(e.target))) return;
    // The list of bookmarks is in Sound from properties. `page` stays after that section is closed or its group is left.
    if (e.code === 'KeyB' && page === 8 && !$('p8').hidden && !partOf(8).hidden) mark();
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
        if (page === 4 || page === 33) analysis();
        if (page === 3) spectrum()
    }, 150)
};
