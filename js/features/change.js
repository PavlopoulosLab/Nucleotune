'use strict';
// One dataset at a time. All views show the sequences that are open and what belongs to them. So whatever comes in from
// a file, a database or an example either replaces them or is added to the rows it fits, a window says which of the two
// before it happens, and data of something else are refused.
document.body.insertAdjacentHTML('beforeend', '<dialog id="changeBox" aria-labelledby="changeTitle"><h2 id="changeTitle"></h2><div id="changeSays"></div><label id="changePickRow" hidden>Chain<select id="changePick"></select></label><div class="row" id="changeActions"></div></dialog>');
$('p15').insertAdjacentHTML('afterbegin', '<p id="openNow" role="status"></p>');

// Lessons and made-up sequences are examples too, though a link cannot name them.
let exampleRows = null,
    exampleVariants = '';
const sizeWords = () => profile ? 'a profile of ' + L.toLocaleString('en') + ' positions' : rows.length + (rows.length === 1 ? ' row of ' : ' rows of ') + (kind === 'Protein' ? 'protein' : kind),
    openWords = () => String(label ?? 'Sequences without a name').slice(0, 80) + ', ' + sizeWords(),
    // What was added to the sequences, and goes with them.
    addedWords = () => fewNames([shapes.some(Boolean) && 'structures', known.some(Boolean) && 'annotations', variantText && 'variants', tracks.length && 'tracks', ownTracks.length && 'your own values', take.length && 'your recording'].filter(Boolean)),
    // The example that the Studio opens with. Nobody chose it, so other data take its place without a question.
    untouched = () => source?.t === 'demo' && source.i === 0 && !addedWords(),
    // An example can be opened again at any time, but not what the visitor added to it. Anything else is their own.
    isExample = () => {
        const ids = source?.t === 'lib' ? shelf[source.i][2] : '';
        return (source !== null || rows === exampleRows) && !ownTracks.length && !tracks.length && !take.length && !known.some(Boolean) &&
            (!variantText || source?.t === 'demo' && source.i === 1 || variantText === exampleVariants || variantText === (shelfVariants[ids]?.text ?? '').trim()) &&
            shapes.every(s => !s || (shelfStructures[ids] ?? []).includes(stem(s.name)))
    },
    replaceWords = () => 'Replaces what is open now, in every view: ' + openWords() + (addedWords() ? ', with its ' + addedWords() : '') + '. Undo brings it back.',
    addWords = () => 'Adds to what is open now: ' + openWords() + '. Your sequences stay as they are.';

// One question at a time. The answer is true for the first button and false for the second and for Escape.
let changeTurn = Promise.resolve();
function askChange(question) {
    const turn = changeTurn.then(() => showChange(question));
    changeTurn = turn.catch(() => {});
    return turn
}
// `shut` is the answer of Escape, for a question whose second button is the one that changes something.
function showChange({ title, says, yes, no, chains = [], shut = false }) {
    $('changeTitle').textContent = title;
    $('changeSays').replaceChildren(...says.filter(Boolean).map(text => Object.assign(document.createElement('p'), { textContent: text })));
    $('changePickRow').hidden = chains.length < 2;
    $('changePick').replaceChildren(...chains.map((name, i) => new Option(name, i)));
    return new Promise(done => {
        let answer = shut;
        $('changeActions').replaceChildren(...[[yes, true], [no, false]].filter(([name]) => name).map(([name, value], i) => Object.assign(document.createElement('button'), {
            textContent: name,
            className: i ? '' : 'primary',
            onclick: () => {
                answer = value;
                $('changeBox').close()
            }
        })));
        $('changeBox').onclose = () => done(answer);
        $('changeBox').showModal()
    })
}

