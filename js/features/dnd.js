'use strict';
// Opens an alignment, structure, variant table, GFF file or saved session, chosen as a file or dropped anywhere on the page.
const unread = () => tell('That could not be read. Choose a file, not a folder.');
const isMatrix = text => {
    try {
        return !!SS.readMatrix(text)
    } catch {
        // It is one, and what is wrong with it is said where it is opened.
        return true
    }
};
async function openFile(file, all = [file]) {
    const before = rows; // other rows afterwards mean that sequences came along
    const structures = Array.from(all).filter(f => /\.(pdb|ent|cif|mmcif)$/i.test(f.name)),
        rest = Array.from(all).filter(f => !structures.includes(f));
    if (structures.length) {
        // Structures are matched to the rows, so the sequences that come with them are read first.
        if (rest.length && await openFile(rest[0], rest) === false) return false;
        return openStructures(structures, rows !== before)
    }
    const name = file.name.toLowerCase();
    const gffs = Array.from(all).filter(f => isGff(f.name)),
        others = Array.from(all).filter(f => !isGff(f.name));
    if (gffs.length) {
        // The features belong to the sequences that come with them, so those are read first.
        if (others.length && await openFile(others[0], others) === false) return false;
        return openGff(gffs[0], gffs.length > 1 ? 'Only ' + gffs[0].name + ' was read. Choose one GFF file at a time.' : '', rows !== before)
    }
    if (SS.MUSIC_FILE.test(name)) return openMusic(file);
    if (name.endsWith('.json')) return $('restore').onchange.call({ files: [file], value: '' });
    // A table with a letter over each column is a matrix. Any other table holds variants.
    const table = /\.(csv|tsv)$/.test(name) && file.size < 5e6 && isMatrix(await file.text()),
        dest = /\.(vcf|csv|tsv)$/.test(name) && !table ? 'variants' : 'input',
        read = await readInto(dest, file);
    // A file that was refused, or was a session, has said so itself.
    if (read) tell($(dest === 'variants' ? 'report' : 'msg').textContent + (all.length > 1 ? ' Only ' + file.name + ' was read. Choose one alignment at a time.' : ''));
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
