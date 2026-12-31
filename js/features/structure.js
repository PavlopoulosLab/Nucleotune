'use strict';
// The Structures panel: loads protein structures, matches them to the rows and maps them to sound.
const MAX_CODES = 12,
    // For the text as it is read, whether from a file or by code. The largest entries of the PDB have about 40 MB.
    MAX_STRUCTURE = 6e7;
$('shapeForm').innerHTML = '<p>Each chain goes to the row with the same sequence. If no row has it, the structure can be opened on its own.</p><div class="row compact"><label class="file">Open PDB or mmCIF files<input class="vh" type="file" id="shapeFiles" multiple accept=".pdb,.ent,.cif,.mmcif"></label><label>or get by code <input id="shapeIds" type="text" autocomplete="off" spellcheck="false" maxlength="200" aria-describedby="shapeIdsHint"></label><button id="shapeGet">Get structures</button><button id="shapeExample">Globin example</button></div><p class="hint" id="shapeIdsHint">Codes such as 1A3N come from the Protein Data Bank, and UniProt accessions such as P69905 bring AlphaFold models. Only the codes are sent, to rcsb.org or alphafold.ebi.ac.uk. Files are read in your browser. You can also drop them on the page.</p><p id="shapeMsg" role="status"></p><div class="row compact" id="shapeAlone" hidden><label>Chain <select id="shapeChain"></select></label><button id="shapeLoad" hidden>Open this structure on its own</button></div>';
$('p10').innerHTML = '<div id="shapeNeeds">' + card('', '<p>There is no structure yet.</p><button id="shapeGo">Add a structure</button>') + '</div>' +
    '<div id="shapeHas" hidden>' +
    card('Hear the structure', '<p>Exposure is the share of a residue that water can touch. Distance is how far a residue lies from the reference residue in its column, once the structures are superposed. The B-factor of an experiment tells how spread out an atom is, by motion, disorder and the quality of the data. The pLDDT of a predicted model tells how much the prediction trusts itself. They are different measures, so each has its own choice.</p><div class="row"><button id="hearExposure">Hear exposure as loudness</button><button id="hearDepth">Hear exposure as pitch</button><button id="hearDistance">Hear distance as roughness</button><button id="hearTrust">Hear B-factor as roughness</button><button id="hearModel">Hear low pLDDT as roughness</button></div>' + fields(field('shapeLoud', 'Loudness follows', SHAPE_KINDS, 0, 'Buried or near is quiet. Exposed or far is loud.'), field('shapePitch', 'Pitch follows', ['Letters', 'Exposure'], 0, 'Buried is low and exposed is high. It replaces the letter notes, except in Arranged.'), field('shapeRough', 'Roughness follows', SHAPE_KINDS, 0, 'The more, the rougher. Uncertain letters then sound plain. MIDI does not carry roughness.'), field('shapeFar', 'Full effect at · Å', [1, 20, .5], 3, 'For distance.'), field('shapeFit', 'Positions', ['Superposed on the reference', 'As in the files'], 0, 'Choose the second if your files are already superposed.')) + '<p id="shapeWorks"></p>') +
    card('Measurements', '<div id="shapeTable" class="scroll"></div><div class="row">' + button('shapeCsv', 'Structure values CSV') + '</div><details><summary>How these are calculated</summary><p>Exposure is relative solvent accessibility. A water-sized ball of 1.4 Å is rolled over each chain (Shrake and Rupley, 1973), and the area it touches is divided by the largest area possible for that residue (Tien and others, 2013). Each chain is taken alone, without partner chains, ligands or water, so a surface that is hidden inside a complex counts as exposed. Buried here means under 20%.</p><p>Structures are superposed by least squares on the alpha carbons of all columns shared with the reference row. A large movement of one part, such as a hinge between domains, therefore spreads into the other parts. RMSD is the root mean square of the distances. Change the reference row under Rows and reference.</p><p>A chain is accepted for a row when at least 95% of the letters agree. Residues that are missing from a structure are not measured, and their notes are left as they were. In AlphaFold models, stretches of low confidence have no reliable position.</p></details>') + '</div>';

// The picture has a place of its own in the scientist view, between the alignment and the waves.
function showStructure() {
    if (view !== 'science') setView('science');
    showStage('structure')
}
$('shapeGo').onclick = () => {
    showStructure();
    $('shapeIds').focus()
};

/* loading */
let hadShapes = false;
let loose = [];
const shortName = j => rows[j].name.slice(0, 40),
    stem = name => name.replace(/\.(pdb|ent|cif|mmcif)$/i, '');

function forgetLoose() {
    loose = [];
    $('shapeAlone').hidden = $('shapeLoad').hidden = true
}

