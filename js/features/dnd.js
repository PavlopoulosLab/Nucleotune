'use strict';
// Opens an alignment, structure, variant table or saved session, chosen as a file or dropped anywhere on the page.
const unread = () => tell('That could not be read. Choose a file, not a folder.');
async function openFile(file, all = [file]) {
    const structures = Array.from(all).filter(f => /\.(pdb|ent|cif|mmcif)$/i.test(f.name));
    if (structures.length) return openStructures(structures);
    const name = file.name.toLowerCase();
    if (name.endsWith('.json')) return $('restore').onchange.call({ files: [file], value: '' });
    const dest = /\.(vcf|csv|tsv)$/.test(name) ? 'variants' : 'input',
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
