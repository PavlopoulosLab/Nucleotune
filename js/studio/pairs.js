'use strict';
// Related gene pairs, and two quick ways to compare for the scientist view.
$('remote').insertAdjacentHTML('afterend', '<h4>The same gene in two species</h4><p>Orthologs from Ensembl. Play a stored pair, or look up a human gene and choose which species to import.</p><div id="pairshelf" class="row"></div><div class="fields"><label>Human gene symbol<input id="symbol" value="ACTB"></label><label>Aligned molecule<select id="molecule">' + opts(['Protein', 'Coding DNA', 'Coding RNA']) + '</select></label></div><div class="row compact"><button class="primary" id="homolog">Find orthologs</button></div><p id="pairInfo"></p>');

function openPair(h, mode, title) {
    let src = [h.source, h.target].map(x => '>' + x.species + ' ' + x.id + ' ' + x.protein_id + '\n' + (mode === 2 ? x.align_seq.replaceAll('T', 'U') : x.align_seq)).join('\n');
    if (!h.source.align_seq || h.source.align_seq.length !== h.target.align_seq.length) throw Error('Missing aligned pair');
    $('type').value = ['Protein', 'DNA', 'RNA'][mode];
    load(src, title + ' · Ensembl');
    preset(mode ? 3 : 2)
}
Object.keys(ensCache).forEach(k => {
    let b = document.createElement('button');
    b.textContent = k;
    b.append(Object.assign(document.createElement('small'), { textContent: ' ' + figuresOf([ensCache[k].source.align_seq, ensCache[k].target.align_seq], /[DR]NA/.exec(k)?.[0].replace('RNA', 'DNA') ?? 'Protein').join(', ').replace('No', 'no') }));
    b.dataset.tip = 'pair';
    b.onclick = () => replacing(k, () => openPair(ensCache[k], k.includes('DNA') ? 1 : k.includes('RNA') ? 2 : 0, k), true);
    $('pairshelf').append(b)
});
// The species asked for at once. Ensembl answers with each ortholog aligned to the human gene.
const ORTHOLOG_SPECIES = [['Chimpanzee', 'pan_troglodytes'], ['Macaque', 'macaca_mulatta'], ['Mouse', 'mus_musculus'], ['Rat', 'rattus_norvegicus'], ['Dog', 'canis_lupus_familiaris'],
    ['Cow', 'bos_taurus'], ['Chicken', 'gallus_gallus'], ['Frog', 'xenopus_tropicalis'], ['Zebrafish', 'danio_rerio']];
const speciesName = id => ORTHOLOG_SPECIES.find(s => s[1] === id)?.[0] ?? id.replaceAll('_', ' ');

// Several orthologs at once: each is set on the columns of the human sequence. Letters that only the other species has are left out.
function openOrthologs(list, mode, id) {
    const human = list[0].source,
        ungapped = human.align_seq.replaceAll('-', ''),
        rna = s => mode === 2 ? s.replaceAll('T', 'U') : s,
        onHuman = h => Array.from(h.target.align_seq).filter((_, k) => h.source.align_seq[k] !== '-').join('');
    if (list.some(h => h.source.id !== human.id || h.source.align_seq.replaceAll('-', '') !== ungapped)) throw Error('The orthologs were aligned to different human sequences');
    const src = ['>Human ' + human.id + ' ' + human.protein_id + '\n' + rna(ungapped), ...list.map(h => '>' + speciesName(h.target.species) + ' ' + h.target.id + ' ' + h.target.protein_id + '\n' + rna(onHuman(h)))].join('\n');
    $('type').value = ['Protein', 'DNA', 'RNA'][mode];
    load(src, id + ' orthologs · Ensembl');
    preset(mode ? 3 : 2)
}

$('symbol').onkeydown = e => {
    if (e.key === 'Enter' && !$('homolog').disabled) $('homolog').click()
};
$('homolog').onclick = async function() {
    const id = val('symbol').trim().toUpperCase(),
        m = $('molecule').selectedIndex;
    if (keptBack(id)) return;
    if (!/^[A-Z0-9._-]{1,32}$/.test(id)) return tell('Enter a human gene symbol.');
    const url = 'https://rest.ensembl.org/homology/symbol/human/' + id + '?' + ORTHOLOG_SPECIES.map(s => 'target_species=' + s[1]).join(';') + ';type=orthologues;sequence=' + (m ? 'cdna' : 'protein') + ';aligned=1;content-type=application/json';
    this.disabled = true;
    $('pairInfo').textContent = 'Asking Ensembl…';
    try {
        const r = await whileLoading('Waiting for Ensembl', fetch(url, {
            signal: AbortSignal.timeout(30000),
            credentials: 'omit',
            referrerPolicy: 'no-referrer'
        }));
        if (!r.ok) throw Error('Ensembl HTTP ' + r.status);
        const data = await whileLoading('Waiting for Ensembl', r.json()),
            found = data.data.flatMap(x => x.homologies || []).filter(x => x.source?.align_seq && x.target?.align_seq);
        if (!found.length) throw Error('No aligned orthologs returned');
        // The best match of each species is ticked at first.
        const order = ORTHOLOG_SPECIES.map(s => s[1]);
        found.sort((a, b) => order.indexOf(a.target.species) - order.indexOf(b.target.species) || (b.target.perc_id ?? 0) - (a.target.perc_id ?? 0));
        const first = found.flatMap((h, i) => found.findIndex(x => x.target.species === h.target.species) === i ? [i] : []);
        $('pairInfo').textContent = found.length + (found.length === 1 ? ' ortholog' : ' orthologs') + ' found in ' + first.length + ' species.';
        const answer = await pickFrom({
            title: 'Orthologs of human ' + id,
            effect: 'replace',
            intro: 'Ensembl found these. Choose the ones to import. Each is set beside the human sequence, which always comes first.',
            note: 'With more than one, every row is placed on the columns of the human sequence, and letters that only the other species has are left out. With one, you get the whole pair.',
            columns: ['Species', 'Ensembl gene', 'Identity', 'Length'],
            items: found.map(h => [speciesName(h.target.species), h.target.id, (h.target.perc_id ?? 0).toFixed(1) + '%', h.target.align_seq.replaceAll('-', '').length]),
            checked: first,
            actions: [{ label: 'Import and play', value: 'play', primary: true }, { label: 'Import', value: 'load' }]
        });
        if (!answer?.picked.length) return void ($('pairInfo').textContent = 'Nothing imported.');
        const chosen = answer.picked.map(i => found[i]);
        chosen.length === 1 ? openPair(chosen[0], m, id + ' / ' + speciesName(chosen[0].target.species)) : openOrthologs(chosen, m, id);
        $('pairInfo').textContent = 'Imported human ' + id + ' with ' + chosen.length + (chosen.length === 1 ? ' ortholog.' : ' orthologs.');
        if (answer.action === 'play') play().catch(e => tell(e.message))
    } catch (e) {
        $('pairInfo').textContent = e.message.replace(/\.$/, '') + '. Try the stored pairs above.'
    } finally {
        this.disabled = false
    }
};
$('desc').insertAdjacentHTML('afterend', '<div class="row compact" id="easy"><span class="hint">Quick start</span><button data-do="compareRows">Compare rows</button><button data-do="differences">Hear differences</button></div>');

function resetCuts() {
    $('rare').value = 0;
    $('common').value = 100;
    $('site').selectedIndex = $('lcMode').selectedIndex = 0;
    $('bypass').checked = true;
    refresh()
}