// Names in a sentence, the first three of many.
const fewNames = names => names.length < 2 ? names.join() : names.length > 3 ? names.slice(0, 3).join(', ') + ' and ' + (names.length - 3) + ' more' : names.slice(0, -1).join(', ') + ' and ' + names.at(-1);

// How well a structure suits a row. Of equal ones, the one the row is named after goes first.
function shapeWorth(shape, row) {
    const id = stem(shape.name).toUpperCase(),
        title = row.name.toUpperCase();
    return shape.identity + (title.includes(id) ? .002 : 0) + (title.includes(id + '_' + shape.chain.toUpperCase()) ? .001 : 0)
}

// Finds for every row the chain that fits it best, and changes nothing yet. Files: [{ name, text }].
function planStructures(files) {
    const chains = [],
        problems = [];
    for (const { name, text } of files) {
        try {
            chains.push(...SS.readStructure(text).map(chain => ({ name, chain, fits: [] })))
        } catch (e) {
            problems.push(name + ': ' + e.message)
        }
    }
    const next = rows.map((r, j) => {
        let best = shapes[j] ?? null,
            score = best ? shapeWorth(best, r) : 0;
        for (const c of chains) {
            const fit = SS.fitChain(c.chain, r.seq);
            if (!fit) continue;
            const shape = { ...fit, name: c.name },
                worth = shapeWorth(shape, r);
            c.fits.push({ j, shape, worth });
            // A new file replaces an old one that is no better.
            if (worth > score || best === shapes[j] && worth >= score) {
                best = shape;
                score = worth
            }
        }
        return best
    });
    // A file is added to be used. A mutant or another conformation that no row took therefore goes to the row it
    // fits best, in place of a closer structure from before, and the message below says so.
    const waiting = [];
    for (const { name, fits } of chains) {
        const { j, shape } = fits.reduce((a, b) => b.worth > a.worth ? b : a, fits[0] ?? {});
        if (!shape || next[j] !== shapes[j] && next[j].name === name) continue;
        if (next[j] === shapes[j]) next[j] = shape;
        else waiting.push({ name, row: shortName(j) })
    }
    return { chains, problems, next, waiting, changed: rows.map((_, j) => j).filter(j => next[j] && next[j] !== shapes[j]) }
}
function addStructures(files) {
    const { chains, problems, next, waiting, changed } = planStructures(files),
        found = changed.length,
        unused = files.map(f => f.name).filter(n => chains.some(c => c.name === n) && !chains.some(c => c.name === n && c.fits.length)),
        notes = changed.filter(j => shapes[j] && (shapes[j].name !== next[j].name || shapes[j].identity > next[j].identity)).map(j =>
            shortName(j) + ' now has ' + next[j].name + ' in place of ' + shapes[j].name + '.' +
            (shapes[j].identity > next[j].identity ? ' Fewer letters agree, ' + pct(next[j].identity) + ' and not ' + pct(shapes[j].identity) + '. To go back, add ' + shapes[j].name + ' again.' : ''));
    if (notes.length > 3) notes.splice(3, notes.length, 'And ' + (notes.length - 3) + ' more rows have a new structure.');
    if (waiting.length) {
        const names = [...new Set(waiting.map(w => w.name))],
            one = names.length === 1;
        notes.push(fewNames(names) + (one ? ' also fits ' : ' also fit ') + fewNames([...new Set(waiting.map(w => w.row))]) + '. A row holds one structure, so add ' + (one ? 'this file' : 'one of them') + ' on its own to use it.')
    }
    problems.unshift(...notes);
    if (unused.length) problems.push('No row here is the protein in ' + unused.join(', ') + '. At least 95% of the letters must agree.');
    if (found) {
        shapes = next;
        refresh()
    }
    forgetLoose();
    if (!found && chains.length) {
        loose = chains;
        $('shapeChain').replaceChildren(...chains.map((c, k) => new Option(stem(c.name) + ', chain ' + c.chain.id + ', ' + c.chain.seq.length + ' residues', k)));
        $('shapeChain').value = 0;
        $('shapeAlone').hidden = $('shapeLoad').hidden = false
    }
    $('shapeMsg').textContent = (found ? 'Structures for ' + shapes.filter(Boolean).length + ' of ' + rows.length + ' rows. ' : '') + problems.join(' ');
    showShapes();
    return found
}

