'use strict';
// Opens a file that was chosen under Import or dropped anywhere on the page, by what is in it.
const unread = () => tell('That could not be read. Choose a file, not a folder.');
async function openFile(file, all = [file]) {
    const reads = [];
    // One that cannot be used stops all of them, before anything is opened.
    for (const f of all) {
        const read = await fileFor('fasta', f);
        if (!read) return false;
        reads.push(read)
    }
    return openRead(reads)
}
// Files as fileFor gives them. Structures and features belong to the sequences that come with them, so those are read first.
async function openRead(reads) {
    const before = rows, // other rows afterwards mean that sequences came along
        of = group => reads.filter(r => r.group === group),
        structures = of('structure'),
        gffs = of('gff'),
        [first, ...others] = reads.filter(r => !structures.includes(r) && !gffs.includes(r));
    if (first && await openFirst(first, others.length) === false) return false;
    if (gffs.length) await openGff(gffs[0].file, gffs.length > 1 ? 'Only ' + gffs[0].name + ' was read. Choose one GFF file at a time.' : '', rows !== before);
    if (structures.length) return openStructures(structures.map(r => r.file), rows !== before)
}
async function openFirst({ group, name, file, text }, others) {
    if (group === 'music') return openMusic(file);
    if (group === 'session') return offerSession(text, name);
    if (group === 'values') return addValues(text, name);
    const dest = group === 'variants' ? 'variants' : 'input',
        read = await readInto(dest, name, text);
    // A file that was refused has said so itself.
    if (read) tell($(dest === 'variants' ? 'report' : 'msg').textContent + (others ? ' Only ' + name + ' was read. Choose one alignment at a time.' : ''));
    return read
}
const hasFiles = e => Array.from(e.dataTransfer?.types || []).includes('Files');
window.addEventListener('dragover', e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    $('dropZone').hidden = false
});
window.addEventListener('dragleave', e => {
    if (!e.relatedTarget) $('dropZone').hidden = true
});
window.addEventListener('drop', e => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    $('dropZone').hidden = true;
    openFile(e.dataTransfer.files[0], e.dataTransfer.files).catch(unread)
});