const replaceable = () => ({ free: untouched(), lent: isExample(), says: replaceWords() });
// Opens other sequences in place of those that are open: at once where nothing of the visitor's would go, otherwise
// after they agree. `what` names what comes in. Answers with what `go` returned, or false when it was not wanted.
function replacing(what, go, example = false) {
    // A tour ends when something else is opened, so what would be replaced is the work from before it.
    const { free, lent, says } = touring?.asks ?? replaceable(),
        open = () => {
            const answer = go();
            if (example) {
                exampleRows = rows;
                exampleVariants = variantText
            }
            return answer
        };
    if (free || example && lent) return open();
    const asked = rows;
    return askChange({ title: 'Replace your data with ' + what + '?', says: [says], yes: 'Replace', no: 'Keep what is open' })
        .then(yes => yes && (rows === asked ? open() : (tell('The sequences changed, so nothing was opened.'), false)))
}
// Adds something to the rows it fits.
function adding(what, where, go) {
    if (untouched()) return go();
    const asked = rows;
    return askChange({ title: 'Add ' + what + ' to your data?', says: [addWords(), where], yes: 'Add', no: 'Cancel' })
        .then(yes => yes && (rows === asked ? go() : (tell('The sequences changed, so nothing was added.'), false)))
}
// What belongs to other sequences is not added.
const refused = (what, why) => askChange({ title: what + ' not belong to your data', says: [why, 'Nothing was added, so that every view goes on showing the same data: ' + openWords() + '.'], yes: 'OK' });

/* structures */
const chainWords = c => stem(c.name) + ', chain ' + c.chain.id + ', ' + c.chain.seq.length + ' residues',
    structureNames = files => fewNames([...new Set(files.map(f => stem(f.name)))]),
    rowNames = list => fewNames([...new Set(list)].map(shortName));
// Files that fit a row are added after a question. A structure of another protein can only be opened in place of what
// is open, with its own sequence. `together` is for files that came with the sequences, and the visitor has just agreed to those.
async function offerFiles(files, together = false) {
    const asked = rows,
        large = files.reduce((n, f) => n + f.text.length, 0) > 3e6,
        done = large && await loadingFirst('Matching the structures to your sequences');
    let plan;
    try {
        plan = planStructures(files)
    } finally {
        if (done) done()
    }
    if (rows !== asked) return;
    const fits = name => plan.chains.some(c => c.name === name && c.fits.length),
        good = files.filter(f => fits(f.name)),
        strange = files.filter(f => plan.chains.some(c => c.name === f.name) && !fits(f.name)),
        no = (list, one, many) => list.length === 1 ? one : many;
    if (!good.length && strange.length) {
        const chains = plan.chains.filter(c => strange.some(f => f.name === c.name)),
            first = untouched();
        // Nothing of the visitor's is open yet, so the structure simply opens.
        if (first && chains.length === 1) return openAlone(chains[0]);
        const open = await askChange(first ? {
                title: 'Which chain of ' + structureNames(strange) + '?',
                says: ['A structure holds its own sequence. Choose the chain to open.'],
                yes: 'Open',
                no: 'Cancel',
                chains: chains.map(chainWords)
            } : {
                title: structureNames(strange) + no(strange, ' does', ' do') + ' not belong to your data',
                says: ['No row has the sequence of ' + no(strange, 'this structure', 'these structures') + '. At least 95% of the letters must agree, so ' + no(strange, 'it was', 'they were') + ' not added.', 'A structure holds its own sequence, so it can be opened in place of your data. ' + replaceWords()],
                yes: 'Open it instead',
                no: 'Keep what is open',
                chains: chains.map(chainWords)
            });
        if (rows !== asked) return;
        if (open) return openAlone(chains[num('changePick') || 0]);
        forgetLoose();
        return void ($('shapeMsg').textContent = structureNames(strange) + no(strange, ' was', ' were') + ' not added, because no row has ' + no(strange, 'its', 'their') + ' sequence.')
    }
    const left = strange.length ? ' ' + structureNames(strange) + no(strange, ' is', ' are') + ' left out, because no row has ' + no(strange, 'its', 'their') + ' sequence.' : '',
        add = () => {
            addStructures(strange.length ? files.filter(f => !strange.includes(f)) : files);
            if (left) $('shapeMsg').textContent += left;
            return true
        };
    // Files that could not be read say so themselves.
    const taken = plan.changed.filter(j => shapes[j]);
    if (!good.length || together && !taken.length) return add();
    if (await adding(structureNames(good), structureNames(good) + ' goes to ' + rowNames(plan.changed.length ? plan.changed : plan.chains.flatMap(c => c.fits.map(f => f.j))) + ', by its sequence.' + (taken.length ? ' The structure that ' + rowNames(taken) + ' had is replaced.' : '') + left, add) === false) $('shapeMsg').textContent = 'No structures added.'
}