// A structure holds its own sequence, so it can be played without an alignment.
$('shapeLoad').onclick = () => {
    const c = loose[num('shapeChain')];
    if (c) return replacing(stem(c.name), () => openAlone(c))
};
function openAlone(c) {
    const fit = SS.fitChain(c.chain, c.chain.seq);
    if (!fit) return $('shapeMsg').textContent = 'This chain is too short or too long to be opened on its own.';
    const name = (stem(c.name) + '_' + c.chain.id).replace(/[\r\n>]/g, ' ');
    $('type').value = 'Protein';
    load('>' + name + '\n' + c.chain.seq, name);
    shapes = [{ ...fit, name: c.name }];
    refresh();
    $('shapeMsg').textContent = 'Playing the sequence of ' + name + '. Residues that are missing from the structure are missing here too.';
    showShapes()
}

async function openStructures(list, together) {
    const files = [];
    if (list.some(f => tooLarge(f, 'shapeFiles'))) return;
    for (const f of list) files.push({ name: f.name, text: await f.text() });
    showStructure();
    const problems = await offerFiles(files, together);
    tell($('shapeMsg').textContent);
    if (problems?.length) failedFile(fewNames(files.map(f => f.name)), problems.join(' '))
}
$('shapeFiles').onchange = async function() {
    const list = Array.from(this.files),
        reads = [];
    this.value = '';
    try {
        for (const file of list) {
            const read = await fileFor('shapeFiles', file);
            if (!read) return;
            reads.push(read.file)
        }
        if (reads.length) await openStructures(reads)
    } catch {
        unread()
    }
};

const UNIPROT = /^([OPQ]\d[A-Z0-9]{3}\d|[A-NR-Z]\d([A-Z][A-Z0-9]{2}\d){1,2})$/;

function structureCodes(text) {
    const codes = [...new Set(text.toUpperCase().split(/[\s,;]+/).filter(Boolean))];
    if (!codes.length) throw Error('Enter a PDB code or a UniProt accession.');
    if (codes.length > MAX_CODES) throw Error('Enter up to ' + MAX_CODES + ' codes at a time.');
    for (const c of codes)
        if (!/^\d[A-Z0-9]{3}$/.test(c) && !UNIPROT.test(c)) throw Error(c.slice(0, 20) + ' is not a PDB code or a UniProt accession.');
    return codes
}
const rowAccessions = () => [...new Set(rows.flatMap(r => SS.sourceLinks(r.name)).filter(x => x.source === 'UniProt').map(x => x.text))].slice(0, MAX_CODES);

