'use strict';
// Aligning sequences here, without sending them anywhere. Relatives of a protein come from UniProt.
const ALIGN_MOST = 64,
    ALIGN_LONG = 5000,
    // Cells of all the tables that have to be filled, more or less. This much takes a minute or two.
    ALIGN_WORK = 3e9,
    RELATIVES = 20;
$('p38').innerHTML = card('', '<p>Paste sequences that are not aligned yet, as FASTA. The alignment is made in this browser and nothing is sent.</p><label>Sequences<textarea id="alignText" rows="7" spellcheck="false" placeholder="&gt;first&#10;MKTAYIAKQR&#10;&gt;second&#10;MKTAYIKQR"></textarea></label><div class="row compact"><button id="alignGo" class="primary">Align and load</button>' + button('alignLoaded', 'Take the sequences now open') + '<label class="file">Open a FASTA file<input class="vh" type="file" id="alignFile" accept=".fa,.fasta,.faa,.fna,.txt"></label></div><p id="alignNote" class="hint" role="status"></p>') +
    card('Find relatives of a protein', '<p>UniProt sends up to ' + RELATIVES + ' reviewed proteins from the group in which every member is at least half identical to its representative (UniRef50).</p><div class="row compact"><label>UniProt accession<input id="relativesOf" placeholder="P68871" maxlength="20" spellcheck="false"></label>' + button('relativesGet', 'Find relatives') + '</div>') +
    '<details class="fold"><summary>How it aligns</summary><p>A guide tree from shared words joins the sequences step by step, with BLOSUM62 or base scores and gaps that cost more to open than to extend. Selenocysteine (U) is scored as cysteine and pyrrolysine (O) as lysine, as in HMMER. A second tree from the first alignment gives a second one, and each sequence is then taken out and put back once. This suits sequences that resemble one another. For distant relatives or large sets, align with MAFFT, MUSCLE or Clustal Omega and open the result here.</p></details>';
let alignRuns = 0;

function alignInput() {
    const list = [];
    for (const line of val('alignText').split(/\r\n?|\n/)) {
        // A remark, as in the Import box.
        if (line.trim().startsWith(';')) continue;
        if (line.startsWith('>')) list.push({ name: line.slice(1).trim() || 'Sequence ' + (list.length + 1), seq: '' });
        else if (line.trim()) {
            if (!list.length) list.push({ name: 'Sequence 1', seq: '' });
            list.at(-1).seq += line.replace(/[^A-Za-z]/g, '').toUpperCase()
        }
    }
    return list.filter(x => x.seq)
}
// `ask` is false where the visitor has agreed already. Answers true once the alignment is open.
async function alignNow(ask = true) {
    const list = alignInput(),
        say = s => $('alignNote').textContent = s,
        run = ++alignRuns,
        asked = rows;
    if (list.length < 2) return say('Paste at least two sequences, each after a line with > and its name.');
    if (list.length > ALIGN_MOST) return say('There are ' + list.length + ' sequences. Choose ' + ALIGN_MOST + ' or fewer.');
    const long = Math.max(...list.map(x => x.seq.length));
    if (long > ALIGN_LONG || 3 * list.length * long * long > ALIGN_WORK) return say('These are too many letters to align here. Use fewer or shorter sequences, or align them with MAFFT and open the result.');
    // An example sets the alphabet menu too, and says nothing about these sequences.
    const type = SS.readAlignment(list.map(x => '>x\n' + x.seq).join('\n'), ask ? chosenAlphabet : val('type')).kind,
        work = SS.alignSequences(list.map(x => x.seq), type);
    let step = work.next();
    $('alignGo').disabled = true;
    try {
        if (!await inPieces(3 * list.length, () => {
                if (!step.done) step = work.next()
            }, share => say('Aligning, ' + Math.round(100 * share) + '%'), () => run === alignRuns && rows === asked)) return say('The sequences changed, so the alignment stopped.')
    } finally {
        $('alignGo').disabled = false
    }
    while (!step.done) step = work.next();
    if (ask && await replacing('the ' + list.length + ' aligned sequences', () => true) === false) return say('The alignment was not loaded.');
    remember();
    $('type').value = type;
    load(step.value.map((seq, k) => '>' + list[k].name + '\n' + seq).join('\n'), 'Aligned here');
    remember();
    say('Aligned ' + list.length + ' sequences in ' + L.toLocaleString('en') + ' columns. Undo brings back what was open before.');
    tell($('alignNote').textContent);
    return true
}
$('alignGo').onclick = () => alignNow().catch(e => $('alignNote').textContent = e.message);
$('alignLoaded').onclick = () => {
    $('alignText').value = rows.map(r => '>' + r.name + '\n' + r.seq.replace(/[^A-Za-z]/g, '')).join('\n');
    $('alignNote').textContent = 'Took ' + rows.length + (rows.length === 1 ? ' sequence' : ' sequences') + ' without the gaps.'
};
$('alignFile').onchange = async function() {
    const file = this.files[0];
    this.value = '';
    if (!file) return;
    try {
        const read = await fileFor('alignFile', file);
        if (!read) return;
        // Of an alignment only the letters count, so its format does not matter.
        $('alignText').value = SS.toFasta(read.text).text;
        const n = alignInput().length;
        $('alignNote').textContent = 'Read ' + n + (n === 1 ? ' sequence. At least two are needed.' : ' sequences.')
    } catch (e) {
        failedFile(file.name, e.message)
    }
};

async function findRelatives() {
    const say = s => $('alignNote').textContent = s;
    let code;
    try {
        [code] = knownCodes(val('relativesOf'))
    } catch {}
    if (!code) return say('Enter a UniProt accession, such as P68871.');
    $('relativesGet').disabled = true;
    say('Asking UniProt for relatives of ' + code + '…');
    try {
        const group = (await request('https://rest.uniprot.org/uniref/search?query=' + encodeURIComponent('uniprot_id:' + code + ' AND identity:0.5') + '&format=list&size=1', 'text')).trim().split('\n')[0];
        if (!/^UniRef50_[\w-]+$/.test(group)) return say('UniProt has no group of relatives for ' + code + '.');
        const text = await request('https://rest.uniprot.org/uniprotkb/search?query=' + encodeURIComponent('uniref_cluster_50:' + group + ' AND reviewed:true AND fragment:false') + '&format=fasta&size=' + RELATIVES, 'text'),
            found = (text.match(/^>/gm) ?? []).length;
        if (!found) return say('No relative of ' + code + ' is reviewed in UniProt.');
        $('alignText').value = text.trim();
        say('UniProt sent ' + found + (found === 1 ? ' protein, which has no reviewed relative.' : ' proteins of ' + group + '. Remove those you do not want, then press Align and load.'))
    } catch (e) {
        say(e.message)
    } finally {
        $('relativesGet').disabled = false
    }
}
$('relativesGet').onclick = findRelatives;