/* annotations */
async function offerKnown(replies) {
    const fits = replies.map(({ entry }) => {
            try {
                const read = SS.readUniprot(entry);
                return { name: read.accession, at: kind === 'Protein' ? rows.flatMap((r, j) => SS.fitKnown(read, null, r.seq) && !keepsKnown(j, read.accession) ? [j] : []) : [], kept: kind === 'Protein' && rows.some((r, j) => keepsKnown(j, read.accession) && SS.fitKnown(read, null, r.seq)) }
            } catch {
                return null
            }
        }),
        good = replies.filter((_, i) => !fits[i] || fits[i].at.length),
        strange = fits.filter(f => f && !f.at.length && !f.kept).map(f => f.name),
        found = fits.filter(f => f?.at.length),
        why = strange.length ? 'No row is the protein ' + fewNames(strange) + '. At least 95% of the letters must agree.' : '';
    if (!found.length && strange.length) {
        $('knownMsg').textContent = 'Nothing was added. ' + why;
        return refused('Annotations of ' + fewNames(strange) + ' do', why)
    }
    if (!found.length) return addKnown(good);
    if (await adding('annotations of ' + fewNames(found.map(f => f.name)), 'They go to ' + rowNames(found.flatMap(f => f.at)) + ', by the sequence.' + (found.some(f => f.at.some(j => known[j])) ? ' The annotations that are there now are replaced.' : '') + (why ? ' ' + why : ''), () => (addKnown(good), true)) === false) $('knownMsg').textContent = 'No annotations added.'
}

/* variants */
function mapVariants() {
    variants();
    refresh();
    tell($('report').textContent)
}
// Variants whose reference letters are not those of the sequence belong to another one, or are counted from elsewhere.
// `from` is the name of the file they came in. Answers false when they were not mapped.
async function offerVariants(from = '') {
    const asked = rows,
        text = val('variants').trim(),
        before = variantText,
        copy = cols.map(c => ({ ...c })),
        row = shortName(num('ref'));
    SS.numberColumns(copy, rows[num('ref')].seq, Math.max(1, Math.floor(num('origin') || 1)));
    const { found, issues } = SS.placeVariants(copy, kind, text, val('contig').trim()),
        wrong = (issues['REF mismatch'] ?? 0) + (issues['outside reference'] ?? 0),
        // Lines about another contig say nothing about this one.
        all = found.length + Object.values(issues).reduce((n, k) => n + k, 0) - (issues['other contig'] ?? 0),
        // What was typed stays in the box, to be corrected.
        keepBefore = () => {
            // Other sequences may have come meanwhile. These variants are none of theirs.
            if (from) $('variants').value = rows === asked ? before : variantText;
            return false
        };
    if (wrong * 2 > all) {
        const leave = await askChange({
            title: 'These variants do not belong to your data',
            says: [wrong + ' of ' + all + ' name another letter than ' + row + ' has at that position, or a position it does not have. They may belong to another sequence. If they are counted from another start, correct First position and ' + (from ? 'choose the file' : 'map them') + ' again.'],
            shut: true,
            yes: 'Leave them out',
            no: found.length ? 'Map the ' + found.length + ' that fit' : ''
        });
        if (leave || !found.length || rows !== asked) return keepBefore()
    } else if (from && !untouched()) {
        const yes = await askChange(before && before !== text ?
            { title: 'Replace your variants with those in ' + from + '?', says: ['The variants you mapped before go. ' + addWords()], yes: 'Replace', no: 'Keep mine' } :
            { title: 'Add the variants in ' + from + ' to your data?', says: [addWords(), 'They go to ' + row + ', the reference.'], yes: 'Add', no: 'Cancel' });
        if (!yes || rows !== asked) return keepBefore()
    }
    mapVariants();
    return true
}

/* sessions */
function offerSession(text, name = 'you chose') {
    let fine = false;
    try {
        fine = isProject(JSON.parse(text))
    } catch {}
    // What is no session says so itself.
    return fine ? replacing('the session ' + name.slice(0, 60), () => openSession(text)) : openSession(text)
}

function showOpenNow() {
    $('openNow').textContent = 'Open now: ' + openWords() + '. ' + (untouched() ? 'It is an example. Choose another, or load your own.' : 'New sequences replace ' + (profile || rows.length === 1 ? 'it' : 'them') + ' in every view.')
}
const refreshBeforeOpenNow = refresh;
refresh = function() {
    refreshBeforeOpenNow();
    showOpenNow();
    // Whether it is an example is known only once all of it is open.
    Promise.resolve().then(showOpenNow)
};