const SITES = { 'rest.uniprot.org': 'UniProt', 'alphafold.ebi.ac.uk': 'AlphaFold DB', 'files.rcsb.org': 'the Protein Data Bank' };
function request(url, type) {
    return whileLoading('Waiting for ' + (SITES[url.split('/')[2]] ?? 'the database'), ask(url, type))
}
// Without the loading page, for what nobody waits for.
async function ask(url, type) {
    const r = await fetch(url, { signal: AbortSignal.timeout(30000), credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!r.ok) throw Error(r.status === 404 ? 'not found' : 'HTTP ' + r.status);
    // The size that is announced is that of the packed answer, so the text itself is measured.
    const tooLarge = () => Error('larger than 60 MB');
    if (+r.headers.get('content-length') > MAX_STRUCTURE) throw tooLarge();
    const got = await r[type]();
    if (type === 'text' && got.length > MAX_STRUCTURE) throw tooLarge();
    return got
}
// Isoforms can come with the record that was asked for.
async function modelRecord(code) {
    const records = await request('https://alphafold.ebi.ac.uk/api/prediction/' + code, 'json');
    return records.find(x => x.uniprotAccession === code) ?? records[0]
}
async function getStructure(code, get = request) {
    if (code.length === 4) return { name: code + '.cif', text: await get('https://files.rcsb.org/download/' + code + '.cif', 'text') };
    return modelFile(code, await modelRecord(code))
}
async function modelFile(code, record) {
    const url = new URL(record.cifUrl);
    if (url.origin !== 'https://alphafold.ebi.ac.uk') throw Error('unexpected address');
    return { name: 'AF-' + code + '.cif', text: await request(url.href, 'text') }
}
// The sequence and the model of one accession. The sequence stays when the model cannot be fetched.
async function getModel(code) {
    if (!UNIPROT.test(code)) return $('remote').textContent = 'Enter a UniProt accession, such as P69905.';
    const asked = rows;
    let loaded = null;
    const notUsed = () => $('remote').textContent = 'The sequences changed, so the model of ' + code + ' was not used.';
    $('fetchBtn').disabled = true;
    $('remote').textContent = 'Requesting ' + code + '…';
    try {
        const record = await modelRecord(code);
        if (rows !== asked) return $('remote').textContent = 'The sequences changed, so ' + code + ' was not loaded.';
        const text = SS.modelFasta(record);
        if (await replacing(code + ' and its model', () => {
                $('type').value = 'Protein';
                load(text, 'AlphaFold DB · ' + code);
                preset(3);
                return true
            }) === false) return $('remote').textContent = 'Nothing imported.';
        loaded = rows;
        const file = await modelFile(code, record);
        if (rows !== loaded) return notUsed();
        if (!addStructures([file])) throw Error('it does not fit this sequence');
        $('remote').textContent = 'Loaded ' + code + ' with its AlphaFold model. The Biology tab shows it under Structure.';
        tell('Loaded ' + code + ' with its model · Press Play')
    } catch (e) {
        if (loaded && rows !== loaded) return notUsed();
        $('remote').textContent = loaded ? 'Loaded the sequence of ' + code + ', but not its model (' + e.message + ').' : 'Could not get ' + code + ' (' + e.message + ').';
        tell($('remote').textContent)
    } finally {
        $('fetchBtn').disabled = false
    }
}
// `together` is for those that come with sequences the visitor has just chosen.
async function getStructures(codes, together = false, get = request) {
    const asked = rows;
    $('shapeGet').disabled = $('shapeExample').disabled = true;
    $('shapeMsg').textContent = 'Requesting ' + codes.join(', ') + '…';
    try {
        const got = await Promise.allSettled(codes.map(code => getStructure(code, get))),
            failed = got.flatMap((g, k) => g.status === 'rejected' ? [codes[k] + ' (' + g.reason.message + ')'] : []);
        if (rows !== asked) return $('shapeMsg').textContent = 'The sequences changed, so these structures were not used.';
        const files = got.filter(g => g.value).map(g => g.value);
        if (files.length) await offerFiles(files, together);
        else $('shapeMsg').textContent = '';
        if (failed.length) $('shapeMsg').textContent += ' Could not get ' + failed.join(', ') + '. You can download the file from its database and choose it here.'
    } finally {
        $('shapeGet').disabled = $('shapeExample').disabled = false
    }
}
$('shapeGet').onclick = () => {
    try {
        getStructures(structureCodes(val('shapeIds') || rowAccessions().join(' '))).catch(e => $('shapeMsg').textContent = e.message)
    } catch (e) {
        $('shapeMsg').textContent = e.message
    }
};
$('shapeIds').onkeydown = e => {
    if (e.key === 'Enter') $('shapeGet').click()
};
$('shapeExample').onclick = () => replacing(shelf[0][0], () => {
    pick(0);
    showStructure();
    return getStructures(['1A3N', '3HRW', '9H0M'], true)
}, true);

// New sequences leave the old structures behind.
const loadBeforeShapes = load;
load = function(src, title) {
    const kept = shapes,
        before = raw;
    shapes = [];
    try {
        loadBeforeShapes(src, title)
    } catch (e) {
        shapes = kept;
        throw e
    }
    // The shift, zoom and cut of the last protein do not carry over, whether a file, a session or Undo brings the next.
    if (raw !== before) resetShapeView();
    forgetLoose();
    $('shapeMsg').textContent = '';
    showShapes()
};
ACTIONS.dropShape = j => {
    shapes = shapes.map((s, k) => k === j ? null : s);
    refresh();
    showShapes()
};

/* sound */
function hearShape(loud, rough, color) {
    // What the buttons for annotations have set would drown it.
    putSound({ mode: 'Direct', ...PLAIN, ...only(SCIENCE_ONLY, SCIENCE_REST) });
    $('shapeLoud').value = loud;
    $('shapeRough').value = rough;
    $('shapePitch').value = 'Letters';
    $('shapeColor').value = color;
    refresh()
}
$('hearExposure').onclick = () => {
    hearShape('Exposure', 'Nothing', 'Exposure');
    hearIt()
};
$('hearDepth').onclick = () => {
    hearShape('Nothing', 'Nothing', 'Exposure');
    $('shapePitch').value = 'Exposure';
    // One melody at a time. Rows and reference brings the others back.
    const j = shapes[num('ref')] ? num('ref') : shapes.findIndex(Boolean);
    chooseRows([j]);
    hearIt()
};
$('hearDistance').onclick = () => {
    hearShape('Nothing', 'Distance from reference', 'Distance from reference');
    hearIt()
};
$('hearTrust').onclick = () => {
    hearShape('Nothing', 'B-factor', 'B-factor');
    hearIt()
};
$('hearModel').onclick = () => {
    hearShape('Nothing', 'Low pLDDT', 'Low pLDDT');
    hearIt()
};

/* what was measured */
const angstroms = x => x.toFixed(1) + ' Å',
    exposed = x => Math.round(x * 100) + '% exposed';

function showShapes() {
    const any = shapes.some(Boolean),
        codes = rowAccessions();
    $('shapeHas').hidden = $('shapeStage').hidden = !any;
    $('shapeNeeds').hidden = any;
    // Once there is a picture it matters more than how to get another one.
    if (any === $('shapeAdd').open && any !== hadShapes) $('shapeAdd').open = !any;
    hadShapes = any;
    $('shapeIds').placeholder = codes.join(', ') || '1A3N';
    if (!any) return;
    const data = shapeData(),
        ref = num('ref');
    $('shapeTable').innerHTML = table(['Row', 'Structure', 'Chain', 'Residues found', 'RMSD', 'Farthest column', 'Buried', ''], rows.map((r, j) => {
        const s = shapes[j];
        if (!s) return [esc(r.name), 'None', '', '', '', '', '', ''];
        const seen = s.exposure.filter(x => x !== null),
            far = data.distance[j].reduce((a, d, i) => d !== null && d > (data.distance[j][a] ?? 0) ? i : a, -1);
        return [esc(r.name), esc(s.name), esc(s.chain), seen.length + ' of ' + s.exposure.length, j === ref ? 'Reference' : data.rmsd[j] === null ? 'NA' : data.rmsd[j].toFixed(2) + ' Å', far < 0 ? '' : jumpLink(far) + ' ' + angstroms(data.distance[j][far]), pct(seen.filter(x => x < .2).length / seen.length), '<button ' + act('dropShape', j) + ' aria-label="Remove the structure of row ' + (j + 1) + '">Remove</button>']
    }));
    const mode = val('mode'),
        chosen = val('shapeLoud') !== 'Nothing' || val('shapeRough') !== 'Nothing' || val('shapePitch') !== 'Letters',
        distance = [val('shapeLoud'), val('shapeRough')].includes(SHAPE_KINDS[2]),
        // What is heard but missing in some structures.
        lacks = [...new Set([val('shapeLoud'), val('shapeRough')])].filter(k => SHAPE_KINDS.indexOf(k) > 2 && without(k).length);
    $('hearTrust').hidden = !shapes.some(s => s && !s.plddt);
    $('hearModel').hidden = !shapes.some(s => s?.plddt);
    $('shapeWorks').textContent = (chosen && !ROW_MODES.includes(mode) ? 'The ' + mode + ' listening mode does not play single letters of each row, so the structure is not heard there. Choose Direct. ' : chosen && mode === 'Arranged' ? 'Arranged leaves notes out and moves them. Choose Direct to hear every residue. ' : '') + (distance && !shapes[ref] ? 'The reference row has no structure, so there are no distances. Choose another reference row under Rows and reference. ' : '') + (distance && shapes.filter(Boolean).length < 2 ? 'Distance needs the structures of at least two rows. ' : '') + lacks.map(k => k === 'B-factor' ? 'There are no B-factors for ' + fewNames(without(k)) + '. The structure is a predicted model, or its values are missing or all the same. Those notes are left as they are.' : 'There is no pLDDT for ' + fewNames(without(k)) + '. Only predicted models have it. Those notes are left as they are.').join(' ');
    showColumn()
}

function showColumn() {
    if (!shapes.some(Boolean)) return;
    const parts = rows.map((r, j) => {
        if (!shapes[j] || gap(r.seq[pos])) return null;
        const e = shapeValue('Exposure', j, pos),
            d = j === num('ref') ? null : shapeValue('Distance from reference', j, pos);
        return r.name + ' ' + r.seq[pos] + ', ' + (e === null ? 'not in the structure' : exposed(e)) + (d === null ? '' : ', ' + angstroms(d) + ' from the reference')
    }).filter(Boolean);
    $('shapeNow').textContent = 'Column ' + (pos + 1) + '. ' + (parts.slice(0, 6).join('. ') || 'No structure here') + (parts.length > 6 ? '. And ' + (parts.length - 6) + ' more' : '') + '.'
}
$('shapeCsv').onclick = () => csv('structure', ['column', 'row', 'letter', 'structure', 'chain', 'exposure', 'distance_angstrom'], rows.flatMap((r, j) => shapes[j] ? Array.from(r.seq).flatMap((x, i) => gap(x) ? [] : [[i + 1, r.name, x, shapes[j].name, shapes[j].chain, shapeValue('Exposure', j, i) ?? '', shapeValue('Distance from reference', j, i)?.toFixed(3) ?? '']]) : []));

const refreshBeforeShapes = refresh;
refresh = function() {
    refreshBeforeShapes();
    showShapes()
};
